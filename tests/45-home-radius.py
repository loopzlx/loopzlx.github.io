"""主页去圆角：load.html / index.html 所有元素计算后的 border-radius 必须为 0。"""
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
        ctx = await b.new_context(viewport={"width": 1200, "height": 800}); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        for path in ["/load.html", "/index.html"]:
            await pg.goto(B + path); await pg.wait_for_timeout(2200)
            info = await pg.evaluate("""()=>{
              const els=[...document.querySelectorAll('body *')];
              const bad=els.filter(e=>{const r=getComputedStyle(e).borderTopLeftRadius; return r && r!=='0px'});
              return {total:els.length, bad:bad.length, ex:bad.slice(0,5).map(e=>e.id||e.className||e.tagName)};
            }""")
            ok(info["bad"] == 0, f"{path} 无圆角（检查 {info['total']} 个元素，违规 {info['bad']} {info['ex']}）")
        ok(not errs, "无 JS 报错 " + str(errs[:2]))
        await b.close()
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
