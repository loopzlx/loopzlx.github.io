/* 访问量：只显示真实计数，不写 cookie、不加载第三方统计脚本、不造数。
 * - 数字来自免注册公共计数器（abacus）的全局累计值，本站不做任何本地加成；
 * - 每次打开 +1 浏览量；独立访客同一浏览器同一天只 +1 次（本地按日去重，这是无 Cookie 计数的常规做法）；
 * - 读不到（被墙、离线、限流）就显示上一次读到的真实值，从没读到过则显示「—」——不再用本地模拟顶上；
 * - only file: 直接打开时完全不联网、也不显示数字。
 * - 数字写进 #stat-pv / #stat-uv，双语标签由 i18n 层负责。 */
(function () {
    var LAST = 'lzx.stats.last';     // 上一次读到的真实值（离线兜底用，永远是真实数字，不是模拟）
    var DAY = 'lzx.stats.day';       // 本浏览器最后计数独立访客的本地日期
    var offline = location.protocol === 'file:';

    function dayKey() {
        var d = new Date();
        return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    function read(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function write(key, v) {
        try { localStorage.setItem(key, v); } catch (e) {}
    }
    function last() {
        try { return JSON.parse(read(LAST)) || {}; } catch (e) { return {}; }
    }

    var real = { pv: null, uv: null };
    var cached = last();
    if (typeof cached.pv === 'number') real.pv = cached.pv;
    if (typeof cached.uv === 'number') real.uv = cached.uv;

    function paint() {
        var a = document.getElementById('stat-pv'), b = document.getElementById('stat-uv');
        var pv = real.pv === null ? '—' : String(real.pv);
        var uv = real.uv === null ? '—' : String(real.uv);
        if (a) a.textContent = pv;
        if (b) b.textContent = uv;
        try { document.documentElement.setAttribute('data-lzx-stats', pv + '/' + uv); } catch (e) {}
    }
    function absorb(prop, value) {
        if (typeof value !== 'number') return;
        real[prop] = value;
        cached[prop] = value;
        write(LAST, JSON.stringify(cached));
        paint();
    }

    paint();

    var API = document.querySelector('meta[name="lzx-stats-api"]');
    API = (API && API.content) || window.LZX_STATS_API || '';

    var COUNTER = 'https://abacus.jasoncameron.dev/';
    /* 计数器 key 至少 3 个字符。GitHub Pages 与 Vercel 镜像分开统计，各自保留自己的历史。 */
    var KEYS = /(^|\.)vercel\.app$/i.test(location.hostname)
        ? { pv: 'vercel-pageviews', uv: 'vercel-visitors' }
        : { pv: 'pageviews', uv: 'visitors' };

    function call(kind, key) {
        return fetch(COUNTER + kind + '/loopzlx-site/' + key, { cache: 'no-store', mode: 'cors', keepalive: true })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) { return j && typeof j.value === 'number' ? j.value : null; })
            .catch(function () { return null; });
    }

    if (!offline && !API) {
        call('hit', KEYS.pv).then(function (v) { if (v !== null) absorb('pv', v); });
        var today = dayKey();
        if (read(DAY) !== today) {
            write(DAY, today);
            call('hit', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); });
        } else {
            call('get', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); });
        }
        /* 页面一直开着时数字也要跟上：切回标签页 / 从 bfcache 恢复时只读刷新（不重复计数） */
        var refresh = function () {
            call('get', KEYS.pv).then(function (v) { if (v !== null) absorb('pv', v); });
            call('get', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); });
        };
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') refresh();
        });
        window.addEventListener('pageshow', function (e) { if (e.persisted) refresh(); });
    }

    /* 若配置了自建端点（<meta name="lzx-stats-api" content="https://…">），用服务端数字覆盖。 */
    if (API && !offline) {
        try {
            fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: dayKey() }), keepalive: true })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) {
                    if (!j || typeof j.pv !== 'number') return;
                    absorb('pv', j.pv);
                    absorb('uv', j.uv);
                })
                .catch(function () {});
        } catch (e) {}
    }
})();
