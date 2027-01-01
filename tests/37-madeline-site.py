"""MADELINE 复刻页（html/celeste/madeline.html）的站点化：
   1) 页面跟着站点六套主题走：--bg 等于父页 --bg-base，换主题后立刻跟上；
   2) 站点切成英文时，顶栏按钮 / 面板 / HUD 一起变英文（CONTROLS、stamina…）；
   3) 没导入原版图集时也有人物：window.LZX_MADELINE 生效，画布上能读到毛衣红；
   4) 全程零 pageerror。"""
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
        ctx = await b.new_context(viewport={"width": 1280, "height": 800})
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(B + "/load.html?lang=en")
        await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=40000)
        await pg.evaluate("()=>{CyberTheme.set('theme-cyber');document.querySelector('[data-gamehub-open]').click();}")
        await pg.wait_for_timeout(1200)
        await pg.evaluate("()=>document.querySelector('.gh-card[data-toy=madeline]').click()")
        frame = None
        for _ in range(120):
            await pg.wait_for_timeout(500)
            for f in pg.frames:
                if "madeline.html" in f.url:
                    frame = f; break
            if frame:
                try:
                    if await frame.evaluate("()=>!!window.enterWorld || !!document.getElementById('stage')"): break
                except Exception:
                    pass
        ok(frame is not None, "GameHub 里打开了 MADELINE 页")
        if not frame:
            await b.close(); return
        # 角色走原项目自带的「无资产剪影」+ 待机招式（不再接 loopzlx 的程序化像素小人）
        ok(await frame.evaluate("()=>typeof window.LZX_MADELINE === 'undefined'"), "程序化像素小人已撤掉（走原版剪影）")
        ok(await frame.evaluate("()=>!!assist.autonomy"), "空闲自主行动默认打开（IdleMoves）")

        father_bg = await pg.evaluate("()=>getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim()")
        fbg = await frame.evaluate("()=>getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")
        ok(fbg == father_bg, f"页面底色跟站点一致 {fbg} == {father_bg}")

        btns = await frame.evaluate("()=>[...document.querySelectorAll('header .btn')].map(b=>b.textContent.trim())")
        ok(any("CONTROLS" == t for t in btns), f"顶栏英文：{btns}")

        # 进世界（无资产预览）
        await frame.evaluate("""()=>{const b=[...document.querySelectorAll('button')].find(x=>/Preview without assets|无资产预览/.test(x.textContent));if(b)b.click();}""")
        await pg.wait_for_timeout(2200)
        hud = await frame.evaluate("()=>document.getElementById('hud').textContent.replace(/\\s+/g,' ').trim()")
        ok("stamina" in hud and "体力" not in hud, f"HUD 英文：{hud[:70]}")
        ok(("silhouette" in hud) or ("剪影" in hud), f"HUD 无资产时写剪影模式：{hud[-24:]}")

        red = await frame.evaluate("""()=>{const c=document.getElementById('stage');if(!c)return -1;
            const g=c.getContext('2d'), d=g.getImageData(0,0,c.width,c.height).data;
            let n=0; for(let i=0;i<d.length;i+=4){ if(Math.abs(d[i]-201)<26&&Math.abs(d[i+1]-79)<28&&Math.abs(d[i+2]-90)<28) n++; }
            return n;}""")
        ok(red > 20, f"画布上有剪影红像素 {red}")

        # 换主题：paper（纯白）→ 页面底色必须跟着变
        await pg.evaluate("()=>CyberTheme.set('theme-paper')")
        await pg.wait_for_timeout(1800)
        fbg2 = await frame.evaluate("()=>getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()")
        ok(fbg2.lower() in ("#ffffff", "#fcfcfc", "rgb(255, 255, 255)") or fbg2.startswith("#fff"),
           f"换到 PAPER 后底色跟着变 {fbg2}")
        await pg.screenshot(path=os.path.join(os.environ.get("OUT_DIR", "/tmp"), "madeline-paper.png"))

        ok(not errs, f"无页面错误 {errs[:3]}")
        await b.close()

asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
