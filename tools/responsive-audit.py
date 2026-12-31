#!/usr/bin/env python3
"""responsive-audit.py —— 多分辨率横向溢出体检。

遍历站点里所有页面（含 GameHub 各游戏视图），在若干视口下检查：
  1) documentElement.scrollWidth 是否超过视口（横向滚动条）；
  2) 哪些元素的盒子越出视口右/左边界（给出选择器，方便定位）。

用法：
    python3 tools/responsive-audit.py            # 主站页面
    python3 tools/responsive-audit.py --games    # 只测 GameHub 各游戏视图
本地需先起 8770 服务。
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "http://127.0.0.1:8770/"
CHROMIUM = os.environ.get("CHROMIUM", "/usr/local/bin/chromium")

VIEWPORTS = [(360, 740), (768, 1024), (1440, 900)]

SKIP_DIRS = {"_site", "node_modules", ".git", "tests", ".vercel", "audio", "css", "js", "data", "tools"}

PROBE = """() => {
  const vw = document.documentElement.clientWidth;
  const out = { scrollW: document.documentElement.scrollWidth, vw, bad: [] };
  if (out.scrollW <= vw + 1) return out;
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    if (r.right <= vw + 1 && r.left >= -1) continue;
    // 忽略被父级 overflow 裁掉的：父级 clip 时不算
    let p = el.parentElement, clipped = false;
    while (p && p !== document.body) {
      const pc = getComputedStyle(p);
      if (pc.overflowX !== 'visible' || pc.overflow !== 'visible') { clipped = true; break; }
      p = p.parentElement;
    }
    if (clipped) continue;
    const id = el.id ? '#' + el.id : '';
    const cls = (el.className && typeof el.className === 'string') ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    const sig = el.tagName.toLowerCase() + id + cls;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.bad.push({ sig, right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width) });
    if (out.bad.length >= 8) break;
  }
  return out;
}"""


def pages():
    found = []
    for dirpath, dirnames, files in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for f in files:
            if f.endswith(".html"):
                rel = os.path.relpath(os.path.join(dirpath, f), ROOT).replace(os.sep, "/")
                if rel.startswith("html/home/") or rel in ("load.html", "html/osu/osu.html", "html/gamehub/gamehub.html"):
                    continue  # 片段 / 生成源：单独打开没有主站 CSS，测出来是假问题，真实入口用 --games 那条路径测
                found.append(rel)
    return sorted(found)


GAME_VIEWS = [
    ("gamehub", "gh-hub"),
    ("gamehub/2048", "gh-g2048"),
    ("gamehub/mines", "gh-mines"),
    ("gamehub/snake", "gh-snake"),
    ("gamehub/brain", "gh-brain"),
    ("gamehub/reflex", "gh-reflex"),
]


async def check(page, url, label, vw, vh):
    try:
        await page.set_viewport_size({"width": vw, "height": vh})
        await page.goto(BASE + url, wait_until="load", timeout=45000)
        await page.wait_for_timeout(1400)
        r = await page.evaluate(PROBE)
        return label, vw, r
    except Exception as e:
        return label, vw, {"error": str(e)[:80]}


async def main():
    games = "--games" in sys.argv
    todo = GAME_VIEWS if games else [(p, None) for p in pages()]
    problem = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROMIUM)
        ctx = await b.new_context(device_scale_factor=1)
        page = await ctx.new_page()
        for url, view in todo:
            for (vw, vh) in VIEWPORTS:
                label, w, r = await check(page, url, url, vw, vh)
                if "error" in r:
                    print("%-34s %4d  ERROR %s" % (label, w, r["error"]))
                    problem += 1
                    continue
                over = r["scrollW"] - r["vw"]
                if over > 1:
                    problem += 1
                    print("%-34s %4d  横向溢出 +%dpx  scrollW=%d" % (label, w, over, r["scrollW"]))
                    for bad in r["bad"][:5]:
                        print("      %-46s right=%d left=%d w=%d" % (bad["sig"], bad["right"], bad["left"], bad["w"]))
            print("  ✓ %s 完" % url if games else "", end="" if games else "\n")
        await b.close()
    print("\n问题 %d 处（%d 页面 × %d 视口）" % (problem, len(todo), len(VIEWPORTS)))
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
