"""资源库覆盖层：入口、懒加载 CSS、卡片 → iframe 切换、返回/关闭、深链、双语、手机无横向滚动。"""
import asyncio, json, os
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
            ok(await pg.evaluate("()=>document.querySelectorAll('.rs-row').length >= 1"), f"资源卡片存在 @{vw}")
            ok(await pg.evaluate("()=>!!document.querySelector('.rs-row-tag')"), f"资源行有「需密码」标签 @{vw}")
            ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), f"资源库首页无横向滚动 @{vw}")
            await pg.evaluate("()=>document.querySelector('.rs-row[data-resource=\"drive\"]').click()")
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

        # 目录分组 + 离线提示：用 route 模拟接口，不依赖真实网络
        items = [
            {"path": "docs/a.txt", "name": "a.txt", "size": 100, "mime": "text/plain", "at": 1700000000000, "parts": 1},
            {"path": "docs/sub/b.txt", "name": "b.txt", "size": 200, "mime": "text/plain", "at": 1700000000000, "parts": 1},
            {"path": "root.txt", "name": "root.txt", "size": 50, "mime": "text/plain", "at": 1700000000000, "parts": 1},
        ]
        async def fake_api(route):
            u = route.request.url
            if u.endswith("/api/list"):
                body = {"ok": True, "items": items}
            else:
                body = {"ok": True, "authed": True}
            await route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
        ctx = await b.new_context(viewport={"width": 1100, "height": 800})
        await ctx.route("https://tg-drive-8syo.onrender.com/**", fake_api)
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(B + "/html/resources/tg-drive.html")
        await pg.evaluate("()=>localStorage.setItem('lzx.tgdrive.pw','test')")
        await pg.reload(); await pg.wait_for_timeout(600)
        ok(await pg.evaluate("()=>document.querySelectorAll('#list details.dir').length === 3"), "列表按目录分组（根 + docs + docs/sub）")
        ok(await pg.evaluate("()=>[...document.querySelectorAll('.dir-name')].some(e=>e.textContent.includes('docs/'))"), "分组显示目录名")
        ok(await pg.evaluate("()=>document.getElementById('offline').hidden"), "正常时离线提示隐藏")
        await pg.fill("#search", "b.txt"); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("()=>document.querySelectorAll('#list details.dir').length === 0 && document.querySelectorAll('#list .f').length === 1"), "搜索时平铺过滤结果")
        ok(not errs, f"分组列表无 JS 报错 {errs}")
        await ctx.close()

        async def abort_api(route):
            await route.abort()
        ctx2 = await b.new_context(viewport={"width": 1100, "height": 800})
        await ctx2.route("https://tg-drive-8syo.onrender.com/**", abort_api)
        pg2 = await ctx2.new_page(); errs = []
        pg2.on("pageerror", lambda e: errs.append(str(e)))
        await pg2.goto(B + "/html/resources/tg-drive.html")
        await pg2.evaluate("()=>localStorage.setItem('lzx.tgdrive.pw','test')")
        await pg2.reload(); await pg2.wait_for_timeout(600)
        ok(await pg2.evaluate("()=>!document.getElementById('offline').hidden"), "连不上时可显示离线提示")
        ok(await pg2.evaluate("()=>!!document.getElementById('btnRetry') && !!document.getElementById('altLink')"), "离线提示有重试与备用入口")
        ok(not errs, f"离线态无 JS 报错 {errs}")
        await ctx2.close()

        await b.close()
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
