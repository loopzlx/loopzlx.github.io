"""蔚蓝：完整 1A 地图（38 个原版房间拼成一张）。
   验证：
   1) 关卡数据是 525×424 格（4200×3392px），931 块地形，21 颗草莓，189 处尖刺；
   2) 出生点在地图左上（原版 lvl_1），终点门在右下 lvl_end 房间；
   3) HUD 草莓总数跟着关卡走（显示 /21，不再是写死的 /3）；
   4) 大图上跑得动：rAF 连续 60 帧平均 ≥ 40fps；零 pageerror。"""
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
            const L=a.level.data;
            return {w:L.w,h:L.h,rects:L.rects.length,berries:L.berries.length,spikes:L.spikes.length,
                    oneway:L.oneway.length,ents:a.level.entities.length,cps:a.level.checkpoints.length,
                    spawn:a.level.map.spawn,goal:L.goal,name:L.name};}""")
        await pg.wait_for_timeout(600)
        ok(d["w"] == 525 and d["h"] == 424, f"世界 525×424 格 {d['w']}×{d['h']}")
        ok(d["rects"] >= 900, f"地形块 {d['rects']}（原版整章合并后约 930）")
        ok(d["spikes"] >= 180 and d["oneway"] >= 70, f"尖刺 {d['spikes']} / 单向板 {d['oneway']}")
        ok(d["berries"] == 21, f"草莓 {d['berries']} 颗（原版 1A 是 21 颗）")
        ok(d["cps"] >= 2, f"检查点/篝火 {d['cps']} 处")
        ok(d["ents"] >= 30, f"物件 {d['ents']} 个（拉链平台 + 碎裂块）")
        ok(d["spawn"]["x"] < 40 and d["spawn"]["y"] < 60, f"出生点在左上角 {d['spawn']}")
        ok(d["goal"][0] * 8 > 3900 and d["goal"][1] * 8 > 3200, f"终点门在右下 {d['goal']}（瓦片）")
        ok("38" in d["name"], f"关卡名 {d['name']}")

        hud = await pg.evaluate("()=>document.getElementById('cl-berries').textContent")
        ok(hud.strip().endswith("/21"), f"HUD 草莓总数跟着关卡走：{hud!r}")

        fps = await pg.evaluate("""async()=>{let n=0,t0=performance.now();
            await new Promise(r=>{function f(){n++;if(performance.now()-t0<1500)requestAnimationFrame(f);else r()}requestAnimationFrame(f)});
            return Math.round(n/((performance.now()-t0)/1000));}""")
        ok(fps >= 40, f"大图帧率 {fps}fps")
        ok(not errs, f"无页面错误 {errs[:3]}")
        await pg.screenshot(path=os.path.join(os.environ.get("OUT_DIR", "/tmp"), "celeste-1a-full.png"))
        await b.close()

asyncio.run(main())
print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
raise SystemExit(1 if bad else 0)
