/* load.html 启动加载器 + 失败页 + 首屏注入（原内联脚本，外置以配合 CSP script-src 'self'） */
/* 加载动画：等 DOM 注入 + 脚本链 + window.load + 字体 + 首屏图片全部就绪才退出（最长 15s 兜底，避免卡死） */
(function () {
    var t0 = Date.now(), flags = { load: document.readyState === 'complete', chain: false, fonts: false }, done = false;
    /* 只等首屏（非懒加载）图片：以前连懒加载图都等，图多时会白屏很久 */
    function imgsReady() {
        var im = document.querySelectorAll('#app img:not([loading="lazy"])');
        for (var i = 0; i < im.length; i++) if (!im[i].complete) return false;
        return true;
    }
    /* 锁滚动加固：html.lzx-booting{overflow:hidden} 在 iOS Safari（以及部分安卓浏览器）拦不住触摸滚动，
       用户在加载动画上滑一下，门帘一掀就落在页面中间。这里再叠一层 body fixed + 手势拦截，解锁时把位置还回去。 */
    var lockY = 0, bodyStyled = false;
    function stopScroll(e) {
        if (done) return;
        if (e.cancelable) e.preventDefault();
    }
    function lockScroll() {
        /* 本脚本在 head 里同步执行，那时 <body> 还没建出来；直接 lock 会空跑一次（曾经就是这样：
           body 为 null → 直接 return → 加载动画期间照旧能滑）。所以 body 就绪前先不动，等 DOMContentLoaded 再补。 */
        if (done || bodyStyled) return;
        try {
            lockY = window.pageYOffset || document.documentElement.scrollTop || 0;
            var b = document.body; if (!b) return;
            b.style.position = 'fixed';
            b.style.top = (-lockY) + 'px';
            b.style.left = '0'; b.style.right = '0';
            b.style.width = '100%';
            bodyStyled = true;
            window.addEventListener('touchmove', stopScroll, { passive: false });
            window.addEventListener('wheel', stopScroll, { passive: false });
        } catch (e) {}
    }
    function unlock() {
        document.documentElement.classList.remove('lzx-booting');
        window.removeEventListener('touchmove', stopScroll, { passive: false });
        window.removeEventListener('wheel', stopScroll, { passive: false });
        if (bodyStyled) {
            bodyStyled = false;
            var b = document.body;
            if (b) {
                b.style.position = ''; b.style.top = ''; b.style.left = '';
                b.style.right = ''; b.style.width = '';
            }
            try { window.scrollTo({ top: lockY, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, lockY); }
        }
    }
    /* 注意顺序：上面的 var（bodyStyled 等）先初始化，再上锁——否则声明语句会把刚置上的标记又刷回 false */
    lockScroll();
    /* body 还没出来就等 DOMContentLoaded 补一次；另外再兜一次（有的浏览器 DCL 会早于 body 完成解析） */
    if (!bodyStyled) {
        document.addEventListener('DOMContentLoaded', lockScroll);
        setTimeout(lockScroll, 30);
    }
    function finish() {
        if (done) return; done = true;
        unlock();
        var el = document.getElementById('lzx-boot'); if (!el) return;
        el.classList.add('is-out'); setTimeout(function () { el.remove(); }, 600);
        document.documentElement.classList.add('lzx-ready');
    }
    function check() {
        if (done) return;
        /* window.load 与「首屏图就绪」二选一：load 会等全部非懒加载资源，慢图不该拖住整个首屏 */
        if (flags.chain && flags.fonts && (flags.load || imgsReady())) {
            var wait = Math.max(0, 450 - (Date.now() - t0)); setTimeout(finish, wait);
        }
    }
    window.__lzxBoot = { ok: false, chain: function () { flags.chain = true; window.__lzxBoot.ok = true; check(); }, check: check };
    if (!flags.load) window.addEventListener('load', function () { flags.load = true; check(); });
    /* 字体最多等 1.2s：font-display: swap 已经能先出字，没必要为了换字体把首屏按住 */
    var fontsMarked = false;
    function markFonts() { if (fontsMarked) return; fontsMarked = true; flags.fonts = true; check(); }
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(markFonts);
    setTimeout(markFonts, 700);   /* 字体最多再等 0.7s，没到就先上系统字体（swap），不拖住进站 */
    setInterval(function () { if (!done) check(); }, 300);
    /* 9s 还在转：补一句提示。15s 还没就绪：不再干等，直接进失败页（带重试） */
    setTimeout(function () {
        if (done) return;
        var el = document.getElementById('lzx-boot');
        if (el && !el.querySelector('.lzx-skel-slow')) {
            var tip = document.createElement('span');
            tip.className = 'lzx-skel-slow';
            tip.textContent = '网络有点慢，仍在加载… / Still loading…';
            el.appendChild(tip);
        }
    }, 9000);
    /* 兜底：任何异常都不该让页面一直锁着滚不动 */
    setTimeout(function () { unlock(); }, 8000);
    setTimeout(function () {
        if (done) return;
        if (window.__lzxBoot && window.__lzxBoot.ok) finish();
        else showError('timeout · assets not ready');
    }, 15000);
})();

/* 加载失败页：和 404.html 同一套气质——居中、等宽、几行字、一条细线，不上霓虹 / 扫描线 / glitch。
   内联全部样式，因为这时候 css 本身可能就没回来。 */
function showError(msg) {
    var root = document.documentElement;
    root.classList.remove('lzx-booting');
    root.classList.remove('lzx-ready');
    /* 加载期 body 可能是 fixed（锁滚动），失败页必须能滚 */
    try {
        var b0 = document.body;
        b0.style.position = ''; b0.style.top = ''; b0.style.left = '';
        b0.style.right = ''; b0.style.width = '';
        window.scrollTo(0, 0);
    } catch (e) {}
    document.body.className = '';
    var pref = '';
    try { pref = localStorage.getItem('lzx.lang') || ''; } catch (e) {}
    if (pref !== 'zh' && pref !== 'en') pref = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }
    document.body.innerHTML =
        '<style>' +
        ':root{color-scheme:light dark}' +
        'html,body{height:100%}' +
        'body{margin:0;background:#fff;color:#0a0a0a;padding:24px;text-align:center;' +
        'font:16px/1.7 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
        'display:flex;align-items:center;justify-content:center;-webkit-text-size-adjust:100%}' +
        '@media (prefers-color-scheme:dark){body{background:#050507;color:#ececf1}}' +
        '.fl{max-width:520px}' +
        '.fl mark{display:block;background:none;color:inherit;font-weight:700;font-size:92px;line-height:1;letter-spacing:-4px}' +
        '.fl p{margin:14px 0 0}' +
        '.fl code{font-size:12px;opacity:.55;word-break:break-all;font-family:inherit}' +
        '.fl hr{width:180px;border:0;border-top:1px solid currentColor;opacity:.22;margin:20px auto}' +
        '.fl small{display:block;opacity:.55;font-size:11.5px;line-height:1.65}' +
        '.fl a,.fl button{font:inherit;color:inherit;text-decoration:underline}' +
        '.fl [hidden]{display:none!important}' +
        '.fl button{background:none;border:0;padding:0;cursor:pointer}' +
        '</style>' +
        '<div class="fl">' +
        '<mark aria-hidden="true">!</mark>' +
        '<p><span data-l="zh">页面没加载出来。</span><span data-l="en">The page didn&rsquo;t load.</span></p>' +
        '<p><code>' + esc(msg) + '</code></p>' +
        '<p><button type="button" id="fl-retry"><b data-l="zh">重试</b><b data-l="en">Retry</b></button>' +
        '&nbsp;·&nbsp;<a href="https://loopzlx.vercel.app/" data-l="zh">打开镜像站</a>' +
        '<a href="https://loopzlx.vercel.app/" data-l="en">Mirror site</a></p>' +
        '<hr>' +
        '<small data-l="zh">多半是 GitHub Pages 波动。等十几秒再点重试，或用镜像站。</small>' +
        '<small data-l="en">Usually a GitHub Pages hiccup. Retry in a few seconds, or use the mirror.</small>' +
        '</div>';
    function apply(l) {
        root.lang = l === 'zh' ? 'zh-CN' : 'en';
        document.title = l === 'zh' ? '加载失败 · LOOPZLX' : 'Load failed · LOOPZLX';
        Array.prototype.forEach.call(document.body.querySelectorAll('[data-l]'), function (n) {
            n.hidden = n.getAttribute('data-l') !== l;
        });
    }
    document.body.addEventListener('click', function (e) {
        var t = e.target;
        if (t && t.closest && t.closest('#fl-retry')) location.reload();
    });
    apply(pref);
}

/* 首页片段带 ?v= 版本串，版本变了 URL 就变，所以交给浏览器正常缓存（default）而不是每次都协商：
   回访时能直接吃缓存，省一个往返；no-cache 只在没缓存时才有意义。 */
fetch('html/home/home.html?v=27w53t', { cache: 'default' })
  .then(r => {
      if(!r.ok) throw new Error('html/home/home.html · HTTP ' + r.status);
      return r.text();
  })
  .then(html => {
      document.getElementById('app').innerHTML = html;
      
      /* 首屏脚本只拉两个包：core（主页各模块 + 主程序 + ⌘K）、loaders（音游 / 游戏中心 / 蔚蓝 / 工具 / 博客）
         原来 13 个脚本串行追加，手机上光排队就吃掉几百毫秒；源码仍在 js/app、js/loaders，改完 npm run build 重拼 */
      const coreScript = document.createElement('script');
      coreScript.src = 'js/bundles/core.js?v=27w53t';
      coreScript.onerror = () => showError('js/bundles/core.js · failed');
      coreScript.onload = () => {
          /* 首屏就绪以 core 为准：首页各模块、主程序、导航、播放器都在这个包里。
             loaders 只有点开音游 / 游戏中心 / 蔚蓝 / 工具时才用得上，以前把它也串在门禁上，
             慢网下这 11KB 排在队尾，实测能把首屏从 2.2s 拖到 3.7s。 */
          if (window.__lzxBoot) window.__lzxBoot.chain();
          /* 首帧之后再把「频谱 / 主题菜单 / 离线小标 / 存档码 / 计数」补上：
             这些不影响第一屏能不能看，晚 1 秒加载换来首屏少一个 100KB+ 的包。
             以前这一步挂在 loaders.onload 上，loaders 一慢，计数和频谱跟着一起晚。 */
          var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 900); };
          idle(function () {
              var extra = document.createElement('script');
              extra.src = 'js/bundles/deferred.js?v=27w53t';
              extra.onerror = () => console.warn('[deferred] 增强包加载失败，频谱 / 存档码跳过');
              document.body.appendChild(extra);
          });
          const loaderScript = document.createElement('script');
          loaderScript.src = 'js/bundles/loaders.js?v=27w53t';
          loaderScript.onerror = () => console.warn('[loaders] 模块包加载失败，音游 / 游戏中心 / 工具跳过');
          loaderScript.onload = () => {};
          document.body.appendChild(loaderScript);
      };
      document.body.appendChild(coreScript);
  })
  .catch(err => {
      console.error(err);
      showError(err.message);
  });
