#!/usr/bin/env python3
"""生成 css/critical.css —— 首屏（首页）真正用得到的 CSS 子集，供 index.html 内联。

为什么要它：首屏内容可见要等 css/app.css（gzip 71KB，国内 GH Pages 实测下载 1.7s）。
把首页实际匹配到的规则内联进 index.html 的 <style>，app.css 改成异步加载补齐，
首屏就不用等这趟往返。

判定不靠猜选择器字符串，而是真在浏览器里跑：加载首页 → 遍历 app.css / tailwind.local.css
每条规则 → querySelectorAll 看有没有元素匹配。桌面/手机 × 暗色/亮色四种组合各采一次取并集，
免得把只在另一套主题或另一档断点才生效的规则丢掉。

需要 Chromium，所以本地手动跑（npm run build:critical），产物提交进仓库；
CI / Vercel 构建不跑它，只做内联。改完样式记得重跑。
用法：python3 tools/build-critical.py
"""
import gzip
import hashlib
import http.server
import os
import socketserver
import subprocess
import sys
import threading
import time

PORT = 8773
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 采集组合 = (名字, 宽, 高, 主题, 交互态)。
# 主题逐个采：丢掉的规则在切主题时会闪，而主题切换是首屏之后立刻可能发生的事。
# 交互态（歌单面板 / 命令面板 / 成就墙 / 手机抽屉）也要采：这些组件打开时会往 body/html
# 挂状态类，只采静态首页的话它们的规则会被整片丢掉，用户一打开就露馅。
THEMES = ["theme-cyber", "theme-sweet-pink", "theme-sunset", "theme-ocean", "theme-paper", "theme-brutal", "theme-sneaker"]
COMBOS = [(t.replace("theme-", "d-"), 1440, 900, t, None) for t in THEMES] + [
    ("m-cyber", 390, 844, "theme-cyber", None),
    ("m-paper", 390, 844, "theme-paper", None),
    # 交互态：主题只取常用的两个（面板自身的规则与主题无关，主题变量已在 :root 里）
    ("d-cyber", 1440, 900, "theme-cyber", "playlist"),
    ("d-cyber", 1440, 900, "theme-cyber", "cmdk"),
    ("d-cyber", 1440, 900, "theme-cyber", "ach"),
    ("d-paper", 1440, 900, "theme-paper", "playlist"),
    ("d-paper", 1440, 900, "theme-paper", "cmdk"),
    ("m-cyber", 390, 844, "theme-cyber", "menu"),
    ("m-cyber", 390, 844, "theme-cyber", "playlist"),
]


def apply_state(page, state):
    """把交互面板打开，让它们的状态类真实出现在 DOM 上。"""
    if not state:
        pass
    elif state == "playlist":
        page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(400)
        page.evaluate("() => { const b = document.getElementById('playlist-btn');"
                      " if (b) b.click(); }")
    elif state == "cmdk":
        page.keyboard.press("Control+k")
    elif state == "ach":
        page.evaluate("() => { const b = document.querySelector('[data-ach-open]'); if (b) b.click(); }")
    elif state == "menu":
        page.evaluate("() => { const b = document.querySelector('[data-nav-open], #nav-toggle, .lzx-nav-btn'); if (b) b.click(); }")
    page.wait_for_timeout(1000)
    if state:
        ok = page.evaluate("() => ({pl: !!document.querySelector('#playlist-panel.show'),"
                           " cmdk: !!document.querySelector('.lzx-cmdk.open, #lzx-cmdk.open, [class*=cmdk][class*=open]'),"
                           " ach: !!document.querySelector('.lzx-achwall, [class*=achwall][class*=open]'),"
                           " nav: !!document.querySelector('[class*=nav][class*=open], dialog[open]')})")
        print("    · %s 打开状态 %r" % (state, ok))

SCAN = r"""
(arg) => {
  const mode = arg.mode, keepKeys = new Set(arg.keepKeys || []);
  const SHEET_RE = /css\/(app|tailwind\.local)\.css/;
  const splitSel = (s) => {
    const out = []; let depth = 0, cur = '';
    for (const ch of s) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out;
  };
  const strip = (s) => s
    .replace(/::[a-zA-Z-]+(\([^)]*\))?/g, '')
    .replace(/:(hover|focus|focus-visible|focus-within|active|visited|link|target|target-within|autofill)\b/g, '')
    .trim();
  const matchOne = (sel) => {
    const s = strip(sel);
    if (!s) return false;
    try { return !!document.querySelector(s); } catch (e) { return true; }
  };
  const items = [];
  for (const sh of [...document.styleSheets]) {
    if (!sh.href || !SHEET_RE.test(sh.href)) continue;
    const file = sh.href.split('/').pop().split('?')[0];
    const walk = (list, ctx) => {
      for (const r of list) {
        const cn = r.constructor.name;
        if (cn === 'CSSStyleRule') {
          items.push({ file, ctx, kind: 'style', sel: r.selectorText, body: r.style.cssText,
                       keep: splitSel(r.selectorText).some(matchOne) });
        } else if (cn === 'CSSMediaRule' || cn === 'CSSSupportsRule' || cn === 'CSSLayerBlockRule' || cn === 'CSSContainerRule') {
          const head = cn === 'CSSMediaRule' ? '@media ' + r.conditionText
            : cn === 'CSSSupportsRule' ? '@supports ' + r.conditionText
            : cn === 'CSSContainerRule' ? '@container ' + r.conditionText
            : null;
          const before = items.length;
          walk(r.cssRules || [], head ? (ctx ? ctx + ' and ' + head.slice(head.indexOf(' ') + 1) : head) : ctx);
          if (items.length === before && cn === 'CSSLayerBlockRule') {
            items.push({ file, ctx, kind: 'raw', text: r.cssText.replace(/\s*\{[\s\S]*$/, ';'), keep: true });
          }
        } else {
          items.push({ file, ctx, kind: 'raw', text: r.cssText, keep: true });
        }
      }
    };
    walk(sh.cssRules || [], '');
  }
  const keyOf = (it) => it.file + '||' + it.ctx + '||' + (it.kind === 'style' ? it.sel : it.text.slice(0, 60));
  if (mode === 'scan') return { keys: items.filter((it) => it.keep).map(keyOf), total: items.length };
  const out = [];
  let cur = null, buf = [];
  const flush = () => {
    if (!buf.length) return;
    const css = buf.map((it) => it.kind === 'style' ? it.sel + '{' + it.body + '}' : it.text).join('\n');
    if (css.trim()) out.push(cur ? cur + '{\n' + css + '\n}' : css);
    buf = [];
  };
  for (const it of items) {
    if (it.kind === 'style' && !keepKeys.has(keyOf(it))) continue;
    if (it.ctx !== cur) { flush(); cur = it.ctx; }
    buf.push(it);
  }
  flush();
  const kept = items.filter((i) => i.kind !== 'style' || keepKeys.has(keyOf(i))).length;
  return { css: out.join('\n'), stats: { total: items.length, kept } };
}
"""


def start_server():
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=ROOT, **kw)

        def log_message(self, *a):
            pass

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), H)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def sha10(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()[:10]


def main():
    from playwright.sync_api import sync_playwright

    httpd = start_server()
    time.sleep(0.4)
    exe = os.environ.get("CHROMIUM", "/usr/local/bin/chromium")
    keys = set()
    total = 0
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=exe)
        for name, w, h, theme, state in COMBOS:
            ctx = b.new_context(viewport={"width": w, "height": h}, service_workers="block")
            ctx.add_init_script(
                "try{localStorage.setItem('theme','%s');}catch(e){}" % theme
            )
            page = ctx.new_page()
            page.goto("http://127.0.0.1:%d/index.html" % PORT, wait_until="load", timeout=60000)
            try:
                page.wait_for_function("() => { const a = document.getElementById('app'); return a && a.children.length > 0; }", timeout=30000)
            except Exception:
                pass
            page.wait_for_timeout(1400)
            # 滚一下再采：让只在滚动态出现的状态类（header 的 is-scrolled 之类）也进 DOM
            page.evaluate("() => window.scrollTo(0, 500)")
            page.wait_for_timeout(700)
            apply_state(page, state)
            res = page.evaluate(SCAN, {"mode": "scan"})
            keys.update(res["keys"])
            total = res["total"]
            print("  %-9s %-9s 命中 %4d / %d 条" % (name, state or "static", len(res["keys"]), res["total"]))
            ctx.close()

        # 输出时也要有真实 DOM 在，匹配逻辑不用，但保持与采集一致
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, service_workers="block")
        page = ctx.new_page()
        page.goto("http://127.0.0.1:%d/index.html" % PORT, wait_until="load", timeout=60000)
        try:
            page.wait_for_function("() => { const a = document.getElementById('app'); return a && a.children.length > 0; }", timeout=30000)
        except Exception:
            pass
        page.wait_for_timeout(1200)
        out = page.evaluate(SCAN, {"mode": "emit", "keepKeys": sorted(keys)})
        ctx.close()
        b.close()
    httpd.shutdown()

    header = (
        "/* 生成物，别手改：npm run build:critical（python3 tools/build-critical.py）\n"
        "   来源 css/app.css(v=%s) + css/tailwind.local.css(v=%s) */\n"
        % (sha10(os.path.join(ROOT, "css/app.css")), sha10(os.path.join(ROOT, "css/tailwind.local.css")))
    )
    path = os.path.join(ROOT, "css/critical.css")
    # critical 只是「首页采集时用到的规则」子集：动态切换后才出现的图标（repeat / shuffle / backward-step 等）
    # 在这里只剩 icons 基础规则的 background: transparent，图标会整片空白（模式按钮就是这么"没图标"的）。
    # 末尾补一条高特异性兜底，保证内联状态下所有图标都有颜色，不依赖单条图标规则是否被采集。
    safe_tail = (
        "\n/* 图标兜底：见 tools/build-critical.py 注释 */\n"
        "i.fas, i.fa, i.fab, i.fa-solid, i.fa-brands { background-color: currentColor; }\n"
    )
    with open(path, "w") as f:
        f.write(header + out["css"] + safe_tail)
    raw = os.path.getsize(path)
    gz = len(gzip.compress(open(path, "rb").read(), 9))
    print("→ css/critical.css %.1fKB raw · %.1fKB gz · 保留 %d/%d 条 · v=%s"
          % (raw / 1024, gz / 1024, out["stats"]["kept"], out["stats"]["total"], sha10(path)))
    if gz / 1024 > 40:
        print("⚠ critical 偏大（>40KB gz），内联收益有限，考虑放弃或收紧")


if __name__ == "__main__":
    sys.exit(main())
