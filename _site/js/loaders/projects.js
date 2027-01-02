/* js/loaders/projects.js —— Projects 覆盖层（不跳转页面，用同源 iframe 内嵌 html/projects/projects.html）
   触发：终端 /projects、More 菜单「All Projects」、任意带 data-projects-open 的入口。
   与 blog 覆盖层同一套结构：New tab ↗ 在右上角，Esc / ✕ / iframe 内返回都能关。 */
(function () {
    'use strict';

    var SRC = 'html/projects/projects.html';
    var isOpen = false;
    var iframe = null;

    function $(s) { return document.querySelector(s); }

    function ensureFrame() {
        var slot = $('#projects-slot');
        if (!slot) return null;
        if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.title = 'LOOPZLX Projects';
            iframe.setAttribute('allow', 'clipboard-write');
            iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:var(--bg-base,#050208)';
            iframe.src = 'about:blank';
            slot.appendChild(iframe);
        }
        return iframe;
    }

    function open(hash) {
        var layer = $('#projects-layer');
        var f = ensureFrame();
        if (!layer || !f) return;
        if (hash) {
            f.src = SRC + '#' + String(hash).replace(/^#/, '');
            f.setAttribute('data-src-set', '1');
        } else if (!f.src || f.src === 'about:blank' || f.getAttribute('data-src-set') !== '1') {
            f.src = SRC;
            f.setAttribute('data-src-set', '1');
        }
        if (isOpen) { layer.classList.add('is-open'); return; }
        isOpen = true;
        layer.classList.add('is-open');
        layer.setAttribute('aria-hidden', 'false');
        document.body.classList.add('projects-open');
        document.body.style.overflow = 'hidden';
        var cmd = document.getElementById('danmaku-input');
        if (cmd && cmd.blur) cmd.blur();
        if (window.addLog) window.addLog('System: projects mounted (in-page)');
    }

    function close() {
        if (!isOpen) return;
        isOpen = false;
        var layer = $('#projects-layer');
        if (layer) {
            layer.classList.remove('is-open');
            layer.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('projects-open');
        document.body.style.overflow = '';
        if (window.addLog) window.addLog('System: projects unmounted');
    }

    function toggle() { isOpen ? close() : open(); }

    document.addEventListener('click', function (e) {
        var el = e.target.closest && e.target.closest('[data-projects-open]');
        if (!el) return;
        /* 首页之外的页面没有这个层：放行 href，整页打开作品页 */
        if (!$('#projects-layer')) return;
        e.preventDefault();
        open(el.getAttribute('data-projects-hash') || '');
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && isOpen) {
            var tg = (e.target.tagName || '').toLowerCase();
            if (tg !== 'input' && tg !== 'textarea') close();
        }
    });

    document.addEventListener('click', function (e) {
        var el = e.target.closest && e.target.closest('[data-projects-close]');
        if (!el) return;
        e.preventDefault();
        close();
    });

    window.addEventListener('message', function (e) {
        if (e.origin !== location.origin) return;
        if (e.data && e.data.type === 'lzx-overlay-close') close();
    });

    window.ProjectsWarp = { open: open, close: close, toggle: toggle, isOpen: function () { return isOpen; } };
})();
