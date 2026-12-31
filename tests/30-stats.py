#!/usr/bin/env python3
"""访问量自检：页脚右下角只显示公共计数器的真实值，不再有基准值 / 时间补涨 / 本地模拟。

覆盖：读不到就显示「—」（不造数）；读到就原样显示（不加速度）；同一浏览器同一天只对
visitors 计一次数；断网时保留上一次读到的真实值；本地塞进去的假数字会被真实值覆盖；
不请求第三方统计脚本、不写 cookie；对齐与手机不溢出。"""
import os, asyncio
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770")
BASE = f"http://localhost:{PORT}"
ok = True


def check(name, cond, detail=""):
    global ok
    print(("  ok   " if cond else "  FAIL ") + name + ("  " + str(detail) if detail else ""))
    if not cond:
        ok = False


# 假计数器的当前返回值，测试中按需改（hit 与 get 一致，模拟「线上真实累计值」）
CURRENT = {"pageviews": 501, "visitors": 41}


async def fake_counter(route):
    """假的公共计数器：默认返回 501 / 41，大数用例前会改成别的值。"""
    url = route.request.url
    key = url.rsplit("/", 1)[-1]
    val = CURRENT.get(key, 0)
    await route.fulfill(status=200, content_type="application/json", body='{"value":%d}' % val)


async def read(pg):
    await pg.goto(BASE + "/load.html")
    await pg.wait_for_function("() => document.documentElement.hasAttribute('data-lzx-stats')", timeout=25000)
    await pg.wait_for_timeout(1200)          # 等计数器回来
    return await pg.evaluate("""() => ({
        pvText: document.getElementById('stat-pv').textContent.trim(),
        uvText: document.getElementById('stat-uv').textContent.trim(),
        right: Math.round(document.getElementById('footer-stats').getBoundingClientRect().right),
        cardRight: Math.round((document.querySelector('.footer-social-wrap') || document.body).getBoundingClientRect().right),
        vw: window.innerWidth,
        cookie: document.cookie
    })""")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])

        # 1) 计数器不可达：显示「—」，绝不造数
        ctx = await b.new_context(viewport={"width": 1280, "height": 900})
        for pat in ("**busuanzi**", "**abacus.jasoncameron.dev/**"):
            await ctx.route(pat, lambda r: r.abort())
        pg = await ctx.new_page()
        a = await read(pg)
        check("计数器不可达：浏览显示 —", a["pvText"] == "—", a["pvText"])
        check("计数器不可达：访客显示 —", a["uvText"] == "—", a["uvText"])
        check("右下角对齐（与页脚卡片右边缘齐平）", abs(a["right"] - a["cardRight"]) <= 2, f'{a["right"]} vs {a["cardRight"]}')

        # 2) 计数器可达：原样显示真实值（不再 +7678 基准）
        reqs = []
        ctx2 = await b.new_context(viewport={"width": 1280, "height": 900})
        await ctx2.route("**abacus.jasoncameron.dev/**", fake_counter)
        pg2 = await ctx2.new_page()
        pg2.on("request", lambda r: reqs.append(r.url) if "abacus" in r.url else None)
        bb = await read(pg2)
        check("真实值原样显示：浏览 501", bb["pvText"] == "501", bb["pvText"])
        check("真实值原样显示：访客 41", bb["uvText"] == "41", bb["uvText"])
        check("不写 cookie", bb["cookie"] == "", bb["cookie"])

        # 3) 同一天再开：浏览照样计数，访客只读取不再计数
        reqs.clear()
        cc = await read(pg2)
        hits_uv = [u for u in reqs if "/hit/" in u and u.endswith("visitors")]
        gets_uv = [u for u in reqs if "/get/" in u and u.endswith("visitors")]
        hits_pv = [u for u in reqs if "/hit/" in u and u.endswith("pageviews")]
        check("第二次打开：访客不再 hit（当日已计）", len(hits_uv) == 0, hits_uv)
        check("第二次打开：访客改用 get 读当前值", len(gets_uv) >= 1, gets_uv)
        check("第二次打开：浏览仍 hit 一次", len(hits_pv) == 1, len(hits_pv))
        check("第二次打开：数字仍来自计数器", cc["pvText"] == "501", cc["pvText"])

        # 4) 本地塞假数字：真实值必须覆盖它（证明不再叠加 / 不再补涨）
        await pg2.evaluate("""() => localStorage.setItem('lzx.stats.last', JSON.stringify({pv: 9000, uv: 100}))""")
        dd = await read(pg2)
        check("假数字被真实值覆盖：浏览 501", dd["pvText"] == "501", dd["pvText"])
        check("假数字被真实值覆盖：访客 41", dd["uvText"] == "41", dd["uvText"])

        # 5) 断网但有历史真实值：保留最后一次读到的真实数字，而不是清零或造数
        await ctx2.unroute("**abacus.jasoncameron.dev/**")
        await ctx2.route("**abacus.jasoncameron.dev/**", lambda r: r.abort())
        ee = await read(pg2)
        check("断网：保留上次真实值 501", ee["pvText"] == "501", ee["pvText"])
        check("断网：保留上次真实值 41", ee["uvText"] == "41", ee["uvText"])

        # 6) 数字大了缩写成 K / M，精确值留在 title 里
        ctx5 = await b.new_context(viewport={"width": 1280, "height": 900})
        await ctx5.route("**abacus.jasoncameron.dev/**", fake_counter)
        pg5 = await ctx5.new_page()
        CURRENT.update({"pageviews": 1234567, "visitors": 98765})
        hh = await read(pg5)
        check("大数缩写：浏览 1234567 → 1.2M", hh["pvText"] == "1.2M", hh["pvText"])
        check("大数缩写：访客 98765 → 99K", hh["uvText"] == "99K", hh["uvText"])
        tips = await pg5.evaluate("""() => [document.getElementById('stat-pv').title,
                                             document.getElementById('stat-uv').title,
                                             document.documentElement.getAttribute('data-lzx-stats')]""")
        check("title / data 属性保留精确值 " + str(tips), tips == ["1234567", "98765", "1234567/98765"])
        CURRENT.update({"pageviews": 1000, "visitors": 999})
        ii = await read(pg5)
        check("边界：1000 → 1K", ii["pvText"] == "1K", ii["pvText"])
        check("边界：999 → 999", ii["uvText"] == "999", ii["uvText"])
        CURRENT.update({"pageviews": 501, "visitors": 41})

        # 7) 接口还在路上时显示「···」，明确失败才落到「—」
        async def slow_counter(route):
            await asyncio.sleep(2)
            await fake_counter(route)
        ctxp = await b.new_context(viewport={"width": 1280, "height": 900})
        await ctxp.route("**abacus.jasoncameron.dev/**", slow_counter)
        pgp = await ctxp.new_page()
        await pgp.goto(BASE + "/load.html"); await pgp.wait_for_timeout(1800)
        mid = await pgp.evaluate("() => document.getElementById('stat-pv').textContent.trim()")
        check("等待接口时显示 ··· 而不是 —", mid == "···", mid)
        await pgp.wait_for_timeout(2600)
        late = await pgp.evaluate("() => document.getElementById('stat-pv').textContent.trim()")
        check("接口回来后替换成数字", late == "501", late)

        # 7b) 3 秒硬超时：再慢也不让页脚一直挂着「···」
        async def dead_slow(route):
            await asyncio.sleep(12)
            try: await route.abort()
            except Exception: pass
        ctxs = await b.new_context(viewport={"width": 1280, "height": 900})
        await ctxs.route("**abacus.jasoncameron.dev/**", dead_slow)
        pgs = await ctxs.new_page()
        # 慢机器上 stats.js 可能要到 2s 后才跑起来，轮询等「···」出现（秒表读的是 page 里真实时刻），
        # 只要在 3 秒超时窗口内出现过等待态就算过；不要用固定 wait 卡死时序
        await pgs.goto(BASE + "/load.html")
        s_mid = "—"
        for _ in range(28):
            await pgs.wait_for_timeout(110)
            s_mid = await pgs.evaluate("() => document.getElementById('stat-pv').textContent.trim()")
            if s_mid == "···":
                break
        await pgs.wait_for_timeout(3400)
        s_late = await pgs.evaluate("() => document.getElementById('stat-pv').textContent.trim()")
        stale = await pgs.evaluate("() => document.documentElement.getAttribute('data-lzx-stats-stale')")
        check("超时前仍是 ···", s_mid == "···", s_mid)
        check("3 秒放弃，不无限等", s_late in ("—", "501"), s_late)
        check("回退状态可读（stale 标记）", stale in ("0", "1"), stale)

        # 8) 手机宽度不溢出
        ctx3 = await b.new_context(viewport={"width": 390, "height": 844})
        await ctx3.route("**abacus.jasoncameron.dev/**", fake_counter)
        pg3 = await ctx3.new_page()
        ff = await read(pg3)
        check("手机宽度不溢出", ff["right"] <= ff["vw"], f'{ff["right"]}/{ff["vw"]}')

        # 9) 不请求第三方统计脚本（不蒜子等）
        ctx4 = await b.new_context()
        await ctx4.route("**abacus.jasoncameron.dev/**", fake_counter)
        allreq = []
        pg4 = await ctx4.new_page()
        pg4.on("request", lambda r: allreq.append(r.url))
        await pg4.goto(BASE + "/load.html")
        await pg4.wait_for_timeout(2500)
        check("不请求不蒜子等第三方统计脚本", not any("busuanzi" in u for u in allreq),
              [u for u in allreq if "busuanzi" in u][:2])

        for c in (ctx, ctx2, ctx3, ctx5, ctxp, ctxs, ctx4):
            await c.close()
        await b.close()

    print("PASS" if ok else "FAIL")
    raise SystemExit(0 if ok else 1)


asyncio.run(main())
