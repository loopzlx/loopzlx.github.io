/* 真实用户性能（RUM）：把 LCP / CLS / INP 分桶后计数，不带任何标识、URL、UA 或 Cookie。
   存储复用站点已有的免注册公共计数器（abacus）：一个桶一个 key，每次会话对号入座 +1。
   所以拿到的是分布直方图，能读近似分位数（"P75 落在 2–3s"），而不是被极值带偏的平均值。
   控制台 /vitals 可看本次会话的本机数值 + 全局分桶分布。 */
(function () {
    'use strict';
    if (window.LZXRum) return;

    var NS = 'https://abacus.jasoncameron.dev/';
    var NS_NAME = 'loopzlx-vitals';
    var SENT_KEY = 'lzx.vitals.sent';
    var PRE = /(^|\.)vercel\.app$/i.test(location.hostname) ? 'vc-' : 'gh-';

    /* 桶的右边界；最后一个桶是「≥ 上界」的开口桶 */
    var BUCKETS = {
        lcp: [1000, 2000, 3000, 5000, 8000],
        cls: [0.05, 0.1, 0.25, 0.5],
        inp: [100, 200, 500, 1000],
        ttfb: [200, 500, 800, 1200, 2000]
    };
    var LABEL = { lcp: 'LCP', cls: 'CLS', inp: 'INP', ttfb: 'TTFB' };

    var m = { lcp: 0, cls: 0, inp: 0, ttfb: 0 };
    var done = false;
    var errN = 0;   /* 本次会话累计的 JS 报错次数，结算时按 1/2/3+ 上报 */

    /* 首字节：文档导航的 responseStart，直接反映「服务器/边缘多快返回第一块数据」 */
    try {
        var nav = performance.getEntriesByType('navigation')[0];
        if (nav && nav.responseStart > 0) m.ttfb = Math.max(0, Math.round(nav.responseStart));
    } catch (e) {}

    function obs(type, fn, opts) {
        try { new PerformanceObserver(fn).observe(Object.assign({ type: type }, opts || {})); } catch (e) {}
    }

    obs('largest-contentful-paint', function (l) {
        var es = l.getEntries(), e = es[es.length - 1];
        if (e && e.startTime) m.lcp = e.startTime;
    }, { buffered: true });

    obs('layout-shift', function (l) {
        l.getEntries().forEach(function (e) { if (!e.hadRecentInput) m.cls += e.value; });
    }, { buffered: true });

    obs('event', function (l) {
        l.getEntries().forEach(function (e) { if (e.duration > m.inp) m.inp = e.duration; });
    }, { durationThreshold: 40 });

    function bucketOf(kind, v) {
        var b = BUCKETS[kind];
        for (var i = 0; i < b.length; i++) if (v < b[i]) return i;
        return b.length;
    }

    function beat(key) {
        try {
            fetch(NS + 'hit/' + NS_NAME + '/' + key, { cache: 'no-store', mode: 'cors', keepalive: true })
                .catch(function () {});
        } catch (e) {}
    }

    /* 每会话只报一次：页面隐藏/卸载时结算，此时 LCP 与 CLS 已经稳定 */
    function send() {
        if (done) return;
        done = true;
        try {
            if (sessionStorage.getItem(SENT_KEY)) return;
            sessionStorage.setItem(SENT_KEY, '1');
        } catch (e) {}
        if (m.lcp > 0) beat(PRE + 'lcp-b' + bucketOf('lcp', m.lcp));
        if (m.cls > 0) beat(PRE + 'cls-b' + bucketOf('cls', m.cls));
        if (m.inp > 0) beat(PRE + 'inp-b' + bucketOf('inp', m.inp));
        if (m.ttfb > 0) beat(PRE + 'ttfb-b' + bucketOf('ttfb', m.ttfb));
        /* 会话级错误数：报「这次访问一共错了几次」，1 / 2 / 3+ 三档。
           分母是会话数，所以能直接算出「有多大比例的访问踩过 JS 报错」。 */
        if (errN > 0) beat(PRE + 'err-b' + Math.min(errN, 3));
    }

    /* ---- 运行时错误上报 ----
       只报「哪个文件里、哪一类报错」，不带 URL、UA、堆栈、用户输入。
       消息先归一化（数字→N、去标点），同一类错合并成同一个 slug，避免每个变量值都开一个新 key。 */
    var ERR_SEEN = 'lzx.err.sent';

    function errSlug(msg, file) {
        var f = String(file || '').split('/').pop().replace(/[^A-Za-z0-9.]/g, '') || 'inline';
        var s = String(msg || '').replace(/\d+/g, 'N').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-+|-+$/g, '').slice(0, 32);
        return (f + '--' + (s || 'x')).slice(0, 56);
    }

    function reportError(msg, file) {
        errN += 1;
        try {
            var slug = errSlug(msg, file);
            var seen = {};
            try { seen = JSON.parse(sessionStorage.getItem(ERR_SEEN) || '{}'); } catch (e) {}
            if (seen[slug]) return slug;
            seen[slug] = 1;
            try { sessionStorage.setItem(ERR_SEEN, JSON.stringify(seen)); } catch (e) {}
            beat(PRE + 'err-' + slug);
            return slug;
        } catch (e) { return ''; }
    }

    /* 读全局错误分布：err-b1/b2/b3 是「错误次数不同的会话数」 */
    function readErrors() {
        var keys = [PRE + 'err-b1', PRE + 'err-b2', PRE + 'err-b3'];
        return Promise.all(keys.map(function (k) {
            return fetch(NS + 'get/' + NS_NAME + '/' + k, { cache: 'no-store', mode: 'cors' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) { return j && typeof j.value === 'number' ? j.value : 0; })
                .catch(function () { return 0; });
        })).then(function (c) {
            var total = c[0] + c[1] + c[2];
            if (!total) return 'ERR · 还没有报错样本（或计数器离线）';
            return 'ERR · 有报错的会话 n=' + total + '（1 次 ' + c[0] + ' / 2 次 ' + c[1] + ' / 3 次以上 ' + c[2] + '）';
        });
    }

    /* 覆盖层模块（tools / gamehub / wiki …）不是新文档，没有自己的 LCP。
       由加载器在注入完成时 mark('gamehub', ms)：记录「从点开到可用」的耗时，按模块分桶，每模块每会话一次。 */
    function mark(name, ms) {
        if (!name || !(ms >= 0)) return;
        try { var k = 'lzx.vitals.mod.' + name; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
        var v = Math.round(ms);
        beat(PRE + 'mod-' + name + '-b' + bucketOf('ttfb', v));
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') send();
    });
    window.addEventListener('pagehide', send);

    function get(kind) {
        return new Promise(function (resolve) {
            var keys = [];
            for (var i = 0; i <= BUCKETS[kind].length; i++) keys.push(PRE + kind + '-b' + i);
            Promise.all(keys.map(function (k) {
                return fetch(NS + 'get/' + NS_NAME + '/' + k, { cache: 'no-store', mode: 'cors' })
                    .then(function (r) { return r.ok ? r.json() : null; })
                    .then(function (j) { return j && typeof j.value === 'number' ? j.value : 0; })
                    .catch(function () { return 0; });
            })).then(function (counts) { resolve({ counts: counts, total: counts.reduce(function (a, b) { return a + b; }, 0) }); });
        });
    }

    function fmt(kind, i) {
        var b = BUCKETS[kind];
        if (i >= b.length) return '≥' + (kind === 'cls' ? b[b.length - 1] : b[b.length - 1] + 'ms');
        var lo = i === 0 ? 0 : b[i - 1];
        return (kind === 'cls' ? lo + '–' + b[i] : lo + '–' + b[i] + 'ms');
    }

    function pctOf(kind, d, p) {
        if (!d.total) return '—';
        var want = d.total * p, acc = 0;
        for (var i = 0; i < d.counts.length; i++) {
            acc += d.counts[i];
            if (acc >= want) return fmt(kind, i);
        }
        return fmt(kind, d.counts.length - 1);
    }

    /* 读回全局分布，返回给控制台用的字符串行 */
    function read() {
        var kinds = ['lcp', 'cls', 'inp', 'ttfb'];
        return Promise.all(kinds.map(get)).then(function (rs) {
            return rs.map(function (d, idx) {
                var kind = kinds[idx];
                if (!d.total) return LABEL[kind] + ': no samples yet';
                var line = LABEL[kind] + ' · n=' + d.total + ' · P50 ' + pctOf(kind, d, 0.5) + ' · P75 ' + pctOf(kind, d, 0.75) + ' · P95 ' + pctOf(kind, d, 0.95);
                return line + '  [' + d.counts.join('/') + ']';
            });
        });
    }

    /* 读某个模块的加载耗时分布（桶边界同 ttfb） */
    function readModule(name) {
        var keys = [];
        for (var i = 0; i <= BUCKETS.ttfb.length; i++) keys.push(PRE + 'mod-' + name + '-b' + i);
        return Promise.all(keys.map(function (k) {
            return fetch(NS + 'get/' + NS_NAME + '/' + k, { cache: 'no-store', mode: 'cors' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) { return j && typeof j.value === 'number' ? j.value : 0; })
                .catch(function () { return 0; });
        })).then(function (counts) {
            var d = { counts: counts, total: counts.reduce(function (a, b) { return a + b; }, 0) };
            if (!d.total) return 'mod ' + name + ': no samples yet';
            return 'mod ' + name + ' · n=' + d.total + ' · P50 ' + pctOf('ttfb', d, 0.5) + ' · P75 ' + pctOf('ttfb', d, 0.75) + '  [' + counts.join('/') + ']';
        });
    }

    window.LZXRum = {
        send: send,
        read: read,
        mark: mark,
        readModule: readModule,
        reportError: reportError,
        readErrors: readErrors,
        snapshot: function () { return { lcp: m.lcp, cls: m.cls, inp: m.inp, ttfb: m.ttfb, err: errN, sent: done }; }
    };
})();
