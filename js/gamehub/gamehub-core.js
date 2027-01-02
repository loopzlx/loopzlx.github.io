/* gamehub-core.js —— GameHub 骨架：视图切换 / 顶栏 / 主题色 / 全屏手势 / 中英切换 / 提示 */
(function () {
    'use strict';

    var GH = window.GH = window.GH || {};
    GH.isOpen = false;
    GH.view = 'hub';

    function $(id) { return document.getElementById(id); }
    GH.$ = $;

    GH.views = { hub: 'gh-hub', toy: 'gh-toy', wasm: 'gh-wasm', g2048: 'gh-g2048', mines: 'gh-mines', snake: 'gh-snake', brain: 'gh-brain', reflex: 'gh-reflex' };

    /* ---------------- 主题色：跟随主页主题变量 ---------------- */
    var colorCache = null, colorKey = '';

    GH.colors = function (force) {
        /* 站点主题类挂在 <html> 上（:root），body 上没有，两者一起做缓存键 */
        var key = (document.documentElement.className || '') + '|' + (document.body.className || '');
        if (colorCache && !force && key === colorKey) return colorCache;
        colorKey = key;
        function v(name, fb) {
            try {
                var s = getComputedStyle(document.body || document.documentElement).getPropertyValue(name);
                s = (s || '').trim();
                return s || fb;
            } catch (e) { return fb; }
        }
        colorCache = {
            primary: v('--primary', '#8a2be2'),
            secondary: v('--secondary', '#ff69b4'),
            text: v('--text-main', '#f0f4f8'),
            muted: v('--text-muted', '#a78bcc'),
            bg: v('--bg-base', '#050208'),
            line: v('--glass-border', 'rgba(138,43,226,.35)')
        };
        return colorCache;
    };

    /* 主题切换后让 canvas 类游戏重刷配色 */
    function refreshTheme() {
        GH.colors(true);
        if (GH.Snake && GH.Snake.onTheme) GH.Snake.onTheme();
        if (GH.G2048 && GH.G2048.onTheme) GH.G2048.onTheme();
    }
    GH.refreshTheme = refreshTheme;
    /* 站点切主题时会改 <html> 的 class：监听一下，覆盖层开着也能跟着变 */
    var lastThemeClass = document.documentElement.className;
    setInterval(function () {
        var now = document.documentElement.className;
        if (now !== lastThemeClass) {
            lastThemeClass = now;
            refreshTheme();
            if (GH.i18n && GH.i18n.apply) GH.i18n.apply();
        }
    }, 800);

    /* MADELINE 的引擎是 496KB 单文件：点了卡才开始搬会白一屏。
       在卡片墙停够 3 秒后，趁浏览器空闲预取一次（同源 link prefetch → 进 HTTP 缓存，不进预缓存清单）。
       两条地址必须跟页面真正请求的一模一样（html 带版本串、引擎带内容哈希），
       否则等于多下一份 496KB；省流模式与 2G 直接跳过。只做一次，失败也无所谓。 */
    var mdPrefetched = false;
    function prefetchMadeline() {
        if (mdPrefetched) return;
        mdPrefetched = true;
        var c = navigator.connection || {};
        if (c.saveData || /^(slow-)?2g$/.test(String(c.effectiveType || ''))) return;
        var t = (GH.toys || {})['madeline'];
        if (!t) return;
        [[t.url, ''], [t.engine, 'script']].forEach(function (it) {
            if (!it[0]) return;
            var l = document.createElement('link');
            l.rel = 'prefetch';
            l.href = it[0];
            l.fetchPriority = 'low';   /* 真有人在玩别的游戏时，别跟它们抢带宽 */
            if (it[1]) l.as = it[1];
            document.head.appendChild(l);
        });
    }
    function scheduleMadelinePrefetch() {
        setTimeout(function () {
            if (document.visibilityState && document.visibilityState !== 'visible') return;
            if (window.requestIdleCallback) window.requestIdleCallback(prefetchMadeline, { timeout: 4000 });
            else prefetchMadeline();
        }, 3000);
    }

    GH.show = function (name) {
        if (!GH.views[name]) name = 'hub';
        if (name !== 'toy') GH.unloadToy();
        Object.keys(GH.views).forEach(function (k) {
            var v = $(GH.views[k]);
            if (v) v.classList.toggle('is-on', k === name);
        });
        GH.view = name;
        var app = $('gamehub-app');
        if (app) app.classList.toggle('is-toy', name === 'toy');   /* 玩 toy 时收起 GameHub 顶栏，把屏幕留给游戏 */
        var back = $('gh-top-back');
        if (back) back.style.display = name === 'hub' ? 'none' : '';
        if (name !== 'hub') { try { GH.log('OPEN · ' + name); } catch (e) {} }
        else scheduleMadelinePrefetch();   /* 停在卡片墙两秒后，趁空闲把 MADELINE 引擎先搬回来 */
        /* 只让当前游戏跑循环，其余停表 */
        if (GH.G2048 && GH.G2048.onShow) GH.G2048.onShow(name === 'g2048');
        if (GH.Mines && GH.Mines.onShow) GH.Mines.onShow(name === 'mines');
        if (GH.Snake && GH.Snake.onShow) GH.Snake.onShow(name === 'snake');
        if (GH.i18n && GH.i18n.apply) GH.i18n.apply();
    };

    var toastTimer = 0;
    GH.toast = function (msg) {
        var t = $('gh-toast');
        if (!t) return;
        t.textContent = msg;
        t.classList.add('is-on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 1600);
    };

    GH.log = function (msg) {
        var box = $('gh-log');
        if (!box) return;
        var line = document.createElement('div');
        var d = new Date();
        var p = function (n) { return (n < 10 ? '0' : '') + n; };
        line.textContent = '[' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '] ' + msg;
        box.insertBefore(line, box.firstChild);
        while (box.children.length > 30) box.removeChild(box.lastChild);
    };

    /* ---------------- 全屏手势：整块覆盖层都能滑动 / 点击转向 ----------------
       一次手势只发有限次方向（2048 一次一步，蛇一次一转向），避免一次滑动连跳好几格；
       鼠标拖拽与触屏走同一套 pointer 事件，桌面端同样可用。 */
    var G = GH.gesture = {
        active: false, ox: 0, oy: 0, sx: 0, sy: 0, id: -1, moved: false, t0: 0,
        axis: null, sent: 0, max: 1, first: 18, step: 44
    };

    function dirOf(dx, dy) {
        return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    }

    /* 当前游戏接收手势（扫雷用指针本身，不参与滑动） */
    function target() {
        if (!GH.isOpen) return null;
        if (GH.view === 'g2048') return GH.G2048;
        if (GH.view === 'snake') return GH.Snake;
        return null;
    }

    function ignoreStart(e) {
        var t = e.target;
        if (!t || !t.closest) return false;
        if (t.closest('#gamehub-app .gh-btn, #gamehub-app .gh-chip, #gamehub-app .gh-over, #gamehub-app .gh-card, #gamehub-app .gh-mine, #gamehub-app button, #gamehub-app input')) return true;
        return false;
    }

    function bindGesture() {
        var app = $('gamehub-app');
        if (!app) return;

        app.addEventListener('pointerdown', function (e) {
            if (!target() || ignoreStart(e)) return;
            G.active = true; G.moved = false; G.id = e.pointerId;
            G.ox = e.clientX; G.oy = e.clientY;
            G.sx = e.clientX; G.sy = e.clientY;
            G.axis = null; G.sent = 0;
            G.max = (GH.view === 'snake') ? 1 : 1;   /* 一次手势只给一步，防连跳 */
            G.t0 = performance.now();
            if (app.setPointerCapture && e.pointerId != null) {
                try { app.setPointerCapture(e.pointerId); } catch (err) {}
            }
        }, true);

        app.addEventListener('pointermove', function (e) {
            if (!G.active || e.pointerId !== G.id) return;
            var t = target();
            if (!t || !t.dir) return;
            if (G.sent >= G.max) return;
            var tdx = e.clientX - G.sx, tdy = e.clientY - G.sy;
            if (!G.axis) {
                if (Math.abs(tdx) < G.first && Math.abs(tdy) < G.first) return;
                G.axis = Math.abs(tdx) > Math.abs(tdy) ? 'x' : 'y';
            }
            var d = G.axis === 'x' ? tdx : tdy;
            if (Math.abs(d) < G.step) return;          /* 超过阈值才认一次 */
            t.dir(dirOf(tdx, tdy));
            G.sent++;
            G.moved = true;
        }, true);

        function end(e) {
            if (!G.active) return;
            if (e && e.pointerId != null && G.id >= 0 && e.pointerId !== G.id) return;
            G.active = false; G.id = -1; G.axis = null;
            var t = target();
            if (!t) return;
            /* 轻点（位移小、时间短）→ 交给游戏“点击转向 / 点到即走” */
            var moved = Math.abs((e && e.clientX != null ? e.clientX : G.sx) - G.sx) > G.first ||
                Math.abs((e && e.clientY != null ? e.clientY : G.sy) - G.sy) > G.first;
            if (!G.moved && !moved && t.tap && performance.now() - G.t0 < 500) t.tap(e ? e.clientX : G.sx, e ? e.clientY : G.sy);
        }
        app.addEventListener('pointerup', end, true);
        app.addEventListener('pointercancel', end, true);
    }

    /* ---------------- B 站 toy：官方页面原样内嵌 ----------------
       游戏在 bilibilitoy.com 上，跨域拿不到源码，所以用 iframe 把官方页拉进来；
       rhythm-vocaloid 的真实路径带发布哈希，B 站换版本时只改这里的 url 即可。 */
    GH.toys = {
        'celeste-bilibili': {
            name: 'CELESTE · BILIBILI',
            url: 'https://www.bilibilitoy.com/toy/celeste-bilibili/index.html'
        },
        /* 整页照搬的 madeline 复刻：本地文件，同源 iframe，可导入原版图集与 FMOD bank */
        'madeline': {
            name: 'MADELINE · 原版机制',
            nameEn: 'MADELINE · ORIGINAL MECHANICS',
            url: './html/celeste/madeline.html?v=27w53z',   /* 占位：build.mjs 统一换成当前版本，免得改了页面用户还吃旧缓存 */
            local: true,             /* 本地页面：不挂 B 站版权条，也不要那个「解锁」按钮 */
            detail: './html/projects/project-celeste.html',  /* 玩具栏上的「详情 ↗」：打通 GameHub 与作品页 */
            engine: './html/celeste/madeline.js?v=362e7e23bd'   /* 占位：build.mjs 换成引擎内容哈希，预取才不重复下载 */
        },
        'rhythm-vocaloid': {
            name: 'RHYTHM VOCALOID',
            url: 'https://www.bilibilitoy.com/toy/rhythm-vocaloid/18842483023872-v69959/index.html'
        }
    };
    GH.toy = '';

    var toySlowTimer = 0;
    function toyFrame() { return $('gh-toy-frame'); }
    function toyStage() { return $('gh-toy-stage'); }

    GH.unloadToy = function () {
        var f = toyFrame();
        if (f && f.getAttribute('src')) f.removeAttribute('src');   /* 停掉后台音乐 / 循环 */
        var st = toyStage();
        if (st) st.classList.remove('is-ready');
        clearTimeout(toySlowTimer);
        var load = $('gh-toy-load');
        if (load) { load.classList.remove('is-slow'); load.classList.remove('is-fail'); }
        GH.toy = '';
    };

    /* 载入横幅的文案：本地同源页 vs 外站 toy 两套；失败后可能被 toyFail 改过，重试/就绪时要还原 */
    function setToyCopy(local) {
        var load = $('gh-toy-load');
        if (!load) return;
        var lb = load.querySelector('b'), lt = load.querySelector('.gh-toy-load-tip');
        if (lb) lb.setAttribute('data-i18n', local ? 'toy.loadingLocal' : 'toy.loading');
        if (lt) lt.setAttribute('data-i18n', local ? 'toy.loadingTipLocal' : 'toy.loadingTip');
        var lh = document.querySelector('#gamehub-app .gh-toy-hint');
        if (lh) lh.setAttribute('data-i18n', local ? 'toy.hintLocal' : 'toy.hint');
        if (GH.i18n && GH.i18n.apply) GH.i18n.apply();
    }

    /* 载入失败：环停下、换成人话、露出重试 + 新标签，别留一片空白让人以为整站坏了。
       同源页（madeline）可以在设 src 前 HEAD 预检，CDN 边缘 5xx / 超时都能提前抓住；
       外站跨域拿不到状态，就靠 iframe 的 error 事件与页面自己 postMessage 兜。 */
    function toyFail() {
        var load = $('gh-toy-load');
        if (!load) return;
        load.classList.remove('is-slow');
        load.classList.add('is-fail');
        var lb = load.querySelector('b'), lt = load.querySelector('.gh-toy-load-tip');
        if (lb) lb.setAttribute('data-i18n', 'toy.loadFail');
        if (lt) lt.setAttribute('data-i18n', 'toy.loadFailTip');
        if (GH.i18n && GH.i18n.apply) GH.i18n.apply();
    }
    function toyReady() {
        var st = toyStage(), load = $('gh-toy-load');
        if (st) st.classList.add('is-ready');
        if (load) { load.classList.remove('is-slow'); load.classList.remove('is-fail'); }
        clearTimeout(toySlowTimer);
        var t = (GH.toys || {})[GH.toy];
        setToyCopy(!!(t && t.local));                     /* 失败后再起来的，把文案还原成「正在载入」 */
    }
    GH.toyFail = toyFail;
    GH.toyReady = toyReady;

    /* 变电站内页面自己报「世界起来了」：iframe 的 load 只表示文档到齐，
       真正可玩的时刻（进世界、画布起了）要靠这条消息，否则覆盖层要么关太早、要么白等。 */
    window.addEventListener('message', function (e) {
        if (!e || e.origin !== location.origin) return;
        var fr = toyFrame();
        if (!fr || e.source !== fr.contentWindow) return;
        var d = e.data || {};
        if (d.type === 'lzx-toy-ready') toyReady();
        else if (d.type === 'lzx-toy-error') toyFail();
    });

    GH.openToy = function (id) {
        var t = (GH.toys || {})[id];
        if (!t) return;
        GH.toy = id;
        var f = toyFrame(), st = toyStage(), title = $('gh-toy-title'), open = $('gh-toy-open');
        if (title) title.textContent = (document.documentElement.lang === 'en' && t.nameEn) ? t.nameEn : t.name;
        /* 玩具栏上的「详情」只在有对应作品页时才露面（MADELINE 有，B 站那几个没有） */
        var det = $('gh-toy-detail');
        if (det) {
            if (t.detail) { det.href = t.detail; det.hidden = false; }
            else { det.hidden = true; det.href = '#'; }
        }
        /* 本地整页（madeline）不显示 B 站那条版权说明 */
        var cred = document.querySelector('#gamehub-app .gh-toy-credit');
        if (cred) cred.style.display = t.local ? 'none' : '';
        var unl = document.getElementById('gh-toy-unlock');
        if (unl) unl.style.display = t.local ? 'none' : '';
        if (open) open.href = t.url;
        if (st) st.classList.remove('is-ready');
        var load = $('gh-toy-load'), loadOpen = $('gh-toy-load-open');
        if (load) load.classList.remove('is-slow');
        if (loadOpen) loadOpen.href = t.url;
        /* 本地整页（madeline）不走「拉 B 站资源」那句：换成站点自己的加载文案 */
        if (load) setToyCopy(!!t.local);
        if (f) {
            f.onload = function () {
                if (st) st.classList.add('is-ready');
                if (load) { load.classList.remove('is-slow'); load.classList.remove('is-fail'); }
                clearTimeout(toySlowTimer);
            };
            f.onerror = function () { if (GH.toy === id) toyFail(); };
            if (t.local) {
                /* 同源页立刻开下：HEAD 只当「边缘 5xx 时提前给重试」的探测，绝不能挡在 src 前面
                   —— 一旦这条 HEAD 排队（单线程静态服务 / 弱网），整块页面会白等几十秒 */
                f.src = t.url;
                /* HEAD 只用来「早点给结论」：边缘 5xx / 断网时还来得及换成重试，不用干等 iframe。
                   iframe 自己 load 成功的话会把 is-fail 清掉，所以这里误判也能自愈。 */
                var probeFail = function () {
                    if (GH.toy !== id) return;
                    var stp = toyStage();
                    if (stp && !stp.classList.contains('is-ready')) toyFail();
                };
                fetch(t.url, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
                    if (!(r && r.ok)) probeFail();
                }).catch(probeFail);
            } else {
                f.src = t.url;                                          /* 不加 ?v=：外站地址原样使用 */
            }
        }
        /* 本地同源页正常一两秒就出来，3 秒没动静就算慢；外站要拉 B 站资源，给 8 秒 */
        clearTimeout(toySlowTimer);
        toySlowTimer = setTimeout(function () {
            if (GH.view === 'toy' && load && !load.classList.contains('is-fail')) load.classList.add('is-slow');
        }, t.local ? 3000 : 8000);
        GH.show('toy');
        GH.log('TOY · ' + id);
    };

    GH.reloadToy = function () {
        var t = (GH.toys || {})[GH.toy];
        var f = toyFrame(), st = toyStage();
        if (!t || !f) return;
        if (st) st.classList.remove('is-ready');
        var load = $('gh-toy-load');
        if (load) { load.classList.remove('is-slow'); load.classList.remove('is-fail'); }
        setToyCopy(!!t.local);                            /* 重试：把失败文案换回「正在载入」再拉一次 */
        clearTimeout(toySlowTimer);
        toySlowTimer = setTimeout(function () {
            if (GH.view === 'toy' && load && !load.classList.contains('is-fail')) load.classList.add('is-slow');
        }, t.local ? 3000 : 8000);
        f.src = 'about:blank';
        setTimeout(function () { f.src = t.url; }, 80);
        GH.log('TOY · reload');
    };

    GH.toyFullscreen = function () {
        var st = toyStage();
        if (!st) return;
        var go = st.requestFullscreen || st.webkitRequestFullscreen || st.msRequestFullscreen;
        if (!go) { st.classList.toggle('is-full'); return; }
        try {
            var p = go.call(st);
            if (p && p.then) p.then(function () {
                /* 手机全屏后顺手锁横屏，失败就算了（桌面浏览器不支持） */
                try {
                    if (screen.orientation && screen.orientation.lock) {
                        var q = screen.orientation.lock('landscape');
                        if (q && q.catch) q.catch(function () {});
                    }
                } catch (e) {}
            }).catch(function () { GH.toast('FULLSCREEN BLOCKED'); });
        } catch (e) { st.classList.toggle('is-full'); }
    };

    /* ---------------- Toy 前置条件说明弹层 ---------------- */
    function toggleUnlock(on) {
        var box = $('gh-unlock');
        if (!box) return;
        if (on) { box.hidden = false; requestAnimationFrame(function () { box.classList.add('is-on'); }); }
        else { box.classList.remove('is-on'); setTimeout(function () { box.hidden = true; }, 160); }
    }
    function copyUnlock() {
        var pre = $('gh-unlock-code'), btn = $('gh-unlock-copy');
        if (!pre) return;
        var text = pre.textContent || '';
        var done = function () {
            if (!btn) return;
            var old = btn.textContent;
            btn.textContent = '✓ ' + (GH.i18n && GH.i18n.t ? (GH.i18n.t('unlock.copied') || 'Copied') : 'Copied');
            setTimeout(function () { btn.textContent = old; }, 1600);
        };
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done, function () { legacy(); });
                return;
            }
        } catch (e) {}
        legacy();
        function legacy() {
            try {
                var ta = document.createElement('textarea');
                ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select();
                document.execCommand('copy'); document.body.removeChild(ta); done();
            } catch (e) { GH.toast && GH.toast('COPY FAILED'); }
        }
    }
    GH.copyUnlock = copyUnlock;
    GH.toggleUnlock = toggleUnlock;

    /* ---------------- 顶栏 / 卡片（事件委托：DOM 被重建也不会丢绑定） ---------------- */
    function bindTop() {
        var app = $('gamehub-app');
        if (!app) return;
        app.addEventListener('click', function (e) {
            var t = e.target;
            if (!t || !t.closest) return;
            var el = t.closest('#gamehub-app .gh-card, #gamehub-app button, #gamehub-app a');
            if (!el) return;
            /* B 站 toy 卡片：官方页内嵌打开 */
            var toyEl = t.closest('#gamehub-app [data-toy]');
            if (toyEl) {
                GH.openToy(toyEl.getAttribute('data-toy'));
                return;
            }
            /* 独立覆盖层入口（osu! / Celeste）：先关 GH 再拉那一层 */
            if (t.closest('#gamehub-app [data-osu-open]')) {
                if (window.GameHubWarp && window.GameHubWarp.close) window.GameHubWarp.close();
                /* osu 的 loader 在 document 上委托 data-osu-open，冒泡后会自己拉起，这里只负责收起 GameHub */
                return;
            }
            if (el.classList.contains('gh-card')) {
                var g = el.getAttribute('data-game');
                if (g) GH.show(g);
                return;
            }
            var id = el.id;
            if (id === 'gh-theme') {
                if (window.CyberTheme && window.CyberTheme.next) {
                    var tn = window.CyberTheme.next();
                    try { GH.log('THEME · ' + String(tn).replace('theme-', '')); } catch (e) {}
                }
                return;
            }
            if (id === 'gh-lang') { if (GH.i18n) GH.i18n.toggle(); return; }
            if (id === 'gh-toy-back') { GH.show('hub'); return; }
            if (id === 'gh-toy-reload') { GH.reloadToy(); return; }
            if (id === 'gh-toy-load-retry') { GH.reloadToy(); return; }
            if (id === 'gh-toy-full') { GH.toyFullscreen(); return; }
            if (id === 'gh-toy-unlock') { toggleUnlock(true); return; }
            if (id === 'gh-unlock-x') { toggleUnlock(false); return; }
            if (id === 'gh-unlock-copy') { copyUnlock(); return; }
            if (t.closest('#gh-unlock') && !t.closest('.gh-unlock-card')) { toggleUnlock(false); return; }
            if (id === 'gh-top-home') {
                if (window.GameHubWarp && window.GameHubWarp.close) window.GameHubWarp.close();
                return;
            }
            if (id === 'gh-top-back') {
                if (GH.view === 'hub') {
                    if (window.GameHubWarp && window.GameHubWarp.close) window.GameHubWarp.close();
                } else GH.show('hub');
            }
        });
    }

    GH.boot = function () {
        if (GH.booted) return;
        GH.booted = true;
        GH.colors(true);
        if (GH.i18n) GH.i18n.load();
        bindTop();
        bindGesture();
        if (GH.G2048 && GH.G2048.boot) GH.G2048.boot();
        if (GH.Mines && GH.Mines.boot) GH.Mines.boot();
        if (GH.Snake && GH.Snake.boot) GH.Snake.boot();
        if (GH.Wasm && GH.Wasm.boot) GH.Wasm.boot();
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') { var ub = $('gh-unlock'); if (ub && !ub.hidden) { toggleUnlock(false); return; } }
            if (!GH.isOpen) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                if (GH.view === 'hub') {
                    if (window.GameHubWarp && window.GameHubWarp.close) window.GameHubWarp.close();
                } else GH.show('hub');
            }
        });
        GH.show('hub');
        GH.log('GameHub ready · 3 games + 2 toys');
    };

    /* 每次打开时刷新主题色（站点可能已切主题） */
    GH.onOpen = function () {
        refreshTheme();
        if (GH.i18n) GH.i18n.apply();
        GH.show('hub');
    };
})();
