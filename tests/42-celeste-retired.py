"""42-celeste-retired.py —— 老引擎（Celeste 1A 紫版覆盖层）确实下线了

2027-01-01 起这一层退出站点：入口全撤、脚本不再打包、不进预缓存、成就收起。
留下这份用例是为了防止哪天有人「顺手」把 loader 或卡片加回去，而入口文案/体积/缓存
已经按「没有它」算过账。

检查项：
  1) 首页没有 #celeste-layer 容器，window.CelesteWarp 不存在
  2) 首页作品卡 MADELINE 点了会跳到 html/celeste/madeline.html，并且页面能进 ready
  3) load.html?celeste 这条老深链仍然能用，只是转交给 MADELINE（书签别变死路）
  4) GameHub 里已经看不到 CELESTE 卡（data-celeste-open），MADELINE 卡还在
  5) sw.js 的预缓存清单不再包含老引擎的文件
  6) 首屏没有 JS 报错
"""
import os, sys, asyncio, re
PORT = os.environ.get("PORT", "8770")
from playwright.async_api import async_playwright

BASE = f"http://127.0.0.1:{PORT}"
out, fail = [], False


def check(name, ok, got=None):
    global fail
    line = ("OK   " if ok else "FAIL ") + name + ("" if got is None else f"  [{got}]")
    print(line)
    out.append(line)
    if not ok:
        fail = True


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append("E:" + str(e)))

        await pg.goto(BASE + "/load.html?lang=zh", wait_until="load")
        await pg.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=30000)
        await pg.wait_for_timeout(600)

        check("首页没有 #celeste-layer", await pg.evaluate("()=>!document.getElementById('celeste-layer')"))
        check("window.CelesteWarp 不存在", await pg.evaluate("()=>typeof window.CelesteWarp === 'undefined'"))
        # loader 不应该再被打包进 loaders bundle
        src = await pg.evaluate("()=>Array.from(document.querySelectorAll('script[src]')).map(s=>s.getAttribute('src')).join(' ')")
        check("页面没有单独加载 js/loaders/celeste.js", "loaders/celeste.js" not in src, src[:120])

        # 作品卡：act 已经是 madeline
        # 首页作品区默认是 GitHub 仓库卡（LZX_LOCAL_PROJECTS 才用本地列表），
        # 这里只保证没人把 celeste 的本地卡再塞回来
        check("本地作品列表里没有 act=celeste", not await pg.evaluate(
            "()=>Array.from(document.querySelectorAll('[data-category]')).some(e=>e.getAttribute('data-act')==='celeste')"))

        # 老深链 ?celeste 转交给 MADELINE
        pg2 = await b.new_page(viewport={"width": 1200, "height": 800})
        pg2.on("pageerror", lambda e: errs.append("E:" + str(e)))
        await pg2.goto(BASE + "/load.html?celeste&lang=zh", wait_until="load")
        try:
            await pg2.wait_for_url(re.compile(r"madeline\.html"), timeout=25000)
            moved = True
        except Exception:
            moved = False
        check("?celeste 深链转到 madeline.html", moved, pg2.url)
        if moved:
            try:
                await pg2.wait_for_function("()=>document.body.classList.contains('ready')", timeout=20000)
                ready = True
            except Exception:
                ready = False
            check("转过去以后页面进 ready", ready)

        # GameHub：CELESTE 卡没了，MADELINE 在
        pg3 = await b.new_page(viewport={"width": 1440, "height": 900})
        pg3.on("pageerror", lambda e: errs.append("E:" + str(e)))
        await pg3.goto(BASE + "/load.html?lang=zh", wait_until="load")
        await pg3.wait_for_function("()=>!document.getElementById('lzx-boot')", timeout=30000)
        await pg3.wait_for_timeout(800)
        await pg3.evaluate("()=>document.querySelector('[data-gamehub-open]').click()")
        await pg3.wait_for_timeout(2400)
        check("GameHub 里没有 data-celeste-open 卡", await pg3.evaluate(
            "()=>!document.querySelector('#gamehub-app [data-celeste-open]')"))
        check("GameHub 里 MADELINE 卡还在", await pg3.evaluate(
            "()=>!!document.querySelector('#gamehub-app [data-toy=\"madeline\"]')"))
        await pg3.evaluate("window.GH.openToy('madeline')")
        await pg3.wait_for_timeout(3400)
        stage = await pg3.evaluate("()=>{const s=document.getElementById('gh-toy-stage');const f=s&&s.querySelector('iframe');return {ready:!!s&&s.classList.contains('is-ready'), src:f?f.getAttribute('src'):''};}")
        check("点 MADELINE 能打开", stage["ready"] and "madeline.html" in stage["src"], stage)

        # 预缓存清单
        sw = await pg3.evaluate("()=>fetch('sw.js').then(r=>r.text())")
        check("预缓存不含 html/celeste/celeste.html", "./html/celeste/celeste.html" not in sw)
        check("预缓存不含 css/celeste.css", '"./css/celeste.css"' not in sw)
        check("预缓存不含 img/celeste/", "./img/celeste/" not in sw)

        real = [e for e in errs if "favicon" not in e.lower()]
        check("没有 JS 报错", not real, real[:2])
        await b.close()


asyncio.run(main())
print("\n42-celeste-retired:", "PASS" if not fail else "FAIL")
sys.exit(1 if fail else 0)
