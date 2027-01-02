"""更新提示条（initPWA.promptUpdate）：
   1) 新版在后台装好后，只在顶端出现一条，把整页下推（html.lzx-has-update），不压导航；
   2) 条是 role=status + aria-live=polite，有「刷新」和一个带 aria-label 的 ✕；
   3) 点 ✕ 后条消失、类名撤掉、同一版本号记进 sessionStorage，再触发也不打扰；
   4) 点「刷新」会真的 reload（新标签不弹，旧行为里的居中大按钮已不再出现）。

   触发方式：本地起 SW → 手动派发 controllerchange（真机上是 SW 接管时自动触发）。
   SW 只在 secure context 生效，127.0.0.1/localhost 算安全源，所以本地能真跑。"""
import asyncio, os
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770")
B = f"http://127.0.0.1:{PORT}"
bad = []


def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c:
        bad.append(m)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 860})
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))

        await pg.goto(B + "/load.html?lang=zh")
        await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=30000)
        # 等 SW 注册 + 首轮接管；没有 controller 时 promptUpdate 会主动不弹，所以要先拿到控制权
        got_ctrl = await pg.evaluate("""async () => {
            if (!('serviceWorker' in navigator)) return false;
            try { await navigator.serviceWorker.ready; } catch (e) { return false; }
            return !!navigator.serviceWorker.controller;
        }""")
        if not got_ctrl:
            await pg.reload(wait_until="domcontentloaded")
            await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=30000)
            await pg.wait_for_timeout(1200)
            got_ctrl = await pg.evaluate("()=>!!navigator.serviceWorker.controller")
        ok(got_ctrl, "SW 已接管页面（controller 存在）")
        await pg.wait_for_timeout(1600)   # 等 deferred 包把 initPWA 装上

        # 派发 controllerchange —— 真机上这是「新版 SW 接管」的信号
        await pg.evaluate("()=>navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
        try:
            await pg.wait_for_selector("#lzx-update", timeout=4000)
        except Exception:
            pass

        st = await pg.evaluate("""() => {
            var bar = document.getElementById('lzx-update');
            if (!bar) return {none: true};
            var r = bar.getBoundingClientRect();
            var cs = getComputedStyle(document.body);
            return {
                none: false,
                top: Math.round(r.top), height: Math.round(r.height), width: Math.round(r.width),
                role: bar.getAttribute('role'), live: bar.getAttribute('aria-live'),
                text: bar.textContent.replace(/\\s+/g, ' ').trim(),
                hasGo: !!bar.querySelector('.lzx-up-go'),
                hasX: !!bar.querySelector('.lzx-up-x'),
                xLabel: (bar.querySelector('.lzx-up-x') || {}).getAttribute ? bar.querySelector('.lzx-up-x').getAttribute('aria-label') : '',
                pushed: document.documentElement.classList.contains('lzx-has-update'),
                bodyPad: cs.paddingTop,
                isButton: bar.tagName === 'BUTTON',
                pos: getComputedStyle(bar).position,
                firstChild: document.body.firstElementChild === bar,
                vw: innerWidth, vh: innerHeight
            };
        }""")
        ok(not st.get("none"), "更新提示条出现")
        ok(st.get("pos") == "fixed" and st.get("top", 0) > 0 and st.get("width", 0) < st.get("vw", 0),
           f"悬在导航下方居中的小条、不占满宽（position={st.get('pos')} top={st.get('top')} w={st.get('width')}/{st.get('vw')}）")
        ok(st.get("height", 0) >= 30 and st.get("height", 0) <= 40, f"是细条不是大按钮（高 {st.get('height')}）")
        ok(st.get("role") == "status" and st.get("live") == "polite", "role=status / aria-live=polite")
        ok(st.get("hasGo") and st.get("hasX"), "有「刷新」与 ✕")
        ok(bool(st.get("xLabel")), f"✕ 有可访问名（{st.get('xLabel')}）")
        ok("新版本" in (st.get("text") or ""), f"文案说清是新版本（{st.get('text')}）")
        ok(not st.get("firstChild") and st.get("bodyPad") in ("0px", ""),
           f"不占文档流、不推动导航（body 首个子元素={st.get('firstChild')}，paddingTop={st.get('bodyPad')}）")
        ok(not st.get("isButton"), "不再是整块可点的大按钮")

        # 点「刷新」要真的走 navigator reload（先测这个：一旦 reload，当前页的 shown 标志就没了）
        nav = {"n": 0}
        pg.on("framenavigated", lambda f: nav.__setitem__("n", nav["n"] + 1) if f == pg.main_frame else None)
        await pg.click("#lzx-update .lzx-up-go")
        await pg.wait_for_timeout(2500)
        ok(nav["n"] >= 1, f"点「刷新」触发了页面重新加载（{nav['n']} 次导航）")

        # reload 之后重新出现一次，用来测 ✕
        try:
            await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=30000)
        except Exception:
            pass
        await pg.evaluate("()=>navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
        try:
            await pg.wait_for_selector("#lzx-update", timeout=5000)
        except Exception:
            pass
        if await pg.locator("#lzx-update .lzx-up-x").count() == 0:
            await pg.evaluate("()=>sessionStorage.removeItem('lzx.pwa.update.dismissed')")
        has_bar = await pg.locator("#lzx-update").count() > 0
        ok(has_bar, "刷新后新会话仍会出现提示条")

        # 点 ✕：消失 + 撤类名 + 记住这次的新版本号
        await pg.click("#lzx-update .lzx-up-x")
        await pg.wait_for_timeout(300)
        after = await pg.evaluate("""() => ({
            gone: !document.getElementById('lzx-update'),
            cls: document.documentElement.classList.contains('lzx-has-update'),
            pad: getComputedStyle(document.body).paddingTop,
            firstIsBar: document.body.firstElementChild && document.body.firstElementChild.id === 'lzx-update',
            dismissed: sessionStorage.getItem('lzx.pwa.update.dismissed')
        })""")
        ok(after["gone"], "点 ✕ 后条消失")
        ok(not after["cls"], "点 ✕ 后撤销 lzx-has-update")
        ok(after["firstIsBar"] is False, "点 ✕ 后条从 DOM 摘掉，页面无跳动")
        ok(after["dismissed"] is not None, "本会话记住了被关掉的版本（sessionStorage）")

        # 再派发一次：同一版本不该再打扰
        await pg.evaluate("()=>navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))")
        await pg.wait_for_timeout(900)
        again = await pg.evaluate("()=>!!document.getElementById('lzx-update')")
        ok(not again, "关掉后同版本不再弹")

        ok(not errs, f"无页面错误 {errs[:2]}")
        await b.close()

    print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
    raise SystemExit(1 if bad else 0)


asyncio.run(main())
