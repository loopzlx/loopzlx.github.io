/* js/loaders/gamehub.js —— GameHub 覆盖层懒加载控制器（不跳转页面）
   触发：`warp gamehub` / 任意带 data-gamehub-open 的入口。 */
(function () {
    'use strict';

    var APP_ROOT = 'html/gamehub/gamehub.html';
    var CSS_PATH = 'css/gamehub.css';
    var JS_PATH = 'js/gamehub/';
    var SCRIPTS = ['gamehub-i18n.js', 'gamehub-core.js', 'games/game-2048.js', 'games/game-minesweeper.js', 'games/game-snake.js', 'gamehub-lab.js', 'gamehub-lab-lang.js', 'games/game-wasm.js'];

    var loaded = false;
    var busy = false;
    var isOpen = false;

    function $(sel) { return document.querySelector(sel); }

    /* 进度：给遮罩显示 3/8 这种计数，网络慢时至少能看出在动 */
    var prog = { n: 0, t: 0 };

    /* 8 个模块一次性插进去：async=false 保证按插入顺序执行，但下载是并行的。
       以前是一个 onload 后再插下一个，8 次串行 RTT——国内网络下一次就 300~800ms，加起来就是好几秒的 BOOTING。 */
    function loadScripts() {
        return new Promise(function (resolve, reject) {
            var list = SCRIPTS.slice();
            var left = list.length;
            var failed = null;
            prog = { n: 0, t: left };
            if (!left) return resolve();
            list.forEach(function (f) {
                var s = document.createElement('script');
                s.src = JS_PATH + f + '?v=27w53b';  /* 版本号：避免浏览器拿旧的缓存脚本 */
                s.async = false;
                function step(ok) {
                    if (failed) return;
                    if (!ok) {
                        failed = new Error('script fail: ' + f);
                        reject(failed);
                        return;
                    }
                    prog.n++;
                    if (--left === 0) resolve();
                }
                s.onload = function () { step(true); };
                s.onerror = function () { step(false); };
                document.head.appendChild(s);
            });
        });
    }

    function ensureCSS() {
        if (document.querySelector('link[data-gamehub-css]')) return;
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = CSS_PATH;
        l.setAttribute('data-gamehub-css', '1');
        document.head.appendChild(l);
        var l2 = document.createElement('link');
        l2.rel = 'stylesheet'; l2.href = 'css/gamehub-lab.css';
        document.head.appendChild(l2);
    }

    function bootChain() {
        return loadScripts().then(function () {
            if (window.GH && window.GH.boot) window.GH.boot();
            loaded = true;
        });
    }

    function build() {
        return fetch(APP_ROOT, { cache: 'default' })   /* 交给 HTTP 缓存：Pages 有 10 分钟缓存，省一次条件请求 */
            .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
            .then(function (html) {
                var slot = $('#gamehub-slot');
                if (!slot) throw new Error('#gamehub-slot missing');
                slot.innerHTML = html;
                ensureCSS();
                return bootChain();
            });
    }

    function siteLog(msg) {
        try {
            if (window.addLog) { window.addLog(msg); return; }
            document.dispatchEvent(new CustomEvent('gamehub:log', { detail: msg }));
        } catch (e) {}
    }

    function onOpen() {
        if (window.GH) {
            window.GH.isOpen = true;
            if (window.GH.onOpen) window.GH.onOpen();
            if (window.GH.log) window.GH.log('MOUNTED · overlay');
        }
    }

    function onClose() {
        if (window.GH) {
            window.GH.isOpen = false;
            if (window.GH.Snake && window.GH.Snake.pauseAll) window.GH.Snake.pauseAll();
            if (window.GH.Mines && window.GH.Mines.onShow) window.GH.Mines.onShow(false);
        }
    }

    function open() {
        if (isOpen) return;
        var layer = $('#gamehub-layer');
        if (!layer) return;

        isOpen = true;
        document.body.classList.add('gamehub-open');
        document.body.style.overflow = 'hidden';
        var cmd = document.getElementById('danmaku-input');
        if (cmd) cmd.blur();

        if (loaded) {
            layer.classList.add('is-open');
            layer.setAttribute('aria-hidden', 'false');
            onOpen();
            siteLog('System: gamehub mounted');
            return;
        }

        busy = true;
        var t0 = performance.now();
        layer.classList.add('is-open');
        layer.setAttribute('aria-hidden', 'false');
        var loading = document.createElement('div');
        loading.className = 'gh-boot-hint';
        loading.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;' +
            'font:700 13px/1.6 monospace;letter-spacing:.24em;color:var(--secondary,#ff69b4);background:rgba(0,0,0,.82);z-index:71';
        loading.textContent = 'BOOTING GAMEHUB…';
        layer.appendChild(loading);
        var tick = setInterval(function () {
            if (prog.t) loading.textContent = 'BOOTING GAMEHUB… ' + prog.n + '/' + prog.t;
        }, 120);

        build().then(function () {
            busy = false;
            clearInterval(tick);
            if (loading.parentNode) loading.parentNode.removeChild(loading);
            onOpen();
            siteLog('System: gamehub mounted');
            try { if (window.LZXRum) window.LZXRum.mark('gamehub', performance.now() - t0); } catch (e) {}
        }).catch(function (err) {
            busy = false;
            clearInterval(tick);
            if (loading.parentNode) loading.parentNode.removeChild(loading);
            console.error('[gamehub]', err);
            close();
            siteLog('Error: gamehub mount failed');
        });
    }

    function close() {
        if (!isOpen) return;
        isOpen = false;
        var layer = $('#gamehub-layer');
        if (layer) {
            layer.classList.remove('is-open');
            layer.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('gamehub-open');
        document.body.style.overflow = '';
        onClose();
        siteLog('System: gamehub unmounted');
    }

    function toggle() { isOpen ? close() : open(); }

    document.addEventListener('click', function (e) {
        var el = e.target.closest && e.target.closest('[data-gamehub-open]');
        if (!el) return;
        e.preventDefault();
        open();
    });

    if (window.GH) window.GH.isOpen = false;

    /* 空闲时预取两个 CSS：手机没有 hover 预取，第一次点 GameHub 才不用等样式 */
    var warmCSS = function () { setTimeout(function () { try { ensureCSS(); } catch (e) {} }, 2000); };
    if (window.requestIdleCallback) window.requestIdleCallback(warmCSS, { timeout: 4500 }); else warmCSS();

    window.GameHubWarp = {
        open: open,
        close: close,
        toggle: toggle,
        isOpen: function () { return isOpen; },
        isLoaded: function () { return loaded; }
    };
})();
