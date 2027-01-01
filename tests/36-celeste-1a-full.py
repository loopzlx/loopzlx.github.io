"""蔚蓝：完整 1A（逐房间版，38 间，按原版一次只加载一间）。
   验证：
   1) 关卡数据是多房间结构：38 间、草莓合计 21 颗、尖刺合计 189 处；
   2) 每间都能单独加载（38 间全建图，零异常）；
   3) 出生房间是 lvl_1、终点门只在 lvl_end，且门在右下；
   4) 从房间 1 底边掉出去会切到房间 2（不是摔死），HUD 记「房间 2/38」；
   5) 草莓总数跨房间不归零（换房后还是 /21）；
   6) 帧率 ≥ 40fps、零 pageerror。"""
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
        await pg.evaluate("()=>document.querySelector('[data-gamehub-open]').click()")
        await pg.wait_for_timeout(1500)
        await pg.evaluate("()=>document.querySelector('.gh-card-cel').click()")
        await pg.wait_for_function("()=>window.Celeste && CelesteWarp.app() && CelesteWarp.app().player", timeout=25000)
        await pg.wait_for_timeout(400)

        d = await pg.evaluate("""()=>{const a=CelesteWarp.app();
            const it=(Celeste.LEVELS||[]).filter(x=>x.id==='1a-orig')[0];
            a.loadLevel(it.data);
            const M=a.multi||{};
            const sum=(f)=>(M.rooms||[]).reduce((n,r)=>n+(r[f]||[]).length,0);
            const first=(M.rooms||[{}])[0], last=(M.rooms||[{}])[(M.rooms||[]).length-1];
            return {multi:!!M.rooms, rooms:(M.rooms||[]).length, berries:M.totalBerries,
                    spikes:sum('spikes'), oneway:sum('oneway'), rects:sum('rects'),
                    goalRoom:last.id, goal:last.goal, spawn:first.spawn, name:M.name};}""")
        ok(d["multi"] and d["rooms"] == 38, f"多房间结构 {d['rooms']} 间")
        ok(d["berries"] == 21, f"草莓合计 {d['berries']} 颗（原版 1A 是 21 颗）")
        ok(d["spikes"] >= 180, f"尖刺合计 {d['spikes']} 处")
        ok(d["oneway"] >= 70, f"单向板合计 {d['oneway']} 块")
        ok(d["rects"] >= 400, f"地形块合计 {d['rects']}")
        ok(d["spawn"][0] < 40 and d["spawn"][1] < 60, f"首房间出生点 {d['spawn']}")
        ok(d["goalRoom"] == "lvl_end" and d["goal"][0] > 10, f"终点门在 {d['goalRoom']} {d['goal']}")
        ok("38" in (d["name"] or ""), f"关卡名 {d['name']}")

        bad_rooms = await pg.evaluate("""()=>{const a=CelesteWarp.app(), out=[];
            for (let i=0;i<a.multi.rooms.length;i++){
                try { a.enterRoom(i,null,null,false); if (!a.level.map.pw) out.push([i,'empty']); }
                catch(e){ out.push([i,String(e)]); }
            }
            a.enterRoom(0,null,null,false); return out;}""")
        ok(not bad_rooms, f"38 间都能建图 {bad_rooms[:2]}")

        sw = await pg.evaluate("""async()=>{const a=CelesteWarp.app();
            a.enterRoom(0,null,null,false);
            const p=a.player; p.x=285; p.y=168; p.vx=0; p.vy=120; p.onGround=false;
            await new Promise(r=>setTimeout(r,900));
            return {room:a.roomIdx, dead:!!p.dead, d:a.multiDeaths+a.level.deaths};}""")
        ok(sw["room"] == 1 and not sw["dead"] and sw["d"] == 0,
           f"掉出房间 1 底边 → 房间 {sw['room']+1}（死亡 {sw['d']}）")

        hud = await pg.evaluate("()=>({b:document.getElementById('cl-berries').textContent, sub:document.querySelector('#celeste-app .cl-sub').textContent})")
        ok(hud["b"].strip().endswith("/21"), f"HUD 草莓总数跨房间不归零：{hud['b']!r}")
        ok("2/38" in hud["sub"], f"副标题带房间号：{hud['sub']!r}")

        fps = await pg.evaluate("""async()=>{let n=0,t0=performance.now();
            await new Promise(r=>{function f(){n++;if(performance.now()-t0<1500)requestAnimationFrame(f);else r()}requestAnimationFrame(f)});
            return Math.round(n/((performance.now()-t0)/1000));}""")
        ok(fps >= 40, f"帧率 {fps}fps")
        ok(not errs, f"无页面错误 {errs[:3]}")
        await pg.screenshot(path=os.path.join(os.environ.get("OUT_DIR", "/tmp"), "celeste-1a-full.png"))
        await b.close()

asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
