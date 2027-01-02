"""照片墙：各分辨率/分类下可见照片不重复、不出现全宽巨图、无横向滚动。"""
import asyncio, os
from urllib.parse import urlparse
from playwright.async_api import async_playwright
PORT = os.environ.get("PORT", "8770"); B = f"http://localhost:{PORT}"
bad = []
def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c: bad.append(m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        for vw, vh in [(390, 844), (320, 568), (768, 1024), (1280, 800), (1920, 1080), (844, 390)]:
            ctx = await b.new_context(viewport={"width": vw, "height": vh})
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            async def route(r):
                path = urlparse(r.request.url).path
                if path.endswith(".webp"):
                    f = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "img/photos", path.split("/")[-1])
                    if os.path.exists(f): await r.fulfill(status=200, body=open(f, "rb").read(), headers={"content-type": "image/webp"})
                    else: await r.fulfill(status=404, body="")
                else: await r.continue_()
            await ctx.route("**/*", route)
            await pg.goto(B + "/html/photos/index.html"); await pg.wait_for_timeout(1500)
            for cat in ["all", "photo", "illus", "hud"]:
                await pg.locator(f'.hud-filter[data-cat="{cat}"]').click(); await pg.wait_for_timeout(450)
                info = await pg.evaluate("""()=>{
                  const all=[...document.querySelectorAll('#stage .shot')].map(b=>({r:b.getBoundingClientRect(),n:b._p?b._p.name:''}));
                  const vis=all.filter(x=>x.r.right>0&&x.r.left<innerWidth+1&&x.r.bottom>0&&x.r.top<innerHeight+1);
                  const wraps=[...document.querySelectorAll('.colwrap')];
                  const colW=wraps[0]?wraps[0].getBoundingClientRect().width:0;
                  return {vis:vis.length, uniq:new Set(vis.map(x=>x.n)).size, colW:Math.round(colW), sw:document.documentElement.scrollWidth};
                }""")
                ok(info["vis"] == info["uniq"], f"{vw}x{vh} {cat}: 可见照片不重复 ({info['vis']}/{info['uniq']})")
                ok(info["colW"] <= vw * 0.6 + 1, f"{vw}x{vh} {cat}: 列宽合理 ({info['colW']})")
                ok(info["sw"] <= vw + 1, f"{vw}x{vh} {cat}: 无横向滚动")
            ok(not errs, f"{vw}x{vh}: 无 JS 报错 {errs[:2]}")
            await ctx.close()
        await b.close()
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
