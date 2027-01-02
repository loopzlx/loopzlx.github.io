"""命令面板接播放器：/play 起播、/mode 设模式、/next 切曲、/sleep 定定时；以及 R / S 键与轻提示"""
import asyncio, os, struct
from playwright.async_api import async_playwright
PORT = os.environ.get("PORT", "8770")
ok = True
def check(n, c, info=None):
    global ok; print(("PASS " if c else "FAIL ") + n + ("" if info is None else "  " + str(info))); ok = ok and bool(c)
def wav(sec=12, sr=8000):
    n = sec * sr
    return b"RIFF" + struct.pack("<I", 36 + n) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, sr, sr, 1, 8) + b"data" + struct.pack("<I", n) + bytes([128]) * n

async def main():
    body = wav()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 860}); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        async def serve(route):
            rng = route.request.headers.get("range"); h = {"content-type": "audio/wav", "accept-ranges": "bytes", "access-control-allow-origin": "*"}
            if rng:
                st, en = rng.replace("bytes=", "").split("-"); st = int(st or 0); en = int(en) if en else len(body) - 1
                h["content-range"] = f"bytes {st}-{en}/{len(body)}"
                await route.fulfill(status=206, body=body[st:en + 1], headers=h)
            else:
                await route.fulfill(status=200, body=body, headers=h)
        for pat in ("**/lz.qaiu.top/**", "**/webgetstore.com/**", "**/loopzlx-music/**", "**/loopzlx.eu.cc/music/**", "**/gh-proxy.com/**", "**/assets/audio/**"):
            await pg.route(pat, serve)
        await pg.goto(f"http://localhost:{PORT}/load.html"); await pg.wait_for_timeout(3500)

        async def run_cmd(text):
            await pg.evaluate("document.getElementById('lzx-cmdk')||0")
            await pg.keyboard.press("Control+k"); await pg.wait_for_timeout(400)
            inp = await pg.query_selector("#cmdk-input, .lzx-cmdk input")
            if not inp: return None
            await inp.fill(text); await pg.wait_for_timeout(350)
            await inp.press("Enter"); await pg.wait_for_timeout(900)
            return await pg.evaluate("()=>({mode:CyberAudioPlayer.state().mode, title:CyberAudioPlayer.state().title, paused:CyberAudioPlayer.state().paused})")

        # 面板能打开
        await pg.keyboard.press("Control+k"); await pg.wait_for_timeout(500)
        opened = await pg.evaluate("()=>{const b=document.querySelector('.lzx-cmdk'); return b?b.classList.contains('show')||getComputedStyle(b).display!=='none':false}")
        check("⌘K 能打开命令面板", opened)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)

        # /play 直接起播（不是转发到终端）
        st = await run_cmd("/play one last kiss")
        check("/play 直接起播（不起终端）", st and st["title"] == "One Last Kiss", st)
        check("/play 后不再暂停", st and st["paused"] is False, st)

        # /mode one → 单曲循环
        st = await run_cmd("/mode one")
        check("/mode one → 单曲循环", st and st["mode"] == 2, st)
        await pg.evaluate("CyberAudioPlayer.setMode(0)")

        # /next 换曲
        i0 = await pg.evaluate("CyberAudioPlayer.state().index")
        st = await run_cmd("/next")
        i1 = await pg.evaluate("CyberAudioPlayer.state().index")
        check("/next 切到下一首", i1 != i0, (i0, i1))

        # /sleep 1 → 睡眠定时生效
        st = await run_cmd("/sleep 1")
        on = await pg.evaluate("()=>document.getElementById('sleep-btn').classList.contains('on')")
        check("/sleep 1 开睡眠定时", on, st)
        await run_cmd("/sleep off")
        off = await pg.evaluate("()=>document.getElementById('sleep-btn').classList.contains('on')")
        check("/sleep off 关掉", not off)

        # R / S 键 + 轻提示
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await pg.wait_for_timeout(300)
        m0 = await pg.evaluate("CyberAudioPlayer.state().mode")
        await pg.keyboard.press("r"); await pg.wait_for_timeout(350)
        m1 = await pg.evaluate("CyberAudioPlayer.state().mode")
        toast = await pg.evaluate("()=>{const t=document.querySelector('.lzx-pl-toast'); return t?[t.textContent.trim(), t.classList.contains('show')]:null}")
        check("R 键切模式", m1 == (m0 + 1) % 4, (m0, m1))
        check("切模式有轻提示", bool(toast and toast[1] and toast[0]), toast)
        live = await pg.evaluate("()=>{const n=document.getElementById('lzx-pl-live'); return n?n.textContent.trim():''}")
        check("读屏区域有播报内容", bool(live), live)
        await pg.keyboard.press("s"); await pg.wait_for_timeout(350)
        check("S 键开睡眠面板", await pg.evaluate("()=>document.getElementById('sleep-pop').classList.contains('show')"))
        await pg.keyboard.press("Escape"); await pg.evaluate("document.body.click()")

        # 组高亮跟曲目走，且初始没有
        ctx2 = await b.new_context(viewport={"width": 1280, "height": 860}); pg2 = await ctx2.new_page()
        for pat in ("**/lz.qaiu.top/**", "**/webgetstore.com/**", "**/loopzlx-music/**", "**/loopzlx.eu.cc/music/**", "**/gh-proxy.com/**", "**/assets/audio/**"):
            await pg2.route(pat, serve)
        await pg2.goto(f"http://localhost:{PORT}/load.html"); await pg2.wait_for_timeout(3200)
        await pg2.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await pg2.wait_for_timeout(400)
        await pg2.evaluate("document.getElementById('playlist-btn').click()"); await pg2.wait_for_timeout(600)
        n0 = await pg2.evaluate("()=>document.querySelectorAll('.playlist-group-title.active-group').length")
        check("歌单刚打开时没有组被高亮", n0 == 0, n0)
        await pg2.evaluate("CyberAudioPlayer.playByQuery('one last kiss')"); await pg2.wait_for_timeout(1200)
        groups = await pg2.evaluate("()=>[...document.querySelectorAll('.playlist-group-title.active-group')].map(n=>n.textContent.trim())")
        check("高亮跟着当前曲目所在的组", len(groups) == 1 and groups[0].startswith("VOCAL"), groups)

        check("无页面报错", not errs, errs[:2])
        for c in (ctx, ctx2): await c.close()
        await b.close()
    print("PASS" if ok else "FAIL")
    raise SystemExit(0 if ok else 1)
asyncio.run(main())
