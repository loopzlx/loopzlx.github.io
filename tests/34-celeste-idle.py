"""蔚蓝：待机招式（IdleMoves）与合成音效。
   验证三件事：
   1) 闲置约 2 秒后导演接管（Celeste.idle.on），左下角报招式名，且会换招；
   2) 任何真实按键立刻交还控制，标签随之隐藏；
   3) 音效事件与招式脚本都不炸：跳/落/冲/死各响一次（不重复），招式库 17 种齐全。"""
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
        await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=25000)
        await pg.wait_for_timeout(1200)
        await pg.click("#more-btn"); await pg.wait_for_timeout(300)
        await pg.evaluate("()=>document.querySelector('[data-gamehub-open]').click()"); await pg.wait_for_timeout(2400)
        await pg.evaluate("()=>document.querySelector('.gh-card-cel').click()")
        await pg.wait_for_function("()=>window.Celeste && CelesteWarp.app() && CelesteWarp.app().player", timeout=25000)
        await pg.wait_for_timeout(600)
        # 这个用例量的是待机招式与音效，跟用哪张图无关：统一换成自造的 1A 演示图（平地宽、出生就站在地上），
        # 免得受默认关卡（原版 38 房间，出生在空中、房间高度不一）影响
        await pg.evaluate("()=>{const a=CelesteWarp.app(); a.loadLevel(Celeste.LEVEL); a.start();}")
        await pg.wait_for_timeout(700)

        ok(await pg.evaluate("()=>!!Celeste.idle && !!Celeste.Sfx"), "待机导演与音效类都在")
        ok(await pg.evaluate("()=>Object.keys(Celeste.IdleMoves.MOVE).length === 17"), "招式库 17 种")

        # 闲置 4 秒：应已接管
        await pg.wait_for_timeout(4200)
        ok(await pg.evaluate("()=>Celeste.idle.on"), "闲置后导演接管")
        ok(await pg.evaluate("()=>Celeste.idle.name().length > 0"), f"当前招式 {await pg.evaluate('()=>Celeste.idle.name()')}")
        ok(await pg.evaluate("()=>{const e=document.getElementById('cl-idle');return !!e && !e.hidden}"), "左下角招式标签可见")

        # 换招：直接连选 10 次（确定性，不依赖现场帧率），相邻两招必须不同
        picks = await pg.evaluate("""()=>{ const M=Celeste.IdleMoves, a=CelesteWarp.app(), p=a.player;
            /* 先把他放回出生点站定：待机接管会把人带离地面，空中且不贴墙时只有 Settle 一招，断言就不稳了 */
            p.x=a.level.map.spawn.x; p.y=a.level.map.spawn.y+11; p.vx=0; p.vy=0;
            p.onGround=true; p.state='normal'; p.dashes=1;
            const out=[]; let last=0;
            for (let i=0;i<10;i++){ const m=M.choose(p,last); out.push(M.NAMES[m.kind]); last=m.kind; }
            return out; }""")
        ok(len(set(picks)) >= 3, f"会换招：{picks}")
        ok(all(picks[i] != picks[i+1] for i in range(len(picks)-1)), f"相邻两招不重复：{picks}")

        # 真实按键 → 交还
        await pg.keyboard.down("ArrowLeft"); await pg.wait_for_timeout(280); await pg.keyboard.up("ArrowLeft")
        await pg.wait_for_timeout(300)
        ok(not await pg.evaluate("()=>Celeste.idle.on"), "按键后交还控制")
        ok(await pg.evaluate("()=>document.getElementById('cl-idle').hidden"), "交还后标签隐藏")

        # 音效：hook 一层记录调用
        await pg.evaluate("""()=>{const a=CelesteWarp.app();window.__sfx=[];const o=a.sfx.play.bind(a.sfx);
            a.sfx.play=function(n){window.__sfx.push(n);return o(n);};}""")
        # 先回到出生点：贴着墙起跳会判成墙跳，这里要的是普通跳。
        # 默认关卡现在是原版 38 房间 1A，出生点在房间顶部，会先自由落体一小段，
        # 所以要等他真正站上地面（onGround）再开始计数，否则跳按了也不发声音。
        await pg.evaluate("""()=>{const p=CelesteWarp.app().player;
            p.x=p.spawnAt.x; p.y=p.spawnAt.y; p.vx=0; p.vy=0; p.onGround=false;}""")
        await pg.wait_for_function("()=>{const p=CelesteWarp.app().player;return p.onGround&&!p.dead}", timeout=6000)
        await pg.wait_for_timeout(200)
        await pg.evaluate("()=>{window.__sfx.length=0;}")   # 落地那声不算
        await pg.wait_for_timeout(120)
        await pg.keyboard.down("Space"); await pg.wait_for_timeout(120); await pg.keyboard.up("Space")
        await pg.wait_for_timeout(200)
        # 跳完等他自己落回地面再收账（房间变高了，固定 600ms 不保险）
        try:
            await pg.wait_for_function("()=>{const p=CelesteWarp.app().player;return p.onGround||p.dead}", timeout=5000)
        except Exception:
            pass
        await pg.wait_for_timeout(150)
        got = await pg.evaluate("()=>window.__sfx.slice()")
        ok(got.count("jump") == 1, f"跳只响一次 {got}")
        ok(got.count("land") == 1, f"落地只响一次 {got}")
        await pg.keyboard.down("ArrowRight"); await pg.wait_for_timeout(180)
        await pg.keyboard.press("KeyZ"); await pg.wait_for_timeout(600)
        await pg.keyboard.up("ArrowRight"); await pg.wait_for_timeout(400)
        got = await pg.evaluate("()=>window.__sfx.slice()")
        ok(got.count("dash") == 1, f"冲刺只响一次 {got}")
        await pg.evaluate("()=>CelesteWarp.app().player.kill('spike')"); await pg.wait_for_timeout(1400)
        got = await pg.evaluate("()=>window.__sfx.slice()")
        ok(got.count("death") == 1 and "respawn" in got, f"死亡/重生各一次 {got[-3:]}")

        # 设置里关掉待机 + 关掉音效
        await pg.evaluate("()=>{Celeste.settings.auto=false;}"); await pg.evaluate("()=>Celeste.idle.stop()")
        await pg.wait_for_timeout(3200)
        ok(not await pg.evaluate("()=>Celeste.idle.on"), "关掉待机后不再接管")
        ok(await pg.evaluate("()=>{Celeste.settings.sfx=false;const a=CelesteWarp.app();a.sfx.syncSettings();return a.sfx.on===false}"), "关掉音效后引擎静音")
        ok(not errs, f"无页面错误 {errs[:2]}")
        await b.close()

asyncio.run(main())
raise SystemExit(1 if bad else 0)
