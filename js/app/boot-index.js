/* index.html 启动动画（原内联脚本，外置以配合 CSP script-src 'self'）
   与 load.html 合并后：这一层只是盖在加载器上的一块门帘，底下的 boot-load.js 早就在并行取字体、
   core.js 和首页片段了。所以这里不再跳转，动画放完就把自己淡出摘掉。 */
(function () {
    /* 首屏关键 CSS 已内联在 head（#lzx-critical），app.css / tailwind 退成 preload。
       等首帧画过之后再把它们转回 stylesheet：全量到了只覆盖同规则，视觉不跳；
       预加载过的响应会复用缓存，不会再发一次请求。 */
    (function activateFullCss() {
        var links = document.querySelectorAll('link[data-lzx-defer-css]');
        if (!links.length) return;
        var fired = false;
        function up() {
            if (fired) return; fired = true;
            for (var i = 0; i < links.length; i++) links[i].rel = 'stylesheet';
        }
        /* 两条路谁先到谁上：load（图都到位了）或首帧后 600ms —— 后者不让 load 被大资源拖住 */
        window.addEventListener('load', up, { once: true });
        if (window.requestAnimationFrame) requestAnimationFrame(function () { setTimeout(up, 600); });
        else setTimeout(up, 1200);
    })();

    var boot = document.getElementById('boot');
    if (!boot) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* 同一个标签页里已经看过一次：直接不播，把这一层摘掉 */
    try {
        if (sessionStorage.getItem('lzx.boot.seen') === '1') {
            if (boot.parentNode) boot.parentNode.removeChild(boot);
            return;
        }
        sessionStorage.setItem('lzx.boot.seen', '1');
    } catch (e) {}

    var fill = document.getElementById('boot-fill');
    var pct = document.getElementById('boot-pct');
    var step = document.getElementById('boot-step');
    var clock = document.getElementById('boot-clock');

    /* UTC 时钟：和主页右上角同一个口径 */
    function tick() {
        var d = new Date();
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        if (clock) clock.textContent = p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ' UTC';
    }
    tick(); setInterval(tick, 1000);

    /* 右侧读数填真值，不做假数据 */
    var setText = function (id, v) { var el = document.getElementById(id); if (el) el.textContent = v; };
    setText('sp-vp', window.innerWidth + '×' + window.innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x');
    var th = 'cyber';
    try { var _tm = localStorage.getItem('theme') || 'theme-cyber'; th = _tm === 'auto' ? 'auto' : _tm.replace('theme-', '').replace('-pink', ''); } catch (e) {}
    setText('sp-theme', th);
    var lg = 'en';
    try { lg = localStorage.getItem('lzx.lang') || 'en'; } catch (e) {}
    setText('sp-lang', lg);
    setText('sp-time', new Date().toLocaleTimeString('en-GB', { hour12: false }));
    setText('sp-mods', String(document.scripts.length) + ' js / 1 css');

    var STEPS = [[0, 'initializing'], [26, 'loading fonts'], [54, 'mounting modules'],
                 [78, 'preparing interface'], [99, 'ready']];
    var t0 = performance.now(), DUR = reduce ? 200 : 340, done = false;

    function go() {
        var p = Math.min(100, (performance.now() - t0) / DUR * 100);
        /* 前段跑得快、尾段收住，读起来像真在加载 */
        var eased = p < 100 ? 100 * (1 - Math.pow(1 - p / 100, 1.7)) : 100;
        if (fill) fill.style.width = eased.toFixed(1) + '%';
        if (pct) pct.textContent = Math.round(eased) + '%';
        var st = 'ready';
        for (var i = STEPS.length - 1; i >= 0; i--) if (eased >= STEPS[i][0]) { st = STEPS[i][1]; break; }
        if (step) step.textContent = st;
        if (p >= 100) { finish(); return; }
        requestAnimationFrame(go);
    }

    function drop() {
        if (boot.parentNode) boot.parentNode.removeChild(boot);
    }

    function finish() {
        if (done) return; done = true;
        boot.classList.add('done');
        if (fill) fill.style.width = '100%';
        if (pct) pct.textContent = '100%';
        if (step) step.textContent = 'enter';
        setTimeout(function () {
            boot.classList.add('out');
            /* 淡出到位就别再拦事件了 */
            boot.style.pointerEvents = 'none';
            setTimeout(drop, reduce ? 0 : 180);
        }, reduce ? 0 : 120);
    }

    requestAnimationFrame(go);
    /* 兜底：任何情况下 3s 必须走 */
    setTimeout(finish, 3000);
})();
