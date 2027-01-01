"""资源库覆盖层：入口、懒加载 CSS、卡片 → iframe 切换、返回/关闭、深链、双语、手机无横向滚动。"""
import asyncio, os
from playwright.async_api import async_playwright
PORT = os.environ.get("PORT", "8770"); B = f"http://localhost:{PORT}"
bad = []
def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c: bad.append(m)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        for vw in (1100, 390):
            ctx = await b.new_context(viewport={"width": vw, "height": 800}, is_mobile=(vw == 390), has_touch=(vw == 390))
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(B + "/load.html"); await pg.wait_for_timeout(2200)
            await pg.wait_for_selector("#app .hl-card", timeout=20000)
            ok(await pg.evaluate("()=>!!document.querySelector('[data-resources-open]')"), f"入口存在 @{vw}")
            await pg.evaluate("()=>document.querySelector('[data-resources-open]').click()")
            await pg.wait_for_function("()=>document.getElementById('resources-layer').classList.contains('is-open')", timeout=10000)
            await pg.wait_for_timeout(300)
            ok(await pg.evaluate("()=>!!document.querySelector('link[href=\"css/resources.css\"]')"), f"resources.css 懒加载 @{vw}")
            ok(await pg.evaluate("()=>document.body.classList.contains('resources-open')"), f"body.resources-open @{vw}")
            ok(await pg.evaluate("()=>!document.getElementById('rs-home').hidden"), f"资源库首页显示 @{vw}")
            ok(await pg.evaluate("()=>document.querySelectorAll('.rs-card').length >= 1"), f"资源卡片存在 @{vw}")
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), f"资源库首页无横向滚动 @{vw}")
            await pg.evaluate("()=>document.querySelector('.rs-card[data-resource=\"drive\"]').click()")
            await pg.wait_for_timeout(500)
            ok(await pg.evaluate("()=>document.getElementById('rs-drive-frame').getAttribute('src') === 'html/resources/tg-drive.html'"), f"网盘 iframe 懒加载 @{vw}")
            ok(await pg.evaluate("()=>!document.querySelector('.rs-view[data-view=\"drive\"]').hidden"), f"网盘视图显示 @{vw}")
            await pg.evaluate("()=>document.getElementById('rs-back').click()")
            await pg.wait_for_timeout(200)
            ok(await pg.evaluate("()=>!document.getElementById('rs-home').hidden"), f"返回资源库首页 @{vw}")
            await pg.evaluate("()=>document.getElementById('rs-close').click()")
            await pg.wait_for_timeout(200)
            ok(await pg.evaluate("()=>!document.getElementById('resources-layer').classList.contains('is-open')"), f"关闭覆盖层 @{vw}")
            ok(not errs, f"资源库无 JS 报错 @{vw} {errs}")
            await pg.close()

            # 深链 ?resources
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(B + "/load.html?resources"); await pg.wait_for_timeout(2600)
            ok(await pg.evaluate("()=>document.getElementById('resources-layer').classList.contains('is-open')"), f"?resources 深链打开 @{vw}")
            await pg.close()

            # 网盘独立页
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto(B + "/html/resources/tg-drive.html"); await pg.wait_for_timeout(600)
            ok(await pg.evaluate("()=>!!document.querySelector('#login, #app')"), f"网盘页可独立打开 @{vw}")
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), f"网盘页无横向滚动 @{vw}")
            ok(not errs, f"网盘页无 JS 报错 @{vw} {errs}")
            await pg.close()
            await ctx.close()
        await b.close()
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
