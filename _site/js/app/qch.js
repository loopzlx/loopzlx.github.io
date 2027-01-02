/* QUIET CHANNEL · 107 —— 站里的一条彩蛋，不是功能。
   六环：0 /status 的种子 → 1 某首歌 1:07 → 2 /errors 里的假来源 → 3 不存在的 /ch/107
        → 4 搜索 sector → 5 字符引擎里连打 glyph → /qch sector 开隐藏页。
   全部本地：状态只有 localStorage 两个 key，零网络请求，不进首屏包（在 deferred 里）。
   对外：window.LZXQch = { has, mark, bits, statusLine, answer, openDoc, reset } */
(function () {
    if (window.LZXQch) return;
    var KEY = 'lzx.qch';        // 位掩码：1<<0 = 看见种子，1<<1..5 = 五环，1<<6 = 已开
    var LOCK = 'lzx.qch.try';   // { n, until } —— 错误答案冷却，防脚本爆破
    var PW = 'sector';
    var LETTER = ['', 'S', 'E', 'C', 'T', 'O'];

    function zh() {
        var s = null;
        try { s = localStorage.getItem('lzx.lang'); } catch (e) {}
        return s ? s === 'zh' : document.documentElement.lang === 'zh-CN';
    }
    function T(a, b) { return zh() ? a : b; }
    function bits() { try { return parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { return 0; } }
    function put(b) { try { localStorage.setItem(KEY, String(b)); } catch (e) {} }
    function has(n) { return !!(bits() & (1 << n)); }
    function log(m) { try { if (window.__lzxLog) window.__lzxLog(m); } catch (e) {} }

    /* 极简黑白提示：黑底、白字、细灰边，2 秒后自己走 */
    function toast(s, ms) {
        try {
            var d = document.createElement('div');
            d.className = 'lzx-qch-toast';
            d.textContent = s;
            d.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:9998;' +
                'padding:8px 14px;background:#000;color:#fff;border:1px solid #3a3a3a;border-radius:6px;' +
                'font:600 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.16em;' +
                'pointer-events:none;opacity:0;transition:opacity .28s ease';
            document.body.appendChild(d);
            requestAnimationFrame(function () { d.style.opacity = '1'; });
            setTimeout(function () {
                d.style.opacity = '0';
                setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 320);
            }, ms || 2200);
        } catch (e) {}
    }

    function statusLine() {
        var b = bits();
        if (b & 64) return 'QCH ●●●●●● (open)';
        var s = '', c = 0;
        for (var i = 1; i <= 5; i++) { if (b & (1 << i)) { s += '●'; c++; } else s += '▁'; }
        return b & 1 ? 'QCH ' + s + ' (' + c + '/5)' : 'QCH ▁▁▁▁▁▁ (locked)';
    }

    function mark(n) {
        var b = bits();
        if (b & (1 << n)) return false;
        put(b | (1 << n));
        hint(n);
        return true;
    }

    function hint(n) {
        if (n === 0) { log(T('QCH ▁ 频道存在，但没有信号', 'QCH ▁ the channel exists, but there is no signal')); return; }
        if (n === 1) { log(T('QCH ▁● 一段不该存在的声音 · 107', 'QCH ▁● a sound that should not exist · 107')); return; }
        if (n === 2) { log(T('QCH ▁●● 日志里有个没有页面的来源', 'QCH ▁●● a source in the log with no page behind it')); return; }
        if (n === 3) { log(T('QCH ▁●●● 入口在 /ch/107', 'QCH ▁●●● the entrance is /ch/107')); return; }
        if (n === 4) { log(T('QCH ▁●●●● 还差一个字母', 'QCH ▁●●●● one letter short')); return; }
        if (n === 5) { toast('· R ·'); log(T('QCH ●●●●● 六环齐了：按顺序拼起来', 'QCH ●●●●● all six — put them in order')); return; }
        if (n === 6) { log(T('QCH 频道已打开 · 106', 'QCH channel open')); }
    }

    /* ---- 第 1 环：任意一首够长的曲子播到 1:07 ----
       不去改歌词模块：直接替换中部歌词那一行，下一句歌词到来时它自己会盖回去，视觉上就是一闪。 */
    document.addEventListener('timeupdate', function (e) {
        var a = e.target;
        if (!a || a.tagName !== 'AUDIO' || has(1)) return;
        var t = a.currentTime || 0;
        if (t < 66.5 || t > 68 || !(a.duration >= 70)) return;
        if (!mark(1)) return;
        var m = document.getElementById('lzx-lc-main');
        var shown = m && m.closest && m.closest('.show');
        if (shown) { try { m.className = 'lzx-lc-main'; m.textContent = '— 107 —'; } catch (e) {} }
        else toast('— 107 —');
    }, true);

    /* ---- 第 4 环：搜索框里输入 sector，命中一条不在索引里的条目 ---- */
    document.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.classList || !t.classList.contains('lzx-cmdk-in')) return;
        if (!has(3) || has(4)) return;
        if (String(t.value || '').trim().toLowerCase() !== PW) return;
        var list = document.querySelector('.lzx-cmdk-list');
        if (!list || list.querySelector('[data-qch]')) return;
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'lzx-cmdk-row';
        row.setAttribute('data-qch', '1');
        row.innerHTML = '<i>▓</i><b>QUIET CHANNEL</b><em>107 · ' + T('进入', 'enter') + '</em>';
        row.addEventListener('click', function () { openDoc(); mark(4); });
        list.insertBefore(row, list.firstChild);
    }, true);

    /* ---- 第 5 环：字符引擎打开时连打 glyph ---- */
    var seq = '';
    document.addEventListener('keydown', function (e) {
        if (has(5)) return;
        if (!document.body || !document.body.classList.contains('glyph-open')) return;
        if (!e.key || e.key.length !== 1) { seq = ''; return; }
        seq = (seq + e.key.toLowerCase()).slice(-8);
        if (seq.indexOf('glyph') >= 0) { seq = ''; mark(5); }
    }, true);

    /* ---- 隐藏文档（第 4 环打开）：只列已经拿到的字母 ---- */
    function openDoc() {
        if (document.getElementById('lzx-qch-doc')) return;
        var rows = '';
        for (var i = 1; i <= 5; i++) {
            rows += '<div style="display:flex;gap:14px;padding:3px 0"><span style="opacity:.42">' + i + '</span>' +
                '<span>' + (has(i) ? LETTER[i] : '·') + '</span></div>';
        }
        var d = document.createElement('div');
        d.id = 'lzx-qch-doc';
        d.setAttribute('role', 'dialog');
        d.setAttribute('aria-label', 'QUIET CHANNEL');
        d.style.cssText = 'position:fixed;inset:0;z-index:9997;background:#08080a;color:#e9e9e9;overflow:auto;' +
            'padding:max(26px,7vh) max(20px,7vw);font:400 13px/1.95 ui-monospace,SFMono-Regular,Menlo,monospace';
        d.innerHTML =
            '<div style="max-width:600px;margin:0 auto">' +
            '<p style="margin:0;opacity:.45;letter-spacing:.24em;font-size:11px">QUIET CHANNEL · 107</p>' +
            '<h2 style="margin:22px 0 10px;font-size:19px;font-weight:700;letter-spacing:.02em">' +
            T('一段没有被广播的录音', 'A recording that was never broadcast') + '</h2>' +
            '<p style="margin:0 0 18px;opacity:.72">' +
            T('每走完一环，这里多一个字母。顺序就是环的顺序。', 'Each ring you finish adds a letter. The order is the order.') +
            '</p>' +
            '<div style="border-top:1px solid #2a2a2a;border-bottom:1px solid #2a2a2a;padding:14px 0;margin:0 0 18px">' + rows + '</div>' +
            '<p style="margin:0 0 18px;opacity:.72">' +
            T('最后一位不在表里，它在你已经听过的那五个东西里面。', 'The last letter is not on the list — it is inside the five things you already passed.') +
            '</p>' +
            '<p style="margin:0 0 8px;opacity:.45;font-size:11px;letter-spacing:.16em">01000111 01001100 01011001 01010000 01001000</p>' +
            '<p style="margin:0 0 24px;opacity:.55">' +
            T('把它转成 ASCII，那就是你该去的地方。', 'Turn that into ASCII — that is where you go.') +
            '</p>' +
            '<button type="button" id="lzx-qch-x" style="font:inherit;color:#e9e9e9;background:none;border:1px solid #3a3a3a;' +
            'border-radius:6px;padding:7px 14px;cursor:pointer;letter-spacing:.12em">' + T('关掉', 'CLOSE') + '</button>' +
            '</div>';
        document.body.appendChild(d);
        var x = d.querySelector('#lzx-qch-x');
        if (x) x.focus({ preventScroll: true });
        x && x.addEventListener('click', function () { closeDoc(); });
        d.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDoc(); });
        d.addEventListener('click', function (ev) { if (ev.target === d) closeDoc(); });
    }
    function closeDoc() {
        var d = document.getElementById('lzx-qch-doc');
        if (d && d.parentNode) d.parentNode.removeChild(d);
    }

    /* ---- 终局：/qch <六个字母> ---- */
    function answer(arg) {
        var a = String(arg || '').trim().toLowerCase();
        var line = statusLine();
        if (a === 'reset') {
            try { localStorage.removeItem(KEY); localStorage.removeItem(LOCK); } catch (e) {}
            return T('QCH: 已重置，什么都没发生过', 'QCH: reset — nothing ever happened');
        }
        if (!a) return T('QCH ' + line + ' · 用法 /qch <六个字母>', 'QCH ' + line + ' · usage /qch <six letters>');
        var lk = {};
        try { lk = JSON.parse(localStorage.getItem(LOCK) || '{}') || {}; } catch (e) {}
        if (lk.until && Date.now() < lk.until) {
            var wait = Math.ceil((lk.until - Date.now()) / 1000);
            return T('QCH: 信号忙，' + wait + ' 秒后再试', 'QCH: busy — retry in ' + wait + 's');
        }
        if (a === PW) {
            if (!has(5)) return T('QCH: 还差一个字母', 'QCH: one letter short');
            mark(6);
            if (window.LZXAch) window.LZXAch.unlock('quiet-listener');
            setTimeout(function () { location.href = 'html/echo/index.html'; }, 650);
            return T('QCH: 频道已打开', 'QCH: channel open');
        }
        lk.n = (lk.n || 0) + 1;
        if (lk.n >= 3) { lk.n = 0; lk.until = Date.now() + 30000; }
        try { localStorage.setItem(LOCK, JSON.stringify(lk)); } catch (e) {}
        return T('QCH: 没有这个频道', 'QCH: no such channel');
    }

    function reset() {
        try { localStorage.removeItem(KEY); localStorage.removeItem(LOCK); } catch (e) {}
        closeDoc();
    }

    window.LZXQch = { has: has, mark: mark, bits: bits, statusLine: statusLine, answer: answer, openDoc: openDoc, reset: reset };
})();
