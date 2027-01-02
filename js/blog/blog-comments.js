/* Blog 评论：Cloudflare D1 + Worker + Telegram bot 通知。
   读：匿名 GET https://loopzlx.eu.cc/api/comments?slug=...（每页 20 条，5 分钟缓存 + sessionStorage 兜底）。
   写：访客填昵称（可留空，自动分配访客编号）+ 评论内容，无需 GitHub 账号；
       每条新评论经 Worker 用 TG bot 推送到管理员频道，便于审核与即时知情。
   管理：管理员（match /api/comments?admin=1 签名或 D1 内 badge=OWNER）可删任意评论。 */
(function () {
    'use strict';
    var API = 'https://loopzlx.eu.cc/api/comments';
    /* Cloudflare Turnstile：站点 key 未配置时自动跳过；失败/超时不阻塞评论 */
    var TS_SITE = '';   /* 在 blog/data/config.json 的 comments.turnstile 里配置 siteKey 后启用 */
    var MAXLEN = 4000, COOLDOWN = 60;
    var MAX_LINKS = 3, FLOOD_MAX = 5, FLOOD_WINDOW = 10 * 60 * 1000, DUP_WINDOW = 10 * 60 * 1000;
    var GUEST_KEY = 'lzx.blog.guest';
    var tsToken = '';
    function turnstileRender(container, onToken) {
        if (!TS_SITE || !window.turnstile) { onToken(''); return null; }
        try { return window.turnstile.render(container, { sitekey: TS_SITE, callback: onToken, 'expired-callback': function () { onToken(''); } }); }
        catch (e) { onToken(''); return null; }
    }
    var t = function (k, v) { return window.BlogI18n.t(k, v); };
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var safeHtml = function (h) { return window.DOMPurify ? DOMPurify.sanitize(h, { ADD_ATTR: ['target'] }) : esc(h); };
    var cache = {}, PK = 'lzx.d1.cache:', PK_TTL = 6 * 3600 * 1000;
    function storedGet(k) { try { var o = JSON.parse(sessionStorage.getItem(PK + k) || 'null'); return o && Date.now() - o.t < PK_TTL ? o.v : null; } catch (e) { return null; } }
    function storedPut(k, v) { try { sessionStorage.setItem(PK + k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) {} }
    /* 写操作后把内存缓存和 sessionStorage 兜底一起作废，避免读回旧列表 */
    function clearCache() {
        cache = {};
        try {
            for (var i = sessionStorage.length - 1; i >= 0; i--) {
                var k = sessionStorage.key(i);
                if (k && k.indexOf(PK) === 0) sessionStorage.removeItem(k);
            }
        } catch (e) {}
    }
    function ApiError(kind, status) { var e = new Error(kind); e.kind = kind; e.status = status; return e; }
    async function api(path, opt) {
        opt = opt || {};
        var method = opt.method || 'GET', key = method === 'GET' ? path : '';
        if (key && cache[key] && Date.now() - cache[key].t < 300000) return cache[key].v;
        var res;
        try { res = await fetch(API + path, { method: method, headers: opt.body ? { 'Content-Type': 'application/json' } : {}, body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store', referrerPolicy: 'no-referrer' }); }
        catch (e) {
            var fb = key && storedGet(key);
            if (fb) return fb;
            throw ApiError('net', 0);
        }
        var data;
        try { data = await res.json(); } catch (e) { throw ApiError('other', res.status); }
        if (!res.ok) {
            /* 被限流时先用上次成功的缓存兜底（读缓存不占额度） */
            if (res.status === 429 && key) { var fb = storedGet(key); if (fb) return fb; }
            var err = ApiError(res.status === 429 ? 'rate' : (res.status === 403 ? 'perm' : 'other'), res.status);
            err.code = data && data.error;
            var ra = res.headers.get('x-lzx-retry-after') || res.headers.get('retry-after');
            err.retryAfter = ra ? Math.max(1, +ra) : 0;
            err.dailyLimit = res.headers.get('x-lzx-daily-limit') === '1';
            throw err;
        }
        if (key) { cache[key] = { t: Date.now(), v: data }; storedPut(key, data); }
        /* 只有评论本身的增删改才作废列表缓存；表情与举报不改列表，别把兜底缓存清掉 */
        else if (method !== 'GET' && (path === '' || path.charAt(0) === '?')) clearCache();
        return data;
    }
    function errText(e) {
        var k = e && e.kind;
        if (k === 'net') return t('c.err.net');
        if (k === 'rate') return e && e.dailyLimit ? t('c.daily') : (e && e.retryAfter ? t('c.cooldown', { n: e.retryAfter }) : t('c.flood'));
        if (k === 'perm') return t('c.err.perm');
        return t('c.err.other', { x: (e && e.status) || '?' });
    }
    function ago(iso) {
        var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
        if (s < 60) return t('time.now');
        if (s < 3600) return t('time.m', { n: Math.floor(s / 60) });
        if (s < 86400) return t('time.h', { n: Math.floor(s / 3600) });
        if (s < 86400 * 30) return t('time.d', { n: Math.floor(s / 86400) });
        return new Date(iso).toLocaleDateString(window.BlogI18n.lang === 'en' ? 'en-US' : 'zh-CN');
    }
    /* 站点根相对路径：/blog/index.html → ../ ；/html/about/about.html → ../../ */
    function siteRoot() {
        var dir = location.pathname.replace(/[^/]*$/, '');
        var n = dir.split('/').filter(Boolean).length;
        return new Array(n + 1).join('../');
    }
    function getMe() {
        try {
            var o = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
            if (o && o.name) return o;
        } catch (e) {}
        var n = 'guest-' + Math.random().toString(36).slice(2, 8);
        var me = { name: n, badge: '', avatar: '' };
        try { localStorage.setItem(GUEST_KEY, JSON.stringify(me)); } catch (e) {}
        return me;
    }
    function setMe(me) { try { localStorage.setItem(GUEST_KEY, JSON.stringify(me)); } catch (e) {} }
    function avatarHtml(name, avatar, extra) {
        if (avatar) return '<img class="bl-av' + (extra ? ' ' + extra : '') + '" alt="" src="' + esc(avatar) + '" referrerpolicy="no-referrer">';
        var ch = String(name || '?').trim().charAt(0).toUpperCase() || '?';
        return '<div class="bl-av bl-av-txt' + (extra ? ' ' + extra : '') + '" aria-hidden="true">' + esc(ch) + '</div>';
    }
    /* 本机把图片裁成 96×96 的小图（webp 优先，退 jpeg），体积控制在 60KB 内 */
    function resizeAvatar(file, cb) {
        var fr = new FileReader();
        fr.onerror = function () { cb(''); };
        fr.onload = function () {
            var img = new Image();
            img.onerror = function () { cb(''); };
            img.onload = function () {
                try {
                    var size = 96, c = document.createElement('canvas');
                    c.width = c.height = size;
                    var ctx = c.getContext('2d');
                    var s = Math.min(img.width, img.height);
                    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
                    var out = c.toDataURL('image/webp', 0.8);
                    if (out.indexOf('data:image/webp') !== 0) out = c.toDataURL('image/jpeg', 0.8);
                    if (out.length > 60000) out = c.toDataURL('image/jpeg', 0.6);
                    cb(out.length <= 60000 ? out : '');
                } catch (e) { cb(''); }
            };
            img.src = fr.result;
        };
        fr.readAsDataURL(file);
    }

    function mount(el, post, cfg, opts) {
        var C = (cfg && cfg.comments) || cfg || {};
        var pageSize = C.pageSize || 20;
        var step = (opts && opts.visible) || 0, shown = step;
        var slug = post.slug || 'guestbook';
        var S = { count: 0, order: 'desc', offset: 0, loading: false, me: getMe(), replyTo: 0, busy: false, seq: 0 };
        var items = [], myReacts = [], draftKey = 'lzx.blog.draft.' + slug;

        el.innerHTML =
            '<section class="bl-cm" aria-labelledby="bl-cm-h">' +
            '<div class="bl-cm-head"><h2 id="bl-cm-h">' + esc(t('c.title')) + ' <small id="bl-cm-n"></small></h2>' +
            '<div class="bl-cm-sort" role="group"><button type="button" data-o="desc" class="is-on">' + esc(t('c.sort.desc')) + '</button><button type="button" data-o="asc">' + esc(t('c.sort.asc')) + '</button></div></div>' +
            '<div class="bl-cm-auth" id="bl-cm-auth"></div>' +
            '<div class="bl-cm-edit" id="bl-cm-edit"></div>' +
            '<div class="bl-cm-msg" id="bl-cm-msg" role="status" aria-live="polite"></div>' +
            '<ol class="bl-cm-list" id="bl-cm-list"></ol>' +
            '<button type="button" class="bl-btn bl-cm-more" id="bl-cm-more" hidden>' + esc(t('c.more')) + '</button></section>';
        var $ = function (id) { return el.querySelector('#' + id); };
        var listEl = $('bl-cm-list'), msgEl = $('bl-cm-msg'), moreBtn = $('bl-cm-more');
        function say(txt, kind, retry) {
            msgEl.className = 'bl-cm-msg' + (kind ? ' is-' + kind : '');
            msgEl.innerHTML = txt ? esc(txt) + (retry ? ' <button type="button" class="bl-link" data-retry>' + esc(t('c.retry')) + '</button>' : '') : '';
            var r = msgEl.querySelector('[data-retry]'); if (r) r.onclick = retry;
        }
        function renderAuth() {
            var a = $('bl-cm-auth');
            a.innerHTML = avatarHtml(S.me.name, S.me.avatar) +
                '<span>' + esc(t('c.as', { x: S.me.name })) + '</span>' +
                '<button type="button" class="bl-link" id="bl-cm-name">' + esc(t('c.editname')) + '</button>' +
                '<a class="bl-link" href="' + esc(siteRoot()) + 'load.html#console" title="' + esc(t('c.avatar.hint')) + '">' + esc(t('c.avatar')) + ' ↗</a>' +
                '<form id="bl-cm-namef" hidden><input id="bl-cm-namei" maxlength="40" value="' + esc(S.me.name) + '" aria-label="' + esc(t('c.editname')) + '"><button type="submit" class="bl-btn">' + esc(t('c.save')) + '</button></form>';
            $('bl-cm-name').onclick = function () { var f = $('bl-cm-namef'); f.hidden = !f.hidden; if (!f.hidden) $('bl-cm-namei').focus(); };
            $('bl-cm-namef').onsubmit = function (ev) { ev.preventDefault(); var v = $('bl-cm-namei').value.trim(); if (v) { S.me.name = v; setMe(S.me); renderAuth(); renderEditor(); } $('bl-cm-namef').hidden = true; };
        }
        function renderEditor() {
            var ed = $('bl-cm-edit');
            var saved = ''; try { saved = localStorage.getItem(draftKey) || ''; } catch (e) {}
            ed.innerHTML =
                '<div class="bl-cm-tabs" role="tablist"><button type="button" role="tab" class="is-on" data-tab="w">' + esc(t('c.write')) + '</button><button type="button" role="tab" data-tab="p">' + esc(t('c.preview')) + '</button><span class="bl-cm-count" id="bl-cm-cnt"></span></div>' +
                '<textarea id="bl-cm-ta" aria-label="' + esc(t('c.write')) + '" maxlength="' + MAXLEN + '" placeholder="' + esc(t('c.ph')) + '" rows="5"></textarea>' +
                '<div class="bl-cm-pv bl-md" id="bl-cm-pv" hidden></div>' +
                '<div class="bl-hp" aria-hidden="true"><label>Website<input type="text" id="bl-cm-hp" tabindex="-1" autocomplete="off" spellcheck="false"></label></div>' +
                '<div class="bl-cm-actions"><span class="bl-cm-hint" id="bl-cm-hint"></span><button type="button" class="bl-btn bl-btn-pri" id="bl-cm-send">' + esc(t('c.submit')) + '</button></div>';
            var ta = $('bl-cm-ta'), pv = $('bl-cm-pv'), cnt = $('bl-cm-cnt'), send = $('bl-cm-send'), hint = $('bl-cm-hint');
            ta.value = saved;
            var upd = function () { cnt.textContent = ta.value.length + ' / ' + MAXLEN; }; upd();
            var dt = 0;
            ta.addEventListener('input', function () {
                upd(); clearTimeout(dt);
                dt = setTimeout(function () { try { ta.value ? localStorage.setItem(draftKey, ta.value) : localStorage.removeItem(draftKey); hint.textContent = ta.value ? t('c.draft') : ''; } catch (e) {} }, 600);
            });
            ta.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); send.click(); } });
            ed.querySelectorAll('[data-tab]').forEach(function (b) {
                b.onclick = function () {
                    var p = b.getAttribute('data-tab') === 'p';
                    ed.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
                    ta.hidden = p; pv.hidden = !p;
                    if (p) pv.innerHTML = ta.value.trim() ? safeHtml(window.marked ? marked.parse(ta.value, { gfm: true, breaks: true }) : esc(ta.value)) : '<p class="bl-muted">—</p>';
                };
            });
            send.onclick = async function () {
                var body = ta.value.trim();
                if (!body) { say(t('c.empty'), 'bad'); return; }
                if (body.length > MAXLEN) { say(t('c.toolong', { n: MAXLEN }), 'bad'); return; }
                if ($('bl-cm-hp').value.trim()) { ta.value = ''; upd(); say(t('c.posted'), 'ok'); return; }
                var norm = body.replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
                var links = (body.match(/https?:\/\/|www\./gi) || []).length;
                if (links > MAX_LINKS) { say(t('c.spam'), 'bad'); return; }
                var now = Date.now(), log = [];
                try { log = JSON.parse(localStorage.getItem('lzx.blog.postlog') || '[]'); if (!Array.isArray(log)) log = []; } catch (e) { log = []; }
                log = log.filter(function (x) { return typeof x === 'number' && now - x < FLOOD_WINDOW; });
                if (log.length >= FLOOD_MAX) { say(t('c.flood'), 'bad'); return; }
                var lastBody = null;
                try { lastBody = JSON.parse(localStorage.getItem('lzx.blog.lastbody') || 'null'); } catch (e) {}
                var hash = 0;
                for (var hi = 0; hi < norm.length; hi++) hash = ((hash << 5) - hash + norm.charCodeAt(hi)) | 0;
                if (lastBody && lastBody.h === hash && now - lastBody.t < DUP_WINDOW) { say(t('c.dupe'), 'bad'); return; }
                var last = 0; try { last = +localStorage.getItem('lzx.blog.lastpost') || 0; } catch (e) {}
                var wait = Math.ceil(COOLDOWN - (now - last) / 1000);
                if (wait > 0) { say(t('c.cooldown', { n: wait }), 'bad'); return; }
                if (S.busy) return; S.busy = true; send.disabled = true; send.textContent = t('c.sending');
                try {
                    var made = await api('', { method: 'POST', body: { slug: slug, author: S.me.name, body: body, parent_id: S.replyTo, hp: $('bl-cm-hp').value, avatar: S.me.avatar || '' } });
                    /* 先把新评论放进列表：即使随后的刷新请求失败，也不会看起来「发了没显示」 */
                    if (made && made.item) { items.unshift(made.item); S.count++; renderList(); }
                    ta.value = ''; upd(); try {
                        localStorage.removeItem(draftKey);
                        localStorage.setItem('lzx.blog.lastpost', String(Date.now()));
                        log.push(Date.now()); localStorage.setItem('lzx.blog.postlog', JSON.stringify(log.slice(-FLOOD_MAX)));
                        localStorage.setItem('lzx.blog.lastbody', JSON.stringify({ h: hash, t: Date.now() }));
                    } catch (e) {}
                    S.replyTo = 0; say(t('c.posted'), 'ok'); await reload();
                } catch (e) {
                    say(errText(e), 'bad');
                    if (e && e.kind === 'rate' && e.retryAfter) {
                        try { localStorage.setItem('lzx.blog.lastpost', String(Date.now() - (COOLDOWN - e.retryAfter) * 1000)); } catch (x) {}
                    }
                }
                S.busy = false; send.disabled = false; send.textContent = t('c.submit');
            };
        }
        function reactionBtns(c) {
            var r = c.reactions || {}, mine = myReacts[c.id] || {};
            return [['+1', '👍'], ['heart', '❤️'], ['laugh', '😄'], ['hooray', '🎉']].map(function (p) {
                return '<button type="button" class="bl-react' + (mine[p[0]] ? ' is-on' : '') + '" data-react="' + p[0] + '" data-id="' + c.id + '" title="' + p[0] + '">' + p[1] + (r[p[0]] ? ' <b>' + r[p[0]] + '</b>' : '') + '</button>';
            }).join('');
        }
        function renderItem(c) {
            var u = c.user || { login: 'guest' };
            var mine = S.me && S.me.name === u.login;
            var badge = c.author_association === 'OWNER' ? '<span class="bl-badge">' + esc(t('c.badge.owner')) + '</span>' : '';
            var edited = c.updated_at !== c.created_at ? ' <em class="bl-muted">· ' + esc(t('c.edited')) + '</em>' : '';
            /* 回复关系：有 parent 且父评论在已加载列表里，就显示「回复 @xxx」引用行 */
            var parent = c.parent_id ? items.filter(function (x) { return x.id === c.parent_id; })[0] : null;
            var ref = parent ? '<a class="bl-c-ref" href="#bl-c-' + parent.id + '"><span>@' + esc(parent.user.login) + '</span>' + esc(String(parent.body || '').split('\n')[0].slice(0, 60)) + (String(parent.body || '').length > 60 ? '…' : '') + '</a>' : '';
            return '<li class="bl-c' + (parent ? ' is-reply' : '') + '" id="bl-c-' + c.id + '" data-id="' + c.id + '" data-login="' + esc(u.login) + '">' +
                avatarHtml(u.login, u.avatar_url) +
                '<div class="bl-c-main"><div class="bl-c-meta"><span class="bl-c-name">' + esc(u.login) + '</span>' + badge +
                '<time datetime="' + esc(c.created_at) + '">' + esc(ago(c.created_at)) + '</time>' + edited + '</div>' +
                ref +
                '<div class="bl-md bl-c-body">' + (c.body_html || safeHtml(esc(c.body))) + '</div>' +
                '<div class="bl-c-act">' + reactionBtns(c) + '<span class="bl-sp"></span>' +
                '<button type="button" class="bl-link" data-act="reply">' + esc(t('c.reply')) + '</button>' +
                (mine ? '<button type="button" class="bl-link" data-act="edit">' + esc(t('c.edit')) + '</button><button type="button" class="bl-link" data-act="del">' + esc(t('c.delete')) + '</button>' : '') +
                '<button type="button" class="bl-link bl-link-dim" data-act="report">' + esc(t('c.report')) + '</button>' +
                '</div></div></li>';
        }
        function renderList() {
            if (!items.length) { listEl.innerHTML = S.loading ? '' : '<li class="bl-muted bl-c-empty">' + esc(t('c.none')) + '</li>'; moreBtn.hidden = true; return; }
            /* 回复排在被回复的那条后面：同一页内按「父在前、子在后」排列，别把回复甩到下一屏 */
            var sorted = items.slice().sort(function (a, b) {
                if (!a.parent_id && !b.parent_id) return 0;
                if (a.parent_id === b.id) return 1;
                if (b.parent_id === a.id) return -1;
                return 0;
            });
            listEl.innerHTML = (shown ? sorted.slice(0, shown) : sorted).map(renderItem).join('');
            var more = shown ? (sorted.length > shown || sorted.length < S.count) : (S.count > sorted.length);
            moreBtn.hidden = !more;
            if (!moreBtn.hidden) moreBtn.textContent = t('c.more') + (shown ? ' (' + Math.max(0, S.count - shown) + ')' : '');
        }
        listEl.addEventListener('click', async function (ev) {
            var li = ev.target.closest('.bl-c'); if (!li) return;
            var id = +li.getAttribute('data-id'), c = items.filter(function (x) { return x.id === id; })[0];
            var rb = ev.target.closest('[data-react]');
            if (rb) {
                try {
                    var r = await api('/react', { method: 'POST', body: { id: id, author: S.me.name, kind: rb.getAttribute('data-react') } });
                    c.reactions = r.reactions;
                    myReacts[id] = myReacts[id] || {};
                    myReacts[id][rb.getAttribute('data-react')] = r.mine;
                    li.outerHTML = renderItem(c);
                } catch (e) { say(errText(e), 'bad'); }
                return;
            }
            var act = ev.target.closest('[data-act]'); if (!act || !c) return;
            var a = act.getAttribute('data-act');
            if (a === 'reply') {
                var ta = $('bl-cm-ta'); if (!ta) return;
                var q = String(c.body || '').split('\n').filter(function (l) { return !/^>/.test(l); }).join('\n').trim().slice(0, 240).split('\n').map(function (l) { return '> ' + l; }).join('\n');
                S.replyTo = c.id;
                ta.value = (ta.value ? ta.value + '\n\n' : '') + '@' + c.user.login + '\n' + q + '\n\n';
                ta.hidden = false; ta.dispatchEvent(new Event('input')); ta.focus(); ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } else if (a === 'del') {
                if (!confirm(t('c.confirmdel'))) return;
                try {
                    await api('?id=' + id + '&author=' + encodeURIComponent(S.me.name), { method: 'DELETE' });
                    items = items.filter(function (x) { return x.id !== id && x.parent_id !== id; });
                    S.count = Math.max(0, S.count - 1);
                    if (opts && opts.onCount) opts.onCount(S.count);
                    $('bl-cm-n').textContent = '· ' + t('c.count', { n: S.count });
                    say(t('c.deleted'), 'ok'); renderList();
                    /* 静默重拉一次：把最新列表写回会话缓存，断网/限流时还能兜底 */
                    loadPage(0).catch(function () {});
                } catch (e) { say(errText(e), 'bad'); }
            } else if (a === 'report') {
                var reason = prompt(t('c.report.ask'), t('c.report.reasons'));
                if (!reason) return;
                try {
                    await api('/report', { method: 'POST', body: { id: id, by: S.me.name, reason: String(reason).slice(0, 200) } });
                    say(t('c.report.ok'), 'ok');
                } catch (e) { say(errText(e), 'bad'); }
            } else if (a === 'edit') {
                var body = li.querySelector('.bl-c-body');
                body.innerHTML = '<textarea class="bl-cm-editta" rows="4" maxlength="' + MAXLEN + '"></textarea><div class="bl-cm-actions"><button type="button" class="bl-btn" data-x="c">' + esc(t('c.cancel')) + '</button><button type="button" class="bl-btn bl-btn-pri" data-x="s">' + esc(t('c.save')) + '</button></div>';
                var eta = body.querySelector('textarea'); eta.value = c.body || ''; eta.focus();
                body.querySelector('[data-x=c]').onclick = function () { li.outerHTML = renderItem(c); };
                body.querySelector('[data-x=s]').onclick = async function () {
                    var v = eta.value.trim(); if (!v) return;
                    try {
                        var r = await api('', { method: 'PATCH', body: { id: id, author: S.me.name, body: v } });
                        Object.assign(c, r.item); li.outerHTML = renderItem(c);
                    } catch (e) { say(errText(e), 'bad'); }
                };
            }
        });
        function mergeMy(r) {
            (r.myReactions || []).forEach(function (x) {
                myReacts[x.comment_id] = myReacts[x.comment_id] || {};
                myReacts[x.comment_id][x.kind] = true;
            });
        }
        async function loadPage(off) {
            var q = '?slug=' + encodeURIComponent(slug) + '&order=' + S.order + '&limit=' + pageSize + '&offset=' + off + '&me=' + encodeURIComponent(S.me.name);
            return api(q);
        }
        async function reload() {
            var my = ++S.seq; S.loading = true; moreBtn.hidden = true; say(t('c.loading'), ''); renderList();
            try {
                var r = await loadPage(0); if (my !== S.seq) return;
                S.count = r.count; items = r.items || []; S.offset = items.length;
                myReacts = {}; mergeMy(r);
                if (opts && opts.onCount) opts.onCount(S.count);
                $('bl-cm-n').textContent = '· ' + t('c.count', { n: S.count });
                S.loading = false; say('', ''); renderList();
            } catch (e) {
                S.loading = false; say(errText(e), 'bad', reload); renderList();
                /* 首次加载就完全连不上：交给调度器切到 GitHub Issues 方案 */
                if (e && e.kind === 'net' && !items.length && opts && opts.onFatal) { opts.onFatal(); return; }
            }
        }
        moreBtn.onclick = async function () {
            if (S.loadingMore) return;
            S.loadingMore = true; moreBtn.disabled = true;
            try {
                if (shown) shown += step;
                while (items.length < (shown || pageSize) && items.length < S.count) {
                    var r = await loadPage(S.offset);
                    var got = r.items || [];
                    if (!got.length) break;
                    items = items.concat(got); S.offset = items.length; mergeMy(r);
                }
                renderList();
            } catch (e) { say(errText(e), 'bad'); }
            S.loadingMore = false; moreBtn.disabled = false;
        };
        el.querySelectorAll('.bl-cm-sort button').forEach(function (b) {
            b.onclick = function () { S.order = b.getAttribute('data-o'); el.querySelectorAll('.bl-cm-sort button').forEach(function (x) { x.classList.toggle('is-on', x === b); }); reload(); };
        });
        renderAuth(); renderEditor(); reload();
        return { reload: reload, destroy: function () { S.seq++; } };
    }

    window.LzxCommentsD1 = { mount: mount, checkReplies: async function () {}, bootReplies: async function () {} };

    /* 后端调度：blog/data/config.json 的 comments.provider
       'd1'（默认）→ Cloudflare D1 + Worker + TG bot；'github' → 保留的 GitHub Issues 方案。
       D1 首次加载连不上时自动退回 GitHub Issues；对应模块没加载时也互相兜底。 */
    function noop() { return { reload: function () {}, destroy: function () {} }; }
    window.BlogComments = {
        mount: function (el, post, cfg, opts) {
            var C = (cfg && cfg.comments) || cfg || {};
            var provider = String(C.provider || 'd1').toLowerCase();
            var d1 = window.LzxCommentsD1, gh = window.LzxCommentsGh;
            if (provider === 'github') return gh ? gh.mount(el, post, cfg, opts) : (d1 ? d1.mount(el, post, cfg, opts) : noop());
            if (!d1) return gh ? gh.mount(el, post, cfg, opts) : noop();
            if (!gh) return d1.mount(el, post, cfg, opts);
            /* 只有显式配置 comments.fallback = "github" 时才在网络失败时自动切换，默认不悄悄换后端 */
            if (String(C.fallback || '').toLowerCase() !== 'github') return d1.mount(el, post, cfg, opts);
            var fell = false, inst = null;
            inst = d1.mount(el, post, cfg, Object.assign({}, opts, {
                onFatal: function () {
                    if (fell) return; fell = true;
                    try { if (inst && inst.destroy) inst.destroy(); } catch (e) {}
                    el.innerHTML = '';
                    gh.mount(el, post, cfg, opts);
                }
            }));
            return inst;
        },
        checkReplies: function (me) {
            return (window.LzxCommentsGh && window.LzxCommentsGh.checkReplies) ? window.LzxCommentsGh.checkReplies(me) : Promise.resolve();
        },
        bootReplies: function (cfg) {
            var C = (cfg && cfg.comments) || cfg || {};
            if (String(C.provider || 'd1').toLowerCase() !== 'github') return Promise.resolve();
            return (window.LzxCommentsGh && window.LzxCommentsGh.bootReplies) ? window.LzxCommentsGh.bootReplies(cfg) : Promise.resolve();
        }
    };
})();
