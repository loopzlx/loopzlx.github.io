/* js/loaders/celeste.js —— 蔚蓝覆盖层（懒加载片段 + 脚本串行 + 生命周期）
   触发：MORE 菜单 / GameHub 卡片 data-celeste-open / `warp celeste`。 */
(function () {
    'use strict';

    var FRAG = 'html/celeste/celeste.html';
    var CSS = 'css/celeste.css';
    var SCRIPTS = [
        'js/celeste/celeste-core.js',
        'js/celeste/celeste-settings.js',
        'js/celeste/celeste-player.js',
        'js/celeste/celeste-entities.js',
        'js/celeste/celeste-level.js',
        'js/celeste/celeste-level-1a.js',
        'js/celeste/celeste-render.js',
        'js/celeste/celeste-sfx.js',
        'js/celeste/celeste-ui.js',
        'js/celeste/celeste-i18n.js',
        'js/celeste/celeste-idlemoves.js',
        'js/celeste/celeste-boot.js',
        'js/celeste/celeste-editor.js'
    ];
    var VER = '?v=27w53c';

    var loaded = false;
    var isOpen = false;
    var app = null;

    /* 强制横屏模块必须在「点击进游戏」之前就绪（全屏要趁这手用户手势），
       所以在 loader 载入时就预加载，而不是等片段构建时才拉 */
    if (!window.MobileLandscape) {
        var mlScript = document.createElement('script');
        mlScript.src = 'js/app/mobile-landscape.js' + VER;
        mlScript.onerror = function () { console.warn('[celeste] mobile-landscape 加载失败'); };
        document.head.appendChild(mlScript);
    }

    function $(s) { return document.querySelector(s); }

    function log(msg) {
        try {
            if (window.addLog) window.addLog(msg);
            document.dispatchEvent(new CustomEvent('celeste:log', { detail: msg }));
        } catch (e) {}
    }

    function ensureCSS() {
        if (document.querySelector('link[data-celeste-css]')) return;
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = CSS + VER;
        l.setAttribute('data-celeste-css', '1');
        document.head.appendChild(l);
    }

    /* 并行下载、按插入顺序执行（async=false）：以前是一个 onload 再插下一个，纯串行 RTT */
    function loadScripts() {
        return new Promise(function (resolve, reject) {
            var list = SCRIPTS.slice(), left = list.length, failed = null;
            if (!left) return resolve();
            list.forEach(function (f) {
                var s = document.createElement('script');
                s.src = f + VER;
                s.async = false;
                function step(ok) {
                    if (failed) return;
                    if (!ok) { failed = new Error(f); reject(failed); return; }
                    if (--left === 0) resolve();
                }
                s.onload = function () { step(true); };
                s.onerror = function () { step(false); };
                document.body.appendChild(s);
            });
        });
    }

    function build() {
        return fetch(FRAG, { cache: 'default' })   /* 交给 HTTP 缓存，省一次条件请求 */
            .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.text(); })
            .then(function (html) {
                var slot = $('#celeste-slot');
                if (!slot) throw new Error('#celeste-slot missing');
                slot.innerHTML = html;
                ensureCSS();
                return loadScripts();
            })
            .then(function () {
                app = new Celeste.App();
                app.init();
                loaded = true;
            });
    }

    function open() {
        if (isOpen) return;
        var layer = $('#celeste-layer');
        if (!layer) return;
        isOpen = true;
        document.body.classList.add('celeste-open');
        document.body.style.overflow = 'hidden';
        layer.classList.add('is-open');
        layer.setAttribute('aria-hidden', 'false');
        var cmd = document.getElementById('danmaku-input');
        if (cmd) cmd.blur();
        /* 手机：趁着这手点击的用户手势，直接全屏 + 锁横屏（安卓）；iOS 退化成旋转提示 */
        if (window.MobileLandscape) window.MobileLandscape.enter(layer);

        if (loaded) {
            app.start();
            app.setThemeByDom();
            app.resize();
            log('CELESTE · 继续');
            return;
        }
        build().then(function () {
            app.start();
            app.setThemeByDom();
            app.resize();
        }).catch(function (err) {
            console.error('[celeste]', err);
            log('Error: celeste 载入失败');
            close();
        });
    }

    function close() {
        if (!isOpen) return;
        isOpen = false;
        var layer = $('#celeste-layer');
        if (layer) {
            layer.classList.remove('is-open');
            layer.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('celeste-open');
        document.body.style.overflow = '';
        if (app && app.running) app.stop();
        if (window.MobileLandscape) window.MobileLandscape.exit();
        log('CELESTE · 已退出，回到主页');
    }

    function toggle() { isOpen ? close() : open(); }

    document.addEventListener('click', function (e) {
        var el = e.target.closest && e.target.closest('[data-celeste-open]');
        if (!el) return;
        e.preventDefault();
        closeMobileMenu();
        open();
    });

    function closeMobileMenu() {
        var menu = document.getElementById('mobile-menu');
        if (menu) { menu.classList.add('hidden'); menu.classList.remove('flex'); }
        var mt = document.getElementById('menu-toggle');
        if (mt) { mt.innerHTML = '<i class="fas fa-bars"></i>'; mt.setAttribute('aria-expanded', 'false'); }
    }

    /* 空闲时预取样式（手机没有 hover 预取） */
    var warmCSS = function () { setTimeout(function () { try { ensureCSS(); } catch (e) {} }, 2200); };
    if (window.requestIdleCallback) window.requestIdleCallback(warmCSS, { timeout: 4600 }); else warmCSS();

    window.CelesteWarp = {
        open: open,
        close: close,
        toggle: toggle,
        isOpen: function () { return isOpen; },
        isLoaded: function () { return loaded; },
        app: function () { return app; }
    };
    /* 站点其它模块（GameHub 卡片等）也可直接调用 */
    window.openCeleste = open;
})();
