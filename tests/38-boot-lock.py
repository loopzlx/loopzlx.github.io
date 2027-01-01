"""首屏启动层（门帘）的锁滚动回归：
   1) 加载动画期间页面真的锁住——拖拽与滚轮后 window.scrollY 恒为 0，body 上了 fixed；
   2) 解锁后 body 样式复位、页面能正常滚动（不留下「永远 fixed」这种坑）；
   3) 静态栏杆：index.html / load.html 里不许出现 ?v=0.0.0（那会让全站永久吃旧缓存，
      boot-load.js 的修复送不到用户手里），且启动脚本必须带当前版本号。

   为什么专门写成用例：27w53r 的锁滚动曾经「本地看着生效、线上照样能滑」——
   boot-load.js 在 <head> 里同步跑时 document.body 还是 null，整段锁滚动直接空跑返回。
   当时的 37 个用例全绿也没抓到，所以这里把「慢网下的加载期」当成被测对象：
   用 route 延迟 core.js 把门帘拖到 3 秒，再在里面拖、滚、量。"""
import asyncio, json, os
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770")
B = f"http://localhost:{PORT}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = []


def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c:
        bad.append(m)


def static_checks():
    ver = json.load(open(os.path.join(ROOT, "version.json"), encoding="utf-8"))["version"]
    for f in ("index.html", "load.html"):
        s = open(os.path.join(ROOT, f), encoding="utf-8").read()
        ok("?v=0.0.0" not in s, f"{f} 不含 ?v=0.0.0 占位")
        ok(f'js/app/boot-load.js?v={ver}' in s, f"{f} 的启动脚本带当前版本 {ver}")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))

        async def hold(route):
            await asyncio.sleep(3.0)
            await route.continue_()

        await pg.route("**/js/bundles/core.js*", hold)
        await pg.goto(B + "/index.html", wait_until="commit")

        state = await pg.evaluate("()=>({boot:document.documentElement.classList.contains('lzx-booting'),pos:document.body?document.body.style.position:'no-body'})")
        ok(state["boot"], f"门帘还在（加载中）{state}")
        # 等 body 就绪 + 锁滚动补丁执行（DOMContentLoaded 后才上锁，最多等 2s）
        locked = await pg.wait_for_function(
            "()=>document.body&&document.body.style.position==='fixed'", timeout=2000)
        ok(bool(locked), "加载期 body 上了 fixed（锁滚动真的执行了，不是空跑）")

        before = await pg.evaluate("()=>window.scrollY")
        await pg.mouse.move(195, 620)
        await pg.mouse.down()
        await pg.mouse.move(195, 120, steps=14)
        await pg.mouse.up()
        await pg.wait_for_timeout(250)
        after_drag = await pg.evaluate("()=>window.scrollY")
        await pg.mouse.wheel(0, 900)
        await pg.wait_for_timeout(250)
        after_wheel = await pg.evaluate("()=>window.scrollY")
        ok(before == 0 and after_drag == 0 and after_wheel == 0,
           f"加载期拖拽/滚轮都不动（{before} → {after_drag} → {after_wheel}）")
        ok(await pg.evaluate("()=>document.documentElement.classList.contains('lzx-booting')"),
           "被拦下的手势没有顺手把门帘拆掉")

        unlocked = await pg.wait_for_function(
            "()=>!document.documentElement.classList.contains('lzx-booting')", timeout=25000)
        ok(bool(unlocked), "最终解锁进站")
        rest = await pg.evaluate("()=>({pos:document.body.style.position,top:document.body.style.top,w:document.body.style.width})")
        ok(rest["pos"] == "" and rest["top"] == "" and rest["w"] == "",
           f"解锁后 body 样式复位，不留 fixed {rest}")
        await pg.mouse.wheel(0, 700)
        await pg.wait_for_timeout(400)
        y = await pg.evaluate("()=>window.scrollY")
        ok(y > 0, f"进站后页面能正常滚（y={y}）")

        # 反复加载：第二次不能因为上一次的残留而锁死或跳位
        await pg.goto(B + "/index.html")
        await pg.wait_for_function("()=>!document.documentElement.classList.contains('lzx-booting')", timeout=25000)
        ok(await pg.evaluate("()=>document.body.style.position") == "", "二次进站 body 依旧干净")
        ok(not errs, f"无页面错误 {errs[:3]}")
        await b.close()


static_checks()
asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
