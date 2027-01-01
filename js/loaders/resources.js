/* js/loaders/resources.js —— 资源库覆盖层懒加载控制器（不跳转页面）
   触发：`warp resources` / 任意带 data-resources-open 的入口。
   DOM 在 html/home/home.html（#resources-layer），样式 css/resources.css 首次打开时才加载；
   资源页（html/resources/tg-drive.html）放在 iframe 里，点进去才设置 src。 */
(function () {
    'use strict';

    var CSS_PATH = 'css/resources.css';
    var layer = document.getElementById('resources-layer');
    if (!layer) return;

    var home = document.getElementById('rs-home');
    var backBtn = document.getElementById('rs-back');
    var extBtn = document.getElementById('rs-ext');
    var views = {};
    layer.querySelectorAll('.rs-view').forEach(function (v) { views[v.dataset.view] = v; });

    var cssReady = null;
    var opened = false;
    var current = null;     // 当前打开的资源名，null = 在首页
    var lastFocus = null;   // 打开前焦点在哪，关闭时还回去

    function loadCss() {
        if (cssReady) return cssReady;
        cssReady = new Promise(function (res) {
            var l = document.createElement('link');
            l.rel = 'stylesheet'; l.href = CSS_PATH;
            l.onload = l.onerror = function () { res(); };
            document.head.appendChild(l);
        });
        return cssReady;
    }

    /* 一次只开一个覆盖层：进资源库前把别的模块收起来 */
    function closeOthers() {
        try {
            if (window.ToolsWarp && window.ToolsWarp.isOpen && window.ToolsWarp.isOpen()) window.ToolsWarp.close();
            if (window.GameHubWarp && window.GameHubWarp.isOpen && window.GameHubWarp.isOpen()) window.GameHubWarp.close();
            if (window.OsuWarp && window.OsuWarp.isOpen && window.OsuWarp.isOpen()) window.OsuWarp.close();
        } catch (e) {}
    }

    function show(name) {
        current = name || null;
        home.hidden = !!current;
        backBtn.hidden = !current;
        Object.keys(views).forEach(function (k) { views[k].hidden = k !== current; });
        if (current) {
            var f = views[current].querySelector('iframe');
            if (f && f.dataset.src && f.getAttribute('src') !== f.dataset.src) {
                f.src = f.dataset.src;
                f.addEventListener('load', function once() {
                    f.removeEventListener('load', once);
                    try { f.focus(); if (f.contentWindow) f.contentWindow.focus(); } catch (e) {}
                });
            }
            /* 顶栏「新标签页」：只在某个资源打开时出现，指向该资源自己的独立页面 */
            if (extBtn && f && f.dataset.src) { extBtn.href = f.dataset.src; extBtn.hidden = false; }
        } else if (extBtn) {
            extBtn.hidden = true;
            extBtn.removeAttribute('href');
        }
        if (opened) {
            if (current) { try { backBtn.focus({ preventScroll: true }); } catch (e) {} }
            else focusFirst();
        }
    }

    function open(resource) {
        if (!opened) lastFocus = document.activeElement;
        closeOthers();
        loadCss().then(function () {
            opened = true;
            layer.classList.add('is-open');
            layer.setAttribute('aria-hidden', 'false');
            document.body.classList.add('resources-open');
            show(resource && views[resource] ? resource : null);
            focusFirst();
        });
    }

    function close() {
        if (!opened) return;
        opened = false;
        layer.classList.remove('is-open');
        layer.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('resources-open');
        if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
        lastFocus = null;
    }

    /* 焦点锁在面板里：Tab 在首尾循环；打开时先落到第一个可聚焦元素 */
    function focusables() {
        return Array.prototype.slice.call(layer.querySelectorAll(
            'a[href], button:not([hidden]), iframe, input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )).filter(function (el) { return !el.hidden && el.getClientRects().length > 0; });
    }
    function focusFirst() {
        var list = focusables();
        if (list.length) { try { list[0].focus({ preventScroll: true }); return; } catch (e) {} }
        layer.focus({ preventScroll: true });
    }

    document.addEventListener('click', function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('[data-resources-open]')) {
            e.preventDefault();
            var mm = document.getElementById('mobile-menu');
            if (mm && !mm.classList.contains('hidden')) mm.classList.add('hidden');
            open();
            return;
        }
        if (!opened) return;
        var card = t.closest('.rs-card');
        if (card) return show(card.dataset.resource);
        if (t.closest('#rs-back')) return show(null);
        if (t.closest('#rs-close')) return close();
    });

    document.addEventListener('keydown', function (e) {
        if (!opened) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            if (current) show(null);
            else close();
            return;
        }
        if (e.key !== 'Tab') return;
        var list = focusables();
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1], active = document.activeElement;
        if (e.shiftKey) {
            if (active === first || !layer.contains(active)) { e.preventDefault(); last.focus(); }
        } else if (active === last || !layer.contains(active)) {
            e.preventDefault(); first.focus();
        }
    });

    window.ResourcesWarp = {
        open: open,
        close: close,
        openResource: function (n) { open(n); },
        isOpen: function () { return opened; }
    };

    /* 空闲时先把 resources.css 拉下来：手机没有 hover 预取，第一次点「资源库」不用等样式 */
    var warm = function () { setTimeout(function () { loadCss(); }, 1800); };
    if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 4500 }); else warm();
})();
