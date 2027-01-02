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
    /* 自建端点（可选）：<meta name="lzx-stats-api" content="https://…">。
       必须在 waiting 之前读到，否则「还在等」的初值会算错。 */
    var API = document.querySelector('meta[name="lzx-stats-api"]');
    API = (API && API.content) || window.LZX_STATS_API || '';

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
    /* 还在等接口返回 → 显示「···」；接口明确失败或读不到 → 显示「—」。
       两者分开是为了不把「还没回来」误报成「没有数据」。 */
    var waiting = { pv: !offline && !API, uv: !offline && !API };
    /* 本次是否真的读到了新值。读不到时页面显示的是上一次的真实值，
       这时在 title 里注明「cached」，免得把旧数当实时。 */
    var fresh = { pv: false, uv: false };
    var stale = { pv: false, uv: false };
    function settle(prop) {
        if (!waiting[prop]) return;
        waiting[prop] = false;
        if (!fresh[prop] && real[prop] !== null) stale[prop] = true;
        paint();
    }

    /* 数字大了就缩写：999 原样、1000→1K、12345→12K、1234567→1.2M。
       四舍五入后若进位到 1000K（如 999999）就往上跳一级成 1M。
       精确值放在 title 里，鼠标停一下还能看到原数。 */
    function compact(n) {
        n = Math.max(0, Math.round(n));
        if (n < 1000) return String(n);
        var units = ['K', 'M', 'B'], e = 0, v = n;
        while (v >= 1000 && e < units.length - 1) { v = v / 1000; e++; }
        var s;
        if (v < 10) s = String(Math.round(v * 10) / 10);
        else { s = String(Math.round(v)); if (s === '1000' && e < units.length - 1) { e++; s = '1'; } }
        return s + units[e - 1];
    }

    function paint() {
        var a = document.getElementById('stat-pv'), b = document.getElementById('stat-uv');
        var pv = real.pv !== null ? compact(real.pv) : (waiting.pv ? '···' : '—');
        var uv = real.uv !== null ? compact(real.uv) : (waiting.uv ? '···' : '—');
        var tip = function (n, isStale) { return String(n) + (isStale ? ' · cached' : ''); };
        if (a) { a.textContent = pv; if (real.pv !== null) a.title = tip(real.pv, stale.pv); }
        if (b) { b.textContent = uv; if (real.uv !== null) b.title = tip(real.uv, stale.uv); }
        /* 属性里保留精确数字，给控制台 / 测试 / 外部读取用 */
        try {
            document.documentElement.setAttribute('data-lzx-stats', (real.pv === null ? '—' : real.pv) + '/' + (real.uv === null ? '—' : real.uv));
            document.documentElement.setAttribute('data-lzx-stats-stale', (stale.pv || stale.uv) ? '1' : '0');
        } catch (e) {}
    }
    function absorb(prop, value) {
        if (typeof value !== 'number') return;
        real[prop] = value;
        fresh[prop] = true;
        stale[prop] = false;
        cached[prop] = value;
        write(LAST, JSON.stringify(cached));
        paint();
    }

    paint();

    var COUNTER = 'https://abacus.jasoncameron.dev/';
    /* 计数器 key 至少 3 个字符。GitHub Pages 与 Vercel 镜像分开统计，各自保留自己的历史。 */
    var KEYS = /(^|\.)vercel\.app$/i.test(location.hostname)
        ? { pv: 'vercel-pageviews', uv: 'vercel-visitors' }
        : { pv: 'pageviews', uv: 'visitors' };

    /* 国内访问这接口偶尔要 10 秒才回。3 秒拿不到就放弃，退回上一次的真实值，
       不然页脚会一直挂着「···」。 */
    var CALL_TIMEOUT = 3000;
    function call(kind, key) {
        var ctl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, CALL_TIMEOUT) : 0;
        return fetch(COUNTER + kind + '/loopzlx-site/' + key, { cache: 'no-store', mode: 'cors', keepalive: true, signal: ctl ? ctl.signal : undefined })
            .then(function (r) { if (timer) clearTimeout(timer); return r.ok ? r.json() : null; })
            .then(function (j) { return j && typeof j.value === 'number' ? j.value : null; })
            .catch(function () { if (timer) clearTimeout(timer); return null; });
    }

    if (!offline && !API) {
        call('hit', KEYS.pv).then(function (v) { if (v !== null) absorb('pv', v); settle('pv'); });
        var today = dayKey();
        if (read(DAY) !== today) {
            write(DAY, today);
            call('hit', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); settle('uv'); });
        } else {
            call('get', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); settle('uv'); });
        }
        /* 页面一直开着时数字也要跟上：切回标签页 / 从 bfcache 恢复时只读刷新（不重复计数） */
        var refresh = function () {
            call('get', KEYS.pv).then(function (v) { if (v !== null) absorb('pv', v); settle('pv'); });
            call('get', KEYS.uv).then(function (v) { if (v !== null) absorb('uv', v); settle('uv'); });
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
                    if (!j || typeof j.pv !== 'number') { settle('pv'); settle('uv'); return; }
                    absorb('pv', j.pv);
                    absorb('uv', j.uv);
                    settle('pv'); settle('uv');
                })
                .catch(function () { settle('pv'); settle('uv'); });
        } catch (e) {}
    }
})();
