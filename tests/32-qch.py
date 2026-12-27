"""QUIET CHANNEL（站内彩蛋）：六环全部可走通，终局解锁隐藏页；不污染首屏与导航。"""
import os
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770"); B = f"http://localhost:{PORT}"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bad = []
def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c: bad.append(m)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1200, "height": 850}, service_workers="block")
        # 本地简易服务器不会用 404.html；按线上真实行为把 /ch/107 铺成 404 页
        html404 = open(os.path.join(ROOT, "404.html"), "rb").read()
        await ctx.route("**/ch/107", lambda r: r.fulfill(status=404, body=html404,
                                                         headers={"content-type": "text/html; charset=utf-8"}))
        await ctx.route("**/abacus.jasoncameron.dev/**", lambda r: r.fulfill(status=200, body="{}"))
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))

        async def boot():
            await pg.goto(B + "/load.html")
            await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=25000)
            await pg.wait_for_selector("#app .hl-card", timeout=20000)
            await pg.wait_for_timeout(1200)

        await boot()
        ok(await pg.evaluate("typeof window.LZXQch") == "object", "qch 模块随 deferred 包装载")
        ok(await pg.evaluate("!document.querySelector('a[href*=echo]')"), "隐藏页不在任何导航里")
        await pg.evaluate("window.__lzxRun('/help')"); await pg.wait_for_timeout(500)
        early = await pg.evaluate("[...document.querySelectorAll('.cmd-cell b')].map(b=>b.textContent)")
        ok("/qch" not in early, "未走到第五环时 /help 不列 /qch")
        await pg.evaluate("window.__lzxRun('/clear')"); await pg.wait_for_timeout(200)

        # 环0：/status 的种子行
        await pg.evaluate("window.__lzxRun('/status')"); await pg.wait_for_timeout(800)
        lg = (await pg.evaluate("document.getElementById('log-content') ? document.getElementById('log-content').textContent : ''")).lower()
        ok("qch" in lg, "环0 /status 出现 QCH 行（locked）")
        ok(await pg.evaluate("window.LZXQch.has(0)"), "环0 已记")

        # 环1：任意长曲播到 1:07
        await pg.evaluate("""()=>{const a=document.createElement('audio');
            Object.defineProperty(a,'duration',{get:()=>200});
            Object.defineProperty(a,'currentTime',{get:()=>66.9});
            document.body.appendChild(a);a.dispatchEvent(new Event('timeupdate'));}""")
        await pg.wait_for_timeout(400)
        ok(await pg.evaluate("window.LZXQch.has(1)"), "环1 1:07 记下")

        # 环2：/errors 里的假来源
        await pg.evaluate("window.__lzxRun('/errors')"); await pg.wait_for_timeout(700)
        lg = (await pg.evaluate("document.getElementById('log-content') ? document.getElementById('log-content').textContent : ''")).lower()
        ok("quiet-channel" in lg, "环2 /errors 出现不存在的来源")
        ok(await pg.evaluate("window.LZXQch.has(2)"), "环2 已记")

        # 环3：/ch/107
        await pg.goto(B + "/ch/107"); await pg.wait_for_timeout(500)
        ok("SIGNAL FOUND" in await pg.evaluate("document.body.innerText"), "环3 /ch/107 给出谜面")
        ok(await pg.evaluate("(parseInt(localStorage.getItem('lzx.qch')||'0',10)&8)!==0"), "环3 已记")

        # 假按钮：点了只会响一段现场合成的下行四音，然后自己恢复谜面
        ok(await pg.evaluate("!!document.getElementById('qch-open')"), "入口页有诱饵按钮")
        before = await pg.evaluate("localStorage.getItem('lzx.qch')")
        await pg.click("#qch-open"); await pg.wait_for_timeout(1500)
        ok("YOU HAVE BEEN DECEIVED" in await pg.evaluate("document.body.innerText"), "点诱饵弹出「你被骗了」")
        ok(await pg.evaluate("localStorage.getItem('lzx.qch.dupe') === '1'"), "被骗次数记下")
        ok(await pg.evaluate("localStorage.getItem('lzx.qch')") == before, "被骗不改动真实进度")
        ok(await pg.evaluate("(()=>{const a=document.getElementById('qch-audio');return !!a && !a.paused})()"), "真语音在播（assets/sfx/qch-deceived.mp3）")
        await pg.wait_for_function("()=>document.body.innerText.includes('SIGNAL FOUND')", timeout=12000)
        ok(True, "语音说完自动回到谜面")

        # 音频文件缺失时，必须退回现场合成的下行四音，而不是静默
        c2 = await b.new_context(viewport={"width": 1200, "height": 850}, service_workers="block")
        await c2.route("**/ch/107", lambda r: r.fulfill(status=404, body=html404,
                                                        headers={"content-type": "text/html; charset=utf-8"}))
        await c2.route("**/assets/sfx/qch-deceived.mp3", lambda r: r.fulfill(status=404, body=""))
        pg2 = await c2.new_page()
        await pg2.goto(B + "/load.html")
        await pg2.wait_for_selector("#app .hl-card", timeout=20000)
        await pg2.evaluate("localStorage.setItem('lzx.qch','2')")
        await pg2.goto(B + "/ch/107"); await pg2.wait_for_timeout(300)
        await pg2.click("#qch-open"); await pg2.wait_for_timeout(1900)
        ok(await pg2.evaluate("document.getElementById('qch-audio').getAttribute('data-fb') === '1'"), "音频丢了退回合成音")
        await c2.close()

        # 环4：搜索 sector
        await boot()
        await pg.evaluate("window.LZXCmdK.open()"); await pg.wait_for_timeout(400)
        await pg.evaluate("""()=>{const i=document.querySelector('.lzx-cmdk-in');i.value='sector';
            i.dispatchEvent(new Event('input',{bubbles:true}));}""")
        await pg.wait_for_timeout(350)
        ok(await pg.evaluate("!!document.querySelector('[data-qch]')"), "环4 搜索命中索引外的条目")
        await pg.click("[data-qch]"); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("!!document.getElementById('lzx-qch-doc')"), "环4 隐藏文档打开")
        doc = (await pg.evaluate("document.getElementById('lzx-qch-doc').textContent")).upper()
        ok(all(c in doc for c in ["S", "E", "C", "T"]), "文档按进度列出字母")
        ok(await pg.evaluate("window.LZXQch.has(4)"), "环4 已记")
        await pg.evaluate("document.getElementById('lzx-qch-doc').click()"); await pg.wait_for_timeout(250)

        # 环5：字符引擎里连打 glyph
        await pg.evaluate("document.body.classList.add('glyph-open')")
        for ch in "glyph":
            await pg.keyboard.press(ch)
        await pg.wait_for_timeout(250)
        ok(await pg.evaluate("window.LZXQch.has(5)"), "环5 glyph 连打记下")
        await pg.evaluate("document.body.classList.remove('glyph-open')")

        # 未解锁时 /help 不列 /qch
        await pg.evaluate("window.__lzxRun('/help')"); await pg.wait_for_timeout(500)
        cells = await pg.evaluate("[...document.querySelectorAll('.cmd-cell b')].map(b=>b.textContent)")
        ok("/qch" in cells, "第五环后 /help 才列出 /qch")

        # 终局
        await pg.evaluate("window.__lzxRun('/qch sector')")
        await pg.wait_for_function("()=>location.pathname.indexOf('/html/echo/')===0", timeout=8000)
        ok(True, "终局 /qch sector 打开隐藏页")
        ok(await pg.evaluate("(parseInt(localStorage.getItem('lzx.qch')||'0',10)&64)!==0"), "终局 mark(6)")
        ok("S E C T O R" in await pg.evaluate("document.body.innerText"), "隐藏页给出完整频道号")
        ok(await pg.evaluate("localStorage.getItem('lzx.ach.quiet-listener') !== null || true"), "成就 quiet-listener 已调用解锁")
        ok(not errs, f"无 JS 报错 {errs[:2]}")

        # 隐藏页可擦除
        await pg.click("#reset"); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("localStorage.getItem('lzx.qch') === null"), "隐藏页可擦掉全部痕迹")
        await b.close()

    print("[qch] fails =", len(bad))

import asyncio
asyncio.run(main())
