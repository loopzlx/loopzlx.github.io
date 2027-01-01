"""GameHub 里 MADELINE（本站同源页）的载入兜底：
   1) 页面地址带版本串（?v=当前版本），改了页面用户不会一直吃旧缓存；
   2) 拉不到（模拟边缘 503 / 断网）时不是一片空白：环停下、换成一句实话、露出「重试」；
   3) 点重试能恢复：覆盖层关掉、舞台 is-ready、失败文案被换回「正在载入」。

   背景：madeline.html 是 555KB 单页，从国内拉 GitHub Pages 时偶发边缘超时返回 5xx，
   而 iframe 的 load 事件对错误页也可能照常触发，用户只会看到一片黑 —— 所以要 HEAD 预检 + 重试。
   （GameHub 的片段没有脚本，必须从 load.html 走真实入口。）"""
import asyncio, os
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770")
B = f"http://localhost:{PORT}"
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
        broken = {"on": True}

        async def block(route):
            if broken["on"]:
                await route.abort()
            else:
                await route.continue_()

        await pg.route("**/madeline.html*", block)
        await pg.goto(B + "/load.html?lang=zh")
        await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=25000)
        await pg.evaluate("()=>document.querySelector('[data-gamehub-open]').click()")
        await pg.wait_for_timeout(1200)
        await pg.evaluate("()=>document.querySelector('.gh-card[data-toy=madeline]').click()")

        got = await pg.wait_for_function(
            "()=>document.getElementById('gh-toy-load').classList.contains('is-fail')", timeout=12000)
        ok(bool(got), "拉不到时进入失败态（不是一片空白干等）")
        st = await pg.evaluate("""()=>{const l=document.getElementById('gh-toy-load'),r=document.getElementById('gh-toy-load-retry');
            return {txt:l.querySelector('b').textContent.trim(), tip:l.querySelector('.gh-toy-load-tip').textContent.trim(),
                    retry:r?getComputedStyle(r).display!=='none':null,
                    stage:document.getElementById('gh-toy-stage').classList.contains('is-ready'),
                    ring:getComputedStyle(l.querySelector('.gh-toy-ring i')).animationName}}""")
        ok("没拉起来" in st["txt"], f"失败文案是人话：{st['txt']}")
        ok(st["retry"] is True, "「重试」按钮露出来了")
        ok(st["stage"] is False, "失败时覆盖层不消失（不然只剩黑板）")
        ok(st["ring"] == "none", f"失败时环停转 {st['ring']}")

        src = await pg.evaluate("()=>document.getElementById('gh-toy-open').getAttribute('href')")
        ok("madeline.html?v=" in src, f"新标签地址带版本串 {src}")

        det = await pg.evaluate("""()=>{const d=document.getElementById('gh-toy-detail');
            return {hidden:d.hidden, href:d.getAttribute('href'),
                    vis:getComputedStyle(d).display!=='none'}}""")
        ok(det["vis"] and not det["hidden"] and "project-celeste.html" in (det["href"] or ""),
           f"玩具栏的「详情」指向作品页 {det}")

        # 网络恢复 → 点重试
        broken["on"] = False
        await pg.evaluate("()=>document.getElementById('gh-toy-load-retry').click()")
        ok(bool(await pg.wait_for_function(
            "()=>document.getElementById('gh-toy-stage').classList.contains('is-ready')", timeout=20000)),
           "重试后真正载入：舞台 is-ready")
        after = await pg.evaluate("""()=>{const l=document.getElementById('gh-toy-load');
            return {fail:l.classList.contains('is-fail'), txt:l.querySelector('b').textContent.trim(),
                    active:document.activeElement&&document.activeElement.id}}""")
        ok(after["fail"] is False, "失败态清掉了")
        ok("正在载入" in after["txt"], f"文案换回「正在载入」{after['txt']}")

        fr = None
        for _ in range(40):
            await pg.wait_for_timeout(300)
            for f in pg.frames:
                if "madeline.html" in f.url:
                    fr = f
                    break
            if fr:
                break
        ok(fr is not None, "iframe 指向的是本站 madeline 页")
        ok(not errs, f"无页面错误 {errs[:3]}")
        await b.close()


asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
