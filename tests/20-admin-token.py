"""admin 后台：OAuth 之外的 Token 备用登录（只放行站长账号）。"""
import asyncio, os, json
from playwright.async_api import async_playwright
PORT = os.environ.get("PORT", "8770")
bad = []
def ok(c, m):
    print(("ok  " if c else "FAIL"), m)
    if not c: bad.append(m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=(os.environ.get("CHROMIUM") or None), args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1100, "height": 800}); pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        who = {"login": "someone"}
        H = {"content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*"}
        async def gh(route):
            r = route.request
            if r.method == "OPTIONS": return await route.fulfill(status=204, headers=H)
            if r.headers.get("authorization", "") == "token bad": return await route.fulfill(status=401, headers=H, body="{}")
            u = r.url.replace("https://api.github.com", "")
            if u == "/user": return await route.fulfill(headers=H, body=json.dumps(who))
            return await route.fulfill(status=404, headers=H, body="{}")
        adm_calls = []
        async def adm(route):
            r = route.request; u = r.url.replace("https://loopzlx.eu.cc", ""); m = r.method
            adm_calls.append((m, u))
            if m == "OPTIONS": return await route.fulfill(status=204, headers=H)
            if u == "/api/admin/login":
                j = json.loads(r.post_data or "{}")
                if j.get("password") == "pw-ok": return await route.fulfill(headers=H, body=json.dumps({"token": "T1"}))
                return await route.fulfill(status=401, headers=H, body=json.dumps({"error": "bad password"}))
            if u.startswith("/api/admin/whoami"):
                return await route.fulfill(status=200 if r.headers.get("authorization") == "Bearer T1" else 403, headers=H, body=json.dumps({"ok": True}))
            if u.startswith("/api/admin/queue"):
                return await route.fulfill(headers=H, body=json.dumps({"items": []}))
            if u.startswith("/api/admin/comments"):
                return await route.fulfill(headers=H, body=json.dumps({"items": [{"id": 7, "slug": "hello-loopzlx", "author": "alice", "user": {"login": "alice"}, "body": "hi there", "created_at": "2027-01-02T00:00:00Z", "status": "ok"}]}))
            if u.startswith("/api/comments?") and m == "DELETE":
                return await route.fulfill(headers=H, body=json.dumps({"ok": True}))
            if u == "/api/admin/otp/send": return await route.fulfill(headers=H, body=json.dumps({"ok": True}))
            if u == "/api/admin/otp/verify":
                j = json.loads(r.post_data or "{}")
                if j.get("code") == "123456": return await route.fulfill(headers=H, body=json.dumps({"token": "T2"}))
                return await route.fulfill(status=401, headers=H, body=json.dumps({"error": "bad code"}))
            return await route.fulfill(status=404, headers=H, body="{}")
        await ctx.route("https://loopzlx.eu.cc/api/**", adm)
        await ctx.route("https://api.github.com/**", gh)
        await pg.goto(f"http://localhost:{PORT}/admin.html"); await pg.wait_for_selector("#a-tok-f", state="attached")
        await pg.click('.ad-gt[data-g="gh"]'); await pg.evaluate("document.querySelectorAll('.ad-gate-alt').forEach(d=>d.open=true)")
        async def set_tok(v, submit=True):
            # 门禁每次失败会重渲染表单，#a-tok 会被替换：先等新节点可交互再填，避免 fill 打到脱离的旧节点
            await pg.wait_for_selector("#a-tok", state="visible", timeout=10000)
            await pg.fill("#a-tok", v, timeout=10000)
            if submit: await pg.click("#a-tok-f button")
        await set_tok("bad"); await pg.wait_for_timeout(500)
        ok(await pg.locator("#a-gate").is_visible(), "无效 Token 留在门禁")
        await set_tok("tok-other"); await pg.wait_for_timeout(500)
        ok("不是站长" in await pg.inner_text("#a-gate-err") and await pg.locator("#a-gate").is_visible(), "非站长账号被拒")
        who["login"] = "loopzlx"
        await pg.evaluate("sessionStorage.clear()")
        await set_tok("tok-owner"); await pg.wait_for_timeout(600)
        ok(not await pg.locator("#a-gate").is_visible(), "站长 Token 进入后台")
        ok(await pg.evaluate("()=>{const a=JSON.parse(localStorage.getItem('lzx.gh.auth')||'{}');return a.token==='tok-owner' && localStorage.getItem('lzx.write.token')===null && sessionStorage.getItem('lzx.write.token')===null}"), "Token 持久保存在统一登录存储 lzx.gh.auth")
        # —— 新验证方式：站长口令 / Telegram 验证码
        await pg.evaluate("()=>{localStorage.removeItem('lzx.gh.auth');localStorage.removeItem('lzx.admin.tk')}")
        await pg.reload(); await pg.wait_for_selector("#a-pw-f", state="attached")
        await pg.click('.ad-gt[data-g="pw"]')
        await pg.fill("#a-pw", "wrong"); await pg.click("#a-pw-f button"); await pg.wait_for_timeout(400)
        ok(await pg.locator("#a-gate").is_visible(), "错误口令留在门禁")
        await pg.fill("#a-pw", "pw-ok"); await pg.click("#a-pw-f button"); await pg.wait_for_timeout(700)
        ok(not await pg.locator("#a-gate").is_visible() and "站长已验证" in await pg.inner_text("#a-status"), "站长口令进入后台")
        await pg.click('.ad-tab[data-tab="comments"]'); await pg.wait_for_timeout(500)
        await pg.select_option("#a-c-mode", "all"); await pg.wait_for_timeout(600)
        ok("alice" in await pg.inner_text("#a-clist"), "口令登录后能看 D1 评论")
        pg.once("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.locator('#a-clist [data-c="d1-del"]').click(); await pg.wait_for_timeout(600)
        ok(any(m == "DELETE" and "/api/comments" in u for m, u in adm_calls), "口令登录后能删除评论")
        await pg.click("#a-out"); await pg.wait_for_timeout(300)
        ok(await pg.locator("#a-gate").is_visible(), "退出后回到门禁")
        await pg.click('.ad-gt[data-g="otp"]')
        await pg.click("#a-otp-send"); await pg.wait_for_timeout(400)
        await pg.fill("#a-otp", "123456"); await pg.click("#a-otp-f button"); await pg.wait_for_timeout(700)
        ok(not await pg.locator("#a-gate").is_visible(), "Telegram 验证码进入后台")
        ok(any(u == "/api/admin/otp/send" for m, u in adm_calls) and any(u == "/api/admin/otp/verify" for m, u in adm_calls), "Telegram 验证码接口被调用")
        ok(not errs, "无 JS 报错 " + str(errs))
        await b.close()
    raise SystemExit(1 if bad else 0)
asyncio.run(main())
