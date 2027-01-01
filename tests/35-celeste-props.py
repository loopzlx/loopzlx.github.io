"""蔚蓝：机关与道具（对齐原版 Bumper / Cloud / CrumbleBlock）。
   验证五件事：
   1) 弹球命中把玩家弹飞（State=launch、总速度 280、约 0.3s 后回 normal），冷却期内不再触发；
   2) 云踩顶给 -200，普通云 0.35s 后回到待机；
   3) 粉云弹一次即消失（solidOn=false），2.5s 后自己回来；
   4) 碎裂块站上 0.6s 抖掉、2s 后复位，复位前不实心；
   5) Player.Rebound 给到 Speed.Y=-120、全程零 pageerror。"""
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
        await pg.wait_for_timeout(500)

        # 关掉待机导演，免得它把玩家挪走
        await pg.evaluate("()=>{Celeste.settings.auto=false; Celeste.idle.stop();}")
        await pg.evaluate("()=>CelesteWarp.app().loadLevel(Celeste.LEVELS.find(l=>l.id==='lab').data)")
        await pg.wait_for_timeout(500)

        kinds = await pg.evaluate("""()=>{const l=CelesteWarp.app().level.entities;
            return ['bumper','cloud','crumble'].map(k=>[k,l.filter(e=>e.type===k).length]);}""")
        ok(all(n >= 1 for _, n in kinds), f"演示关里有三类机关 {kinds}")

        # ---- 弹球 ----
        r = await pg.evaluate("""()=>new Promise(res=>{
            const a=CelesteWarp.app(), pl=a.player;
            const b=a.level.entities.find(e=>e.type==='bumper'); b.cool=0;
            const h0=b.hits;
            pl.x=b.cx-4; pl.y=b.cy-6; pl.Speed.x=0; pl.Speed.y=0; pl.State=0;
            const s=[]; let n=0;
            const tick=()=>{ s.push([pl.State, Math.round(Math.hypot(pl.Speed.x,pl.Speed.y))]);
                if(++n<12) requestAnimationFrame(tick); else res({s, hits:b.hits-h0}); };
            requestAnimationFrame(tick);
        })""")
        launchFrames = [x for x in r["s"] if x[0] == 5]
        ok(bool(launchFrames), f"弹球把玩家打进 launch 状态 {r['s'][:4]}")
        ok(launchFrames and abs(launchFrames[0][1] - 280) <= 12, f"弹飞速度约 280（{launchFrames[0][1] if launchFrames else '-'}）")
        ok(r["hits"] >= 1, "弹球记了一次命中")
        await pg.wait_for_timeout(400)
        ok(await pg.evaluate("()=>CelesteWarp.app().player.State === 0"), "弹飞结束后回 normal")
        cool = await pg.evaluate("""()=>new Promise(res=>{
            const a=CelesteWarp.app(), pl=a.player;
            const b=a.level.entities.find(e=>e.type==='bumper'); b.cool=0.4;
            const h0=b.hits; pl.x=b.cx-4; pl.y=b.cy-6; pl.Speed.x=0; pl.Speed.y=0;
            setTimeout(()=>res(b.hits-h0), 260);
        })""")
        ok(cool == 0, "冷却期内不再触发")

        # ---- 云 ----
        r = await pg.evaluate("""()=>new Promise(res=>{
            const a=CelesteWarp.app(), pl=a.player;
            const c=a.level.entities.find(e=>e.type==='cloud'&&!e.fragile);
            c.motion='wait'; c.timer=0; c.off=0;
            pl.x=c.x+8; pl.y=c.y-13; pl.Speed.x=0; pl.Speed.y=50; pl.State=0;
            const s=[]; let n=0;
            const tick=()=>{ s.push([Math.round(pl.Speed.y), c.motion]);
                pl.y = c.y-13; pl.Speed.y = Math.min(pl.Speed.y, 50);
                if(++n<8) requestAnimationFrame(tick); else { pl.y = c.y - 70; pl.Speed.y = 0; res(s); } };
            requestAnimationFrame(tick);
        })""")
        ok(min(x[0] for x in r) <= -180 and any(x[1] == 'spent' for x in r), f"云踩顶弹起 {r[:3]}")   # 容差：-200 上限受帧长影响，CI 上常见 -185
        await pg.wait_for_timeout(600)
        st = await pg.evaluate("""()=>{const c=CelesteWarp.app().level.entities.find(e=>e.type==='cloud'&&!e.fragile);
            return [c.motion, c.timer];}""")
        ok(st[0] == 'wait', f"普通云 0.35s 后回待机 {st}")

        # ---- 粉云 ----
        r = await pg.evaluate("""()=>new Promise(res=>{
            const a=CelesteWarp.app(), pl=a.player;
            const c=a.level.entities.find(e=>e.type==='cloud'&&e.fragile);
            c.motion='wait'; c.timer=0; c.solidOn=true; c.off=0;
            pl.x=c.x+8; pl.y=c.y-13; pl.Speed.x=0; pl.Speed.y=50; pl.State=0;
            const s=[]; let n=0;
            const tick=()=>{ s.push([Math.round(pl.Speed.y), c.motion, c.solidOn]);
                pl.y = c.y-13; pl.Speed.y = Math.min(pl.Speed.y, 50);
                if(++n<8) requestAnimationFrame(tick); else { pl.y = c.y - 70; pl.Speed.y = 0; res(s); } };
            requestAnimationFrame(tick);
        })""")
        ok(any(x[1] == 'gone' and x[2] is False for x in r), f"粉云弹完就消失 {r[:3]}")
        await pg.wait_for_timeout(2800)
        ok(await pg.evaluate("""()=>{const c=CelesteWarp.app().level.entities.find(e=>e.type==='cloud'&&e.fragile);
            return c.motion==='wait' && c.solidOn===true;}"""), "粉云 2.5s 后回来")

        # ---- 碎裂块 ----
        r = await pg.evaluate("""()=>new Promise(res=>{
            const a=CelesteWarp.app(), pl=a.player;
            const c=a.level.entities.find(e=>e.type==='crumble');
            c.state='idle'; c.solidOn=true; c.timer=0;
            pl.x=c.x+8; pl.y=c.y-11; pl.Speed.x=0; pl.Speed.y=0;
            const s=[]; let n=0;
            const tick=()=>{ s.push(c.state); pl.y=c.y-11; pl.Speed.y=0;
                if(++n<6) requestAnimationFrame(tick); else res(s); };
            requestAnimationFrame(tick);
        })""")
        ok(r[-1] == 'shake', f"站上去开始抖 {r}")
        await pg.wait_for_timeout(700)
        st = await pg.evaluate("""()=>{const c=CelesteWarp.app().level.entities.find(e=>e.type==='crumble');
            return [c.state, c.solidOn];}""")
        ok(st == ['fallen', False], f"0.6s 后塌掉且不再实心 {st}")
        await pg.wait_for_timeout(2600)
        ok(await pg.evaluate("""()=>{const c=CelesteWarp.app().level.entities.find(e=>e.type==='crumble');
            return c.state==='idle' && c.solidOn===true;}"""), "2s 后复位")

        # ---- Rebound ----
        rb = await pg.evaluate("""()=>{const pl=CelesteWarp.app().player;
            pl.Speed.x=240; pl.Speed.y=0; pl.rebound(-1);
            return [Math.round(pl.Speed.x), Math.round(pl.Speed.y), pl.State];}""")
        ok(rb[0] == -120 and rb[1] == -120 and rb[2] == 0, f"Rebound 给到 (-120,-120) 回 normal {rb}")

        ok(not errs, f"无页面错误 {errs[:3]}")
        await b.close()

asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
