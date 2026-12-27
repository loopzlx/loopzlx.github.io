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
        inp: [100, 200, 500, 1000]
    };
    var LABEL = { lcp: 'LCP', cls: 'CLS', inp: 'INP' };

    var m = { lcp: 0, cls: 0, inp: 0 };
    var done = false;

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
        return Promise.all(['lcp', 'cls', 'inp'].map(get)).then(function (rs) {
            return rs.map(function (d, idx) {
                var kind = ['lcp', 'cls', 'inp'][idx];
                if (!d.total) return LABEL[kind] + ': no samples yet';
                var line = LABEL[kind] + ' · n=' + d.total + ' · P50 ' + pctOf(kind, d, 0.5) + ' · P75 ' + pctOf(kind, d, 0.75) + ' · P95 ' + pctOf(kind, d, 0.95);
                return line + '  [' + d.counts.join('/') + ']';
            });
        });
    }

    window.LZXRum = {
        send: send,
        read: read,
        snapshot: function () { return { lcp: m.lcp, cls: m.cls, inp: m.inp, sent: done }; }
    };
})();
