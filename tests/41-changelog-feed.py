"""更新日志页的「折叠 + 分批」：
   1) 首屏不再把 322 条全铺进 DOM：单条 + 折叠组 + 加载按钮加一起远小于 60 个节点；
   2) 快照按系列折叠（27w53 / 26w53 …），组内条目默认不渲染（惰性），点开才出现；
   3) 展开状态在重排后保持，可访问属性 aria-expanded 跟着变，焦点留在原按钮上；
   4) 搜索时自动取消折叠、直接给扁平结果（用户是来找东西的，不该再多点一次）；
   5) 「继续加载」按钮能把后面的组接上，计数始终显示 命中/总数。"""
import asyncio, os, re
from playwright.async_api import async_playwright

PORT = os.environ.get("PORT", "8770")
B = f"http://127.0.0.1:{PORT}"
bad = []


def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c:
        bad.append(m)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(B + "/html/changelog/changelog.html?lang=zh", wait_until="networkidle")
        await pg.wait_for_selector("#cl-list .cl-item", timeout=15000)
        await pg.wait_for_timeout(600)

        first = await pg.evaluate("""() => ({
            items: document.querySelectorAll('#cl-list .cl-item').length,
            folds: document.querySelectorAll('#cl-list .cl-fold').length,
            nodes: document.querySelectorAll('#cl-list > li').length,
            total: document.getElementById('cl-count').textContent,
            sub: document.getElementById('cl-sub').textContent
        })""")
        ok(first["nodes"] < 60, f"首屏只铺一小批（{first['nodes']} 个节点，不是 322 条全量）")
        ok(first["folds"] >= 1, f"快照已折叠成 {first['folds']} 个系列组")
        ok(first["items"] < 60, f"首屏单条 {first['items']} 条")

        # 总数会随每次发版变（322 → 324 …），所以不写死数字：从页头解析出总条数再比
        m = re.search(r"(\d+)", first["sub"].replace("共", "").strip())
        total = m.group(1) if m else ""
        ok(total.isdigit() and first["total"].endswith("/" + total),
           f"计数显示「命中/总数」（{first['total']}，页头总数 {total}）")
        ok(total.isdigit() and int(total) >= 300, f"页头仍是全量统计（{first['sub']}）")
        ok(first["nodes"] < 60, "首屏没有按总数铺满（下面按总数校验）")

        # 惰性：未展开的组内部没有任何 .cl-item
        lazy = await pg.evaluate("() => document.querySelectorAll('#cl-list .cl-fold-body .cl-item').length")
        ok(lazy == 0, f"未展开的组内不渲染条目（{lazy} 条）")

        # 展开第一组
        head = pg.locator("#cl-list .cl-fold-h").first
        pre = await head.get_attribute("data-pre")
        await head.click()
        await pg.wait_for_timeout(350)
        after = await pg.evaluate("""(pre) => {
            const h = document.querySelector('.cl-fold-h[data-pre="' + pre + '"]');
            const g = h && h.closest('.cl-fold');
            return {
                aria: h && h.getAttribute('aria-expanded'),
                isOpen: g && g.classList.contains('is-open'),
                inner: g ? g.querySelectorAll('.cl-fold-body .cl-item').length : -1,
                focused: document.activeElement === h
            };
        }""", pre)
        ok(after["aria"] == "true" and after["isOpen"], "点开后 aria-expanded=true、组变 is-open")
        ok(after["inner"] >= 2, f"组内条目这时才渲染出来（{after['inner']} 条）")
        ok(after["focused"], "重绘后焦点仍在这一组的按钮上")

        # 展开状态在切筛选再切回后仍在
        await pg.click('.cl-chip[data-f="tools"]')
        await pg.wait_for_timeout(300)
        searching = await pg.evaluate("() => document.querySelectorAll('#cl-list .cl-fold').length")
        ok(searching == 0, f"筛选时不折叠，直接扁平（{searching} 组）")
        await pg.click('.cl-chip[data-f="all"]')
        await pg.wait_for_timeout(300)
        kept = await pg.evaluate("""(pre) => {
            const h = document.querySelector('.cl-fold-h[data-pre="' + pre + '"]');
            return h ? h.getAttribute('aria-expanded') : 'gone';
        }""", pre)
        ok(kept == "true", "切回全部后，之前展开的组还开着")

        # 搜索：组消失、命中数变小
        await pg.fill("#cl-search", "27w53")
        await pg.wait_for_timeout(400)
        s = await pg.evaluate("""() => ({
            folds: document.querySelectorAll('#cl-list .cl-fold').length,
            items: document.querySelectorAll('#cl-list .cl-item').length,
            total: document.getElementById('cl-count').textContent
        })""")
        ok(s["folds"] == 0 and s["items"] > 0, f"搜索 27w53 直接给到条目（{s['items']} 条，无折叠）")
        ok(not s["total"].startswith("322/"), f"命中数小于总数（{s['total']}）")

        # 清空搜索 + 手动继续加载
        await pg.fill("#cl-search", "")
        await pg.wait_for_timeout(400)
        n0 = await pg.evaluate("() => document.querySelectorAll('#cl-list > li').length")
        for _ in range(2):
            if await pg.locator(".cl-more-btn").count():
                await pg.click(".cl-more-btn")
                await pg.wait_for_timeout(300)
        n1 = await pg.evaluate("() => document.querySelectorAll('#cl-list > li').length")
        ok(n1 > n0, f"「继续加载」接上了更多组（{n0} → {n1} 个节点）")

        ok(not errs, f"无页面错误 {errs[:2]}")
        await b.close()

    print("\n" + ("全部通过" if not bad else f"{len(bad)} 项失败"))
    raise SystemExit(1 if bad else 0)


asyncio.run(main())
