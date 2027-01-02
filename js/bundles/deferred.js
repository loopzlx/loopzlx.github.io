/* LOOPZLX bundle:deferred v28w01f — 由 tools/build-bundles.mjs 生成，别手改。
   源码：js/app/ui/achievements.js、js/app/rum.js、js/app/oauth.js、js/app/stats.js、js/app/ui/effects.js、js/app/preload.js、js/app/savecode.js、js/app/qch.js、js/app/ui/cmdk.js */
/* ==== js/app/ui/achievements.js ==== */
/* achievements.js —— 跨模块成就系统
   任何模块只要调 window.LZXAch.unlock('osu-s') 就记一条，右下角弹终端风格提示条。
   记录存在 localStorage 的 lzx.ach.v1，不依赖后端。 */
(function () {
  'use strict';

  var KEY = 'lzx.ach.v1';

  var DEFS = [
    { id: 'first-warp', icon: '◇', zh: '初次跃迁', en: 'First Jump', desc: '打开任意一个覆盖层', descEn: 'Open any overlay' },
    { id: 'all-warp', icon: '◈', zh: '双界通游', en: 'Both Portals', desc: 'osu! / gamehub 各打开过一次', descEn: 'Visit osu! and gamehub at least once each' },
    { id: 'osu-s', icon: 'S', zh: 'S 级演奏', en: 'S Rank', desc: 'osu! 任一模式拿到 S', descEn: 'Get an S rank in any osu! mode' },
    { id: 'osu-ss', icon: '✸', zh: '完美节拍', en: 'SS Rank', desc: 'osu! 拿到 SS / SS+', descEn: 'Get SS or SS+ in osu!' },
    { id: 'osu-import', icon: '⇣', zh: '自带谱面', en: 'Bring Your Own', desc: '导入一首自己的 .osu / .osz', descEn: 'Import your own .osu / .osz beatmap' },
    { id: 'gh-2048', icon: '▣', zh: '2048', en: '2048', desc: '2048 合成出 2048', descEn: 'Merge your way up to the 2048 tile' },
    { id: 'gh-sweep', icon: '✱', zh: '扫雷老兵', en: 'Sweeper', desc: '通关一局扫雷', descEn: 'Win a game of minesweeper' },
    { id: 'gh-snake-20', icon: '≈', zh: '长蛇', en: 'Long Snake', desc: '贪吃蛇吃到 20 分', descEn: 'Reach 20 points in snake' },
    { id: 'terminal-10', icon: '>', zh: '终端常客', en: 'Terminal Regular', desc: '在终端里敲过 10 条命令', descEn: 'Run 10 commands in the terminal' },
    { id: 'quiet-listener', icon: '▮', zh: '静默听众', en: 'Quiet Listener', desc: '听完那条没有广播的频道', descEn: 'Hear the channel that was never broadcast' },
    { id: 'night-owl', icon: '☾', zh: '夜猫子', en: 'Night Owl', desc: '凌晨 0–5 点还在站里', descEn: 'Be on the site between midnight and 5 AM' },
    { id: 'osu-four-modes', icon: '四', zh: '全模式玩家', en: 'All Modes', desc: '分别启动 osu!、taiko、catch、mania', descEn: 'Play all four osu! modes' },
    { id: 'osu-10-play', icon: '♫', zh: '节奏常客', en: 'Rhythm Regular', desc: '完成 10 次 osu! 游玩', descEn: 'Finish 10 osu! plays' },
    { id: 'gh-snake-50', icon: '∞', zh: '蛇王', en: 'Snake Master', desc: '贪吃蛇达到 50 分', descEn: 'Reach 50 points in snake' },
    { id: 'explorer', icon: '⌖', zh: '探索者', en: 'Explorer', desc: '访问主页所有精选模块', descEn: 'Explore every featured section' },
    { id: 'photos-four', icon: '◫', zh: '四种目光', en: 'Four Lenses', desc: '把照片墙的四个分类都看一遍', descEn: 'View all four photo categories' },
    { id: 'blog-all', icon: '▤', zh: '连载读完', en: 'Build Log Complete', desc: '读完「建站实录」系列每一篇', descEn: 'Read every post in the Building LOOPZLX series' },
    { id: 'projects-all', icon: '▦', zh: '全线浏览', en: 'Full Tour', desc: '打开全部 8 个作品详情页', descEn: 'Open all 8 project pages' }
  ];

  /* 当前语言：主页切语言时会把 documentElement.lang 设成 zh-CN / en */
  function isZh() {
    var l = document.documentElement.lang || 'en';
    return /^zh/i.test(l);
  }

  var byId = {};
  DEFS.forEach(function (d) { byId[d.id] = d; });

  var state = {};
  try { state = JSON.parse(window.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { state = {}; }

  function persist() {
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  var beepCtx = null;
  function beep() {
    try {
      if (!beepCtx) beepCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = beepCtx.createOscillator(), g = beepCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(740, beepCtx.currentTime);
      o.frequency.exponentialRampToValueAtTime(1180, beepCtx.currentTime + 0.12);
      g.gain.setValueAtTime(0.0001, beepCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, beepCtx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, beepCtx.currentTime + 0.28);
      o.connect(g); g.connect(beepCtx.destination);
      o.start(); o.stop(beepCtx.currentTime + 0.3);
    } catch (e) {}
  }

  function stack() {
    var el = document.getElementById('lzx-ach-stack');
    if (!el) {
      el = document.createElement('div');
      el.id = 'lzx-ach-stack';
      el.className = 'lzx-ach-stack';
      document.body.appendChild(el);
    }
    return el;
  }

  function toast(d, tries) {
    if (!document.body) return;
    /* osu 局内正打谱：成就弹窗会盖住右上角分数/准度，先攒着，等退出局内再弹 */
    tries = tries || 0;
    if (tries < 24 && document.querySelector('#osu-play.is-on')) {
      setTimeout(function () { toast(d, tries + 1); }, 4000);
      return;
    }
    var el = document.createElement('div');
    el.className = 'lzx-ach';
    var zh = isZh();
    el.innerHTML = '<b>' + (d.icon || '◆') + '</b><div><span>' + (zh ? d.zh : d.en) +
      '</span><em>' + (zh ? d.en : d.zh) + '</em><p>' + (zh ? d.desc : (d.descEn || d.desc)) + '</p></div>';
    stack().appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    setTimeout(function () {
      el.classList.remove('in');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
    }, 3400);
  }

  /* 一次性：打开过哪些模块 */
  var seen = {};
  try { seen = JSON.parse(window.localStorage.getItem('lzx.ach.seen') || '{}') || {}; } catch (e) { seen = {}; }

  var API = {
    defs: DEFS,
    lang: function () { return isZh() ? 'zh' : 'en'; },
    state: state,
    has: function (id) { return !!state[id]; },
    count: function () { return Object.keys(state).length; },
    total: function () { return DEFS.length; },

    /* 进 osu 局内时把已经挂在右上角的成就卡收掉：它们会压住分数/准度 */
    hideAll: function () {
      var el = document.getElementById('lzx-ach-stack');
      if (!el) return;
      Array.prototype.slice.call(el.children).forEach(function (c) {
        c.classList.remove('in');
        setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 420);
      });
    },

    unlock: function (id) {
      var d = byId[id];
      if (!d || state[id]) return false;
      state[id] = Date.now();
      persist();
      toast(d);
      beep();
      try {
        window.dispatchEvent(new CustomEvent('lzx:ach', { detail: { id: id, def: d } }));
      } catch (e) {}
      return true;
    },

    /* 记录某模块被打开过；osu 与 gamehub 都开过就解锁 all-warp（celeste 覆盖层已下线，条件收成两个） */
    visit: function (id) {
      if (!id || seen[id]) return;
      seen[id] = 1;
      try { window.localStorage.setItem('lzx.ach.seen', JSON.stringify(seen)); } catch (e) {}
      API.unlock('first-warp');
      if (seen.osu && seen.gamehub) API.unlock('all-warp');
    },

    /* 计数器型成就：terminal-10 */
    bump: function (name, n, id, need) {
      var k = 'lzx.ach.cnt.' + name, v = 0;
      try { v = parseInt(window.localStorage.getItem(k), 10) || 0; } catch (e) { v = 0; }
      v += (n || 1);
      try { window.localStorage.setItem(k, String(v)); } catch (e) {}
      if (v >= need) API.unlock(id);
      return v;
    },

    /* 凌晨时段的一次性检查 */
    checkTime: function () {
      var h = new Date().getHours();
      if (h >= 0 && h < 5) API.unlock('night-owl');
    },

    list: function () {
      return DEFS.map(function (d) {
        return { id: d.id, icon: d.icon, zh: d.zh, en: d.en, desc: d.desc, descEn: d.descEn, at: state[d.id] || 0 };
      });
    },

    /* 从 localStorage 合并别的页面 / iframe 已解锁的成就，不重复弹提示 */
    sync: function () {
      var fresh = {};
      try { fresh = JSON.parse(window.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { fresh = {}; }
      var changed = false;
      Object.keys(fresh).forEach(function (k) { if (!state[k]) { state[k] = fresh[k]; changed = true; } });
      API.state = state;
      return changed;
    },

    reset: function () {
      state = {};
      persist();
      try { window.localStorage.removeItem('lzx.ach.seen'); } catch (e) {}
      seen = {};
    }
  };

  window.LZXAch = API;

  /* 独立页 / iframe 里暂时拿不到 LZXAch 时先把 id 放进待解锁队列，主页打开时补发 */
  function drainPending() {
    var q = [];
    try { q = JSON.parse(window.localStorage.getItem('lzx.ach.pending') || '[]'); if (!Array.isArray(q)) q = []; } catch (e) { q = []; }
    if (!q.length) return;
    try { window.localStorage.removeItem('lzx.ach.pending'); } catch (e) {}
    q.forEach(function (id) { API.unlock(id); });
  }
  function bootAch() { API.checkTime(); API.sync(); drainPending(); }

  /* 站点一打开就算一次访问；别的标签页解锁后回到本页也能同步 */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAch);
  } else {
    bootAch();
  }
  window.addEventListener('focus', function () { API.sync(); drainPending(); });
  window.addEventListener('storage', function (e) { if (e.key === KEY) API.sync(); });
  /* 照片墙 / 博客覆盖层（iframe）解锁后通知主页 */
  window.addEventListener('message', function (e) {
    if (e.origin !== window.location.origin) return;
    var d = e.data;
    if (d && d.type === 'lzx-ach' && d.id) API.unlock(d.id);
  });
})();
;
/* ==== js/app/rum.js ==== */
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
        inp: [100, 200, 500, 1000],
        ttfb: [200, 500, 800, 1200, 2000]
    };
    var LABEL = { lcp: 'LCP', cls: 'CLS', inp: 'INP', ttfb: 'TTFB' };

    var m = { lcp: 0, cls: 0, inp: 0, ttfb: 0 };
    var done = false;
    var errN = 0;   /* 本次会话累计的 JS 报错次数，结算时按 1/2/3+ 上报 */

    /* 首字节：文档导航的 responseStart，直接反映「服务器/边缘多快返回第一块数据」 */
    try {
        var nav = performance.getEntriesByType('navigation')[0];
        if (nav && nav.responseStart > 0) m.ttfb = Math.max(0, Math.round(nav.responseStart));
    } catch (e) {}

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
        if (m.ttfb > 0) beat(PRE + 'ttfb-b' + bucketOf('ttfb', m.ttfb));
        /* 会话级错误数：报「这次访问一共错了几次」，1 / 2 / 3+ 三档。
           分母是会话数，所以能直接算出「有多大比例的访问踩过 JS 报错」。 */
        if (errN > 0) beat(PRE + 'err-b' + Math.min(errN, 3));
    }

    /* ---- 运行时错误上报 ----
       只报「哪个文件里、哪一类报错」，不带 URL、UA、堆栈、用户输入。
       消息先归一化（数字→N、去标点），同一类错合并成同一个 slug，避免每个变量值都开一个新 key。 */
    var ERR_SEEN = 'lzx.err.sent';

    function errSlug(msg, file) {
        var f = String(file || '').split('/').pop().replace(/[^A-Za-z0-9.]/g, '') || 'inline';
        var s = String(msg || '').replace(/\d+/g, 'N').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase().replace(/^-+|-+$/g, '').slice(0, 32);
        return (f + '--' + (s || 'x')).slice(0, 56);
    }

    function reportError(msg, file) {
        errN += 1;
        try {
            var slug = errSlug(msg, file);
            var seen = {};
            try { seen = JSON.parse(sessionStorage.getItem(ERR_SEEN) || '{}'); } catch (e) {}
            if (seen[slug]) return slug;
            seen[slug] = 1;
            try { sessionStorage.setItem(ERR_SEEN, JSON.stringify(seen)); } catch (e) {}
            beat(PRE + 'err-' + slug);
            return slug;
        } catch (e) { return ''; }
    }

    /* 读全局错误分布：err-b1/b2/b3 是「错误次数不同的会话数」 */
    function readErrors() {
        var keys = [PRE + 'err-b1', PRE + 'err-b2', PRE + 'err-b3'];
        return Promise.all(keys.map(function (k) {
            return fetch(NS + 'get/' + NS_NAME + '/' + k, { cache: 'no-store', mode: 'cors' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) { return j && typeof j.value === 'number' ? j.value : 0; })
                .catch(function () { return 0; });
        })).then(function (c) {
            var total = c[0] + c[1] + c[2];
            if (!total) return 'ERR · 还没有报错样本（或计数器离线）';
            return 'ERR · 有报错的会话 n=' + total + '（1 次 ' + c[0] + ' / 2 次 ' + c[1] + ' / 3 次以上 ' + c[2] + '）';
        });
    }

    /* 覆盖层模块（tools / gamehub / wiki …）不是新文档，没有自己的 LCP。
       由加载器在注入完成时 mark('gamehub', ms)：记录「从点开到可用」的耗时，按模块分桶，每模块每会话一次。 */
    function mark(name, ms) {
        if (!name || !(ms >= 0)) return;
        try { var k = 'lzx.vitals.mod.' + name; if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch (e) {}
        var v = Math.round(ms);
        beat(PRE + 'mod-' + name + '-b' + bucketOf('ttfb', v));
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
        var kinds = ['lcp', 'cls', 'inp', 'ttfb'];
        return Promise.all(kinds.map(get)).then(function (rs) {
            return rs.map(function (d, idx) {
                var kind = kinds[idx];
                if (!d.total) return LABEL[kind] + ': no samples yet';
                var line = LABEL[kind] + ' · n=' + d.total + ' · P50 ' + pctOf(kind, d, 0.5) + ' · P75 ' + pctOf(kind, d, 0.75) + ' · P95 ' + pctOf(kind, d, 0.95);
                return line + '  [' + d.counts.join('/') + ']';
            });
        });
    }

    /* 读某个模块的加载耗时分布（桶边界同 ttfb） */
    function readModule(name) {
        var keys = [];
        for (var i = 0; i <= BUCKETS.ttfb.length; i++) keys.push(PRE + 'mod-' + name + '-b' + i);
        return Promise.all(keys.map(function (k) {
            return fetch(NS + 'get/' + NS_NAME + '/' + k, { cache: 'no-store', mode: 'cors' })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) { return j && typeof j.value === 'number' ? j.value : 0; })
                .catch(function () { return 0; });
        })).then(function (counts) {
            var d = { counts: counts, total: counts.reduce(function (a, b) { return a + b; }, 0) };
            if (!d.total) return 'mod ' + name + ': no samples yet';
            return 'mod ' + name + ' · n=' + d.total + ' · P50 ' + pctOf('ttfb', d, 0.5) + ' · P75 ' + pctOf('ttfb', d, 0.75) + '  [' + counts.join('/') + ']';
        });
    }

    window.LZXRum = {
        send: send,
        read: read,
        mark: mark,
        readModule: readModule,
        reportError: reportError,
        readErrors: readErrors,
        snapshot: function () { return { lcp: m.lcp, cls: m.cls, inp: m.inp, ttfb: m.ttfb, err: errN, sent: done }; }
    };
})();
;
/* ==== js/app/oauth.js ==== */
/* oauth.js —— GitHub 登录中心（OAuth 弹窗 / Token 共用，全站唯一登录态存储）。
   服务端把 token 用 postMessage 发回；新版服务端支持多域名（SITE_ORIGIN 逗号分隔，前端把当前 origin 作为 ?origin= 传过去）。
   用法：
     LZXOAuth.usable(cfg.comments.oauth) / LZXOAuth.login(cfg.comments.oauth) → Promise<token | ''>
     LZXOAuth.getToken() / getUser() / setToken(tok[, user]) / setUser(user) / clearToken()
     LZXOAuth.refreshUser() → Promise<user | null>（校验 token 并刷新登录名/头像；401 会自动清除登录态）
     LZXOAuth.onChange(fn) / offChange(fn)：同一标签页与其它标签页的登录态变化都会通知。
   持久化：登录一次后写入 localStorage（键 lzx.gh.auth），关闭浏览器/重开标签页仍然有效，直到用户主动退出或 token 失效。
   旧版分散的 lzx.blog.gh / lzx.write.token 会在首次加载时自动迁移到统一存储。
   安全：token 只保存在本机浏览器，只在请求 api.github.com 时作为 Authorization 头发送，不进存档码。 */
(function () {
    'use strict';
    var KEY = 'lzx.gh.auth';
    var ONLY = 'lzx.gh.onlySession';   /* '1' = 只写在 sessionStorage，关标签页即失效（更安全） */
    var LEGACY = [['localStorage', 'lzx.blog.gh'], ['sessionStorage', 'lzx.blog.gh'], ['localStorage', 'lzx.write.token'], ['sessionStorage', 'lzx.write.token']];
    var API = 'https://api.github.com';
    var LAST = '', memory = null, loaded = false, listeners = [], inflight = {}, inflightUser = null;
    var TEXT = {
        'config': ['OAuth 没配置', 'OAuth is not configured'],
        'blocked': ['弹窗被浏览器拦了', 'the popup was blocked'],
        'closed': ['弹窗被关掉了', 'the popup was closed'],
        'timeout': ['等待超时', 'timed out'],
        'denied': ['授权被拒绝或服务端报错', 'authorisation was denied or the server errored'],
        'origin': ['OAuth 服务不认识当前域名', 'the OAuth service does not know this domain']
    };
    function usable(o) { return !!(o && o.proxy && o.clientId); }
    function reason() {
        var t = TEXT[LAST];
        if (!t) return '';
        var en = /^en\b/i.test(document.documentElement.lang || '') || (document.documentElement.lang || '').indexOf('en') === 0;
        return en ? t[1] : t[0];
    }

    /* ---------- 持久存储 ---------- */
    function onlySession() { try { return localStorage.getItem(ONLY) === '1'; } catch (e) { return false; } }
    function setOnlySession(on) {
        try { localStorage.setItem(ONLY, on ? '1' : '0'); } catch (e) {}
        var raw = null;
        try { raw = sessionStorage.getItem(KEY) || localStorage.getItem(KEY); } catch (e) {}
        if (!raw) return;
        try {
            if (on) { sessionStorage.setItem(KEY, raw); localStorage.removeItem(KEY); }
            else { localStorage.setItem(KEY, raw); sessionStorage.removeItem(KEY); }
        } catch (e) {}
        try { fire(); } catch (e) {}
    }
    function storeGet() {
        /* 选了「仅本会话」就只认 sessionStorage；否则以 localStorage 为准（返回 null 就是真的退出登录） */
        if (onlySession()) { try { return sessionStorage.getItem(KEY); } catch (e) {} }
        try { return localStorage.getItem(KEY); } catch (e) {
            try { return sessionStorage.getItem(KEY); } catch (e2) { return null; }
        }
    }
    function storeSet(raw) {
        /* 「仅本会话」模式：只进 sessionStorage，并把 localStorage 里的旧值清掉 */
        if (onlySession()) {
            try { sessionStorage.setItem(KEY, raw); localStorage.removeItem(KEY); return true; } catch (e) {}
        }
        /* 只在 localStorage 不可用时退回 sessionStorage（隐私模式等），避免同标签页残留旧登录态 */
        try { localStorage.setItem(KEY, raw); return true; } catch (e) {}
        try { sessionStorage.setItem(KEY, raw); } catch (e2) {}
        return false;
    }
    function storeRemove() {
        try { localStorage.removeItem(KEY); } catch (e) {}
        try { sessionStorage.removeItem(KEY); } catch (e) {}
        try { localStorage.removeItem('lzx.blog.gh'); } catch (e) {}
        try { sessionStorage.removeItem('lzx.blog.gh'); } catch (e) {}
        try { localStorage.removeItem('lzx.write.token'); } catch (e) {}
        try { sessionStorage.removeItem('lzx.write.token'); } catch (e) {}
    }
    function readLegacyToken() {
        for (var i = 0; i < LEGACY.length; i++) {
            try {
                var s = LEGACY[i][0] === 'localStorage' ? localStorage : sessionStorage;
                var v = s.getItem(LEGACY[i][1]);
                if (v) return String(v).trim();
            } catch (e) {}
        }
        return '';
    }
    function cleanLegacy() {
        for (var i = 0; i < LEGACY.length; i++) {
            try { (LEGACY[i][0] === 'localStorage' ? localStorage : sessionStorage).removeItem(LEGACY[i][1]); } catch (e) {}
        }
    }
    function normUser(u) {
        if (!u || !u.login) return null;
        return {
            login: String(u.login),
            name: u.name ? String(u.name) : '',
            avatar_url: String(u.avatar_url || u.avatar || '')
        };
    }
    function normState(o) {
        if (!o || !o.token) return null;
        return { token: String(o.token), user: normUser(o.user), at: Number(o.at) || Date.now() };
    }
    function parseRaw(raw) {
        if (!raw) return null;
        try { return normState(JSON.parse(raw)); } catch (e) { return null; }
    }
    /* 读取持久状态；首次加载会把旧版键迁移到新的统一存储 */
    function loadState() {
        var raw = storeGet();
        var st = parseRaw(raw);
        if (st) { memory = st; cleanLegacy(); return st; }
        if (raw) { storeRemove(); }
        var legacy = readLegacyToken();
        if (legacy) {
            st = { token: legacy, user: null, at: Date.now() };
            memory = st;
            storeSet(JSON.stringify(st));
            cleanLegacy();
            return st;
        }
        memory = null;
        return null;
    }
    function getState() {
        if (!loaded) {
            loaded = true;
            loadState();
            if (memory && memory.token && !memory.user) {
                refreshUser().catch(function () {});
            }
        }
        return memory;
    }
    function persist(st) {
        memory = st;
        loaded = true;
        if (st) storeSet(JSON.stringify(st)); else storeRemove();
    }
    function snapshot() {
        var st = getState();
        return { token: st ? st.token : '', user: st && st.user ? { login: st.user.login, name: st.user.name, avatar_url: st.user.avatar_url } : null };
    }
    function fire() {
        var snap = snapshot();
        listeners.slice().forEach(function (f) { try { f(snap); } catch (e) {} });
        try { window.dispatchEvent(new CustomEvent('lzx-auth-change', { detail: snap })); } catch (e) {}
    }

    /* ---------- 读写 API ---------- */
    function getToken() { var st = getState(); return st ? st.token : ''; }
    function getUser() { var st = getState(); return st && st.user ? { login: st.user.login, name: st.user.name, avatar_url: st.user.avatar_url } : null; }
    function setUser(u) {
        var st = getState(); var nu = normUser(u);
        if (!st || !nu) return getUser();
        if (st.user && st.user.login === nu.login && st.user.avatar_url === nu.avatar_url && st.user.name === nu.name) return getUser();
        st = { token: st.token, user: nu, at: st.at || Date.now() };
        persist(st); fire();
        return getUser();
    }
    function setToken(tok, user) {
        tok = String(tok || '').trim();
        if (!tok) { clearToken(); return ''; }
        var cur = getState();
        var nu = normUser(user);
        var next;
        if (cur && cur.token === tok) {
            next = { token: tok, user: nu || cur.user, at: cur.at || Date.now() };
        } else {
            next = { token: tok, user: nu, at: Date.now() };
        }
        var same = cur && cur.token === next.token && ((cur.user && cur.user.login) || '') === ((next.user && next.user.login) || '') && ((cur.user && cur.user.avatar_url) || '') === ((next.user && next.user.avatar_url) || '');
        persist(next);
        if (!same) fire();
        return tok;
    }
    function clearToken() {
        var cur = getState();
        var had = !!(cur && (cur.token || cur.user));
        persist(null);
        /* persist(null) 已经清掉了新键与旧键 */
        if (had) fire();
    }

    /* ---------- 用户信息（校验 token） ---------- */
    function refreshUser(tok) {
        var t = tok ? String(tok) : getToken();
        if (!t) return Promise.resolve(null);
        if (inflightUser && inflightUser.token === t) return inflightUser.p;
        var p = fetch(API + '/user', {
            headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: 'Bearer ' + t },
            cache: 'no-store', referrerPolicy: 'no-referrer'
        }).then(function (r) {
            if (r.status === 401) {
                if (getToken() === t) clearToken();
                return null;
            }
            if (!r.ok) throw new Error('github ' + r.status);
            return r.json();
        }).then(function (u) {
            if (!u) return null;
            var cur = getState();
            if (!cur || cur.token !== t) return null;
            var nu = normUser(u);
            if (!nu) return null;
            var changed = !cur.user || cur.user.login !== nu.login || cur.user.avatar_url !== nu.avatar_url || cur.user.name !== nu.name;
            if (changed) {
                persist({ token: t, user: nu, at: cur.at || Date.now() });
                fire();
            }
            return getUser();
        }).catch(function (e) {
            /* 网络错误/限流不清 token：离线或接口抖动时仍保留登录态 */
            throw e;
        }).finally(function () {
            if (inflightUser && inflightUser.p === p) inflightUser = null;
        });
        inflightUser = { token: t, p: p };
        return p;
    }

    /* ---------- OAuth 弹窗 ---------- */
    function login(o) {
        return new Promise(function (resolve) {
            LAST = '';
            if (!usable(o)) { LAST = 'config'; resolve(''); return; }
            var origin; try { origin = new URL(o.proxy).origin; } catch (e) { LAST = 'config'; resolve(''); return; }
            var url = o.proxy.replace(/\/$/, '') + '/login?client_id=' + encodeURIComponent(o.clientId) + '&origin=' + encodeURIComponent(location.origin);
            var w = null;
            try { w = window.open(url, 'lzx-gh-login', 'width=560,height=700'); } catch (e) { w = null; }
            if (!w) { LAST = 'blocked'; resolve(''); return; }
            var done = false, poll = 0, to = 0;
            function finish(tok, why) {
                if (done) return;
                done = true; clearInterval(poll); clearTimeout(to);
                window.removeEventListener('message', onMsg);
                try { if (w && !w.closed) w.close(); } catch (e) {}
                if (!tok) {
                    if (why && !LAST) LAST = why;
                    resolve('');
                    return;
                }
                /* 一拿到 token 就持久化，随后刷新用户信息；即使 /user 临时失败也保留登录态 */
                setToken(tok);
                refreshUser(tok).catch(function () {}).then(function () {
                    if (!getToken()) { LAST = 'denied'; resolve(''); return; }
                    resolve(tok);
                });
            }
            function end(tok, why) { finish(tok, why); }
            function onMsg(ev) {
                if (ev.origin !== origin || !ev.data || ev.data.type !== 'lzx-blog-oauth') return;
                if (ev.data.error) { LAST = 'denied'; end(''); return; }
                end(ev.data.token ? String(ev.data.token) : '', 'denied');
            }
            window.addEventListener('message', onMsg);
            /* 用户自己关掉弹窗：等 400ms 再看一眼，避免和最后一条 message 抢跑 */
            poll = setInterval(function () { if (w.closed) setTimeout(function () { end('', 'closed'); }, 400); }, 500);
            to = setTimeout(function () { end('', 'timeout'); }, 180000);
        });
    }

    /* ---------- 订阅 ---------- */
    function onChange(f) {
        if (typeof f !== 'function') return function () {};
        listeners.push(f);
        return function () { var i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); };
    }
    function offChange(f) { var i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); }

    /* 其它标签页登录/退出：storage 事件同步；同标签页由各模块的写操作直接通知 */
    window.addEventListener('storage', function (ev) {
        if (!ev) return;
        if (ev.key !== KEY && ev.key !== 'lzx.blog.gh' && ev.key !== 'lzx.write.token') return;
        loaded = true;
        var before = memory ? memory.token + '|' + ((memory.user && memory.user.login) || '') : '';
        loadState();
        var after = memory ? memory.token + '|' + ((memory.user && memory.user.login) || '') : '';
        if (before !== after) fire();
        if (memory && memory.token && !memory.user) refreshUser().catch(function () {});
    });

    window.LZXOAuth = {
        usable: usable,
        login: login,
        reason: reason,
        get lastError() { return LAST; },
        getToken: getToken,
        getUser: getUser,
        setToken: setToken,
        setUser: setUser,
        clearToken: clearToken,
        refreshUser: refreshUser,
        onChange: onChange,
        offChange: offChange,
        onlySession: onlySession,
        setOnlySession: setOnlySession,
        snapshot: snapshot,
        fire: fire,
        tokenKey: KEY
    };

    /* 首次加载：迁移旧键；如果只有 token 没有用户缓存，后台补一次 /user */
    try { getState(); } catch (e) {}
})();
;
/* ==== js/app/stats.js ==== */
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
;
/* ==== js/app/ui/effects.js ==== */
/* v5.0 站点级增强：频谱可视化 / 主题选择器 / 成就墙 / 动效开关 / PWA 注册 */
(function () {
    'use strict';

    var $ = function (id) { return document.getElementById(id); };
    function ZH() { try { return localStorage.getItem('lzx.lang') === 'zh'; } catch (e) { return false; } }
    var LIGHT = ['theme-sneaker', 'theme-paper', 'theme-brutal'];

    var THEMES = [
        { id: 'theme-cyber', n: 'CYBER', zh: '赛博紫', en: 'Cyber purple' },
        { id: 'theme-ocean', n: 'OCEAN', zh: '深海蓝', en: 'Deep blue' },
        { id: 'theme-sunset', n: 'SUNSET', zh: '落日橙', en: 'Sunset orange' },
        { id: 'theme-sweet-pink', n: 'SWEET', zh: '樱粉', en: 'Cherry pink' },
        { id: 'theme-paper', n: 'SWISS', zh: '瑞士现代2.0', en: 'Swiss Modernism 2.0' },
        { id: 'theme-brutal', n: 'BRUTAL', zh: '新粗野主义', en: 'Neo-brutalism' }
    ];

    /* ---------------- 1. 频谱可视化 ---------------- */
    function initSpectrum() {
        var audio = $('bg-audio');
        var wrap = $('audio-wrapper');
        if (!audio || !wrap || wrap.dataset.spec === '1') return;
        wrap.dataset.spec = '1';

        var cv = document.createElement('canvas');
        cv.className = 'lzx-spec';
        cv.id = 'lzx-spec';
        wrap.appendChild(cv);
        var ctx = cv.getContext('2d');

        /* 注意：不要 createMediaElementSource。
           音频来自第三方 CDN（无 CORS 头），一旦接进 WebAudio 图，输出会变成全 0 →
           听不到声音。这里改用「跟播放进度同步的合成波形」，任何音源都能出声。 */
        var amp = 0;

        /* 读主题色 */
        var col = [167, 139, 250];
        /* --primary 在各主题里是 #rrggbb / rgb() / hsl() 混着写的，
           统一丢给 canvas 解析，别再做只认 rgb 的正则 */
        var probe = document.createElement('canvas').getContext('2d');
        function toRgb(str) {
            if (!str) return null;
            probe.fillStyle = '#000';
            probe.fillStyle = str;
            var v = probe.fillStyle;
            if (typeof v !== 'string') return null;
            if (v.charAt(0) === '#') {
                if (v.length === 4) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
                return [parseInt(v.substr(1, 2), 16), parseInt(v.substr(3, 2), 16), parseInt(v.substr(5, 2), 16)];
            }
            var n = v.match(/[0-9.]+/g);
            return n && n.length >= 3 ? [+n[0], +n[1], +n[2]] : null;
        }
        function readColor() {
            try {
                var cs = getComputedStyle(document.documentElement);
                var c = toRgb(cs.getPropertyValue('--primary').trim());
                if (c) col = c;
            } catch (e) {}
        }
        readColor();

        var W = 0, H = 0, dpr = 1, t = 0;
        var cvL = -1, cvW = -1, cvB = -1, cvBlend = '';
        var playerEl = $('audio-container');
        /* 频谱宽度/位置跟随播放器实际尺寸，不再写死 432px */
        function layout() {
            /* canvas 已经在播放器容器内部，宽度 100% 自动对齐；只处理像素密度与混合模式 */
            var W2 = wrap.clientWidth;
            if (!W2 || W2 < 10) return;
            var isLight = LIGHT.some(function (c) { return document.documentElement.classList.contains(c); });
            var blend = isLight ? 'normal' : 'screen';
            if (blend !== cvBlend) { cv.style.mixBlendMode = blend; cv.style.opacity = isLight ? '.62' : '.9'; cvBlend = blend; }
            if (W2 !== W) resize();
        }
        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = cv.clientWidth || 320;
            H = cv.clientHeight || 26;
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        var BARS = 34, vals = new Array(BARS).fill(0);
        var gradY = null, gradH = -1, gradKey = '', lastSpec = 0, specRaf = 0;
        function scheduleFrame() { if (!specRaf && !document.hidden && !(window.LZXPower && window.LZXPower.on()) && wrap.classList.contains('is-visible')) specRaf = requestAnimationFrame(frame); }
        function frame(ts) {
            specRaf = 0;
            if (document.hidden) return;
            /* 播放器收起（首屏未下滑）时不必画：这块以前是 60fps 无上限 + 每帧 34 个渐变的常驻开销 */
            if (!wrap.classList.contains('is-visible')) return;
            ts = ts || performance.now();
            if (ts - lastSpec < 42) { scheduleFrame(); return; }
            lastSpec = ts;
            layout();
            t += 0.06;
            ctx.clearRect(0, 0, W, H);

            var playing = !audio.paused && !audio.ended;
            /* 没在播的时候不画那排静止的短横：它看着像一条被截断的进度条 */
            cv.style.opacity = playing ? (cvBlend === 'normal' ? '.62' : '.9') : '0';
            if (playing) {
                var now = audio.currentTime || 0;
                var sum = 0;
                for (var b = 0; b < BARS; b++) {
                    /* 多条不同频率的正弦叠加 + 低频包络，做出"有段落感"的波形 */
                    var v = 0.30
                          + 0.20 * Math.sin(now * 2.3 + b * 0.55)
                          + 0.13 * Math.sin(now * 6.7 + b * 1.9)
                          + 0.09 * Math.sin(now * 13.1 + b * 3.2)
                          + 0.05 * Math.sin(t * 0.7 + b * 0.9);
                    v = v < 0.04 ? 0.04 : (v > 1 ? 1 : v);
                    sum += v;
                    vals[b] += (v - vals[b]) * (v > vals[b] ? 0.5 : 0.18);
                }
                amp = sum / BARS;
            } else {
                amp *= 0.9;
                for (var i2 = 0; i2 < BARS; i2++) {
                    var idle = 0.1 + 0.055 * (1 + Math.sin(t + i2 * 0.42)) + (amp > 0.02 ? amp * 0.5 : 0);
                    vals[i2] += (idle - vals[i2]) * 0.12;
                }
            }

            /* 一条渐变复用到底：之前每帧建 34 个 createLinearGradient，是首页卡顿的大头 */
            if (!gradY || gradH !== H || gradKey !== col.join(',')) {
                gradY = ctx.createLinearGradient(0, H, 0, 0);
                gradY.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.95)');
                gradY.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.12)');
                gradH = H; gradKey = col.join(',');
            }
            var gap = W / BARS;
            ctx.fillStyle = gradY;
            for (var k = 0; k < BARS; k++) {
                var h = Math.max(2, Math.min(H - 1, vals[k] * (H - 2) * 1.6));
                var x = k * gap + gap * 0.24;
                var w = gap * 0.52;
                ctx.fillRect(x, H - h, w, h);
            }
            scheduleFrame();
        }
        layout();
        resize();
        window.addEventListener('resize', function () { layout(); resize(); });
        setTimeout(resize, 400);
        scheduleFrame();
        document.addEventListener('visibilitychange', scheduleFrame);
        if (window.MutationObserver) new MutationObserver(scheduleFrame).observe(wrap, { attributes: true, attributeFilter: ['class'] });
        if (window.IntersectionObserver) new IntersectionObserver(scheduleFrame, { threshold: 0.05 }).observe(wrap);

        /* 主题切换后重取颜色 */
        var lastTheme = document.documentElement.className;
        setInterval(function () {
            if (document.documentElement.className !== lastTheme) { lastTheme = document.documentElement.className; readColor(); layout(); }
        }, 800);
    }

    /* ---------------- 2. 主题选择器 / 设置面板 ---------------- */
    function initThemePicker() {
        var isOpen = false, box = null, lastFocus = null;

        function motionOn() { return localStorage.getItem('lzx.motion') !== 'off'; }

        function build() {
            box = document.createElement('div');
            box.className = 'lzx-picker';
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');
            box.setAttribute('aria-label', ZH() ? '外观与设置' : 'Appearance & settings');
            box.innerHTML =
                '<div class="lzx-picker-card">' +
                  '<div class="lzx-picker-head"><span>' + (ZH() ? '外观 ' : 'APPEARANCE ') + '<b id="lzx-pk-cur">' +
                    (window.CyberTheme ? (window.CyberTheme.mode && window.CyberTheme.mode() === 'auto' ? 'AUTO' : (window.CyberTheme.current() === 'theme-paper' ? 'SWISS 2.0' : window.CyberTheme.current().replace('theme-', '').toUpperCase())) : '') +
                  '</b></span><button type="button" class="lzx-pk-x" id="lzx-pk-x" aria-label="' + (ZH() ? '关闭' : 'Close') + '">×</button></div>' +
                  '<div class="lzx-pk-grid">' +
                    THEMES.map(function (t) {
                        return '<button class="lzx-pk-item" data-theme="' + t.id + '">' +
                          '<span class="lzx-pk-prev" data-t="' + t.id + '"><b></b><i></i></span>' +
                          '<span class="lzx-pk-meta"><em>' + t.n + '</em><i>' + (ZH() ? t.zh : t.en) + '</i></span>' +
                          '<span class="lzx-pk-check">✓</span></button>';
                    }).join('') +
                  '</div>' +
                  '<div class="lzx-pk-row">' +
                    '<span>' + (ZH() ? '动画特效 MOTION' : 'MOTION') + '</span>' +
                    '<button class="lzx-pk-toggle" id="lzx-pk-motion"></button>' +
                  '</div>' +
                  '<div class="lzx-pk-row">' +
                    '<span>' + (ZH() ? '低功耗 LOW POWER' : 'LOW POWER') + '</span>' +
                    '<button class="lzx-pk-toggle" id="lzx-pk-power"></button>' +
                  '</div>' +
                  '<div class="lzx-pk-row">' +
                    '<span>' + (ZH() ? '记住分区 RESUME' : 'RESUME LAST VIEW') + '</span>' +
                    '<button class="lzx-pk-toggle" id="lzx-pk-resume"></button>' +
                  '</div>' +
                  '<div class="lzx-pk-row">' +
                    '<span>' + (ZH() ? '成就 ACHIEVEMENTS' : 'ACHIEVEMENTS') + '</span>' +
                    '<button class="lzx-pk-mini" id="lzx-pk-ach">OPEN</button>' +
                  '</div>' +
                '</div>';
            document.body.appendChild(box);

            box.addEventListener('click', function (e) {
                if (e.target === box || e.target.id === 'lzx-pk-x' || (e.target.closest && e.target.closest('#lzx-pk-x'))) { close(); return; }
                var it = e.target.closest('.lzx-pk-item');
                if (it) {
                    var id = it.dataset.theme;
                    if (window.CyberTheme && window.CyberTheme.set) window.CyberTheme.set(id);
                    else {
                        THEMES.forEach(function (t) { document.documentElement.classList.remove(t.id); });
                        document.documentElement.classList.add(id);
                        localStorage.setItem('theme', id);
                    }
                    try { localStorage.setItem('lzx.theme', id); } catch (e2) {}
                    var cur = $('lzx-pk-cur');
                    if (cur) cur.textContent = id === 'auto' ? 'AUTO' : id.replace('theme-', '').toUpperCase();
                    paint();
                    return;
                }
                if (e.target.id === 'lzx-pk-motion') { toggleMotion(); return; }
                if (e.target.id === 'lzx-pk-power') { LZXPower.toggle(); paint(); return; }
                if (e.target.id === 'lzx-pk-resume') {
                    var on = window.LZXView ? !window.LZXView.remember() : false;
                    if (window.LZXView) window.LZXView.setRemember(on);
                    paintResume();
                    return;
                }
                if (e.target.id === 'lzx-pk-ach') { close(); openAchWall(); return; }
            });
            paint();
        }

        function paint() {
            if (!box) return;
            var cur = window.CyberTheme ? window.CyberTheme.current() : localStorage.getItem('theme');
            box.querySelectorAll('.lzx-pk-item').forEach(function (el) {
                el.classList.toggle('on', el.dataset.theme === cur);
            });
            var mo = $('lzx-pk-motion');
            if (mo) {
                mo.classList.toggle('on', motionOn());
                mo.textContent = motionOn() ? 'ON' : 'OFF';
            }
            var pw = $('lzx-pk-power');
            if (pw) { pw.classList.toggle('on', LZXPower.on()); pw.textContent = LZXPower.on() ? 'ON' : 'OFF'; }
            paintResume();
        }

        function paintResume() {
            var r = $('lzx-pk-resume');
            if (!r) return;
            var on = window.LZXView ? window.LZXView.remember() : true;
            r.classList.toggle('on', on);
            r.textContent = on ? 'ON' : 'OFF';
        }

        function open() {
            if (!box) build();
            lastFocus = document.activeElement;
            paint();
            /* 先让浏览器完成一次样式计算，再切 .show，opacity 过渡才会生效；
               直接切类会「先黑后现」闪一下。 */
            if (!box.classList.contains('show')) {
                void box.offsetWidth;
                requestAnimationFrame(function () { box.classList.add('show'); });
            }
            isOpen = true;
            setTimeout(function () {
                var cur = box.querySelector('.lzx-pk-item.on') || box.querySelector('button');
                if (cur) { try { cur.focus({ preventScroll: true }); } catch (e) {} }
            }, 30);
        }
        function close() {
            if (!box || !isOpen) return;
            box.classList.remove('show');
            isOpen = false;
            var back = (lastFocus && lastFocus.isConnected) ? lastFocus : null;
            if (!back) back = document.getElementById('theme-toggle') || document.getElementById('mobile-theme-toggle');
            if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
        }

        setTimeout(function () { if (!box) build(); }, 1500);

        ['theme-toggle', 'mobile-theme-toggle'].forEach(function (id) {
            var btn = $(id);
            if (!btn) return;
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                isOpen ? close() : open();
            }, true);
        });

        document.addEventListener('keydown', function (e) {
            if (!isOpen || !box) return;
            if (e.key === 'Escape') { e.preventDefault(); close(); return; }
            if (e.key !== 'Tab') return;
            var f = Array.prototype.slice.call(box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
                .filter(function (el) { return el.offsetParent !== null && !el.disabled; });
            if (!f.length) return;
            var first = f[0], last = f[f.length - 1], active = document.activeElement;
            if (e.shiftKey && (active === first || !box.contains(active))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
        });

        window.LZXAppearance = { open: open, close: close, motionOn: motionOn };
    }

    /* ---------------- 3a. 低功耗模式 ----------------
       停掉所有 JS 驱动的循环（数字雨 / 贡献墙蛇 / 频谱）+ 关毛玻璃与 CSS 动画。
       存 lzx.lowpower = 'on' | 'off'；没存过时：系统开了「省流量」才自动开启。 */
    var LZXPower = window.LZXPower = (function () {
        function stored() { try { return localStorage.getItem('lzx.lowpower'); } catch (e) { return null; } }
        function auto() { var c = navigator.connection; return !!(c && c.saveData); }
        function on() { var v = stored(); return v === 'on' ? true : v === 'off' ? false : auto(); }
        function apply() {
            document.documentElement.classList.toggle('lzx-lowpower', on());
            try { document.dispatchEvent(new CustomEvent('lzx:power', { detail: { on: on() } })); } catch (e) {}
        }
        function set(v) { try { localStorage.setItem('lzx.lowpower', v ? 'on' : 'off'); } catch (e) {} apply(); }
        return { on: on, set: set, toggle: function () { set(!on()); return on(); }, apply: apply };
    })();
    LZXPower.apply();

    /* ---------------- 3. 动效开关 ---------------- */
    function applyMotion() {
        var off = localStorage.getItem('lzx.motion') === 'off';
        var sys = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.documentElement.classList.toggle('lzx-reduce', off || (sys && localStorage.getItem('lzx.motion') !== 'on'));
    }
    function toggleMotion() {
        var off = localStorage.getItem('lzx.motion') === 'off';
        localStorage.setItem('lzx.motion', off ? 'on' : 'off');
        applyMotion();
        var mo = $('lzx-pk-motion');
        if (mo) { mo.classList.toggle('on', !off); mo.textContent = off ? 'ON' : 'OFF'; }
    }

    /* ---------------- 4. 成就墙 ---------------- */
    var wall = null, wallOpen = false;

    function initAchEntry() {
        /* 顶栏加奖杯按钮 */
        var anchor = $('theme-toggle');
        if (anchor && !$('ach-toggle')) {
            var b = document.createElement('button');
            b.id = 'ach-toggle';
            b.className = 'theme-toggle';
            b.title = 'Achievements';
            b.innerHTML = '<i class="fas fa-trophy"></i>';
            anchor.parentNode.insertBefore(b, anchor);
            b.addEventListener('click', openAchWall);
        }
        /* 手机端 */
        var mAnchor = $('mobile-theme-toggle');
        if (mAnchor && !$('m-ach-toggle')) {
            var mb = document.createElement('button');
            mb.id = 'm-ach-toggle';
            mb.className = 'theme-toggle';
            mb.title = 'Achievements';
            mb.innerHTML = '<i class="fas fa-trophy"></i>';
            mAnchor.parentNode.insertBefore(mb, mAnchor);
            mb.addEventListener('click', openAchWall);
        }
    }

    var lastAchFocus = null;
    function openAchWall() {
        if (!window.LZXAch) return;
        lastAchFocus = document.activeElement;
        if (!wall) {
            wall = document.createElement('div');
            wall.className = 'lzx-achwall';
            wall.setAttribute('role', 'dialog');
            wall.setAttribute('aria-modal', 'true');
            wall.setAttribute('aria-label', 'Achievements');
            document.body.appendChild(wall);
            wall.addEventListener('click', function (e) {
                if (e.target === wall || e.target.closest('.lzx-aw-x')) closeAchWall();
            });
            document.addEventListener('keydown', function (e) {
                if (!wallOpen || !wall) return;
                if (e.key === 'Escape') { e.preventDefault(); closeAchWall(); return; }
                if (e.key !== 'Tab') return;
                var f = Array.prototype.slice.call(wall.querySelectorAll('.lzx-aw-card button, .lzx-aw-card input'))
                    .filter(function (el) { return el.offsetParent !== null && !el.disabled; });
                if (!f.length) return;
                var first = f[0], last = f[f.length - 1], active = document.activeElement;
                if (e.shiftKey && (active === first || !wall.contains(active))) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
            });
        }
        renderAchWall();
        void wall.offsetWidth;
        requestAnimationFrame(function () { wall.classList.add('show'); });
        document.body.classList.add('lzx-modal');
        wallOpen = true;
        setTimeout(function () {
            var xb = wall.querySelector('.lzx-aw-x');
            if (xb) { try { xb.focus({ preventScroll: true }); } catch (e) {} }
        }, 30);
    }
    function closeAchWall() {
        if (!wallOpen) return;
        if (wall) wall.classList.remove('show');
        document.body.classList.remove('lzx-modal');
        wallOpen = false;
        var back = (lastAchFocus && lastAchFocus.isConnected) ? lastAchFocus : null;
        if (!back) back = document.getElementById('ach-toggle') || document.getElementById('m-ach-toggle');
        if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
    }
    /* 给终端 /open achievements、深链 ?ach 与 More 菜单用 */
    window.LZXAchWall = {
        open: openAchWall,
        close: closeAchWall,
        isOpen: function () { return wallOpen; }
    };
    document.addEventListener('click', function (e) {
        var hit = e.target && e.target.closest && e.target.closest('[data-ach-open]');
        if (!hit) return;
        e.preventDefault();
        if (window.LZXNav && window.LZXNav.closeMenu) window.LZXNav.closeMenu(true);
        openAchWall();
    });

    var wallLang = 'en';

    function renderAchWall() {
        var list = window.LZXAch.list();
        var total = window.LZXAch.total();
        var zh = (window.LZXAch.lang ? window.LZXAch.lang() : (document.documentElement.lang === 'zh-CN' ? 'zh' : 'en')) === 'zh';
        var done = list.filter(function (a) { return a.at; });
        var todo = list.filter(function (a) { return !a.at; });
        var n = done.length;
        var pct = total ? n / total : 0;
        var R = 26, CIRC = 2 * Math.PI * R;

        function card(a) {
            var date = '';
            if (a.at) {
                var d = new Date(a.at);
                date = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
            }
            var main = zh ? a.zh : a.en;
            var sub = zh ? a.en : a.zh;
            var desc = zh ? a.desc : (a.descEn || a.desc);
            return '<div class="lzx-aw-item ' + (a.at ? 'on' : '') + '">' +
              '<span class="lzx-aw-badge">' + (a.icon || '◆') + '</span>' +
              '<div class="lzx-aw-body">' +
                '<div class="lzx-aw-line"><b>' + main + '</b><span>' + sub + '</span></div>' +
                '<p>' + desc + '</p>' +
                (date ? '<em class="lzx-aw-date">' + date + '</em>' : '') +
              '</div>' +
            '</div>';
        }

        var T = zh ? {
            title: '成就墙', titleSub: 'ACHIEVEMENTS',
            all: '全部 ', search: '搜索成就…',
            unlocked: '已解锁 ', locked: '待解锁 ',
            secOn: '已解锁 / UNLOCKED', secOff: '待解锁 / LOCKED',
            allClear: 'ALL CLEAR',
            footDone: '全部完成 — 没有更多可解锁的了',
            footTodo: '继续探索 · 每个覆盖层里都藏着成就',
            close: '关闭'
        } : {
            title: 'ACHIEVEMENTS', titleSub: 'ACHIEVEMENT WALL',
            all: 'ALL ', search: 'Search achievements…',
            unlocked: 'UNLOCKED ', locked: 'LOCKED ',
            secOn: 'UNLOCKED', secOff: 'LOCKED',
            allClear: 'ALL CLEAR',
            footDone: 'All done — nothing left to unlock',
            footTodo: 'Keep exploring · every overlay hides a few',
            close: 'Close'
        };

        wall.innerHTML =
            '<div class="lzx-aw-card">' +
              '<div class="lzx-aw-head">' +
                '<div class="lzx-aw-title"><b>' + T.title + '</b><em>' + T.titleSub + '</em></div>' +
                '<div class="lzx-aw-prog">' +
                  '<svg viewBox="0 0 64 64" aria-hidden="true">' +
                    '<circle cx="32" cy="32" r="' + R + '" class="ring-bg"/>' +
                    '<circle cx="32" cy="32" r="' + R + '" class="ring-fg" stroke-dasharray="' + (CIRC * pct).toFixed(1) + ' ' + CIRC.toFixed(1) + '"/>' +
                  '</svg>' +
                  '<div class="lzx-aw-prog-num"><b>' + n + '</b><span>/' + total + '</span></div>' +
                '</div>' +
                '<button class="lzx-aw-x" aria-label="' + T.close + '">×</button>' +
              '</div>' +
              '<div class="lzx-aw-sum">' +
                '<button type="button" class="lzx-aw-chip" data-f="all" aria-pressed="true">' + T.all + total + '</button>' +
                '<button type="button" class="lzx-aw-chip on" data-f="on" aria-pressed="false">' + T.unlocked + done.length + '</button>' +
                '<button type="button" class="lzx-aw-chip" data-f="off" aria-pressed="false">' + T.locked + todo.length + '</button>' +
                '<input type="search" class="lzx-aw-q" placeholder="' + T.search + '" aria-label="' + T.search + '" autocomplete="off">' +
                '<em>' + (n === total ? T.allClear : Math.round(pct * 100) + '% COMPLETE') + '</em>' +
              '</div>' +
              (done.length ? '<div class="lzx-aw-sec">' + T.secOn + '</div><div class="lzx-aw-grid">' + done.map(card).join('') + '</div>' : '') +
              (todo.length ? '<div class="lzx-aw-sec">' + T.secOff + '</div><div class="lzx-aw-grid dim">' + todo.map(card).join('') + '</div>' : '') +
              '<div class="lzx-aw-foot">' + (n === total ? T.footDone : T.footTodo) + '</div>' +
            '</div>';
        wallLang = zh ? 'zh' : 'en';

        /* 筛选：全部 / 已解锁 / 待解锁 + 关键字（只切换显示，不重绘，所以输入不会丢焦点） */
        var curF = 'all';
        var qEl = wall.querySelector('.lzx-aw-q');
        function applyFilter() {
            var q = (qEl && qEl.value || '').trim().toLowerCase();
            wall.querySelectorAll('.lzx-aw-item').forEach(function (el) {
                var okState = curF === 'all' || (curF === 'on') === el.classList.contains('on');
                var okText = !q || el.textContent.toLowerCase().indexOf(q) >= 0;
                el.hidden = !(okState && okText);
            });
            wall.querySelectorAll('.lzx-aw-grid').forEach(function (g) {
                var any = g.querySelector('.lzx-aw-item:not([hidden])');
                g.hidden = !any;
                if (g.previousElementSibling && g.previousElementSibling.classList.contains('lzx-aw-sec')) g.previousElementSibling.hidden = !any;
            });
        }
        wall.querySelectorAll('.lzx-aw-chip').forEach(function (c) {
            c.addEventListener('click', function () {
                curF = c.getAttribute('data-f');
                wall.querySelectorAll('.lzx-aw-chip').forEach(function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
                applyFilter();
            });
        });
        if (qEl) qEl.addEventListener('input', applyFilter);
    }

    /* ---------------- 5. PWA ---------------- */
    function initPWA() {
        if (!('serviceWorker' in navigator)) return;
        if (location.protocol === 'file:') return;
        try {
            var shown = false, reg = null, lastCheck = 0;
            /* 当前/新版快照号：页面加载时读缓存名当旧版，SW activate 后广播新版，提示里带上 26w52a → 26w52b */
            var curVer = '', newVer = '';
            if ('caches' in window) {
                try { caches.keys().then(function (ks) {
                    for (var i = 0; i < ks.length; i++) { var m = /^lzx-v(.+)$/.exec(ks[i]); if (m) { curVer = m[1]; break; } }
                }).catch(function () {}); } catch (e) {}
            }
            navigator.serviceWorker.addEventListener('message', function (e) {
                if (e.data && e.data.type === 'lzx-version' && e.data.version) newVer = e.data.version;
            });
            /* 新版本提示条：新版在后台已经装好（SW install 阶段就预热了新资源），这里只告知，不打断。
               悬在导航下方居中的小条（fixed，pointer-events 只在两个按钮上），不占文档流、不推导航；
               「刷新」才真正换到新版，「✕」把这次的新版本号记进 sessionStorage，同一版不再打扰。 */
            function promptUpdate() {
                if (shown || document.getElementById('lzx-update')) return;
                if (!navigator.serviceWorker.controller) return;   /* 首次安装不提示；已有旧版在控制页面时才提示 */
                try { if (sessionStorage.getItem('lzx.pwa.update.dismissed') === (newVer || '')) return; } catch (e) {}
                shown = true;
                var zh = !/^en/i.test(document.documentElement.lang || '');
                var bar = document.createElement('div');
                bar.id = 'lzx-update';
                bar.setAttribute('role', 'status');
                bar.setAttribute('aria-live', 'polite');
                var span = document.createElement('span'); span.className = 'lzx-up-t';
                var go = document.createElement('button'); go.type = 'button'; go.className = 'lzx-up-go';
                var x = document.createElement('button'); x.type = 'button'; x.className = 'lzx-up-x';
                x.textContent = '✕';
                x.setAttribute('aria-label', zh ? '关掉更新提示' : 'Dismiss update notice');
                function label() {
                    var pair = (curVer && newVer && curVer !== newVer) ? (curVer + ' → ' + newVer) : (newVer || '');
                    span.textContent = zh
                        ? (pair ? '新版本 ' + pair + ' 已装好，刷新即用' : '新版本已装好，刷新即用')
                        : (pair ? 'Update ' + pair + ' ready — reload to use' : 'Update ready — reload to use');
                    go.textContent = zh ? '刷新' : 'Reload';
                    go.setAttribute('aria-label', span.textContent + (zh ? '，刷新页面' : ', reload page'));
                }
                label();
                setTimeout(label, 500);   /* 等 SW 广播的版本号到达再刷一次文案 */
                go.onclick = function () {
                    /* 如果新 SW 还在 waiting，先让它接管，再刷新；否则直接刷新 */
                    if (reg && reg.waiting) reg.waiting.postMessage({ type: 'skip-waiting' });
                    location.reload();
                };
                x.onclick = function () {
                    try { sessionStorage.setItem('lzx.pwa.update.dismissed', newVer || ''); } catch (e) {}
                    bar.remove();
                    document.documentElement.classList.remove('lzx-has-update');
                };
                bar.appendChild(span); bar.appendChild(go); bar.appendChild(x);
                /* 挂到 body 末尾：fixed 定位，不占文档流、不推动导航 */
                document.body.appendChild(bar);
                document.documentElement.classList.add('lzx-has-update');
            }
            navigator.serviceWorker.addEventListener('controllerchange', promptUpdate);
            /* 安装到桌面：Chromium 触发 beforeinstallprompt 时给一个可关闭的小按钮 */
            var deferredInstall = null;
            function showInstall() {
                if (!deferredInstall || document.getElementById('lzx-install')) return;
                try { if (localStorage.getItem('lzx.pwa.install.dismissed') === '1') return; } catch (e) {}
                var zh = !/^en/i.test(document.documentElement.lang || '');
                var wrap = document.createElement('div');
                wrap.id = 'lzx-install';
                wrap.style.cssText = 'position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;display:flex;align-items:center;gap:6px;padding:6px 8px 6px 10px;border-radius:999px;border:1px solid var(--glass-border,#333);background:var(--log-bg,#0b0710);color:var(--text-main,#fff);font:600 11px/1 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)';
                var btn = document.createElement('button');
                btn.type = 'button'; btn.id = 'lzx-install-btn';
                btn.textContent = zh ? '安装到桌面' : 'Install app';
                btn.style.cssText = 'background:none;border:0;color:inherit;font:inherit;cursor:pointer;padding:2px';
                btn.onclick = function () {
                    if (!deferredInstall) return;
                    deferredInstall.prompt();
                    if (deferredInstall.userChoice) deferredInstall.userChoice.then(function () { deferredInstall = null; wrap.remove(); });
                };
                var close = document.createElement('button');
                close.type = 'button'; close.id = 'lzx-install-close';
                close.setAttribute('aria-label', zh ? '不再提示安装' : 'Dismiss install prompt');
                close.textContent = '×';
                close.style.cssText = 'background:none;border:0;color:inherit;opacity:.6;font:inherit;cursor:pointer;padding:2px 4px';
                close.onclick = function () { try { localStorage.setItem('lzx.pwa.install.dismissed', '1'); } catch (e) {} wrap.remove(); };
                wrap.appendChild(btn); wrap.appendChild(close); document.body.appendChild(wrap);
            }
            window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; showInstall(); });
            window.addEventListener('appinstalled', function () { var w = document.getElementById('lzx-install'); if (w) w.remove(); deferredInstall = null; try { localStorage.setItem('lzx.pwa.install.dismissed', '1'); } catch (e) {} });
            window.addEventListener('lzx-language-change', function () { var w = document.getElementById('lzx-install'); if (w) { w.remove(); showInstall(); } });
            navigator.serviceWorker.register('./sw.js').then(function (r) {
                reg = r;
                if (r.waiting && navigator.serviceWorker.controller) promptUpdate();
                r.addEventListener('updatefound', function () {
                    var w = r.installing;
                    if (!w) return;
                    w.addEventListener('statechange', function () {
                        if (w.state === 'installed' && navigator.serviceWorker.controller) promptUpdate();
                    });
                });
            }).catch(function () {});
            /* 长驻页面（不刷新）每 5 分钟看一次更新：切回标签页 / 恢复联网 / 30 分钟定时都会触发 */
            function checkUpdate(force) {
                if (!reg || document.visibilityState === 'hidden') return;
                var now = Date.now();
                if (!force && now - lastCheck < 5 * 60 * 1000) return;
                lastCheck = now;
                reg.update().catch(function () {});
            }
            document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') checkUpdate(false); });
            window.addEventListener('online', function () { checkUpdate(true); });
            setInterval(function () { checkUpdate(false); }, 30 * 60 * 1000);
            initOfflineBadge();
        } catch (e) {}
    }

    /* 断网时右下角挂一枚小标：不然页面看着像坏了，其实是没网 */
    function initOfflineBadge() {
        var el = null;
        function paint() {
            var zh = document.documentElement.lang === 'zh-CN';
            if (navigator.onLine) {
                if (el) { el.remove(); el = null; }
                return;
            }
            if (el) return;
            el = document.createElement('div');
            el.id = 'lzx-offline';
            el.setAttribute('role', 'status');
            el.textContent = zh ? '离线 · 部分内容来自缓存' : 'OFFLINE · serving from cache';
            el.style.cssText = 'position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;' +
                'padding:7px 11px;border-radius:999px;border:1px solid var(--glass-border,#333);background:var(--log-bg,#0b0710);' +
                'color:var(--text-main,#fff);font:600 10px/1 ui-monospace,Menlo,monospace;letter-spacing:.14em;' +
                'pointer-events:none;opacity:.9';
            document.body.appendChild(el);
        }
        window.addEventListener('online', paint);
        window.addEventListener('offline', paint);
        window.addEventListener('lzx-language-change', function () { if (el) { el.remove(); el = null; } paint(); });
        paint();
    }


    /* ---------------- 6. GitHub 贡献墙（自动贪吃蛇） ---------------- */
    function initGHWall() {
        var wall = document.getElementById('gh-wall');
        var cv = document.getElementById('gh-canvas');
        if (!wall || !cv) return;
        var ctx = cv.getContext('2d');
        var COLS = 53, ROWS = 7;
        var visCols = COLS, startCol = 0;

        var cells = [];          /* 0-4 贡献等级 */
        var litAt = [];          /* 被蛇吃掉的格子点亮时间，用于淡入 */
        var eatenAt = [];        /* 被吃掉后留下的空洞，2.6s 后慢慢回填（snk 那种吃格子） */
        var baseTotal = 0;
        var remoteOK = false;
        var showRemote = false;

        var snake = null;
        var raf = 0, prevTs = 0;

        function syncVis() {
            visCols = (window.innerWidth < 768) ? 26 : COLS;
            startCol = COLS - visCols;
        }

        function mulberry(seed) {
            return function () {
                seed |= 0; seed = seed + 0x6D2B79F5 | 0;
                var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
                t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
                return ((t ^ t >>> 14) >>> 0) / 4294967296;
            };
        }

        /* 本地示例：刻意做得「满」一点，看起来有内容 */
        function buildLocal() {
            var r = mulberry(20261121);
            for (var w = 0; w < COLS; w++) {
                for (var d = 0; d < ROWS; d++) {
                    var weekend = (d === 0 || d === 5 || d === 6);
                    var p = weekend ? 0.62 : 0.95;
                    var lv = 0;
                    if (r() < p) {
                        var q = r();
                        lv = q < 0.3 ? 2 : q < 0.62 ? 3 : 4;
                    }
                    cells[d * COLS + w] = lv;
                }
            }
            baseTotal = cells.reduce(function (a, b) { return a + (b ? b * 3 : 0); }, 0);
        }

        function applyContribs(list) {
            var map = {};
            list.forEach(function (c) { if (c && c.date) map[c.date] = c; });
            var today = new Date(); today.setHours(0, 0, 0, 0);
            var dow = today.getDay();
            var start = new Date(today.getTime() - ((COLS - 1) * 7 + dow) * 86400000);
            var total = 0;
            for (var col = 0; col < COLS; col++) {
                for (var row = 0; row < ROWS; row++) {
                    var d = new Date(start.getTime() + (col * 7 + row) * 86400000);
                    var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                    var c = map[k];
                    cells[row * COLS + col] = c ? Math.max(0, Math.min(4, c.level != null ? c.level : (c.count ? 1 : 0))) : 0;
                    if (c) total += (c.count || 0);
                }
            }
            baseTotal = total;
        }

        function setSub(txt) { var e = document.getElementById('gh-sub'); if (e) e.textContent = txt; }

        /* 拉真实数据；失败就老老实实说不行，不假装 */
        function loadRemote(onDone) {
            var urls = [
                'https://github-contributions-api.jogruber.de/v4/loopzlx?y=last',
                'https://github-contributions-api.deno.dev/loopzlx',
                'https://github-contributions-api.deno.dev/loopzlx?y=last'
            ];
            var idx = 0;
            function tryNext() {
                if (idx >= urls.length) { if (onDone) onDone(false); return; }
                var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 6500);
                fetch(urls[idx++], ctrl ? { signal: ctrl.signal, cache: 'no-store' } : { cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
                    .then(function (j) {
                        clearTimeout(timer);
                        var list = j && (j.contributions || j.data);
                        if (!list || !list.length) throw new Error('empty');
                        applyContribs(list);
                        remoteOK = true;
                        if (onDone) onDone(true);
                    })
                    .catch(function () { clearTimeout(timer); tryNext(); });
            }
            tryNext();
        }

        /* ---------- 颜色工具 ---------- */
        function toRgb(str, fallback) {
            try {
                var c = document.createElement('canvas').getContext('2d');
                c.fillStyle = '#000'; c.fillStyle = str;
                var v = c.fillStyle;
                if (v.charAt(0) !== '#') return fallback;
                return [parseInt(v.substr(1, 2), 16), parseInt(v.substr(3, 2), 16), parseInt(v.substr(5, 2), 16)];
            } catch (e) { return fallback; }
        }
        var palCache = null, palCls = '';
        function palette() {
            /* 每帧读 getComputedStyle 很贵：主题类不变就复用上次的结果 */
            var cls = document.documentElement.className;
            if (palCache && cls === palCls) return palCache;
            palCls = cls;
            palCache = {
                primary: toRgb(getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(), [138, 43, 226]),
                secondary: toRgb(getComputedStyle(document.documentElement).getPropertyValue('--secondary').trim(), [255, 0, 255]),
                muted: toRgb(getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim(), [120, 120, 140])
            };
            return palCache;
        }
        function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
        function levelColor(lv, P) {
            if (lv <= 0) return rgba(P.muted, 0.16);
            return rgba(P.primary, [0.26, 0.42, 0.66, 0.95][Math.min(lv, 4) - 1]);
        }

        /* ---------- 尺寸 / 绘制 ---------- */
        var mCache = null, mKey = '';
        function metrics() {
            syncVis();
            /* 每帧读 clientWidth 会打断布局缓存：宽度/可视列数不变就复用上次结果 */
            var w = cv.clientWidth || (wall.clientWidth - 40);
            var key = Math.round(w) + ':' + visCols;
            if (mCache && key === mKey) return mCache;
            mKey = key;
            var gap = Math.max(1, Math.round(w / visCols * 0.16));
            var cell = (w - gap * (visCols - 1)) / visCols;
            var h = cell * ROWS + gap * (ROWS - 1);
            mCache = { w: w, cell: cell, gap: gap, h: h };
            return mCache;
        }
        function roundRect(c, x, y, w, h, r) {
            r = Math.max(0.5, Math.min(r, w / 2, h / 2));
            c.beginPath();
            c.moveTo(x + r, y);
            c.arcTo(x + w, y, x + w, y + h, r);
            c.arcTo(x + w, y + h, x, y + h, r);
            c.arcTo(x, y + h, x, y, r);
            c.arcTo(x, y, x + w, y, r);
            c.closePath(); c.fill();
        }


        var gcv = null, gctx = null, gDirty = true, gKey = '', gTick = 0;
        function renderGrid(P, m, dpr, now, W, H) {
            if (!gcv) { gcv = document.createElement('canvas'); gctx = gcv.getContext('2d'); }
            if (gcv.width !== W || gcv.height !== H) { gcv.width = W; gcv.height = H; gDirty = true; }
            /* 空洞会淡出，需要低频刷新：每 ~140ms 重画一次网格 */
            var tk = Math.floor(now / 140);
            if (tk !== gTick) {
                gTick = tk;
                for (var q = 0; q < eatenAt.length; q++) {
                    if (eatenAt[q] && now - eatenAt[q] < 2600) { gDirty = true; break; }
                }
                for (var q2 = 0; q2 < litAt.length; q2++) {
                    if (litAt[q2]) { gDirty = true; break; }
                }
            }
            if (!gDirty) return;
            gDirty = false;
            gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            gctx.clearRect(0, 0, m.w, m.h);
            for (var d = 0; d < ROWS; d++) {
                for (var w = startCol; w < COLS; w++) {
                    var idx = d * COLS + w;
                    var lv = cells[idx];
                    var x = (w - startCol) * (m.cell + m.gap), y = d * (m.cell + m.gap);
                    if (litAt[idx]) {
                        var k = Math.min(1, (now - litAt[idx]) / 420);
                        if (k >= 1) { litAt[idx] = 0; lv = Math.max(lv, 4); }
                        else {
                            gctx.fillStyle = rgba(P.secondary, 0.95 - k * 0.35);
                            roundRect(gctx, x, y, m.cell, m.cell, m.cell * 0.22);
                            continue;
                        }
                    }
                    var eat = eatenAt[idx] ? (now - eatenAt[idx]) / 2600 : 2;
                    if (eat < 1) {
                        gctx.fillStyle = 'rgba(255,255,255,0.028)';
                        roundRect(gctx, x, y, m.cell, m.cell, m.cell * 0.18);
                        gctx.strokeStyle = rgba(P.primary, 0.30 * (1 - eat));
                        gctx.lineWidth = 1;
                        gctx.stroke();
                        continue;
                    }
                    gctx.fillStyle = levelColor(lv, P);
                    roundRect(gctx, x, y, m.cell, m.cell, m.cell * 0.18);
                }
            }
        }

        var lastW = 0, lastH = 0, lastDpr = 0;
        function draw(ts) {
            var P = palette();
            var m = metrics();
            if (!m.w || m.w < 24 || m.h < 12) return;   /* 容器还没宽度就别画，避免只画出上半截 */
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            var W = Math.round(m.w * dpr), H = Math.round(m.h * dpr);
            if (W !== lastW || H !== lastH || dpr !== lastDpr) {
                cv.width = W; cv.height = H;
                cv.style.height = Math.round(m.h) + 'px';
                var daysEl = wall.querySelector('.gh-wall-days');
                if (daysEl && window.innerWidth >= 768) daysEl.style.height = Math.round(m.h) + 'px';
                lastW = W; lastH = H; lastDpr = dpr;
                gDirty = true;
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, m.w, m.h);

            var now = Date.now();
            /* 静态网格画到离屏画布，只在数据/尺寸/主题变化时重画 —— 每帧只贴图，省掉 370 次圆角绘制 */
            renderGrid(P, m, dpr, now, W, H);
            if (gcv.width) ctx.drawImage(gcv, 0, 0, m.w, m.h);

            if (snake) {
                var pulse = 0.55 + 0.45 * Math.sin(now / 260);
                if (snake.food) {
                    /* 不再用 shadowBlur 做发光（每帧模糊极耗，平板/手机直接掉帧）：
                       改成「一层大的半透明圆 + 一层实心圆」，视觉接近但不走滤镜 */
                    var fx0 = (snake.food.x - startCol) * (m.cell + m.gap);
                    var fy0 = snake.food.y * (m.cell + m.gap);
                    var fcx = fx0 + m.cell / 2, fcy = fy0 + m.cell / 2;
                    ctx.fillStyle = rgba(P.secondary, 0.10 + 0.10 * pulse);
                    ctx.beginPath(); ctx.arc(fcx, fcy, m.cell * (0.85 + 0.12 * pulse), 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = rgba(P.secondary, 0.55 + 0.35 * pulse);
                    ctx.beginPath(); ctx.arc(fcx, fcy, m.cell * 0.32, 0, Math.PI * 2); ctx.fill();
                }

                var p = snake.progress;
                /* 每步先快后慢一点，脖子不会硬生生停住 */
                var pe = p;
                var pts = [];
                var phase = now / 210;
                var nx = -snake.dir.y, ny = snake.dir.x;
                for (var i = snake.body.length - 1; i >= 0; i--) {
                    var cur = snake.body[i];
                    var nxt = (i === 0) ? snake.nextCell : snake.body[i - 1];
                    var px = cur.x + ((nxt ? nxt.x : cur.x) - cur.x) * pe;
                    var py = cur.y + ((nxt ? nxt.y : cur.y) - cur.y) * pe;
                    var sway = i === 0 ? 0 : Math.sin(phase - i * 0.85) * m.cell * 0.10 * (i / snake.body.length + 0.25);
                    pts.push({
                        x: (px - startCol) * (m.cell + m.gap) + m.cell / 2 + nx * sway,
                        y: py * (m.cell + m.gap) + m.cell / 2 + ny * sway
                    });
                }
                if (pts.length === 1) pts.push({ x: pts[0].x, y: pts[0].y });

                /* 外层柔光 */
                ctx.save();
                ctx.lineJoin = 'round'; ctx.lineCap = 'round';
                ctx.strokeStyle = rgba(P.secondary, 0.26);
                ctx.lineWidth = m.cell * 0.92;
                strokePath(ctx, pts);
                ctx.restore();

                /* 主体：头亮尾淡的一整条 */
                var g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
                g.addColorStop(0, rgba(P.primary, 0.32));
                g.addColorStop(0.6, rgba(P.primary, 0.86));
                g.addColorStop(1, rgba(P.secondary, 1));
                ctx.save();
                ctx.lineJoin = 'round'; ctx.lineCap = 'round';
                ctx.lineWidth = m.cell * 0.72;
                ctx.strokeStyle = g;
                strokePath(ctx, pts);
                ctx.restore();

                /* 脑袋 + 眼睛，朝着前进方向 */
                var hp = pts[pts.length - 1], hx = hp.x, hy = hp.y, d = snake.dir;
                ctx.fillStyle = rgba(P.secondary, 1);
                var hr = m.cell * (0.455 + 0.025 * Math.sin(now / 170));
                ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
                var ox = -d.y * m.cell * 0.17, oy = d.x * m.cell * 0.17;
                ctx.fillStyle = 'rgba(10,10,18,.9)';
                ctx.beginPath(); ctx.arc(hx + ox + d.x * m.cell * 0.12, hy + oy + d.y * m.cell * 0.12, Math.max(0.9, m.cell * 0.08), 0, Math.PI * 2); ctx.fill();
                ctx.beginPath(); ctx.arc(hx - ox + d.x * m.cell * 0.12, hy - oy + d.y * m.cell * 0.12, Math.max(0.9, m.cell * 0.08), 0, Math.PI * 2); ctx.fill();
            }
        }

        function strokePath(c, pts) {
            if (!pts.length) return;
            c.beginPath();
            c.moveTo(pts[0].x, pts[0].y);
            for (var i = 1; i < pts.length; i++) {
                var a = pts[i - 1], b = pts[i];
                /* 用二次曲线把拐角磨圆，看起来更"活" */
                c.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
                c.lineTo(b.x, b.y);
            }
            c.stroke();
        }

        /* ---------- 自动贪吃蛇：自己找豆吃，撞不到就随机拐弯 ---------- */
        function freeCell(x, y, body) {
            if (x < startCol || x >= COLS || y < 0 || y >= ROWS) return false;
            for (var i = 0; i < body.length - 1; i++) if (body[i].x === x && body[i].y === y) return false;
            return true;
        }
        function pickFood(body) {
            var used = {};
            body.forEach(function (b) { used[b.x + ',' + b.y] = 1; });
            for (var k = 0; k < 300; k++) {
                var x = startCol + Math.floor(Math.random() * visCols), y = Math.floor(Math.random() * ROWS);
                if (!used[x + ',' + y]) return { x: x, y: y };
            }
            return { x: Math.floor(visCols / 2) + startCol, y: 3 };
        }
        function chooseDir() {
            var head = snake.body[0];
            var cand = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].filter(function (d) {
                return freeCell(head.x + d.x, head.y + d.y, snake.body);
            });
            if (!cand.length) return null;
            /* 不允许 180° 掉头（除非只剩这一条路） */
            var notBack = cand.filter(function (d) { return !(d.x === -snake.dir.x && d.y === -snake.dir.y); });
            if (notBack.length) cand = notBack;
            var food = snake.food || head;
            var best = null, bestD = 1e9;
            cand.forEach(function (d) {
                var dist = Math.abs(head.x + d.x - food.x) + Math.abs(head.y + d.y - food.y);
                dist += Math.random() * 2.2;      /* 一点随机，避免每次都死板贴边 */
                if (dist < bestD) { bestD = dist; best = d; }
            });
            return best || cand[0];
        }

        function stepSnake() {
            var d = chooseDir();
            if (!d) { resetSnake(); return; }
            snake.dir = d;
            snake.nextCell = { x: snake.body[0].x + d.x, y: snake.body[0].y + d.y };
            snake.body.unshift({ x: snake.nextCell.x, y: snake.nextCell.y });
            var idx = snake.nextCell.y * COLS + snake.nextCell.x;
            if (snake.food && snake.nextCell.x === snake.food.x && snake.nextCell.y === snake.food.y) {
                litAt[idx] = Date.now();
                eatenAt[idx] = Date.now();
                gDirty = true;
                snake.boostUntil = Date.now() + 700;
                cells[idx] = 4;
                snake.score++;
                updateScore();
                snake.food = pickFood(snake.body);
                if (snake.score >= 45) { resetSnake(); return; }
            }
            while (snake.body.length > snake.len) snake.body.pop();
            snake.nextCell = { x: snake.body[0].x + snake.dir.x, y: snake.body[0].y + snake.dir.y };
            snake.progress = 0;
        }

        function resetSnake() {
            var cy = 3, cx = startCol + Math.floor(visCols * 0.3);
            snake.body = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }, { x: cx - 3, y: cy }];
            snake.dir = { x: 1, y: 0 };
            snake.len = 4;
            snake.score = 0;
            snake.progress = 0;
            snake.nextCell = { x: cx + 1, y: cy };
            snake.food = pickFood(snake.body);
            updateScore();
        }

        /* 蛇/网格跑在 rAF 里，贡献墙滚出视口后就不该再占帧 */
        var ghOnScreen = true;
        if (window.IntersectionObserver) {
            new IntersectionObserver(function (es) {
                ghOnScreen = es[0].isIntersecting;
                if (ghOnScreen && !raf) { prevTs = 0; raf = requestAnimationFrame(loop); }
            }, { threshold: 0.05 }).observe(wall);
        }

        document.addEventListener('lzx:power', function (e) { if (!e.detail.on && ghOnScreen && !raf) { prevTs = 0; raf = requestAnimationFrame(loop); } });
        /* 搜索面板盖上来时停掉这条循环，别在终端层后面空转 */
        function cmdkOpen() { return document.body.classList.contains('cmdk-open'); }
        document.addEventListener('lzx:overlay', function (e) {
            if (!e.detail.open && ghOnScreen && !raf) { prevTs = 0; raf = requestAnimationFrame(loop); }
        });
        var lastPaint = 0;
        var FRAME_CAP = (window.matchMedia && window.matchMedia('(pointer:coarse)').matches) || window.innerWidth < 820;
        function loop(ts) {
            if (!ghOnScreen || cmdkOpen() || (window.LZXPower && window.LZXPower.on())) { raf = 0; return; }
            if (!prevTs) prevTs = ts;
            var minGap = !snake ? 140 : (FRAME_CAP ? 30 : 0);
            if (minGap && ts - lastPaint < minGap) { raf = requestAnimationFrame(loop); return; }
            lastPaint = ts;
            var dt = Math.min(64, ts - prevTs);
            prevTs = ts;
            if (snake) {
                var stepMs = (snake.boostUntil && Date.now() < snake.boostUntil) ? snake.stepMs * 0.72 : snake.stepMs;
                snake.progress += dt / stepMs;
                while (snake.progress >= 1) { snake.progress -= 1; stepSnake(); if (!snake) break; }
            }
            draw(ts);
            raf = requestAnimationFrame(loop);
        }

        function startSnake() {
            snake = { body: [], dir: { x: 1, y: 0 }, nextCell: null, len: 4, score: 0, progress: 0, stepMs: 96, food: null };
            resetSnake();
            var btn = document.getElementById('gh-snake-toggle');
            if (btn) { btn.classList.add('on'); btn.title = 'Snake running'; }
        }
        function stopSnake() {
            snake = null;
            var btn = document.getElementById('gh-snake-toggle');
            if (btn) btn.classList.remove('on');
        }

        /* ---------- 统计 / 文案 ---------- */
        function fillStats() {
            var streak = 0, run = 0, best = 0, activeDays = 0;
            for (var d = 0; d < ROWS; d++) {
                for (var w = 0; w < COLS; w++) {
                    var lv = cells[d * COLS + w];
                    if (lv > 0) {
                        activeDays++; run++;
                        if (run > streak) streak = run;
                        var v = lv * 3;
                        if (v > best) best = v;
                    } else run = 0;
                }
            }
            var zh = document.documentElement.lang === 'zh-CN';
            var e1 = document.getElementById('gh-stat-streak');
            var e2 = document.getElementById('gh-stat-best');
            var e3 = document.getElementById('gh-stat-rate');
            if (e1) e1.textContent = streak + (zh ? ' 天' : 'd');
            if (e2) e2.textContent = best + '×';
            if (e3) e3.textContent = Math.round(activeDays / (COLS * ROWS) * 100) + '%';
        }
        function updateScore() {
            var sc = document.getElementById('gh-score');
            if (sc) sc.innerHTML = '<b>' + (snake ? snake.score : 0) + '</b><span>SCORE</span>';
            var tot = document.getElementById('gh-total');
            if (tot) {
                var zh = document.documentElement.lang === 'zh-CN';
                tot.textContent = (baseTotal + (snake ? snake.score * 3 : 0)).toLocaleString() + (zh ? ' 次贡献 · 近一年' : ' contributions · past year');
            }
        }

        /* ---------- 月份 / 交互 ---------- */
        function renderMonths() {
            var box = document.getElementById('gh-months');
            if (!box) return;
            var now = new Date();
            var names = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
            syncVis();
            var N = (visCols === COLS) ? 8 : 4, html = '';
            for (var i = 0; i < N; i++) {
                var wIdx = startCol + Math.round(i * (visCols - 1) / (N - 1));
                var d = new Date(now.getTime() - (COLS - 1 - wIdx) * 7 * 86400000);
                html += '<span style="left:' + ((wIdx - startCol) / Math.max(1, visCols - 1) * 100).toFixed(2) + '%">' + names[d.getMonth()] + '</span>';
            }
            box.innerHTML = html;
        }

        var snakeBtn = document.getElementById('gh-snake-toggle');
        if (snakeBtn) snakeBtn.addEventListener('click', function () { if (snake) stopSnake(); else startSnake(); });

        /* 很小的入口：切换「本地满墙」↔「我的真实 GitHub 贡献」 */
        var srcBtn = document.getElementById('gh-src-toggle');
        if (srcBtn) srcBtn.addEventListener('click', function () {
            if (!showRemote) {
                srcBtn.classList.add('on');
                srcBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                setSub('FETCHING GITHUB…');
                loadRemote(function (ok) {
                    srcBtn.innerHTML = ok ? 'GH' : 'GH';
                    if (ok) {
                        showRemote = true;
                        setSub('LIVE · GITHUB.COM/LOOPZLX · PAST YEAR');
                        srcBtn.classList.add('on');
                    } else {
                        showRemote = false;
                        srcBtn.classList.remove('on');
                        setSub('GITHUB UNREACHABLE · LOCAL SAMPLE');
                    }
                    fillStats(); updateScore(); draw();
                });
            } else {
                showRemote = false;
                srcBtn.classList.remove('on');
                buildLocal();
                setSub('FULL SAMPLE · TAP GH FOR LIVE DATA');
                fillStats(); updateScore(); draw();
            }
        });

        var lastThemeCls = document.documentElement.className;
        var lastLang = document.documentElement.lang;
        setInterval(function () {
            if (document.documentElement.className !== lastThemeCls) { lastThemeCls = document.documentElement.className; gDirty = true; draw(); }
            if (document.documentElement.lang !== lastLang) { lastLang = document.documentElement.lang; fillStats(); updateScore(); }
        }, 800);

        window.addEventListener('resize', function () { renderMonths(); draw(); });

        buildLocal();
        renderMonths();
        renderStack();
        fillStats();
        updateScore();
        setSub('FULL SAMPLE · TAP GH FOR LIVE DATA');
        draw();
        setTimeout(draw, 300);
        prevTs = 0;
        startSnake();
        raf = requestAnimationFrame(loop);
        window.LZXSnake = { start: startSnake, stop: stopSnake };
    }

    /* B 方案：语言占比 + 最近提交（全部来自真实数据，不再写死） */
    var STACK_FILES = [
        'archive/celeste-1a/celeste.css', 'css/gamehub.css', 'css/osu.css',
        'css/style.css', 'archive/celeste-1a/celeste.html', 'html/gamehub/gamehub.html',
        'html/home/home.html', 'html/osu/osu.html',
        'index.html', 'archive/celeste-1a/js/celeste-boot.js', 'archive/celeste-1a/js/celeste-core.js',
        'archive/celeste-1a/js/celeste-editor.js', 'archive/celeste-1a/js/celeste-level.js', 'archive/celeste-1a/js/celeste-player.js',
        'archive/celeste-1a/js/celeste-render.js', 'archive/celeste-1a/js/celeste-settings.js', 'archive/celeste-1a/js/celeste-ui.js',
        'js/gamehub/games/game-2048.js', 'js/gamehub/gamehub-core.js', 'js/gamehub/gamehub-i18n.js', 'js/gamehub/game-lab-lang.js',
        'js/gamehub/games/game-minesweeper.js', 'js/gamehub/games/game-snake.js', 'js/app/ui/achievements.js',
        'js/app/ui/audio-player.js', 'js/loaders/gamehub.js',
        'js/app/main.js',
        'js/loaders/osu.js', 'js/app/savecode.js', 'js/app/ui/effects.js',
        'js/osu/osu-audio.js', 'js/osu/osu-beatmap.js', 'js/osu/osu-boot.js',
        'js/osu/osu-core.js', 'js/osu/osu-game.js', 'js/osu/osu-i18n.js',
        'js/osu/osu-mode-catch.js', 'js/osu/osu-mode-mania.js', 'js/osu/osu-mode-standard.js',
        'js/osu/osu-mode-taiko.js', 'js/osu/osu-replay.js', 'js/osu/osu-settings.js', 'js/osu/osu-touch.js',
        'js/osu/osu-ui.js', 'load.html',
        'sw.js'
    ];
    var STACK_LABEL = { js: 'JAVASCRIPT', css: 'CSS', html: 'HTML', txt: 'DOCS', md: 'DOCS' };
    var stackCache = null;

    /* v6.7.1：一次性把四行组装好，宽度直接写死进 style。
       之前用 setTimeout 逐行补宽度：浏览器一旦节流/丢定时器，条就永远是 0 宽，
       看起来像「MIX 只剩一行」。现在没有任何异步依赖，渲染即成品。 */
    function stackRender(rows) {
        var box = document.getElementById('gh-stack-bars');
        if (!box) return;
        if (!rows || rows.length < 2) return;   /* 探测失败别用残缺结果覆盖完整快照 */
        var html = '';
        rows.forEach(function (d, i) {
            var v = Math.max(0, Math.min(100, Number(d.v) || 0));
            /* 行内只写宽度：颜色/渐变交给 CSS 类，行内 var() 在部分 WebView 上会失效，
               导致某一行的条完全看不见；opacity 递减也会让最后一行淡到像丢了。 */
            html += '<div class="gh-stack-row">'
                + '<span class="gh-stack-name">' + d.n + '</span>'
                + '<span class="gh-stack-track">'
                + '<i class="gh-stack-fill" style="width:' + v + '%"></i>'
                + '</span>'
                + '<span class="gh-stack-val">' + v + '%</span>'
                + '</div>';
        });
        box.innerHTML = html;
    }

    function renderStack() {
        if (stackCache) { stackRender(stackCache); return; }
        /* 先给一份按本地快照统计的真实值，HTTP 探测成功后再覆盖 */
        stackRender([
            { n: 'JAVASCRIPT', v: 64 }, { n: 'CSS', v: 20 }, { n: 'HTML', v: 8 }, { n: 'DOCS', v: 8 }
        ]);
        var sizes = {};
        Promise.all(STACK_FILES.map(function (f) {
            return fetch(f, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
                if (!r.ok) return 0;
                return Number(r.headers.get('Content-Length') || 0);
            }).catch(function () { return 0; });
        })).then(function (list) {
            var agg = {};
            STACK_FILES.forEach(function (f, i) {
                if (!list[i]) return;
                var ext = f.split('.').pop().toLowerCase();
                var key = ext === 'txt' || ext === 'md' ? 'txt' : ext;
                agg[key] = (agg[key] || 0) + list[i];
            });
            var total = 0; Object.keys(agg).forEach(function (k) { total += agg[k]; });
            if (!total) return;
            var rows = Object.keys(agg).map(function (k) {
                return { k: k, v: Math.round(agg[k] / total * 100) };
            }).sort(function (a, b) { return b.v - a.v; }).slice(0, 4);
            stackCache = rows.map(function (r) { return { n: STACK_LABEL[r.k] || r.k.toUpperCase(), v: r.v }; });
            stackRender(stackCache);
        });
        /* 仓库数量 / 星 / 置顶：ungh 镜像（GitHub API 匿名限流时仍可用） */
        fetch('https://ungh.cc/users/loopzlx/repos', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
            var repos = (j && j.repos) || [];
            if (!repos.length) return;
            var stars = repos.reduce(function (a, b) { return a + (b.stars || 0); }, 0);
            var last = repos[0] && repos[0].pushedAt ? repos[0].pushedAt : '';
            var note = document.getElementById('gh-stack-note');
            if (note) {
                var zh = document.documentElement.lang === 'zh-CN';
                note.textContent = repos.length + (zh ? ' 个仓库 · ★ ' : (repos.length === 1 ? ' repo · ★ ' : ' repos · ★ ')) + stars + (zh ? ' · 置顶 1' : ' · 1 pinned');
            }
            var repoEl = document.getElementById('gh-stack-repo');
            if (repoEl && repos[0].repo) repoEl.textContent = repos[0].repo;
            if (last) {
                var em = document.querySelector('.gh-stack-last em');
                if (em) em.textContent = '· ' + relTime(last) + ' ago';
            }
        }).catch(function () {
            fetch('data/repos.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (payload) {
                var repos = Array.isArray(payload) ? payload : (payload.repos || []);
                if (!Array.isArray(repos) || !repos.length) return;
                var note = document.getElementById('gh-stack-note');
                if (note) note.textContent = repos.length + ' repos · ★ ' + repos.reduce(function (a, b) { return a + (b.stargazers_count || 0); }, 0);
            }).catch(function () { });
        });
    }

    function relTime(iso) {
        var t = Date.parse(iso); if (!t) return '';
        var h = Math.max(0, Math.round((Date.now() - t) / 3600000));
        if (h < 1) return 'now';
        if (h < 24) return h + 'h';
        return Math.round(h / 24) + 'd';
    }

    /* 播放器：首屏不显示，往下滑淡入；进入任一覆盖层常驻。
       悬浮歌词跟随同一状态（body.player-revealed），并贴着播放条上沿自适应定位。 */
    function initPlayerReveal() {
        var wrap = document.getElementById('audio-wrapper');
        if (!wrap) return;
        var playerEl = document.getElementById('audio-container');
        var OVERLAY = ['osu-open', 'gamehub-open', 'celeste-open'];
        var logWin = document.getElementById('log-window');
        function syncLyricAnchor() {
            if (!playerEl) return;
            var bottom = 10;
            try {
                var b = parseFloat(getComputedStyle(wrap).bottom);
                if (isFinite(b)) bottom = b;
            } catch (e) { }
            var h = playerEl.offsetHeight || wrap.offsetHeight || 68;
            var gap = window.innerWidth <= 640 ? 14 : 18;
            document.documentElement.style.setProperty('--lzx-lyric-anchor', Math.round(bottom + h + gap) + 'px');
        }
        function sync() {
            var overlay = OVERLAY.some(function (c) { return document.body.classList.contains(c); });
            var show = overlay || window.scrollY > 240 || window.innerHeight < 520;
            wrap.classList.toggle('is-visible', show);
            document.body.classList.toggle('player-revealed', show);
            /* 日志窗现在在「I/O 接口」命令行下方，属于文档流，常显，不参与浮层显隐；
               于是它再也不会压住 STACK MIX 的 bar / 百分比。 */
            if (logWin && logWin.classList.contains('is-visible') && !logWin.closest('#transmission')) {
                logWin.classList.remove('is-visible');
            }
        }
        function onResize() { sync(); syncLyricAnchor(); }
        window.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', onResize);
        setInterval(sync, 500);
        sync();
        syncLyricAnchor();
        setTimeout(syncLyricAnchor, 300);
    }

    function boot() {
        applyMotion();
        initSpectrum();
        initPlayerReveal();
        initThemePicker();
        initAchEntry();
        initPWA();
        initGHWall();   /* 首页贡献墙已下线，这里会立刻返回 */
        /* 语言切换时若成就墙正开着，直接重绘一遍（不再显示中英混排） */
        setInterval(function () {
            if (!wallOpen || !wall) return;
            var cur = (window.LZXAch && window.LZXAch.lang) ? window.LZXAch.lang() : (document.documentElement.lang === 'zh-CN' ? 'zh' : 'en');
            if (cur !== wallLang) renderAchWall();
        }, 700);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 60); });
    else setTimeout(boot, 60);

    window.LZXUIExtras = { achWall: openAchWall };
})();
;
/* ==== js/app/preload.js ==== */
/* 预加载模块：在控制台里配置，空闲时把所选模块的页面 / 脚本 / 样式提前拉进浏览器与 SW 缓存。
   默认关闭；开关、触发时机、网络策略与模块清单都持久化在 localStorage.lzx.preload。 */
(function () {
  'use strict';
  if (window.LZXPreload) return;

  var KEY = 'lzx.preload';
  var DONE_KEY = 'lzx.preload.done';
  var MANIFEST = 'data/preload.json';
  var MODULES = [
    { id: 'osu', zh: 'osu! 音游', en: 'osu!' },
    { id: 'gamehub', zh: 'GameHub 游戏中心', en: 'GameHub' },
    { id: 'madeline', zh: 'MADELINE 蔚蓝移植', en: 'MADELINE' },
    { id: 'tools', zh: 'Tools 工具箱', en: 'Tools' },
    { id: 'resources', zh: '资源库', en: 'Resources' },
    { id: 'glyph', zh: 'Glyph Engine 字符引擎', en: 'Glyph Engine' },
    { id: 'photos', zh: '照片墙', en: 'Photographs' },
    { id: 'blog', zh: '博客', en: 'Blog' },
    { id: 'wiki', zh: 'Celeste Wiki', en: 'Celeste Wiki' },
    { id: 'about', zh: '关于我', en: 'About' }
  ];
  var DEFAULTS = {
    on: false,
    mode: 'idle',      /* idle | load */
    net: 'wifi',       /* wifi | any */
    modules: {}
  };
  MODULES.forEach(function (m) { DEFAULTS.modules[m.id] = true; });

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  function getSettings() {
    var saved = lsGet(KEY, null) || {};
    var out = clone(DEFAULTS);
    if (typeof saved.on === 'boolean') out.on = saved.on;
    if (saved.mode === 'load' || saved.mode === 'idle') out.mode = saved.mode;
    if (saved.net === 'any' || saved.net === 'wifi') out.net = saved.net;
    if (saved.modules && typeof saved.modules === 'object') {
      Object.keys(out.modules).forEach(function (id) { if (typeof saved.modules[id] === 'boolean') out.modules[id] = saved.modules[id]; });
    }
    return out;
  }
  function saveSettings(next) {
    var cur = getSettings();
    if (next) {
      if (typeof next.on === 'boolean') cur.on = next.on;
      if (next.mode === 'load' || next.mode === 'idle') cur.mode = next.mode;
      if (next.net === 'any' || next.net === 'wifi') cur.net = next.net;
      if (next.modules) Object.keys(cur.modules).forEach(function (id) { if (typeof next.modules[id] === 'boolean') cur.modules[id] = next.modules[id]; });
    }
    lsSet(KEY, cur);
    return cur;
  }

  function netOk(s) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if ((s && s.net) === 'any') return true;
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return true;
    if (c.saveData) return false;
    var et = String(c.effectiveType || '');
    if (/(^|-)(2g|3g)$/.test(et) && et !== '4g') return false;
    if (c.type === 'cellular' || et === '3g' || et === '2g') return false;
    return true;
  }

  function emit(type) {
    var ev;
    try { ev = new CustomEvent(type || 'lzx-preload-state', { detail: clone(state) }); } catch (e) { return; }
    window.dispatchEvent(ev);
  }

  var manPromise = null;
  function manifest(force) {
    if (manPromise && !force) return manPromise;
    manPromise = fetch(MANIFEST, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('预加载清单不可用（' + r.status + '）');
      return r.json();
    }).catch(function (e) { manPromise = null; throw e; });
    return manPromise;
  }

  var state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: '', error: '', startedAt: 0, finishedAt: 0 };
  var runningPromise = null;
  var cancelled = false;
  var activeCtrls = [];

  function labelOf(id) {
    var m = MODULES.filter(function (x) { return x.id === id; })[0];
    return m ? { zh: m.zh, en: m.en } : { zh: id, en: id };
  }

  function run(opts) {
    opts = opts || {};
    if (runningPromise) return runningPromise;
    var s = getSettings();
    if (!s.on && !opts.force) {
      state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: 'off', error: '', startedAt: 0, finishedAt: Date.now() };
      emit(); return Promise.resolve(clone(state));
    }
    if (!netOk(s)) {
      state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: 'network', error: '', startedAt: 0, finishedAt: Date.now() };
      emit(); return Promise.resolve(clone(state));
    }
    cancelled = false;
    activeCtrls = [];
    runningPromise = (async function () {
      try {
        var man = await manifest();
        var byId = man.modules || {};
        var chosen = MODULES.map(function (m) { return m.id; }).filter(function (id) { return s.modules[id] && byId[id] && byId[id].files && byId[id].files.length; });
        var totalFiles = 0, totalBytes = 0;
        chosen.forEach(function (id) { totalFiles += byId[id].files.length; totalBytes += Number(byId[id].bytes) || 0; });
        if (!chosen.length) {
          state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: 'empty', error: '', startedAt: 0, finishedAt: Date.now() };
          emit(); return clone(state);
        }
        state = { running: true, totalFiles: totalFiles, doneFiles: 0, totalBytes: totalBytes, module: '', moduleLabel: '', failed: 0, skipped: '', error: '', startedAt: Date.now(), finishedAt: 0 };
        emit();

        var existing = lsGet(DONE_KEY, null) || {};
        var doneMods = (existing.ver === man.generated && existing.modules) ? existing.modules : {};
        var okModules = 0, failedFiles = 0;

        outer:
        for (var mi = 0; mi < chosen.length; mi++) {
          var id = chosen[mi], info = byId[id], lab = labelOf(id);
          if (cancelled) break;
          state.module = id;
          state.moduleLabel = (function () { try { return localStorage.getItem('lzx.lang') === 'zh' ? lab.zh : lab.en; } catch (e) { return lab.en; } })();
          emit();
          var files = info.files;
          var before = state.doneFiles;
          for (var i = 0; i < files.length; i += 4) {
            if (cancelled) break outer;
            var batch = files.slice(i, i + 4);
            await Promise.all(batch.map(function (f) {
              var ctrl = null;
              try { ctrl = new AbortController(); activeCtrls.push(ctrl); } catch (e) {}
              var url = f + (f.indexOf('?') >= 0 ? '' : '?v=' + encodeURIComponent(man.generated || ''));
              return fetch(url, { credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
                if (!r.ok) throw new Error(r.status);
                return r.text();
              }).catch(function (e) {
                if (!cancelled && !(e && e.name === 'AbortError')) { failedFiles++; state.failed = failedFiles; }
              }).finally(function () {
                if (ctrl) { var k = activeCtrls.indexOf(ctrl); if (k >= 0) activeCtrls.splice(k, 1); }
                state.doneFiles++;
                emit();
              });
            }));
          }
          if (!cancelled && state.doneFiles - before >= Math.ceil(files.length * 0.8)) {
            doneMods[id] = { at: Date.now(), files: files.length, bytes: Number(info.bytes) || 0 };
            okModules++;
          }
        }

        var finishedAt = Date.now();
        if (cancelled) {
          state = { running: false, totalFiles: totalFiles, doneFiles: state.doneFiles, totalBytes: totalBytes, module: '', moduleLabel: '', failed: failedFiles, skipped: 'cancelled', error: '', startedAt: state.startedAt, finishedAt: finishedAt };
        } else {
          state = { running: false, totalFiles: totalFiles, doneFiles: state.doneFiles, totalBytes: totalBytes, module: '', moduleLabel: '', failed: failedFiles, skipped: '', error: '', startedAt: state.startedAt, finishedAt: finishedAt, modulesDone: okModules };
          lsSet(DONE_KEY, { ver: man.generated, at: finishedAt, modules: doneMods });
          emit('lzx-preload-done');
        }
        emit();
        return clone(state);
      } catch (e) {
        state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: '', error: String((e && e.message) || e), startedAt: 0, finishedAt: Date.now() };
        emit();
        return clone(state);
      } finally {
        runningPromise = null;
        activeCtrls = [];
      }
    })();
    return runningPromise;
  }

  function stop() {
    cancelled = true;
    activeCtrls.forEach(function (c) { try { c.abort(); } catch (e) {} });
    activeCtrls = [];
  }

  async function clearCache() {
    var man = await manifest();
    var files = [];
    Object.keys(man.modules || {}).forEach(function (id) { (man.modules[id].files || []).forEach(function (f) { files.push(f); }); });
    var removed = 0;
    try {
      if ('caches' in window) {
        var names = await caches.keys();
        for (var i = 0; i < names.length; i++) {
          var c = await caches.open(names[i]);
          for (var j = 0; j < files.length; j++) {
            var abs = new URL(files[j], location.href).href;
            try {
              if (await c.delete(abs, { ignoreSearch: true })) removed++;
              var withQ = abs + '?v=' + encodeURIComponent(man.generated || '');
              if (await c.delete(withQ, { ignoreSearch: true })) removed++;
            } catch (e) {}
          }
        }
      }
    } catch (e) {}
    try { localStorage.removeItem(DONE_KEY); } catch (e) {}
    state = { running: false, totalFiles: 0, doneFiles: 0, totalBytes: 0, module: '', moduleLabel: '', failed: 0, skipped: 'cleared', error: '', startedAt: 0, finishedAt: Date.now() };
    emit();
    return removed;
  }

  function getDone() {
    var d = lsGet(DONE_KEY, null);
    return d && typeof d === 'object' ? d : null;
  }

  /* 启动：满足条件时按设置自动预加载（每个页面生命周期只调度一次） */
  var autoScheduled = false;
  function auto() {
    if (autoScheduled) return;
    autoScheduled = true;
    var s = getSettings();
    if (!s.on) return;
    var go = function () {
      var later = function () { if (!runningPromise) run(); };
      if (s.mode === 'load') { setTimeout(later, 700); return; }
      var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 1400); };
      idle(later, { timeout: 5000 });
    };
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }

  window.LZXPreload = {
    MODULES: MODULES,
    KEYS: { settings: KEY, done: DONE_KEY },
    getSettings: getSettings,
    saveSettings: saveSettings,
    netOk: function () { return netOk(getSettings()); },
    manifest: manifest,
    getState: function () { return clone(state); },
    getDone: getDone,
    run: run,
    stop: stop,
    clearCache: clearCache,
    clearRecord: function () { try { localStorage.removeItem(DONE_KEY); } catch (e) {} }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
  else auto();
})();
;
/* ==== js/app/savecode.js ==== */
/* savecode.js —— v5.2
 * 存档码（导出/导入/合并）、/diag 自检、关于面板、无障碍补丁
 * 依赖：无（可选 window.LZXAch / window.CyberTheme）
 */
(function () {
    'use strict';
  /* 语言：控制台整体跟随站点语言（localStorage 的 lzx.lang），L(中文, English) */
  function LANG() { try { return localStorage.getItem('lzx.lang') === 'zh' ? 'zh' : 'en'; } catch (e) { return 'en'; } }
  function L(zh, en) { return LANG() === 'zh' ? zh : (en == null ? zh : en); }
  /* 写入 innerHTML 前转义（名称 / 段位 / 币种码等可能来自存档码、分享链接或外部接口） */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    if (window.LZXTool) return;

    var T = window.LZXTool = {};
    var VERSION = '1.0';

    /* ============================== 白名单 ============================== */
    /* 会被打包进存档码的 key（成绩、进度、偏好）；临时缓存类一律排除 */
    var KEYS = [
        'osu.best.v2', 'osu.board.v1', 'osu.history.v1', 'osu_settings', 'osu_keybinds', 'osu.profile', 'osu.skin', 'osu_lang', 'osu_local_favorites_v1', 'osu_local_recent_v1', 'osu.replay.v1', 'osu_modes_played_v1', 'lzx.osu.modes',
        'celeste.pb.v1', 'celeste.custom.v1', 'celeste.lib.v1', 'celeste.settings.v2', 'celeste.keys.v1',
        'gh_2048_best', 'gh_2048_save_v1', 'gh_snake_best', 'gh_snake_save_v1', 'gh_mines_best', 'gh_mines_save_v1', 'gh_lang',
        'lzx.ach.v1', 'lzx.ach.seen', 'lzx.ach.total', 'lzx.blog.fav', 'lzx.blog.read', 'lzx.blog.pos', 'lz_reaction_best', 'lz_seq_best',
        'lzx.theme', 'theme', 'lzx.motion', 'lzx.lowpower', 'lzx.visits', 'lzx.lang', 'lzx.hist', 'lzx.lastview', 'lzx.rememberview', 'lzx.uid', 'site_lang', 'lang'
    ];
    var PREFIX_KEYS = ['lz_pz_', 'lz_sc_', 'lz_mem_', 'lz_aim_', 'lzx.ach.cnt.', 'osu.best.v2.', 'osu.board.v1.', 'osu.history.v1.'];
    /* 体积大、可选的（默认勾选） */
    var HEAVY = ['celeste.custom.v1', 'celeste.lib.v1', 'osu.board.v1', 'osu.replay.v1'];

    function isKey(k) {
        if (KEYS.indexOf(k) >= 0) return true;
        for (var i = 0; i < PREFIX_KEYS.length; i++) if (k.indexOf(PREFIX_KEYS[i]) === 0) return true;
        return false;
    }

    function collect(includeHeavy) {
        var d = {};
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                if (!isKey(k) || /(^|\.)cache|__lzx_probe/i.test(k)) continue;
                if (!includeHeavy && HEAVY.indexOf(k) >= 0) continue;
                var v = localStorage.getItem(k);
                if (v != null) d[k] = v;
            }
        } catch (e) {}
        return d;
    }

    /* ============================== 编码 ============================== */
    function b64u(u8) {
        var s = '', i;
        for (i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
        return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function unb64u(str) {
        str = str.replace(/-/g, '+').replace(/_/g, '/');
        while (str.length % 4) str += '=';
        var s = atob(str), u8 = new Uint8Array(s.length), i;
        for (i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
        return u8;
    }
    function fnv(s) {
        var h = 0x811c9dc5;
        for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
        return ('0000000' + h.toString(16)).slice(-8);
    }

    async function pack(obj) {
        var json = JSON.stringify(obj);
        var bytes = new TextEncoder().encode(json);
        var gz = null;
        try {
            if (typeof CompressionStream === 'function') {
                var st = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
                gz = new Uint8Array(await new Response(st).arrayBuffer());
            }
        } catch (e) { gz = null; }
        var prefix = gz ? 'LZX1G' : 'LZX1R';
        return prefix + '-' + b64u(gz || bytes) + '-' + fnv(json);
    }

    /* 可选口令加密：PBKDF2(SHA-256, 150k 次) → AES-GCM；密文再包一层 LZX1E-<b64url(salt|iv|密文)>-<校验> */
    async function deriveKey(pass, salt) {
        var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    async function encryptCode(code, pass) {
        if (!(window.crypto && crypto.subtle)) throw new Error(L('当前环境不支持加密（需要 https 或 localhost）', 'Encryption is unavailable here (needs https or localhost)'));
        var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
        var ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await deriveKey(pass, salt), new TextEncoder().encode(code)));
        var all = new Uint8Array(28 + ct.length); all.set(salt, 0); all.set(iv, 16); all.set(ct, 28);
        var b = b64u(all);
        return 'LZX1E-' + b + '-' + fnv(b);
    }
    async function decryptCode(code, pass) {
        var m = code.match(/^LZX1E-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/);
        if (!m || fnv(m[1]) !== m[2]) throw new Error(L('加密存档码已损坏或被截断', 'The encrypted save is corrupt or truncated'));
        if (!pass) throw new Error(L('这是加密存档，请先在「口令」框里填入口令', 'This save is encrypted — fill the passphrase box first'));
        var all = unb64u(m[1]);
        try {
            var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, await deriveKey(pass, all.slice(0, 16)), all.slice(28));
            return new TextDecoder().decode(pt);
        } catch (e) { throw new Error(L('口令不对（或存档被改动过）', 'Wrong passphrase (or the save was modified)')); }
    }
    function isEncrypted(code) { return /^\s*LZX1E-/.test(String(code || '')); }

    async function unpack(code, pass) {
        code = String(code || '').replace(/\s+/g, '');
        if (isEncrypted(code)) code = await decryptCode(code, pass);
        var m = code.match(/^LZX1([GR])-([A-Za-z0-9_-]+)-([0-9a-f]{8})$/);
        if (!m) throw new Error(L('格式不对（应以 LZX1G- / LZX1R- 开头，末尾 8 位校验）', 'Bad format (should start with LZX1G- / LZX1R- and end with 8 checksum chars)'));
        var u8 = unb64u(m[2]), text;
        if (m[1] === 'G') {
            if (typeof DecompressionStream !== 'function') throw new Error(L('当前浏览器不支持解压，请用 Chrome', 'This browser cannot decompress — please use Chrome'));
            var st = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
            text = await new Response(st).text();
        } else {
            text = new TextDecoder().decode(u8);
        }
        if (fnv(text) !== m[3]) throw new Error(L('校验失败：存档码可能被截断或改动过', 'Checksum failed: the save may be truncated or modified'));
        var obj = JSON.parse(text);
        if (!obj || obj.app !== 'lzx' || !obj.data) throw new Error(L('这不是 LOOPZLX 的存档码', 'This is not a LOOPZLX save'));
        if (obj.v > 2) throw new Error(L('存档版本过高（v', 'Save version too new (v') + obj.v + L('），请用更新的站点导入', ') — import it on a newer build'));
        return obj;
    }

    /* ============================== 合并 ============================== */
    function numMax(a, b) {
        var x = parseFloat(a), y = parseFloat(b);
        if (!isFinite(x)) return b;
        if (!isFinite(y)) return a;
        return x >= y ? a : b;
    }
    function numMin(a, b) {
        var x = parseFloat(a), y = parseFloat(b);
        if (!isFinite(x)) return b;
        if (!isFinite(y)) return a;
        return x <= y ? a : b;
    }
    function jsonTry(s) { try { return JSON.parse(s); } catch (e) { return null; } }

    /* 返回 { value, action: 'write'|'keep' } */
    function mergeValue(key, local, incoming) {
        if (local == null) return { value: incoming, action: 'write' };
        if (/settings|keybind|skin|lang|theme|motion|lowpower|profile|favorites|recent|lastview|rememberview/.test(key)) return { value: incoming, action: 'write' };

        /* 纯数字型最佳值 */
        if (/^gh_(2048|snake|mines)_best$/.test(key) || key === 'lzx.ach.total') {
            var w = numMax(local, incoming);
            return { value: w === local ? local : incoming, action: w === local ? 'keep' : 'write' };
        }

        /* GameHub 脑力 / 反应：数值越小越好（用时、步数、毫秒），序列记忆越大越好；华容道是 {moves, sec} */
        if (/^lz_(sc|mem|aim)_\d+$/.test(key) || key === 'lz_reaction_best') {
            var na = parseFloat(local), nb = parseFloat(incoming);
            if (!isFinite(nb)) return { value: local, action: 'keep' };
            return (!isFinite(na) || nb < na) ? { value: incoming, action: 'write' } : { value: local, action: 'keep' };
        }
        if (key === 'lz_seq_best') { var w2 = numMax(local, incoming); return { value: w2 === local ? local : incoming, action: w2 === local ? 'keep' : 'write' }; }
        if (/^lz_pz_\d+$/.test(key)) {
            var pa = jsonTry(local), pb = jsonTry(incoming);
            return (pb && pb.moves && (!pa || !pa.moves || pb.moves < pa.moves)) ? { value: incoming, action: 'write' } : { value: local, action: 'keep' };
        }

        var lo = jsonTry(local), inc = jsonTry(incoming);

        /* Blog 收藏：文章 slug 数组，取并集（Token 绝不进存档码，评论草稿也不进） */
        if (key === 'lzx.blog.fav' && Array.isArray(lo) && Array.isArray(inc)) {
            var u = lo.slice(), ch = false;
            inc.forEach(function (x) { if (typeof x === 'string' && u.indexOf(x) < 0) { u.push(x); ch = true; } });
            return { value: JSON.stringify(u), action: ch ? 'write' : 'keep' };
        }

        /* osu PB：{beatmapKey: score} */
        if (key === 'osu.best.v2' && lo && inc && typeof lo === 'object' && typeof inc === 'object') {
            var merged = {}, changed = false, k;
            for (k in lo) merged[k] = lo[k];
            for (k in inc) {
                if (!(k in merged)) { merged[k] = inc[k]; changed = true; }
                else {
                    var a = merged[k], b = inc[k];
                    var sa = typeof a === 'object' ? (a.score || a.s || 0) : a;
                    var sb = typeof b === 'object' ? (b.score || b.s || 0) : b;
                    if (parseFloat(sb) > parseFloat(sa)) { merged[k] = b; changed = true; }
                }
            }
            return { value: JSON.stringify(merged), action: changed ? 'write' : 'keep' };
        }

        /* Celeste PB：{关卡: 时间}，越小越好 */
        if (key === 'celeste.pb.v1' && lo && inc && typeof lo === 'object' && typeof inc === 'object') {
            var m2 = {}, c2 = false, kk;
            for (kk in lo) m2[kk] = lo[kk];
            for (kk in inc) {
                if (!(kk in m2)) { m2[kk] = inc[kk]; c2 = true; }
                else if (numMin(m2[kk], inc[kk]) === inc[kk] && inc[kk] !== m2[kk]) { m2[kk] = inc[kk]; c2 = true; }
            }
            return { value: JSON.stringify(m2), action: c2 ? 'write' : 'keep' };
        }

        /* osu 本地榜：数组，按分数去重取前 10 */
        if (key === 'osu.board.v1' && Array.isArray(lo) && Array.isArray(inc)) {
            var all = lo.concat(inc).filter(function (x) { return x && (x.score || x.s); });
            var seen = {}, out = [];
            all.sort(function (p, q) { return (q.score || q.s || 0) - (p.score || p.s || 0); });
            for (var j = 0; j < all.length && out.length < 10; j++) {
                var sig = (all[j].beatmap || all[j].mod || '') + '|' + (all[j].score || all[j].s);
                if (seen[sig]) continue;
                seen[sig] = 1; out.push(all[j]);
            }
            var nLocal = lo.length, nOut = out.length;
            return { value: JSON.stringify(out), action: nOut > nLocal ? 'write' : 'keep' };
        }

        /* 成就：对象并集，保留更早的解锁时间 */
        if ((key === 'lzx.ach.v1' || key === 'lzx.ach.seen') && lo && inc && typeof lo === 'object') {
            var m3 = {}, c3 = false, k3;
            for (k3 in lo) m3[k3] = lo[k3];
            for (k3 in inc) {
                if (!(k3 in m3)) { m3[k3] = inc[k3]; c3 = true; }
                else if (inc[k3] && lo[k3] && String(inc[k3]) < String(lo[k3])) { m3[k3] = inc[k3]; c3 = true; }
                else if (!lo[k3] && inc[k3]) { m3[k3] = inc[k3]; c3 = true; }
            }
            return { value: JSON.stringify(m3), action: c3 ? 'write' : 'keep' };
        }

        /* 自制图 / 图库：按 name 去重，本地优先 */
        if ((key === 'celeste.custom.v1' || key === 'celeste.lib.v1') && Array.isArray(lo) && Array.isArray(inc)) {
            var names = {}, add = 0;
            lo.forEach(function (x) { if (x && x.name) names[x.name] = 1; });
            var res = lo.slice();
            inc.forEach(function (x) {
                if (!x) return;
                if (x.name && names[x.name]) return;
                if (x.name) names[x.name] = 1;
                res.push(x); add++;
            });
            return { value: JSON.stringify(res), action: add ? 'write' : 'keep' };
        }

        /* 其它（设置/主题/提醒）：保留本机 */
        return { value: local, action: 'keep' };
    }

    /* osu 曲库在 IndexedDB：可选加入存档码（Blob 转 dataURL，恢复为 Blob） */
    function blobToDataURL(blob) {
        if (!blob) return Promise.resolve(null);
        return new Promise(function (resolve, reject) {
            var fr = new FileReader(); fr.onload = function () { resolve(fr.result); }; fr.onerror = function () { reject(fr.error); }; fr.readAsDataURL(blob);
        });
    }
    function dataURLToBlob(data) {
        if (!data) return null;
        var m = String(data).match(/^data:([^;,]+)?;base64,(.*)$/); if (!m) return null;
        var raw = atob(m[2]), bytes = new Uint8Array(raw.length); for (var i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
        return new Blob([bytes], {type:m[1] || 'application/octet-stream'});
    }
    function readOsuLibrary() {
        return new Promise(function (resolve) {
            if (!window.indexedDB) return resolve([]);
            var req = indexedDB.open('loopzlx-osu', 1);
            req.onerror = function () { resolve([]); };
            req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('library')) req.result.createObjectStore('library', {keyPath:'id'}); };
            req.onsuccess = function () { var d=req.result; try { var tx=d.transaction('library','readonly'), get=tx.objectStore('library').getAll(); get.onsuccess=async function(){
                var list=get.result||[]; try { for(var i=0;i<list.length;i++){list[i].audioBlobData=await blobToDataURL(list[i].audioBlob);list[i].bgBlobData=await blobToDataURL(list[i].bgBlob);delete list[i].audioBlob;delete list[i].bgBlob;} resolve(list); } catch(e){resolve([]);} d.close();
            }; get.onerror=function(){resolve([]);d.close();}; } catch(e){resolve([]);d.close();} };
        });
    }
    function writeOsuLibrary(list) {
        if (!Array.isArray(list) || !list.length || !window.indexedDB) return Promise.resolve(0);
        return new Promise(function(resolve){ var req=indexedDB.open('loopzlx-osu',1); req.onerror=function(){resolve(0);}; req.onupgradeneeded=function(){if(!req.result.objectStoreNames.contains('library'))req.result.createObjectStore('library',{keyPath:'id'});}; req.onsuccess=function(){var d=req.result;try{var tx=d.transaction('library','readwrite'),s=tx.objectStore('library'),n=0;list.forEach(function(rec){var x=Object.assign({},rec);x.audioBlob=dataURLToBlob(x.audioBlobData);x.bgBlob=dataURLToBlob(x.bgBlobData);delete x.audioBlobData;delete x.bgBlobData;s.put(x);n++;});tx.oncomplete=function(){d.close();resolve(n);};tx.onerror=function(){d.close();resolve(0);};}catch(e){d.close();resolve(0);}}; });
    }

    /* ============================== 导出 / 导入 API ============================== */
    /* ---- 分享链接（二维码已移除：直接导出 save.txt）---- */
    /* 存档放在 URL 的 # 片段里：片段不会随请求发给任何服务器，只有打开链接的浏览器能读到 */
    T.shareLink = function (code) { return location.href.split('#')[0].split('?')[0] + '#lzx=' + code; };

    T.exportCode = async function (includeHeavy, pass) {
        var data = collect(includeHeavy !== false);
        var library = includeHeavy !== false ? await readOsuLibrary() : [];
        var count = Object.keys(data).length + (library.length ? 1 : 0);
        if (!count) throw new Error(L('本地还没有任何存档', 'There is nothing saved locally yet'));
        var code = await pack({ v: 2, at: Date.now(), app: 'lzx', ver: VERSION, data: data, osuLibrary: library });
        if (pass) code = await encryptCode(code, pass);
        return { code: code, count: count, libraryCount: library.length, bytes: code.length, encrypted: !!pass };
    };

    T.isEncrypted = isEncrypted;
    T.inspectCode = async function (code, pass) {
        var obj = await unpack(code, pass);
        var data = obj.data, keys = Object.keys(data).filter(isKey), heavy = 0;
        keys.forEach(function (k) { if (HEAVY.indexOf(k) >= 0) heavy++; });
        return { at: obj.at, keys: keys, heavy: heavy, libraryCount: (obj.osuLibrary || []).length, ver: obj.ver };
    };

    /* apply=true 才真正写入；否则只返回预览 */
    /* 导入前自动把本机当前存档（不含大件）留一份快照，可用 T.undoImport() 一键恢复 */
    var BACKUP_KEY = 'lzx.backup.v1';
    T.lastBackup = function () {
        try { var b = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); return b && b.data ? { at: b.at, count: Object.keys(b.data).length } : null; } catch (e) { return null; }
    };
    T.undoImport = function () {
        var b; try { b = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'); } catch (e) {}
        if (!b || !b.data) throw new Error(L('没有可撤销的导入快照', 'No import snapshot to undo'));
        Object.keys(b.data).forEach(function (k) { if (isKey(k)) try { localStorage.setItem(k, b.data[k]); } catch (e) {} });
        (b.added || []).forEach(function (k) { if (isKey(k)) try { localStorage.removeItem(k); } catch (e) {} });
        try { localStorage.removeItem(BACKUP_KEY); } catch (e) {}
        return Object.keys(b.data).length;
    };
    T.importCode = async function (code, apply, pass) {
        var obj = await unpack(code, pass);
        var rawData = obj.data || {}, data = {}, writes = [], keeps = [], k;
        /* 只收白名单 key + 字符串值，防止存档码往 localStorage 写任意键 */
        Object.keys(rawData).forEach(function (key) {
            if (isKey(key) && typeof rawData[key] === 'string') data[key] = rawData[key];
        });
        var current = {};
        for (k in data) current[k] = localStorage.getItem(k);
        for (k in data) {
            var r = mergeValue(k, current[k], data[k]);
            (r.action === 'write' ? writes : keeps).push(k);
        }
        if (apply) {
            try {
                var snap = collect(false), added = writes.filter(function (key) { return current[key] == null; });
                localStorage.setItem(BACKUP_KEY, JSON.stringify({ at: Date.now(), data: snap, added: added }));
            } catch (e) {}
            writes.forEach(function (key) {
                var r = mergeValue(key, current[key], data[key]);
                try { localStorage.setItem(key, r.value); } catch (e) {}
            });
            /* 设置类 / 偏好类从存档同步；PB 与计数仍按合并规则 */
            Object.keys(data).forEach(function(key){ if (/settings|keybind|skin|lang|theme|motion|lowpower|profile|favorites|recent|lastview|rememberview/i.test(key) && data[key] != null) { try{localStorage.setItem(key,data[key]);}catch(e){} } });
        }
        var libCount = 0; if (apply && obj.osuLibrary && obj.osuLibrary.length) libCount = await writeOsuLibrary(obj.osuLibrary);
        return { writes: writes, keeps: keeps, total: Object.keys(data).length, libraryCount: libCount, incomingLibraryCount: (obj.osuLibrary || []).length };
    };

    /* ============================== 自检 /diag ============================== */
    function bytesOfStorage() {
        var n = 0;
        try {
            for (var i = 0; i < localStorage.length; i++) {
                var k = localStorage.key(i);
                n += k.length + (localStorage.getItem(k) || '').length;
            }
        } catch (e) {}
        return n;
    }
    function kb(n) { return (n / 1024).toFixed(1) + ' KB'; }

    function measureFps() {
        return new Promise(function (resolve) {
            var frames = 0, t0 = performance.now();
            function tick() {
                frames++;
                if (performance.now() - t0 >= 700) resolve(Math.round(frames * 1000 / (performance.now() - t0)));
                else requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
            setTimeout(function () { resolve(Math.round(frames * 1000 / (performance.now() - t0))); }, 900);
        });
    }

    var errCount = 0, errLast = '';
    window.addEventListener('error', function (e) { errCount++; errLast = (e.message || '') + ' @ ' + (e.filename || '').split('/').pop() + ':' + (e.lineno || 0); });
    window.addEventListener('unhandledrejection', function (e) { errCount++; errLast = 'promise: ' + String(e.reason).slice(0, 80); });

    T.diag = async function () {
        var rows = [], ok = 0, bad = 0;
        function add(name, state, detail) {
            rows.push({ name: name, state: state, detail: detail || '' });
            if (state === 'ok') ok++; else if (state === 'fail') bad++;
        }

        /* 1. 存储 */
        try { localStorage.setItem('__lzx_probe', '1'); localStorage.removeItem('__lzx_probe'); add('localStorage', 'ok', kb(bytesOfStorage())); }
        catch (e) { add('localStorage', 'fail', L('不可写（可能是隐私模式 / 配额满）', 'not writable (private mode / quota full)')); }

        /* 2. 模块 */
        [['osu', window.OsuWarp], ['gamehub', window.GameHubWarp], ['achievements', window.LZXAch], ['theme', window.CyberTheme], ['player', window.CyberAudioPlayer]].forEach(function (p) {
            add('module:' + p[0], p[1] ? 'ok' : 'fail', p[1] ? '' : L('未挂载', 'not mounted'));
        });

        /* 3. Service Worker / 离线 */
        if ('serviceWorker' in navigator) {
            try {
                var regs = await navigator.serviceWorker.getRegistrations();
                add('serviceWorker', regs.length ? 'ok' : 'warn', regs.length ? (navigator.serviceWorker.controller ? 'controlling' : 'registered') : L('未注册（file:// 下正常）', 'not registered (normal on file://)'));
            } catch (e) { add('serviceWorker', 'warn', L('查询失败', 'query failed')); }
        } else add('serviceWorker', 'warn', L('浏览器不支持', 'not supported'));

        /* 4. 渲染性能 */
        try {
            var fps = await measureFps();
            var headless = /HeadlessChrome/.test(navigator.userAgent);
            add('fps', fps >= 50 ? 'ok' : (fps >= 30 ? 'warn' : (headless ? 'warn' : 'fail')),
                fps + ' fps' + (fps < 30 && headless ? L('（无头/后台环境偏低属正常）', ' (low in headless/background is normal)') : ''));
        } catch (e) { add('fps', 'warn', L('无法测量', 'cannot measure')); }

        /* 5. 资源版本与缺失 */
        try {
            var res = performance.getEntriesByType('resource') || [];
            var ver = '0';
            res.forEach(function (r) {
                var m = r.name.match(/\?v=([0-9.]+)/);
                if (m && (parseFloat(m[1]) || 0) > (parseFloat(ver) || 0)) ver = m[1];
            });
            add('assetVersion', ver === '0' ? 'warn' : 'ok', 'v=' + (ver === '0' ? L('未标注', 'unversioned') : ver) + ' · ' + res.length + L(' 资源', ' assets'));
            var failed = res.filter(function (r) { return r.transferSize === 0 && r.duration > 0 && /\.js|\.css/.test(r.name); });
            if (failed.length) add('missingAssets', 'warn', failed.length + L(' 个脚本/样式未取到', ' scripts/styles failed to load'));
        } catch (e) {}

        /* 6. 运行时错误 */
        add('runtimeErrors', errCount === 0 ? 'ok' : 'fail', errCount ? (errCount + ' 次 · ' + errLast) : '0');

        /* 7. 存档体积 */
        try {
            var heavy = 0;
            HEAVY.forEach(function (k) { heavy += (localStorage.getItem(k) || '').length; });
            add('saveFootprint', heavy > 300000 ? 'warn' : 'ok', L('存档码源 ', 'save source ') + kb(bytesOfStorage()) + L(' / 大件 ', ' / heavy ') + kb(heavy));
        } catch (e) {}

        /* 8. 环境 */
        var ua = navigator.userAgent;
        var envName = 'browser';
        if (/Edg\/([0-9.]+)/.test(ua)) envName = 'Edge ' + RegExp.$1;
        else if (/Chrome\/([0-9.]+)/.test(ua)) envName = 'Chrome ' + RegExp.$1;
        else if (/Firefox\/([0-9.]+)/.test(ua)) envName = 'Firefox ' + RegExp.$1;
        else if (/Version\/([0-9.]+).*Safari/.test(ua)) envName = 'Safari ' + RegExp.$1;
        add('env', 'ok', envName + ' · ' + window.innerWidth + '×' + window.innerHeight);

        return { rows: rows, ok: ok, bad: bad, at: Date.now() };
    };

    /* ============================== 面板 UI ============================== */
    var wrap = null, curTab = 'about';

    function el(tag, cls, html) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html != null) e.innerHTML = html;
        return e;
    }

    function build() {
        wrap = el('div', 'lzx-tool');
        wrap.hidden = true;
        wrap.innerHTML =
            '<div class="lzx-tool-box">' +
            '  <div class="lzx-tool-head">' +
            '    <b class="lzx-co-title">CONSOLE</b>' +
            '    <div class="lzx-tool-tabs">' +
            '      <button data-tab="about" class="on">' + L('概览', 'Overview') + '</button>' +
            '      <button data-tab="look">' + L('外观', 'Look') + '</button>' +
            '      <button data-tab="load">' + L('预加载', 'Preload') + '</button>' +
            '      <button data-tab="save">' + L('存档', 'Save') + '</button>' +
            '      <button data-tab="account">' + L('账号', 'Account') + '</button>' +
            '      <button data-tab="data">' + L('数据', 'Data') + '</button>' +
            '      <button data-tab="diag">' + L('自检', 'Diag') + '</button>' +
            '    </div>' +
            '    <button class="lzx-tool-full" aria-label="全屏" title="全屏 / 退出全屏">⛶</button>' +
            '    <button class="lzx-tool-x" aria-label="' + L('关闭', 'Close') + '">×</button>' +
            '  </div>' +
            '  <div class="lzx-tool-body"></div>' +
            '</div>';
        document.body.appendChild(wrap);

        wrap.addEventListener('click', function (e) {
            if (e.target === wrap) close();
            var tabBtn = e.target.closest('[data-tab]');
            if (tabBtn) switchTab(tabBtn.getAttribute('data-tab'));
            if (e.target.closest('.lzx-tool-x')) close();
            if (e.target.closest('.lzx-tool-full')) toggleFull();
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wrap.hidden) close(); });

        /* 切语言时同步分区名，并就地重画当前分区（存档面板保留已填内容） */
        window.addEventListener('lzx-language-change', function () {
            if (wrap) {
                var LAB = { about: ['概览', 'Overview'], look: ['外观', 'Look'], load: ['预加载', 'Preload'], save: ['存档', 'Save'],
                            account: ['账号', 'Account'], data: ['数据', 'Data'], diag: ['自检', 'Diag'] };
                wrap.querySelectorAll('.lzx-tool-tabs button').forEach(function (b) {
                    var pair = LAB[b.getAttribute('data-tab')]; if (pair) b.textContent = L(pair[0], pair[1]);
                });
                var xb = wrap.querySelector('.lzx-tool-x'); if (xb) xb.setAttribute('aria-label', L('关闭', 'Close'));
            }
            if (wrap && !wrap.hidden) rerender();
        });

        /* 控制台固定全屏覆盖：不再有窗口态，也没有缩放按钮 */
        wrap.classList.add('is-full');
        var fullBtn = wrap.querySelector('.lzx-tool-full');
        if (fullBtn) fullBtn.remove();
        function toggleFull() { wrap.classList.add('is-full'); }
        try { localStorage.removeItem('lzx.console.full'); } catch (e) {}

        switchTab(curTab);
    }

    function switchTab(name) {
        curTab = name;
        wrap.querySelectorAll('.lzx-tool-tabs button').forEach(function (b) {
            b.classList.toggle('on', b.getAttribute('data-tab') === name);
        });
        var body = wrap.querySelector('.lzx-tool-body');
        body.innerHTML = ''; body.onclick = null;
        if (name === 'about') renderAbout(body);
        else if (name === 'look') renderLook(body);
        else if (name === 'load') renderPreload(body);
        else if (name === 'account') renderAccount(body);
        else if (name === 'data') renderData(body);
        else if (name === 'save') renderSave(body);
        else renderDiag(body);
    }

    /* 语言切换后重画当前分区：存档面板的输入内容承接下来 */
    function rerender() {
        var body = wrap.querySelector('.lzx-tool-body');
        var stash = null;
        if (curTab === 'save') {
            var o = body.querySelector('#lzx-code-out'), i = body.querySelector('#lzx-code-in');
            var pw = body.querySelector('#lzx-save-pass'), hv = body.querySelector('#lzx-save-heavy');
            stash = { o: o ? o.value : '', i: i ? i.value : '', pw: pw ? pw.value : '', hv: hv ? hv.checked : true };
        }
        switchTab(curTab);
        if (stash) {
            var o2 = body.querySelector('#lzx-code-out'), i2 = body.querySelector('#lzx-code-in');
            var pw2 = body.querySelector('#lzx-save-pass'), hv2 = body.querySelector('#lzx-save-heavy');
            if (o2) o2.value = stash.o;
            if (pw2) pw2.value = stash.pw;
            if (hv2) hv2.checked = stash.hv;
            if (i2 && stash.i) { i2.value = stash.i; var ck = body.querySelector('#lzx-do-check'); if (ck) ck.click(); }
        }
    }

    function renderAbout(body) {
        var res = performance.getEntriesByType('resource') || [];
        var ver = '0';
        res.forEach(function (r) {
            var m = r.name.match(/\?v=([0-9.]+)/);
            if (m && (parseFloat(m[1]) || 0) > (parseFloat(ver) || 0)) ver = m[1];
        });
        if (ver === '0') ver = '?';
        body.innerHTML =
            '<div class="lzx-tool-pane">' +
            '  <div class="lzx-about-hero"><b>LOOPZLX</b><span>CYBER NEXUS TERMINAL</span></div>' +
            '  <div class="lzx-about-rows">' +
            '    <div><span>' + L('版本', 'Version') + '</span><b>v' + ver + '</b></div>' +
            '    <div><span>' + L('架构', 'Stack') + '</span><b>' + L('静态单页 + 按需注入覆盖层', 'Static pages + overlays loaded on demand') + '</b></div>' +
            '    <div><span>' + L('模块', 'Modules') + '</span><b>osu! · gamehub · celeste</b></div>' +
            '    <div><span>' + L('存储', 'Storage') + '</span><b>' + L('localStorage（无服务端）', 'localStorage (no backend)') + '</b></div>' +
            '    <div><span>' + L('字体', 'Type') + '</span><b>Inter / Share Tech Mono</b></div>' +
            '  </div>' +
            '  <div class="lzx-about-keys">' +
            '    <div class="lzx-about-keys-t">' + L('快捷键', 'Shortcuts') + '</div>' +
            '    <div class="lzx-kk"><kbd>Cmd/Ctrl</kbd>+<kbd>K</kbd><span>' + L('命令面板', 'Command palette') + '</span></div>' +
            '    <div class="lzx-kk"><kbd>Esc</kbd><span>' + L('关闭当前覆盖层', 'Close the current overlay') + '</span></div>' +
            '    <div class="lzx-kk"><kbd>?</kbd><span>' + L('快捷键速查', 'Shortcut cheat sheet') + '</span></div>' +
            '    <div class="lzx-kk"><kbd>/</kbd><span>' + L('聚焦终端输入', 'Focus the terminal input') + '</span></div>' +
            '  </div>' +
            '  <div class="lzx-co-t">' + L('快捷操作', 'Quick actions') + '</div>' +
            '  <div class="lzx-co-btns" id="co-quick">' +
            '    <button type="button" data-q="theme">' + L('下一个风格', 'Next theme') + '</button><button type="button" data-q="lang">' + L('切换语言', 'Switch language') + '</button>' +
            '    <button type="button" data-q="ach">' + L('成就墙', 'Achievements') + '</button><button type="button" data-q="about">' + L('关于我 / 留言板', 'About / Guestbook') + '</button>' +
            '    <button type="button" data-q="copy">' + L('复制诊断信息', 'Copy diagnostics') + '</button>' +
            '  </div>' +
            '  <div class="lzx-about-tip">' + L('终端里还藏着', 'The terminal also hides') + ' <b>/diag</b> · <b>/save</b> · <b>/load</b> · <b>/pb</b>' + L('，试试看。', '. Give them a try.') + '</div>' +
            '</div>';
        body.querySelector('#co-quick').onclick = function (e) {
            var q = e.target.closest('[data-q]'); if (!q) return; q = q.getAttribute('data-q');
            if (q === 'theme' && window.CyberTheme) CyberTheme.next();
            else if (q === 'lang') { var b = document.querySelector('.lang-btn:not(.active)'); if (b) b.click(); }
            else if (q === 'ach' && window.LZXUIExtras) { close(); LZXUIExtras.achWall(); }
            else if (q === 'about') { if (window.AboutWarp) { close(); window.AboutWarp.open(); } else location.href = 'html/about/about.html'; }
            else if (q === 'copy') {
                var info = ['LOOPZLX v' + ver, navigator.userAgent, innerWidth + 'x' + innerHeight, 'theme=' + (document.documentElement.className.match(/theme-[a-z-]+/) || [''])[0], 'lang=' + lsg('lzx.lang', 'en')].join('\n');
                (navigator.clipboard ? navigator.clipboard.writeText(info) : Promise.reject()).then(function () { q = null; }, function () { window.prompt('', info); });
            }
        };
    }


    /* ---------- 控制台：概览快捷操作 / 外观 / 账号 / 数据 ---------- */
    var THEME_LIST = [['theme-cyber', 'CYBER', '赛博紫', 'Cyber purple'], ['theme-ocean', 'OCEAN', '深海蓝', 'Deep blue'], ['theme-sunset', 'SUNSET', '落日橙', 'Sunset orange'],
        ['theme-sweet-pink', 'SWEET', '樱粉', 'Cherry pink'], ['theme-paper', 'SWISS', '瑞士现代2.0', 'Swiss Modernism 2.0'],
        ['theme-brutal', 'BRUTAL', '新粗野主义', 'Neo-brutalism'], ];
    function lsg(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
    function lss(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function esc2(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function curTheme() { return (window.CyberTheme && CyberTheme.current()) || (document.documentElement.className.match(/theme-[a-z-]+/) || ['theme-cyber'])[0]; }
    function toggleRow(id, label, on) { return '<div class="lzx-co-row"><span>' + label + '</span><button type="button" class="lzx-co-tg' + (on ? ' on' : '') + '" id="' + id + '">' + (on ? 'ON' : 'OFF') + '</button></div>'; }

    function renderLook(body) {
        var cur = curTheme(), lang = lsg('lzx.lang', 'en') === 'zh' ? 'zh' : 'en';
        var motionOn = lsg('lzx.motion', 'on') !== 'off', low = window.LZXPower ? LZXPower.on() : lsg('lzx.lowpower', 'off') === 'on', fade = lsg('lzx.themefade', 'on') !== 'off';
        body.innerHTML = '<div class="lzx-tool-pane lzx-co">' +
            '<div class="lzx-co-t">' + L('风格', 'Theme') + '</div><div class="lzx-co-themes">' + THEME_LIST.map(function (t) {
                return '<button type="button" class="lzx-co-theme' + (t[0] === cur ? ' on' : '') + '" data-th="' + t[0] + '"><span class="lzx-pk-prev" data-t="' + t[0] + '"><b></b><i></i></span><em>' + t[1] + '</em><i>' + L(t[2], t[3] || t[2]) + '</i></button>';
            }).join('') + '</div>' +
            '<div class="lzx-co-t">' + L('语言', 'Language') + '</div><div class="lzx-co-seg"><button type="button" data-lg="zh" class="' + (lang === 'zh' ? 'on' : '') + '">中文</button><button type="button" data-lg="en" class="' + (lang === 'en' ? 'on' : '') + '">EN</button></div>' +
            '<div class="lzx-co-t">' + L('效果', 'Effects') + '</div>' +
            toggleRow('co-motion', L('动画特效', 'Motion'), motionOn) + toggleRow('co-low', L('低功耗', 'Low power'), low) + toggleRow('co-fade', L('切换风格渐变', 'Theme fade'), fade) +
            '<div class="lzx-co-note">' + L('顶栏右上角的调色盘按钮仍然可以一键切换风格，这里是完整设置。', 'The palette button at the top right still switches themes in one click; this is the full setting.') + '</div></div>';
        body.onclick = function (e) {
            var th = e.target.closest('[data-th]'), lg = e.target.closest('[data-lg]'), tg = e.target.closest('.lzx-co-tg');
            if (th && window.CyberTheme) { CyberTheme.set(th.getAttribute('data-th')); setTimeout(function () { renderLook(body); }, 60); }
            else if (lg) { var b = document.querySelector('.lang-btn[data-lang="' + lg.getAttribute('data-lg') + '"]'); if (b) b.click(); setTimeout(function () { renderLook(body); }, 60); }
            else if (tg) {
                if (tg.id === 'co-motion') { lss('lzx.motion', lsg('lzx.motion', 'on') === 'off' ? 'on' : 'off'); var cls = document.documentElement.classList; cls.toggle('lzx-reduce', lsg('lzx.motion') === 'off'); }
                if (tg.id === 'co-low' && window.LZXPower) LZXPower.toggle();
                if (tg.id === 'co-fade') lss('lzx.themefade', lsg('lzx.themefade', 'on') === 'off' ? 'on' : 'off');
                renderLook(body);
            }
        };
    }

    /* GitHub 账号：复用全站统一登录中心（评论 / 留言板 / 后台共用）；排行榜已移除 */
    var accBody = null, accWatch = false, ghCfgP = null;
    function ghOAuthConfig() {
        if (ghCfgP) return ghCfgP;
        var base = /\/(html|js)\//.test(location.pathname) ? '../../' : '';
        ghCfgP = fetch(base + 'blog/data/config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) { return (c.comments && c.comments.oauth) || {}; }).catch(function () { return {}; });
        return ghCfgP;
    }
    async function ghAccountLogin() {
        var O = window.LZXOAuth; if (!O) return null;
        var o = await ghOAuthConfig();
        if (O.usable(o)) {
            var tk = await O.login(o);
            if (tk) { try { return await O.refreshUser(tk); } catch (e) { return O.getUser(); } }
            if (!window.confirm(L('GitHub 登录没有完成' + (O.reason() ? '（' + O.reason() + '）' : '') + '。改用 Token 登录？', 'GitHub sign-in did not complete' + (O.reason() ? ' (' + O.reason() + ')' : '') + '. Use a token instead?'))) return null;
        }
        var t = window.prompt(L('当前域名未配置 GitHub OAuth。请粘贴 GitHub Token（只存在本机浏览器，用于评论、留言板和后台）：', 'OAuth is not configured for this origin. Paste a GitHub token (stays in this browser; used for comments, guestbook and admin):'));
        if (!t) return null;
        O.setToken(t.trim());
        try { return await O.refreshUser(t.trim()); } catch (e) { return O.getUser(); }
    }
    function renderAccount(body) {
        accBody = body;
        /* 任意位置登录/退出（含其它标签页）时，控制台账号区自动刷新 */
        if (!accWatch && window.LZXOAuth && LZXOAuth.onChange) {
            accWatch = true;
            LZXOAuth.onChange(function () {
                if (!accBody || !document.body.contains(accBody) || !accBody.querySelector('#co-acc')) return;
                renderAccount(accBody);
            });
        }
        body.innerHTML = '<div class="lzx-tool-pane lzx-co"><div class="lzx-co-t">' + L('GITHUB 账号', 'GITHUB ACCOUNT') + '</div><div id="co-acc" class="lzx-co-note">' + L('读取中…', 'Loading…') + '</div></div>';
        var acc = body.querySelector('#co-acc');
        /* 评论头像：存在本机，随评论 / 留言板显示（控制台「账号」分区） */
        (function avatarPane() {
            var KEY = 'lzx.blog.guest';
            function getG() {
                try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.name) return o; } catch (e) {}
                return { name: 'guest-' + Math.random().toString(36).slice(2, 8), badge: '', avatar: '' };
            }
            function putG(g) { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch (e) {} }
            function resize(file, cb) {
                var fr = new FileReader();
                fr.onerror = function () { cb(''); };
                fr.onload = function () {
                    var img = new Image();
                    img.onerror = function () { cb(''); };
                    img.onload = function () {
                        try {
                            var size = 96, c = document.createElement('canvas');
                            c.width = c.height = size;
                            var ctx = c.getContext('2d');
                            var s = Math.min(img.width, img.height);
                            ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
                            var out = c.toDataURL('image/webp', 0.8);
                            if (out.indexOf('data:image/webp') !== 0) out = c.toDataURL('image/jpeg', 0.8);
                            if (out.length > 60000) out = c.toDataURL('image/jpeg', 0.6);
                            cb(out.length <= 60000 ? out : '');
                        } catch (e) { cb(''); }
                    };
                    img.src = fr.result;
                };
                fr.readAsDataURL(file);
            }
            var pane = el('div', 'lzx-co');
            pane.innerHTML = '<div class="lzx-co-t">' + L('评论头像', 'COMMENT AVATAR') + '</div>' +
                '<div class="lzx-co-av"><span class="lzx-co-avprev" id="co-av-prev"></span>' +
                '<div class="lzx-co-btns"><button type="button" id="co-av-pick">' + L('选择图片', 'Choose image') + '</button>' +
                '<button type="button" id="co-av-reset">' + L('恢复默认', 'Reset') + '</button></div></div>' +
                '<div class="lzx-co-note">' + L('自动裁成 96×96，存在这台设备，会随你的评论和留言板一起显示。', 'Cropped to 96×96, kept on this device, and shown with your comments and guestbook posts.') + '</div>';
            var g = getG();
            var prev = pane.querySelector('#co-av-prev');
            var file = document.createElement('input');
            file.type = 'file'; file.accept = 'image/*'; file.hidden = true; file.id = 'co-av-file';
            function paintAv() {
                prev.innerHTML = '';
                if (g.avatar) {
                    var im = document.createElement('img'); im.alt = ''; im.src = g.avatar; prev.appendChild(im);
                } else {
                    var ch = document.createElement('span'); ch.className = 'lzx-co-avch';
                    ch.textContent = String(g.name || '?').trim().charAt(0).toUpperCase() || '?'; prev.appendChild(ch);
                }
            }
            paintAv();
            pane.appendChild(file);
            pane.querySelector('#co-av-pick').onclick = function () { file.click(); };
            pane.querySelector('#co-av-reset').onclick = function () { g.avatar = ''; putG(g); paintAv(); };
            file.onchange = function () {
                var f = file.files && file.files[0]; if (!f) return;
                resize(f, function (url) { if (!url) return; g.avatar = url; putG(g); paintAv(); });
            };
            body.querySelector('.lzx-tool-pane').appendChild(pane);
        })();
        if (!window.LZXOAuth) { acc.textContent = L('登录模块未加载', 'Sign-in module not loaded'); return; }
        /* 登录凭据存在浏览器里，勾上就只写 sessionStorage：关掉标签页即失效，公用电脑更安全 */
        function sessionOnlyRow() {
            var on = LZXOAuth.onlySession ? LZXOAuth.onlySession() : false;
            return '<label class="lzx-co-only"><input type="checkbox" id="co-only"' + (on ? ' checked' : '') + '> ' +
                L('仅本会话保存登录（关掉标签页即失效）', 'Keep sign-in for this session only (lost when the tab closes)') + '</label>';
        }
        function bindSessionOnly(root, repaint) {
            var cb = root.querySelector('#co-only');
            if (!cb || !LZXOAuth.setOnlySession) return;
            cb.onchange = function () {
                LZXOAuth.setOnlySession(this.checked);
                var u2 = LZXOAuth.getUser();
                repaint(u2 || null);
            };
        }
        function paint(u) {
            if (!acc) return;
            if (!u) {
                if (LZXOAuth.getToken()) {
                    acc.innerHTML = L('已登录 GitHub（用户信息暂时读取失败，稍后会自动重试）。', 'Signed in with GitHub (profile temporarily unavailable; retrying automatically).') + '<div class="lzx-co-btns"><button type="button" id="co-out">' + L('退出登录', 'Sign out') + '</button></div>';
                    acc.querySelector('#co-out').onclick = function () { LZXOAuth.clearToken(); };
                    return;
                }
                acc.innerHTML = L('未登录。登录后评论、留言板、后台等页面会自动使用同一个 GitHub 账号。', 'Not signed in. Once you sign in, comments, the guestbook and admin use the same GitHub account automatically.') + '<div class="lzx-co-btns"><button type="button" id="co-in"><i class="fab fa-github"></i> ' + L('GitHub 登录', 'Sign in with GitHub') + '</button></div>' + sessionOnlyRow();
                acc.querySelector('#co-in').onclick = function () { this.disabled = true; ghAccountLogin().then(function (u2) { paint(u2); }); };
                bindSessionOnly(acc, paint);
                return;
            }
            acc.innerHTML = '<div class="lzx-co-me"><img alt="" src="' + esc2(u.avatar_url || '') + '&s=64" width="32" height="32" referrerpolicy="no-referrer"><b>@' + esc2(u.login) + '</b></div>' +
                '<div class="lzx-co-btns"><button type="button" id="co-out">' + L('退出登录', 'Sign out') + '</button></div>' +
                sessionOnlyRow();
            acc.querySelector('#co-out').onclick = function () { LZXOAuth.clearToken(); };
            bindSessionOnly(acc, paint);
        }
        var u0 = LZXOAuth.getUser();
        if (u0) { paint(u0); return; }
        paint(null);
        if (LZXOAuth.getToken()) LZXOAuth.refreshUser().then(function (u2) { if (u2) paint(u2); }).catch(function () {});
    }

    /* ---------- 控制台：预加载 ---------- */
    function fmtBytes(n) {
        n = Number(n) || 0;
        if (n >= 1048576) return (n / 1048576).toFixed(2) + ' MB';
        if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
        return n + ' B';
    }
    function renderPreload(body) {
        var P = window.LZXPreload;
        if (!P) { body.innerHTML = '<div class="lzx-tool-pane"><div class="lzx-co-note">' + L('预加载模块未加载。', 'Preload module not loaded.') + '</div></div>'; return; }
        var settings = P.getSettings();
        var st = P.getState();
        var man = null;
        body.innerHTML = '';
        var pane = el('div', 'lzx-tool-pane lzx-co');
        pane.id = 'lzx-pre-pane';
        pane.innerHTML =
            '<div class="lzx-co-t">' + L('预加载', 'PRELOAD') + '</div>' +
            '<div class="lzx-co-note">' + L('开启后，站点空闲时会在后台提前缓存所选模块的页面与资源；之后打开模块更快，断网时也能用。默认关闭，未开启时不会消耗任何流量。', 'When on, the site quietly caches the pages and assets of the selected modules in the background while idle, so they open faster and stay available offline. Off by default — nothing is downloaded until you enable it.') + '</div>' +
            toggleRow('co-pre-on', L('开启预加载', 'Enable preload'), settings.on) +
            '<div class="lzx-co-t">' + L('触发时机', 'WHEN TO RUN') + '</div>' +
            '<div class="lzx-co-seg" id="co-pre-mode">' +
            '<button type="button" data-pre-mode="idle" class="' + (settings.mode === 'idle' ? 'on' : '') + '">' + L('空闲时', 'When idle') + '</button>' +
            '<button type="button" data-pre-mode="load" class="' + (settings.mode === 'load' ? 'on' : '') + '">' + L('打开后', 'After load') + '</button></div>' +
            '<div class="lzx-co-t">' + L('网络策略', 'NETWORK') + '</div>' +
            '<div class="lzx-co-seg" id="co-pre-net">' +
            '<button type="button" data-pre-net="wifi" class="' + (settings.net === 'wifi' ? 'on' : '') + '">' + L('仅 Wi‑Fi / 快速网络', 'Wi‑Fi / fast only') + '</button>' +
            '<button type="button" data-pre-net="any" class="' + (settings.net === 'any' ? 'on' : '') + '">' + L('始终', 'Always') + '</button></div>' +
            '<div class="lzx-co-note">' + L('「仅 Wi‑Fi / 快速网络」会在省流量模式或 2G / 3G 网络下自动跳过，避免在手机上偷跑流量。', '“Wi‑Fi / fast only” skips the run on data-saver mode or 2G / 3G networks, so it will not quietly use mobile data.') + '</div>' +
            '<div class="lzx-co-t">' + L('预加载模块', 'MODULES') + '</div>' +
            '<div class="lzx-pre-mods" id="co-pre-mods"><div class="lzx-co-note">' + L('读取清单中…', 'Loading manifest…') + '</div></div>' +
            '<div class="lzx-co-t">' + L('操作', 'ACTIONS') + '</div>' +
            '<div class="lzx-co-btns"><button type="button" id="co-pre-run"' + (settings.on && !st.running ? '' : ' disabled') + '>' + L('立即预加载', 'Preload now') + '</button>' +
            '<button type="button" id="co-pre-stop"' + (st.running ? '' : ' disabled') + '>' + L('停止', 'Stop') + '</button>' +
            '<button type="button" id="co-pre-clear">' + L('清除预加载缓存', 'Clear preload cache') + '</button></div>' +
            '<div class="lzx-pre-progress"><i id="co-pre-fill"></i></div>' +
            '<div class="lzx-pre-state" id="co-pre-state"></div>' +
            '<div class="lzx-co-note">' + L('预加载只会提前下载，不会自动打开模块；「清除预加载缓存」只删除这些模块的离线缓存，不影响存档与成绩。浏览器自己的 HTTP 缓存由浏览器管理。', 'Preloading only downloads ahead and never opens a module by itself. “Clear preload cache” removes only these modules from the offline cache; saves and scores are untouched. The browser’s own HTTP cache is managed by the browser.') + '</div>';
        body.appendChild(pane);

        var modsBox = pane.querySelector('#co-pre-mods');
        var fillEl = pane.querySelector('#co-pre-fill');
        var stateEl = pane.querySelector('#co-pre-state');
        var runBtn = pane.querySelector('#co-pre-run');
        var stopBtn = pane.querySelector('#co-pre-stop');

        function modRow(id) {
            var meta = P.MODULES.filter(function (m) { return m.id === id; })[0] || { id: id, zh: id, en: id };
            var on = !!P.getSettings().modules[id];
            var info = man && man.modules && man.modules[id];
            var txt;
            if (!info) txt = L('清单不可用', 'unavailable');
            else {
                var size = fmtBytes(info.bytes);
                var done = P.getDone();
                var rec = done && done.ver === man.generated && done.modules && done.modules[id];
                if (rec) txt = size + ' · ' + L('已缓存', 'cached') + ' · ' + new Date(rec.at || done.at || Date.now()).toLocaleTimeString();
                else if (done && done.ver && done.ver !== man.generated) txt = size + ' · ' + L('版本已更新，需重新预加载', 'new version — refresh needed');
                else txt = size + ' · ' + L('未预加载', 'not preloaded');
            }
            return '<div class="lzx-co-row lzx-pre-row"><span class="lzx-pre-meta"><b>' + esc(meta.zh) + (LANG() === 'zh' ? '' : ' <span class="lzx-pre-en">' + esc(meta.en) + '</span>') + '</b><i>' + esc(txt) + '</i></span>' +
                '<button type="button" class="lzx-co-tg' + (on ? ' on' : '') + '" data-pre-mod="' + esc(id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + (on ? 'ON' : 'OFF') + '</button></div>';
        }
        function drawMods() {
            if (!man || !man.modules) { modsBox.innerHTML = '<div class="lzx-co-note">' + L('预加载清单不可用，请刷新后再试。', 'Preload manifest is unavailable — refresh and try again.') + '</div>'; return; }
            modsBox.innerHTML = P.MODULES.filter(function (m) { return man.modules[m.id]; }).map(function (m) { return modRow(m.id); }).join('');
        }
        function paintProgress() {
            var cur = P.getState();
            var pct = cur.totalFiles ? Math.min(100, Math.round(cur.doneFiles / cur.totalFiles * 100)) : (cur.finishedAt && !cur.running ? 100 : 0);
            if (fillEl) fillEl.style.width = (cur.running ? pct : (cur.finishedAt ? 100 : 0)) + '%';
            if (runBtn) runBtn.disabled = !P.getSettings().on || cur.running;
            if (stopBtn) stopBtn.disabled = !cur.running;
            var txt = '';
            if (cur.running) {
                txt = L('正在预加载 ', 'Preloading ') + (cur.moduleLabel || '') + ' · ' + cur.doneFiles + '/' + cur.totalFiles + ' · ' + pct + '%' + (cur.failed ? ' · ' + cur.failed + L(' 个失败', ' failed') : '');
            } else if (cur.error) {
                txt = L('预加载失败：', 'Preload failed: ') + cur.error;
            } else if (cur.skipped === 'off') txt = L('预加载未开启。', 'Preload is off.');
            else if (cur.skipped === 'network') txt = L('当前网络不满足策略，本次已跳过。', 'Current network does not meet the policy — skipped.');
            else if (cur.skipped === 'empty') txt = L('没有选择任何模块。', 'No modules selected.');
            else if (cur.skipped === 'cancelled') txt = L('已停止。', 'Stopped.');
            else if (cur.skipped === 'cleared') txt = L('预加载缓存已清除。', 'Preload cache cleared.');
            else if (cur.finishedAt) {
                txt = L('上次预加载：', 'Last run: ') + (cur.modulesDone || 0) + L(' 个模块', ' modules') + ' · ' + fmtBytes(cur.totalBytes) + ' · ' + new Date(cur.finishedAt).toLocaleTimeString() + (cur.failed ? ' · ' + cur.failed + L(' 个失败', ' failed') : '');
            } else {
                var done = P.getDone();
                if (done && done.at && done.modules) {
                    var ids = Object.keys(done.modules), b = 0;
                    ids.forEach(function (k) { b += Number(done.modules[k] && done.modules[k].bytes) || 0; });
                    txt = L('上次预加载：', 'Last run: ') + ids.length + L(' 个模块', ' modules') + ' · ' + fmtBytes(b) + ' · ' + new Date(done.at).toLocaleString() +
                        (man && done.ver !== man.generated ? ' · ' + L('网站已更新，建议重新预加载', 'site updated — preload again to refresh') : '');
                } else {
                    txt = L('尚未预加载。打开上方开关后，下次进入站点会自动执行；也可以点「立即预加载」。', 'Not preloaded yet. Turn the switch on and it runs automatically next visit — or click “Preload now”.');
                }
            }
            if (stateEl) stateEl.textContent = txt;
        }
        pane.__paint = function () { paintProgress(); };
        pane.__draw = function () { drawMods(); paintProgress(); };

        body.onclick = function (e) {
            var P2 = window.LZXPreload; if (!P2) return;
            var tg = e.target.closest('.lzx-co-tg');
            if (tg && tg.id === 'co-pre-on') {
                var nextOn = !P2.getSettings().on;
                P2.saveSettings({ on: nextOn });
                if (!nextOn) P2.stop();
                else setTimeout(function () { if (P2.getSettings().on && !P2.getState().running) P2.run(); }, 1200);
                renderPreload(body); return;
            }
            var md = e.target.closest('[data-pre-mode]');
            if (md) { P2.saveSettings({ mode: md.getAttribute('data-pre-mode') }); renderPreload(body); return; }
            var nt = e.target.closest('[data-pre-net]');
            if (nt) { P2.saveSettings({ net: nt.getAttribute('data-pre-net') }); renderPreload(body); return; }
            var mb = e.target.closest('[data-pre-mod]');
            if (mb) { var id = mb.getAttribute('data-pre-mod'); var mods = {}; mods[id] = !P2.getSettings().modules[id]; P2.saveSettings({ modules: mods }); renderPreload(body); return; }
            var id2 = e.target.id;
            if (id2 === 'co-pre-run') {
                paintProgress();
                P2.run().then(function () { if (body.isConnected && curTab === 'load') renderPreload(body); });
                return;
            }
            if (id2 === 'co-pre-stop') { P2.stop(); paintProgress(); return; }
            if (id2 === 'co-pre-clear') {
                var btn = e.target; btn.disabled = true; btn.textContent = L('正在清除…', 'Clearing…');
                P2.clearCache().then(function () { if (body.isConnected && curTab === 'load') renderPreload(body); })
                  .catch(function () { if (body.isConnected && curTab === 'load') renderPreload(body); });
            }
        };

        paintProgress();
        P.manifest().then(function (m) {
            if (!body.isConnected) return;
            man = m; drawMods(); paintProgress();
        }).catch(function (err) {
            if (!body.isConnected) return;
            modsBox.innerHTML = '<div class="lzx-co-note">' + L('预加载清单读取失败：', 'Could not load the preload manifest: ') + esc(String((err && err.message) || err)) + '</div>';
            paintProgress();
        });

        /* 监听后台预加载进度（全局只注册一次） */
        if (!window.__lzxPreBound) {
            window.__lzxPreBound = true;
            window.addEventListener('lzx-preload-state', function () {
                if (!wrap || wrap.hidden || curTab !== 'load') return;
                var p = wrap.querySelector('#lzx-pre-pane'); if (p && p.__paint) p.__paint();
            });
            window.addEventListener('lzx-preload-done', function () {
                if (!wrap || wrap.hidden || curTab !== 'load') return;
                var b = wrap.querySelector('.lzx-tool-body'); if (b) renderPreload(b);
            });
        }
    }

    function renderData(body) {
        var groups = {}, total = 0;
        try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k) || '', b = (k.length + v.length) * 2; total += b; var g = /^osu/.test(k) ? 'osu!' : /^(gh_|lz_)/.test(k) ? 'GameHub' : /^lzx\.blog/.test(k) ? 'Blog' : /^celeste|^cel/.test(k) ? 'Celeste' : /^lzx\.(ach|errlog)/.test(k) ? L('成就 / 错误日志', 'Achievements / errors') : L('站点设置 / 其它', 'Site settings / other'); groups[g] = (groups[g] || 0) + b; } } catch (e) {}
        var kb = function (n) { return n > 1048576 ? (n / 1048576).toFixed(2) + ' MB' : (n / 1024).toFixed(1) + ' KB'; };
        var errs = 0; try { errs = JSON.parse(lsg('lzx.errlog', '[]')).length; } catch (e) {}
        body.innerHTML = '<div class="lzx-tool-pane lzx-co"><div class="lzx-co-t">' + L('本地存储', 'LOCAL STORAGE') + ' · ' + kb(total) + '</div>' +
            Object.keys(groups).sort(function (a, b) { return groups[b] - groups[a]; }).map(function (g) { return '<div class="lzx-co-row"><span>' + esc2(g) + '</span><b>' + kb(groups[g]) + '</b></div>'; }).join('') +
            '<div class="lzx-co-t">' + L('维护', 'Maintenance') + '</div><div class="lzx-co-btns">' +
            '<button type="button" id="co-sw">' + L('清除离线缓存并刷新', 'Clear offline cache and reload') + '</button>' +
            '<button type="button" id="co-err">' + L('错误日志', 'Error log') + '（' + errs + '）</button>' +
            '<button type="button" id="co-errx"' + (errs ? '' : ' disabled') + '>' + L('清空错误日志', 'Clear error log') + '</button></div>' +
            '<div class="lzx-co-t">' + L('离线', 'Offline') + '</div>' +
            '<div class="lzx-co-row"><span>' + L('网络', 'Network') + '</span><b id="co-net">' + (navigator.onLine ? L('在线', 'ONLINE') : L('离线', 'OFFLINE')) + '</b></div>' +
            '<div class="lzx-co-row"><span>' + L('百科离线包 · 约 0.6 MB', 'Wiki offline pack · ~0.6 MB') + '</span><b id="co-wiki">' + L('检查中…', 'Checking…') + '</b></div>' +
            '<div class="lzx-co-btns">' +
            '<button type="button" id="co-wiki-on">' + L('保存百科离线包', 'Save wiki pack') + '</button>' +
            '<button type="button" id="co-wiki-off">' + L('删除', 'Delete') + '</button></div>' +
            '<div class="lzx-co-note">' + L('保存之后断网也能翻开 Celeste Wiki；只要不清浏览器数据就一直留着。站点其余页面本来就会随浏览自动缓存。', 'Once saved, the Celeste Wiki opens even offline and stays until you clear browser data. Other pages are cached automatically as you browse.') + '</div>' +
            '<div class="lzx-co-note">' + L('osu! 导入的谱面保存在 IndexedDB，不计入上面的数字；清除缓存不会删除成绩和存档。', 'osu! imported beatmaps live in IndexedDB and are not counted above; clearing the cache does not delete scores or saves.') + '</div><pre id="co-out" class="lzx-code" hidden></pre></div>';
        /* 打开面板时按真实缓存状态回填，别一直停在「检查中」 */
        (function probeWiki() {
            var st = body.querySelector('#co-wiki');
            if (!st) return;
            if (!('caches' in window)) { st.textContent = L('这个浏览器不支持', 'Not supported in this browser'); return; }
            caches.open('lzx-wiki').then(function (c) { return c.keys(); }).then(function (k) {
                st.textContent = k.length ? L('已保存 · 可离线打开', 'Saved · offline ready') : L('未保存', 'Not saved');
            }).catch(function () { st.textContent = L('未保存', 'Not saved'); });
        })();
        body.onclick = async function (e) {
            var id = e.target.id;
            if (id === 'co-sw') { try { var rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(function (r) { return r.unregister(); })); var ks = await caches.keys(); await Promise.all(ks.map(function (k) { return caches.delete(k); })); } catch (er) {} location.reload(); }
            if (id === 'co-err') { var o = body.querySelector('#co-out'); o.hidden = !o.hidden; try { o.textContent = JSON.parse(lsg('lzx.errlog', '[]')).slice(-20).map(function (x) { return (x.t || '') + ' ' + (x.m || JSON.stringify(x)); }).join('\n') || L('（空）', '(empty)'); } catch (er) { o.textContent = L('（空）', '(empty)'); } }
            if (id === 'co-errx') { try { localStorage.removeItem('lzx.errlog'); } catch (er) {} renderData(body); }
            if (id === 'co-wiki-on' || id === 'co-wiki-off') {
                var st = body.querySelector('#co-wiki'), btns = body.querySelectorAll('#co-wiki-on, #co-wiki-off');
                btns.forEach(function (b) { b.disabled = true; });
                if (st) st.textContent = id === 'co-wiki-on' ? L('正在保存…', 'Saving…') : L('正在删除…', 'Deleting…');
                try {
                    var reg = await navigator.serviceWorker.ready;
                    var target = reg.active || navigator.serviceWorker.controller;
                    if (!target) throw new Error('no active worker');
                    var urls = [];
                    if (id === 'co-wiki-on') {
                        var meta = await fetch('data/precache-wiki.json', { cache: 'no-cache' }).then(function (r) { return r.json(); });
                        urls = (meta && meta.files) || [];
                    }
                    await new Promise(function (resolve) {
                        var ch = new MessageChannel();
                        ch.port1.onmessage = function () { resolve(); };
                        target.postMessage({ type: id === 'co-wiki-on' ? 'wiki-cache' : 'wiki-clear', urls: urls }, [ch.port2]);
                        setTimeout(resolve, 20000);
                    });
                    try { localStorage.setItem('lzx.wiki.offline', id === 'co-wiki-on' ? '1' : '0'); } catch (e) {}
                    if (st) st.textContent = id === 'co-wiki-on' ? L('已保存 · 可离线打开', 'Saved · offline ready') : L('未保存', 'Not saved');
                } catch (e) {
                    if (st) st.textContent = L('这个浏览器不支持离线保存', 'Offline saving is not supported here');
                }
                btns.forEach(function (b) { b.disabled = false; });
            }
        };
    }

    function renderSave(body) {
        body.innerHTML =
            '<div class="lzx-tool-pane">' +
            '  <div class="lzx-save-note">' + L('存档把成绩、成就、自制图打包成一个 <b>save.txt</b> 文件：导出后存到手机或电脑，换设备时把这个文件导回来就行。<b>不会上传任何服务器</b>。文件名带导出时的系统时间，方便区分版本。', 'A save packs scores, achievements and custom maps into one <b>save.txt</b>: export it, keep it, and import it back on another device. <b>Nothing is uploaded to any server</b>. The filename carries the export time so versions are easy to tell apart.') + '</div>' +
            '  <label class="lzx-save-opt"><input type="checkbox" id="lzx-save-heavy" checked> ' + L('包含大件数据：自制图、Celeste 图库、osu 回放与导入曲库（文件会很大）', 'Include heavy data: custom maps, Celeste library, osu replays and imported tracks (the file gets large)') + '</label>' +
            '  <label class="lzx-save-opt lzx-save-pass">' + L('口令（可选）', 'Passphrase (optional)') + '<input type="password" id="lzx-save-pass" autocomplete="new-password" placeholder="' + L('填了就加密；导入加密存档时也填这里', 'Fill to encrypt; also fill it when importing an encrypted save') + '"></label>' +
            '  <div class="lzx-save-btns">' +
            '    <button id="lzx-do-export">' + L('导出 save.txt', 'Export save.txt') + '</button>' +
            '    <button id="lzx-do-copy" disabled>' + L('复制文本', 'Copy text') + '</button>' +
            '  </div>' +
            '  <textarea id="lzx-code-out" class="lzx-code" readonly placeholder="' + L('导出后这里会显示存档内容（点上方按钮直接下载文件）', 'Exported content shows here (the button above downloads the file directly)') + '"></textarea>' +
            '  <div class="lzx-save-sep"></div>' +
            '  <div class="lzx-save-btns">' +
            '    <button id="lzx-do-file">' + L('导入 save.txt', 'Import save.txt') + '</button>' +
            '    <button id="lzx-do-paste">' + L('从剪贴板粘贴', 'Paste from clipboard') + '</button>' +
            '    <input type="file" id="lzx-file-in" accept=".txt,.lzx,text/plain" hidden>' +
            '  </div>' +
            '  <textarea id="lzx-code-in" class="lzx-code" placeholder="' + L('也可以把 save.txt 拖进来，或直接粘贴存档内容', 'You can also drop save.txt here or paste the save text') + '"></textarea>' +
            '  <div class="lzx-save-btns">' +
            '    <button id="lzx-do-check">' + L('校验', 'Validate') + '</button>' +
            '    <button id="lzx-do-import" disabled>' + L('导入并合并', 'Import and merge') + '</button>' +
            '    <button id="lzx-do-undo" hidden>' + L('撤销上次导入', 'Undo last import') + '</button>' +
            '  </div>' +
            '  <div id="lzx-save-msg" class="lzx-save-msg"></div>' +
            '</div>';

        var out = body.querySelector('#lzx-code-out');
        var inp = body.querySelector('#lzx-code-in');
        var msg = body.querySelector('#lzx-save-msg');
        var heavy = body.querySelector('#lzx-save-heavy');
        var copyBtn = body.querySelector('#lzx-do-copy');
        var impBtn = body.querySelector('#lzx-do-import');

        var passEl = body.querySelector('#lzx-save-pass');
        var undoBtn = body.querySelector('#lzx-do-undo');
        var fileIn = body.querySelector('#lzx-file-in');
        function refreshUndo() { var b = T.lastBackup(); undoBtn.hidden = !b; if (b) undoBtn.title = L('恢复到 ', 'Restore the state before ') + new Date(b.at).toLocaleString() + L(' 导入前的状态', ' import'); }
        refreshUndo();
        function loadText(txt) { inp.value = String(txt || '').trim(); impBtn.disabled = true; if (inp.value) body.querySelector('#lzx-do-check').click(); }
        body.querySelector('#lzx-do-paste').addEventListener('click', async function () {
            try { loadText(await navigator.clipboard.readText()); } catch (e) { say(L('浏览器不允许读取剪贴板，请长按输入框手动粘贴', 'This browser blocks clipboard reads — long-press the box to paste manually'), 'bad'); }
        });
        body.querySelector('#lzx-do-file').addEventListener('click', function () { fileIn.click(); });
        fileIn.addEventListener('change', function () {
            var f = fileIn.files && fileIn.files[0]; if (!f) return;
            if (f.size > 40 * 1024 * 1024) { say(L('文件太大，不像存档码', 'File is too large to be a save'), 'bad'); return; }
            var fr = new FileReader(); fr.onload = function () { loadText(fr.result); }; fr.readAsText(f); fileIn.value = '';
        });
        ['dragover', 'drop'].forEach(function (ev) { inp.addEventListener(ev, function (e) {
            e.preventDefault(); if (ev !== 'drop') return;
            var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (f) { var fr = new FileReader(); fr.onload = function () { loadText(fr.result); }; fr.readAsText(f); }
            else loadText(e.dataTransfer.getData('text'));
        }); });
        inp.addEventListener('input', function () { impBtn.disabled = true; });
        undoBtn.addEventListener('click', function () {
            try { var n = T.undoImport(); say(L('已撤销上次导入，恢复 ' + n + ' 项。刷新页面后生效。', 'Import undone, ' + n + ' items restored. Reload the page to apply.'), 'ok'); } catch (e) { say(String(e.message || e), 'bad'); }
            refreshUndo();
        });
        function say(text, cls) { msg.className = 'lzx-save-msg' + (cls ? ' ' + cls : ''); msg.textContent = text; }

        /* 存档文件名：save-20261212-101530.txt（系统本地时间，精确到秒） */
        function saveFileName(enc) {
            var d = new Date(), p = function (v) { return String(v).padStart(2, '0'); };
            var ts = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
            return 'save-' + ts + (enc ? '.enc' : '') + '.txt';
        }
        function download(text, name) {
            var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
        }
        body.querySelector('#lzx-do-export').addEventListener('click', async function () {
            try {
                var r = await T.exportCode(heavy.checked, passEl.value);
                out.value = r.code;
                copyBtn.disabled = false;
                try { localStorage.setItem('lzx.backup.last', String(Date.now())); } catch (e) {}
                var name = saveFileName(r.encrypted);
                download(r.code, name);
                say((r.encrypted ? L('已加密 · ', 'Encrypted · ') : '') + L('已导出 ', 'Exported ') + name + ' · ' + r.count + L(' 项', ' items') + (r.libraryCount ? L(' · osu 曲库 ', ' · osu tracks ') + r.libraryCount + L(' 套', '') : '') + L('，', ', ') + (r.bytes / 1024).toFixed(1) + ' KB', 'ok');
            } catch (e) { say(String(e.message || e), 'bad'); }
        });
        copyBtn.addEventListener('click', async function () {
            try { localStorage.setItem('lzx.backup.last', String(Date.now())); } catch (e) {}
            try { await navigator.clipboard.writeText(out.value); say(L('已复制到剪贴板', 'Copied to clipboard'), 'ok'); }
            catch (e) {
                out.select(); document.execCommand('copy'); say(L('已复制（兼容模式）', 'Copied (compatibility mode)'), 'ok');
            }
        });
        body.querySelector('#lzx-do-check').addEventListener('click', async function () {
            try {
                var info = await T.inspectCode(inp.value, passEl.value);
                var d = new Date(info.at || Date.now());
                say(L('有效存档 · ', 'Valid save · ') + info.keys.length + L(' 项 · 生成于 ', ' items · created ') + d.toLocaleString() + (info.heavy ? L(' · 含 ' + info.heavy + ' 项大件', ' · includes ' + info.heavy + ' heavy items') : '') + (info.libraryCount ? L(' · osu 曲库 ' + info.libraryCount + ' 套', ' · osu tracks ' + info.libraryCount) : ''), 'ok');
                impBtn.disabled = false;
            } catch (e) { say(String(e.message || e), 'bad'); impBtn.disabled = true; }
        });
        impBtn.addEventListener('click', async function () {
            try {
                var r = await T.importCode(inp.value, false, passEl.value);
                var go = window.confirm(L('将写入 ' + r.writes.length + ' 项，保留本机更优的 ' + r.keeps.length + ' 项。\n\n写入：', 'Will write ' + r.writes.length + ' items and keep ' + r.keeps.length + ' better local ones.\n\nWriting:') + (r.writes.slice(0, 6).join('\n') || L('（无）', '(none)')) + L('\n\n继续？', '\n\nContinue?'));
                if (!go) { say(L('已取消', 'Cancelled'), 'ok'); return; }
                var r2 = await T.importCode(inp.value, true, passEl.value);
                say(L('导入完成 · 写入 ' + r2.writes.length + ' 项，跳过 ' + r2.keeps.length + ' 项', 'Import done · wrote ' + r2.writes.length + ', skipped ' + r2.keeps.length) + (r2.libraryCount ? L(' · 恢复 osu 曲库 ' + r2.libraryCount + ' 套', ' · restored ' + r2.libraryCount + ' osu tracks') : '') + L('。刷新页面生效。', '. Reload the page to apply.'), 'ok');
                refreshUndo();
                if (window.LZXAch && window.LZXAch.toast) window.LZXAch.toast(L('存档已合并 · ' + r2.writes.length + ' 项', 'Save merged · ' + r2.writes.length + ' items'));
            } catch (e) { say(String(e.message || e), 'bad'); }
        });
    }

    async function renderDiag(body) {
        body.innerHTML = '<div class="lzx-tool-pane"><div class="lzx-diag-run">' + L('正在自检…', 'Running checks…') + '</div></div>';
        var r = await T.diag();
        var pane = body.querySelector('.lzx-tool-pane');
        var html = '<div class="lzx-diag-sum">' + (r.bad ? '<b class="bad">' + r.bad + L(' 项异常', ' failed') + '</b>' : '<b class="ok">' + L('全部通过', 'All passed') + '</b>') + ' · ' + r.ok + L(' 项正常', ' ok') + '</div><div class="lzx-diag-rows">';
        r.rows.forEach(function (row) {
            html += '<div class="lzx-diag-row ' + row.state + '"><i>' + (row.state === 'ok' ? '●' : row.state === 'warn' ? '▲' : '✕') + '</i><span>' + esc(row.name) + '</span><em>' + esc(row.detail || (row.state === 'ok' ? 'ok' : '')) + '</em></div>';
        });
        html += '</div><div class="lzx-diag-foot"><button id="lzx-diag-again">' + L('重新自检', 'Run again') + '</button><button id="lzx-diag-copy">' + L('复制报告', 'Copy report') + '</button></div>';
        pane.innerHTML = html;
        pane.querySelector('#lzx-diag-again').addEventListener('click', function () { renderDiag(body); });
        pane.querySelector('#lzx-diag-copy').addEventListener('click', function () {
            var text = r.rows.map(function (x) { return '[' + x.state + '] ' + x.name + ' — ' + x.detail; }).join('\n');
            navigator.clipboard.writeText(text).then(function () { pane.querySelector('#lzx-diag-copy').textContent = L('已复制', 'Copied'); });
        });
    }

    function open(tab) {
        if (!wrap) build();
        wrap.hidden = false;
        document.body.classList.add('lzx-tool-open');
        if (tab) switchTab(tab);
    }
    function close() {
        if (!wrap) return;
        wrap.hidden = true;
        document.body.classList.remove('lzx-tool-open');
    }
    T.open = function (tab) { open(tab || 'about'); };

    /* 打开 …#lzx=<存档码> 的链接：弹出存档面板、预填并校验；绝不自动写入，必须用户点「导入并合并」确认 */
    function consumeShareHash() {
        var m = /^#lzx=([A-Za-z0-9_.\-]+)$/.exec(location.hash || '');
        if (!m) return;
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}   // 地址栏不留存档，刷新也不会重复弹
        open('save');
        var inp = document.getElementById('lzx-code-in'), chk = document.getElementById('lzx-do-check');
        if (!inp || !chk) return;
        inp.value = m[1];
        var note = document.querySelector('.lzx-save-note');
        if (note) note.insertAdjacentHTML('afterbegin', '<b class="lzx-share-flag">检测到分享链接里的存档：请核对内容，确认后再点「导入并合并」（不会自动覆盖）。</b><br>');
        chk.click();
    }
    setTimeout(consumeShareHash, 700);
    T.close = close;
    T.tabs = function (name) { if (wrap && !wrap.hidden) switchTab(name); };

    /* ============================== 无障碍补丁 ============================== */
    var ICON_LABEL = {
        'github': 'GitHub', 'bilibili': '哔哩哔哩', 'twitter': 'Twitter', 'qq': 'QQ', 'weixin': '微信',
        'gamepad': '游戏中心', 'music': '播放器', 'palette': '切换主题', 'trophy': '成就',
        'arrow-up': '回到顶部', 'chevron-up': '展开', 'chevron-down': '收起', 'xmark': '关闭',
        'bars': '菜单', 'sun': '浅色主题', 'moon': '深色主题', 'volume-high': '音量',
        'play': '播放', 'pause': '暂停', 'stop': '停止', 'forward': '下一首', 'backward': '上一首',
        'shuffle': '随机播放', 'repeat': '循环', 'search': '搜索', 'download': '下载',
        'circle-play': '开始游戏', 'house': '返回首页', 'gear': '设置', 'check': '确认',
        'plus': '新增', 'trash': '删除', 'pen': '编辑', 'copy': '复制', 'share': '分享',
        'rotate-left': '撤销', 'rotate-right': '重做', 'volume-xmark': '静音', 'sliders': '设置'
    };

    function labelFrom(el) {
        var t = (el.getAttribute('title') || '').trim();
        if (t) return t;
        var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) return txt.slice(0, 24);
        var cls = Array.prototype.slice.call(el.classList).join(' ');
        var m = cls.match(/fa-([a-z0-9-]+)/);
        if (m) {
            var n = m[1].replace(/^fa-/, '').replace(/-/g, '-');
            if (ICON_LABEL[n]) return ICON_LABEL[n];
            return n.replace(/-/g, ' ');
        }
        var id = el.id || '';
        if (id) return id.replace(/(\w)(\w*)/g, function (a, b, c) { return b.toUpperCase() + c; }).replace(/-/g, ' ');
        return null;
    }

    function a11yScan() {
        var nodes = document.querySelectorAll('button, a, [role="button"], input[type="text"], input[type="range"]');
        nodes.forEach(function (el) {
            if (el.__lzxA11y) return;
            el.__lzxA11y = 1;
            var label = el.getAttribute('aria-label') || el.getAttribute('title');
            if (!label) {
                var guess = labelFrom(el);
                if (guess) { el.setAttribute('aria-label', guess); if (!el.getAttribute('title') && !(el.textContent || '').trim()) el.setAttribute('title', guess); }
            }
            /* 纯图标按钮补 title 供鼠标悬停提示 */
            if (!el.getAttribute('title') && !(el.textContent || '').trim() && el.getAttribute('aria-label')) {
                el.setAttribute('title', el.getAttribute('aria-label'));
            }
        });
        /* 覆盖层容器补角色，方便读屏识别为对话框 */
        ['osu-layer', 'gamehub-layer', 'celeste-layer', 'cl-set', 'cl-over'].forEach(function (id) {
            var n = document.getElementById(id);
            if (n && !n.getAttribute('role')) { n.setAttribute('role', 'dialog'); n.setAttribute('aria-modal', 'true'); }
        });
    }

    var scanQueued = false;
    function scheduleScan() {
        if (scanQueued) return;
        scanQueued = true;
        setTimeout(function () { scanQueued = false; try { a11yScan(); } catch (e) {} }, 250);
    }

    T.a11y = function () { scheduleScan(); };

    /* ============================== 启动 ============================== */
    function boot() {
        /* 面板入口：More 面板里的 ABOUT 链接（home.html 中定义） */
        document.addEventListener('click', function (e) {
            var trig = e.target.closest('[data-lzx-tool]');
            if (trig) { e.preventDefault(); open(trig.getAttribute('data-lzx-tool')); return; }
            if (e.target.closest('#lzx-tool-open')) { open('about'); }
        });
        a11yScan();
        scheduleScan();
        /* 覆盖层/菜单开关后重新扫描 */
        document.addEventListener('transitionend', scheduleScan, true);
        setTimeout(a11yScan, 2000);
        setTimeout(a11yScan, 5000);

        window.addEventListener('keydown', function (e) {
            /* Alt+A 直达关于/自检，方便没入口时也能开 */
            if (e.altKey && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); open('about'); }
        });

        if (window.console) console.log('[LZXTool] ready v' + VERSION);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
;
/* ==== js/app/qch.js ==== */
/* QUIET CHANNEL · 107 —— 站里的一条彩蛋，不是功能。
   六环：0 /status 的种子 → 1 某首歌 1:07 → 2 /errors 里的假来源 → 3 不存在的 /ch/107
        → 4 搜索 sector → 5 字符引擎里连打 glyph → /qch sector 开隐藏页。
   全部本地：状态只有 localStorage 两个 key，零网络请求，不进首屏包（在 deferred 里）。
   对外：window.LZXQch = { has, mark, bits, statusLine, answer, openDoc, reset } */
(function () {
    if (window.LZXQch) return;
    var KEY = 'lzx.qch';        // 位掩码：1<<0 = 看见种子，1<<1..5 = 五环，1<<6 = 已开
    var LOCK = 'lzx.qch.try';   // { n, until } —— 错误答案冷却，防脚本爆破
    var PW = 'sector';
    var LETTER = ['', 'S', 'E', 'C', 'T', 'O'];

    function zh() {
        var s = null;
        try { s = localStorage.getItem('lzx.lang'); } catch (e) {}
        return s ? s === 'zh' : document.documentElement.lang === 'zh-CN';
    }
    function T(a, b) { return zh() ? a : b; }
    function bits() { try { return parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { return 0; } }
    function put(b) { try { localStorage.setItem(KEY, String(b)); } catch (e) {} }
    function has(n) { return !!(bits() & (1 << n)); }
    function log(m) { try { if (window.__lzxLog) window.__lzxLog(m); } catch (e) {} }

    /* 极简黑白提示：黑底、白字、细灰边，2 秒后自己走 */
    function toast(s, ms) {
        try {
            var d = document.createElement('div');
            d.className = 'lzx-qch-toast';
            d.textContent = s;
            d.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:9998;' +
                'padding:8px 14px;background:#000;color:#fff;border:1px solid #3a3a3a;border-radius:6px;' +
                'font:600 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.16em;' +
                'pointer-events:none;opacity:0;transition:opacity .28s ease';
            document.body.appendChild(d);
            requestAnimationFrame(function () { d.style.opacity = '1'; });
            setTimeout(function () {
                d.style.opacity = '0';
                setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 320);
            }, ms || 2200);
        } catch (e) {}
    }

    function statusLine() {
        var b = bits();
        if (b & 64) return 'QCH ●●●●●● (open)';
        var s = '', c = 0;
        for (var i = 1; i <= 5; i++) { if (b & (1 << i)) { s += '●'; c++; } else s += '▁'; }
        return b & 1 ? 'QCH ' + s + ' (' + c + '/5)' : 'QCH ▁▁▁▁▁▁ (locked)';
    }

    function mark(n) {
        var b = bits();
        if (b & (1 << n)) return false;
        put(b | (1 << n));
        hint(n);
        return true;
    }

    function hint(n) {
        if (n === 0) { log(T('QCH ▁ 频道存在，但没有信号', 'QCH ▁ the channel exists, but there is no signal')); return; }
        if (n === 1) { log(T('QCH ▁● 一段不该存在的声音 · 107', 'QCH ▁● a sound that should not exist · 107')); return; }
        if (n === 2) { log(T('QCH ▁●● 日志里有个没有页面的来源', 'QCH ▁●● a source in the log with no page behind it')); return; }
        if (n === 3) { log(T('QCH ▁●●● 入口在 /ch/107', 'QCH ▁●●● the entrance is /ch/107')); return; }
        if (n === 4) { log(T('QCH ▁●●●● 还差一个字母', 'QCH ▁●●●● one letter short')); return; }
        if (n === 5) { toast('· R ·'); log(T('QCH ●●●●● 六环齐了：按顺序拼起来', 'QCH ●●●●● all six — put them in order')); return; }
        if (n === 6) { log(T('QCH 频道已打开 · 106', 'QCH channel open')); }
    }

    /* ---- 第 1 环：任意一首够长的曲子播到 1:07 ----
       不去改歌词模块：直接替换中部歌词那一行，下一句歌词到来时它自己会盖回去，视觉上就是一闪。 */
    document.addEventListener('timeupdate', function (e) {
        var a = e.target;
        if (!a || a.tagName !== 'AUDIO' || has(1)) return;
        var t = a.currentTime || 0;
        if (t < 66.5 || t > 68 || !(a.duration >= 70)) return;
        if (!mark(1)) return;
        var m = document.getElementById('lzx-lc-main');
        var shown = m && m.closest && m.closest('.show');
        if (shown) { try { m.className = 'lzx-lc-main'; m.textContent = '— 107 —'; } catch (e) {} }
        else toast('— 107 —');
    }, true);

    /* ---- 第 4 环：搜索框里输入 sector，命中一条不在索引里的条目 ---- */
    document.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.classList || !t.classList.contains('lzx-cmdk-in')) return;
        if (!has(3) || has(4)) return;
        if (String(t.value || '').trim().toLowerCase() !== PW) return;
        var list = document.querySelector('.lzx-cmdk-list');
        if (!list || list.querySelector('[data-qch]')) return;
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'lzx-cmdk-row';
        row.setAttribute('data-qch', '1');
        row.innerHTML = '<i>▓</i><b>QUIET CHANNEL</b><em>107 · ' + T('进入', 'enter') + '</em>';
        row.addEventListener('click', function () { openDoc(); mark(4); });
        list.insertBefore(row, list.firstChild);
    }, true);

    /* ---- 第 5 环：字符引擎打开时连打 glyph ---- */
    var seq = '';
    document.addEventListener('keydown', function (e) {
        if (has(5)) return;
        if (!document.body || !document.body.classList.contains('glyph-open')) return;
        if (!e.key || e.key.length !== 1) { seq = ''; return; }
        seq = (seq + e.key.toLowerCase()).slice(-8);
        if (seq.indexOf('glyph') >= 0) { seq = ''; mark(5); }
    }, true);

    /* ---- 隐藏文档（第 4 环打开）：只列已经拿到的字母 ---- */
    function openDoc() {
        if (document.getElementById('lzx-qch-doc')) return;
        var rows = '';
        for (var i = 1; i <= 5; i++) {
            rows += '<div style="display:flex;gap:14px;padding:3px 0"><span style="opacity:.42">' + i + '</span>' +
                '<span>' + (has(i) ? LETTER[i] : '·') + '</span></div>';
        }
        var d = document.createElement('div');
        d.id = 'lzx-qch-doc';
        d.setAttribute('role', 'dialog');
        d.setAttribute('aria-label', 'QUIET CHANNEL');
        d.style.cssText = 'position:fixed;inset:0;z-index:9997;background:#08080a;color:#e9e9e9;overflow:auto;' +
            'padding:max(26px,7vh) max(20px,7vw);font:400 13px/1.95 ui-monospace,SFMono-Regular,Menlo,monospace';
        d.innerHTML =
            '<div style="max-width:600px;margin:0 auto">' +
            '<p style="margin:0;opacity:.45;letter-spacing:.24em;font-size:11px">QUIET CHANNEL · 107</p>' +
            '<h2 style="margin:22px 0 10px;font-size:19px;font-weight:700;letter-spacing:.02em">' +
            T('一段没有被广播的录音', 'A recording that was never broadcast') + '</h2>' +
            '<p style="margin:0 0 18px;opacity:.72">' +
            T('每走完一环，这里多一个字母。顺序就是环的顺序。', 'Each ring you finish adds a letter. The order is the order.') +
            '</p>' +
            '<div style="border-top:1px solid #2a2a2a;border-bottom:1px solid #2a2a2a;padding:14px 0;margin:0 0 18px">' + rows + '</div>' +
            '<p style="margin:0 0 18px;opacity:.72">' +
            T('最后一位不在表里，它在你已经听过的那五个东西里面。', 'The last letter is not on the list — it is inside the five things you already passed.') +
            '</p>' +
            '<p style="margin:0 0 8px;opacity:.45;font-size:11px;letter-spacing:.16em">01000111 01001100 01011001 01010000 01001000</p>' +
            '<p style="margin:0 0 24px;opacity:.55">' +
            T('把它转成 ASCII，那就是你该去的地方。', 'Turn that into ASCII — that is where you go.') +
            '</p>' +
            '<button type="button" id="lzx-qch-x" style="font:inherit;color:#e9e9e9;background:none;border:1px solid #3a3a3a;' +
            'border-radius:6px;padding:7px 14px;cursor:pointer;letter-spacing:.12em">' + T('关掉', 'CLOSE') + '</button>' +
            '</div>';
        document.body.appendChild(d);
        var x = d.querySelector('#lzx-qch-x');
        if (x) x.focus({ preventScroll: true });
        x && x.addEventListener('click', function () { closeDoc(); });
        d.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDoc(); });
        d.addEventListener('click', function (ev) { if (ev.target === d) closeDoc(); });
    }
    function closeDoc() {
        var d = document.getElementById('lzx-qch-doc');
        if (d && d.parentNode) d.parentNode.removeChild(d);
    }

    /* ---- 终局：/qch <六个字母> ---- */
    function answer(arg) {
        var a = String(arg || '').trim().toLowerCase();
        var line = statusLine();
        if (a === 'reset') {
            try { localStorage.removeItem(KEY); localStorage.removeItem(LOCK); } catch (e) {}
            return T('QCH: 已重置，什么都没发生过', 'QCH: reset — nothing ever happened');
        }
        if (!a) return T('QCH ' + line + ' · 用法 /qch <六个字母>', 'QCH ' + line + ' · usage /qch <six letters>');
        var lk = {};
        try { lk = JSON.parse(localStorage.getItem(LOCK) || '{}') || {}; } catch (e) {}
        if (lk.until && Date.now() < lk.until) {
            var wait = Math.ceil((lk.until - Date.now()) / 1000);
            return T('QCH: 信号忙，' + wait + ' 秒后再试', 'QCH: busy — retry in ' + wait + 's');
        }
        if (a === PW) {
            if (!has(5)) return T('QCH: 还差一个字母', 'QCH: one letter short');
            mark(6);
            if (window.LZXAch) window.LZXAch.unlock('quiet-listener');
            setTimeout(function () { location.href = 'html/echo/index.html'; }, 650);
            return T('QCH: 频道已打开', 'QCH: channel open');
        }
        lk.n = (lk.n || 0) + 1;
        if (lk.n >= 3) { lk.n = 0; lk.until = Date.now() + 30000; }
        try { localStorage.setItem(LOCK, JSON.stringify(lk)); } catch (e) {}
        return T('QCH: 没有这个频道', 'QCH: no such channel');
    }

    function reset() {
        try { localStorage.removeItem(KEY); localStorage.removeItem(LOCK); } catch (e) {}
        closeDoc();
    }

    window.LZXQch = { has: has, mark: mark, bits: bits, statusLine: statusLine, answer: answer, openDoc: openDoc, reset: reset };
})();
;
/* ==== js/app/ui/cmdk.js ==== */
/* js/app/ui/cmdk.js —— ⌘K / Ctrl+K 全局命令面板
 *
 * 两种模式：
 *   搜索：默认，索引 data/cmdk.json（26 个 wiki 章节 + 9 个工具 + 文章 + 页面）
 *   命令：输入 / 开头，如 /theme ocean、/lang zh、/wiki dash、/cache clear
 * 触发：⌘K / Ctrl+K、非输入态按 /、导航栏搜索键、手机菜单首项
 * 动作：wiki → 覆盖层跳章节；tool → ToolsWarp.openTool；game/blog → 现有覆盖层；其它 → 跳链接
 * 对外：window.LZXCmdK = { open, close, toggle }
 */
(function () {
    'use strict';
    if (window.LZXCmdK) return;

    var L = {
        en: {
            ph: 'Search tech, tools, posts…  or type / for commands',
            empty: 'No match. Try "dash", "subpixel", "ascii" — or / for commands.',
            tip: '↑↓ move · Enter open · Esc close · / commands',
            recent: 'RECENT',
            groups: { wiki: 'WIKI', tool: 'TOOL', post: 'POST', project: 'CASE', photo: 'PHOTO', page: 'PAGE', game: 'GAME', cmd: 'CMD' },
        },
        zh: {
            ph: '搜技巧、工具、文章…  输入 / 用命令',
            empty: '没有匹配，试试「冲刺」「亚像素」——或者输入 / 看命令',
            tip: '↑↓ 移动 · Enter 执行 · Esc 关闭 · / 命令',
            recent: '最近',
            groups: { wiki: '百科', tool: '工具', post: '文章', project: '作品', photo: '影像', page: '页面', game: '游戏', cmd: '命令' },
        },
    };
    function lang() { try { return localStorage.getItem('lzx.lang') === 'zh' ? 'zh' : 'en'; } catch (e) { return 'en'; } }
    function T(k) { return L[lang()][k]; }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

    /* ---------- 命令 ---------- */
    var THEMES = { cyber: 'theme-cyber', sweet: 'theme-sweet-pink', sunset: 'theme-sunset', ocean: 'theme-ocean', swiss: 'theme-paper', paper: 'theme-paper', brutal: 'theme-brutal' };
    function setTheme(name) {
        var key = String(name || '').replace(/^theme-/, '').toLowerCase();
        if (key === 'sweet-pink') key = 'sweet';
        var cls = THEMES[key];
        if (!cls) return false;
        if (window.CyberTheme && window.CyberTheme.set) window.CyberTheme.set(cls);
        else {
            var el = document.documentElement;
            el.className = el.className.replace(/theme-[a-z-]+/g, '').trim() + ' ' + cls;
            try { localStorage.setItem('theme', cls); } catch (e) { }
        }
        return true;
    }
    function setLang(l) {
        l = l === 'zh' ? 'zh' : 'en';
        var b = document.querySelector(l === 'zh' ? '#btn-zh' : '#btn-en');
        try { localStorage.setItem('lzx.lang', l); } catch (e) { }
        if (b) { b.click(); return true; }
        location.reload();
        return true;
    }
    var COMMANDS = [
        {
            id: 'theme', arg: '<cyber|sweet|sunset|ocean|swiss|brutal>',
            en: 'Switch theme', zh: '切换主题',
            hintEn: 'cyber · sweet · sunset · ocean · swiss · brutal', hintZh: 'cyber · sweet · sunset · ocean · swiss · brutal',
            run: function (a) { return setTheme(a) ? 'theme → ' + a : 'unknown theme: ' + a; },
        },
        {
            id: 'open', arg: '<target>',
            en: 'Open a view', zh: '打开一个视图',
            hintEn: '/open photos · /open tools · /open gamehub', hintZh: '/open photos · /open tools · /open gamehub',
            run: function (a) {
                if (!window.__lzxRun) return 'terminal not ready';
                window.__lzxRun('/open ' + (a || ''));
                return 'console ← /open ' + (a || '');
            },
        },
        {
            id: 'play', arg: '<song>',
            en: 'Play a track', zh: '播放歌单里的歌',
            hintEn: '/play love', hintZh: '/play love',
            run: function (a) {
                var p = window.CyberAudioPlayer;
                if (!p || !p.playByQuery) {
                    if (!window.__lzxRun) return 'player not ready';
                    window.__lzxRun('/play ' + (a || ''));
                    return 'console ← /play ' + (a || '');
                }
                if (!a) { if (p.pause) p.pause(); return 'paused'; }
                var hit = p.playByQuery(a);
                return hit ? 'play → ' + hit : 'no match: ' + a;
            },
        },
        {
            id: 'mode', arg: '<seq|all|one|shuffle>',
            en: 'Set play mode', zh: '设置播放模式',
            hintEn: 'seq · all · one · shuffle', hintZh: 'seq · all · one · shuffle',
            run: function (a) {
                var p = window.CyberAudioPlayer;
                if (!p || !p.setMode) return 'player not ready';
                var MAP = { seq: 0, sequence: 0, order: 0, all: 1, list: 1, repeat: 1, one: 2, single: 2, shuffle: 3, random: 3 };
                var m = MAP[String(a || '').toLowerCase()];
                if (m === undefined) return 'modes: seq · all · one · shuffle';
                return 'mode → ' + ['seq', 'all', 'one', 'shuffle'][p.setMode(m)];
            },
        },
        {
            id: 'sleep', arg: '<min|off>',
            en: 'Sleep timer', zh: '睡眠定时',
            hintEn: '/sleep 30 · /sleep off', hintZh: '/sleep 30 · /sleep off',
            run: function (a) {
                var p = window.CyberAudioPlayer;
                if (!p) return 'player not ready';
                var v = String(a || '').toLowerCase();
                if (v === 'off' || v === '0') { if (p.sleepOff) p.sleepOff(); return 'sleep → off'; }
                var n = parseInt(v, 10);
                if (!(n > 0)) {
                    var b = document.getElementById('sleep-btn');
                    if (b) b.click();
                    return 'sleep panel';
                }
                if (p.setSleep) p.setSleep(n);
                return 'sleep → ' + n + ' min';
            },
        },
        {
            id: 'next', arg: '',
            en: 'Next track', zh: '下一首',
            hintEn: '', hintZh: '',
            run: function () { var p = window.CyberAudioPlayer; if (!p || !p.next) return 'player not ready'; p.next(); return 'next'; },
        },
        {
            id: 'prev', arg: '',
            en: 'Previous track', zh: '上一首',
            hintEn: '', hintZh: '',
            run: function () { var p = window.CyberAudioPlayer; if (!p || !p.prev) return 'player not ready'; p.prev(); return 'prev'; },
        },
        {
            id: 'pause', arg: '',
            en: 'Pause / resume', zh: '暂停 / 继续',
            hintEn: '', hintZh: '',
            run: function () { var p = window.CyberAudioPlayer; if (!p || !p.pause) return 'player not ready'; return p.pause() ? 'paused' : 'playing'; },
        },
        {
            id: 'lang', arg: '<en|zh>',
            en: 'Switch language', zh: '切换语言', hintEn: 'en · zh', hintZh: 'en · zh',
            run: function (a) { return setLang(a) ? 'lang → ' + (a === 'zh' ? 'zh' : 'en') : 'unknown'; },
        },
        {
            id: 'wiki', arg: '<keyword>', scope: 'wiki',
            en: 'Search the Celeste wiki', zh: '只搜蔚蓝百科', hintEn: '/wiki dash', hintZh: '/wiki 冲刺',
            run: function () { return null; },
        },
        {
            id: 'tool', arg: '<keyword>', scope: 'tool',
            en: 'Search tools', zh: '只搜工具', hintEn: '/tool ascii', hintZh: '/tool 字符',
            run: function () { return null; },
        },
        {
            id: 'help', arg: '',
            en: 'List terminal commands', zh: '列终端命令',
            hintEn: 'prints in the console', hintZh: '输出到控制台',
            run: function () {
                if (!window.__lzxRun) return 'terminal not ready';
                window.__lzxRun('/help');
                return 'console ← /help';
            },
        },
        {
            id: 'console', arg: '<command>',
            en: 'Run a terminal command', zh: '执行终端命令',
            hintEn: '/console matrix', hintZh: '/console /matrix',
            run: function (a) {
                if (!a) return 'need a command';
                if (!window.__lzxRun) return 'terminal not ready';
                window.__lzxRun(a.charAt(0) === '/' ? a : '/' + a);
                return 'console ← ' + a;
            },
        },
        {
            id: 'cache', arg: 'clear',
            en: 'Clear offline cache', zh: '清空离线缓存', hintEn: 'reload afterwards', hintZh: '清完刷新一次',
            run: function () {
                if (!window.caches) return 'no cache api';
                caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); });
                return 'cache cleared';
            },
        },
        {
            id: 'reload', arg: '',
            en: 'Reload the page', zh: '刷新页面', hintEn: '', hintZh: '',
            run: function () { setTimeout(function () { location.reload(); }, 300); return 'reloading…'; },
        },
    ];

    /* ---------- 数据 ---------- */
    var items = null, loading = null, box = null, input = null, list = null, tip = null, active = 0, hits = [];
    var RECENT_KEY = 'lzx.cmdk.recent';

    function load() {
        if (items) return Promise.resolve(items);
        if (loading) return loading;
        loading = fetch('data/cmdk.json', { cache: 'no-cache' })
            .then(function (r) { return r.ok ? r.json() : { items: [] }; })
            .then(function (d) {
                items = (d.items || []).map(function (it) {
                    it.hay = [it.t, it.tz, it.d, it.de, it.x].filter(Boolean).join(' ').toLowerCase();
                    it.py = (it.py || '').toLowerCase();
                    it.pyf = (it.pyf || '').toLowerCase();
                    return it;
                });
                return items;
            })
            .catch(function () { items = []; return items; });
        return loading;
    }

    function recent() {
        try {
            var r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
            return Array.isArray(r) ? r.slice(0, 5) : [];
        } catch (e) { return []; }
    }
    function remember(it) {
        try {
            var key = it.t + '|' + JSON.stringify(it.a || {});
            var arr = recent().filter(function (r) { return (r.t + '|' + JSON.stringify(r.a || {})) !== key; });
            arr.unshift({ t: it.t, tz: it.tz, d: it.d, de: it.de, k: it.k, a: it.a });
            localStorage.setItem(RECENT_KEY, JSON.stringify(arr.slice(0, 5)));
        } catch (e) { }
    }

    function names(it) {
        if (lang() === 'zh') return { title: it.tz || it.t, sub: (it.d && it.d !== it.tz) ? it.d : '' };
        return { title: it.t || it.tz, sub: it.de || it.d || '' };
    }

    function score(it, q) {
        var t = (it.t || '').toLowerCase(), z = (it.tz || '').toLowerCase(), s = 0;
        if (t === q || z === q) s = 100;
        else if (t.indexOf(q) === 0 || z.indexOf(q) === 0) s = 80;
        else if ((it.py && it.py.indexOf(q) === 0) || (it.pyf && it.pyf.indexOf(q) === 0)) s = 70;
        else if (it.py && it.py.indexOf(q) > 0) s = 40;
        else if (t.indexOf(q) >= 0 || z.indexOf(q) >= 0) s = 60;
        else if (it.hay.indexOf(q) >= 0) s = 30;
        else {
            var ws = q.split(/\s+/).filter(Boolean);
            if (ws.length > 1 && ws.every(function (w) { return it.hay.indexOf(w) >= 0; })) s = 20;
        }
        return s;
    }

    /* ---------- 渲染 ----------
     * 行节点建一次、之后只改文字：每敲一个字都重建 innerHTML 会触发一轮
     * 全文档样式重算 + 重排（手机上一百多毫秒），这是搜索卡的主因。 */
    var rows = [], emptyEl = null;

    function ensureRows(n) {
        while (rows.length < n) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'lzx-cmdk-row';
            b.setAttribute('role', 'option');
            var lab = document.createElement('i');
            var ttl = document.createElement('b');
            var sub = document.createElement('em');
            b.appendChild(lab); b.appendChild(ttl); b.appendChild(sub);
            b.hidden = true;
            list.appendChild(b);
            rows.push(b);
        }
    }

    function paintRow(i, label, title, sub, on) {
        var r = rows[i];
        r.dataset.i = i;
        r.children[0].textContent = label;
        r.children[1].textContent = title;
        r.children[2].textContent = sub;
        r.classList.toggle('on', !!on);
        r.hidden = false;
    }

    function showEmpty(msg) {
        if (!emptyEl) {
            emptyEl = document.createElement('div');
            emptyEl.className = 'lzx-cmdk-empty';
            list.appendChild(emptyEl);
        }
        emptyEl.textContent = msg;
        emptyEl.hidden = false;
        for (var i = 0; i < rows.length; i++) { rows[i].hidden = true; rows[i].classList.remove('on'); }
    }

    function hideEmpty() { if (emptyEl) emptyEl.hidden = true; }

    /* 多出来的旧行必须收掉，否则上一次的高亮和条目会留在列表里 */
    function trimRows(n) {
        for (var i = n; i < rows.length; i++) { rows[i].hidden = true; rows[i].classList.remove('on'); }
    }

    function render(raw) {
        var v = String(raw == null ? (input ? input.value : '') : raw);
        if (v.charAt(0) === '/') { renderCommand(v.slice(1).trim()); return; }
        renderSearch(v, '');
    }

    function renderCommand(body) {
        var sp = body.indexOf(' ');
        var name = (sp < 0 ? body : body.slice(0, sp)).toLowerCase();
        var arg = sp < 0 ? '' : body.slice(sp + 1).trim();
        var g = T('groups');

        /* /wiki xxx、/tool xxx 转成限定范围搜索 */
        for (var i = 0; i < COMMANDS.length; i++) {
            if (COMMANDS[i].scope && COMMANDS[i].id === name) { renderSearch(arg, COMMANDS[i].scope); return; }
        }

        var cmds = COMMANDS.filter(function (c) { return !name || c.id.indexOf(name) === 0; });
        hits = cmds.map(function (c) { return { cmd: c, arg: arg }; });
        active = 0;
        if (!hits.length) { showEmpty(T('empty')); return; }
        hideEmpty();
        ensureRows(hits.length);
        var zh = lang() === 'zh';
        for (var j = 0; j < hits.length; j++) {
            var c = hits[j].cmd;
            var title = '/' + c.id + (c.arg ? ' ' + c.arg : '');
            var sub = zh ? c.zh + (c.hintZh ? ' · ' + c.hintZh : '') : c.en + (c.hintEn ? ' · ' + c.hintEn : '');
            paintRow(j, g.cmd, title, sub, j === 0);
        }
        trimRows(hits.length);
    }

    function scoreCmd(c, q) {
        var id = String(c.id || '').toLowerCase();
        if (id === q) return 95;
        if (id.indexOf(q) === 0) return 78;
        var hay = [c.id, c.en, c.zh, c.hintEn, c.hintZh].join(' ').toLowerCase();
        return hay.indexOf(q) >= 0 ? 34 : 0;
    }

    function renderSearch(q, scope) {
        q = String(q || '').trim().toLowerCase();
        var pool = (items || []).filter(function (it) { return !scope || it.k === scope; });
        if (q) {
            var ih = pool.map(function (it) { return { it: it, s: score(it, q) }; })
                .filter(function (x) { return x.s > 0; });
            /* 搜「主题 / play / open / save」也把终端命令带出来，直接回车执行 */
            var kh = [];
            if (!scope) {
                COMMANDS.forEach(function (c) {
                    var s = scoreCmd(c, q);
                    if (s) kh.push({ cmd: c, arg: '', s: s });
                });
            }
            hits = kh.concat(ih)
                .sort(function (a, b) { return b.s - a.s; })
                .slice(0, 9)
                .map(function (x) { return x.cmd ? { cmd: x.cmd, arg: '' } : { it: x.it }; });
        } else if (scope) {
            hits = pool.slice(0, 9).map(function (it) { return { it: it }; });
        } else {
            var rec = recent().map(function (it) { return { it: it, recent: true }; });
            var rest = pool.filter(function (it) { return it.k !== 'post'; }).slice(0, 8);
            var seen = {};
            hits = rec.concat(rest.map(function (it) { return { it: it }; }))
                .filter(function (h) {
                    var k = h.it.t + '|' + JSON.stringify(h.it.a || {});
                    if (seen[k]) return false;
                    seen[k] = 1; return true;
                }).slice(0, 9);
        }
        active = 0;
        var g = T('groups');
        if (!hits.length) { showEmpty(T('empty')); return; }
        hideEmpty();
        ensureRows(hits.length);
        var zh = lang() === 'zh';
        for (var i = 0; i < hits.length; i++) {
            if (hits[i].cmd) {
                var c = hits[i].cmd;
                var sub = zh ? c.zh + (c.hintZh ? ' · ' + c.hintZh : '') : c.en + (c.hintEn ? ' · ' + c.hintEn : '');
                paintRow(i, g.cmd, '/' + c.id + (c.arg ? ' ' + c.arg : ''), sub, i === 0);
            } else {
                var n = names(hits[i].it);
                paintRow(i, hits[i].recent ? T('recent') : (g[hits[i].it.k] || hits[i].it.k), n.title, n.sub, i === 0);
            }
        }
        trimRows(hits.length);
    }

    function move(step) {
        if (!hits.length) return;
        active = (active + step + hits.length) % hits.length;
        for (var i = 0; i < hits.length; i++) rows[i].classList.toggle('on', i === active);
        var on = rows[active];
        if (on) on.scrollIntoView({ block: 'nearest' });
    }

    /* ---------- 执行 ---------- */
    function runHit(h) {
        if (!h) return;
        if (h.cmd) {
            var msg = h.cmd.run(h.arg || '');
            close();
            if (msg && window.console) console.info('[cmdk] ' + msg);
            return;
        }
        runItem(h.it);
    }

    function runItem(it) {
        if (!it) return;
        var a = it.a || {};
        if (it.k !== 'post') remember(it);
        close();
        setTimeout(function () {
            if (a.type === 'wiki') {
                if (window.LZXWiki) window.LZXWiki.open(a.v);
                else location.href = 'html/wiki/wiki.html' + (a.v ? '#' + a.v : '');
            } else if (a.type === 'tool') {
                if (window.ToolsWarp) window.ToolsWarp.openTool(a.v);
                else location.href = 'html/tools/' + (a.v === 'suite' ? 'toolkit' : a.v) + '.html';
            } else if (a.type === 'game') {
                var gm = document.querySelector('[data-gamehub-open]');
                if (gm) gm.click(); else location.hash = '#gamehub';
            } else if (a.type === 'photo' || a.type === 'photos') {
                if (window.PhotosWarp) {
                    if (a.type === 'photo' && a.v && window.PhotosWarp.openAt) window.PhotosWarp.openAt(a.v);
                    else window.PhotosWarp.open();
                } else location.href = 'html/photos/index.html';
            } else if (a.v === 'html/glyph/index.html' || a.v === 'html/about/about.html') {
                /* 这两个页面已经改成站内覆盖层：能点入口就点，点不到才退回整页跳转 */
                var trig = a.v.indexOf('glyph') > -1 ? document.querySelector('[data-glyph-open]') : document.querySelector('[data-about-open]');
                if (trig) trig.click(); else location.href = a.v;
            } else if (a.type === 'blog') {
                var b = document.querySelector('[data-blog-open]');
                if (b) b.click(); else location.href = 'blog/index.html';
            } else {
                location.href = a.v || '/';
            }
        }, 0);
    }

    function build() {
        box = document.createElement('div');
        box.className = 'lzx-cmdk';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', 'Site search');
        box.innerHTML =
            '<div class="lzx-cmdk-panel">' +
            '<div class="lzx-cmdk-top"><i class="fas fa-magnifying-glass" aria-hidden="true"></i>' +
            '<input class="lzx-cmdk-in" type="text" autocomplete="off" spellcheck="false" aria-label="Search or command">' +
            '<kbd>ESC</kbd>' +
            '<button type="button" class="lzx-cmdk-x" aria-label="Close search"><i class="fas fa-xmark" aria-hidden="true"></i></button></div>' +
            '<div class="lzx-cmdk-list" role="listbox"></div>' +
            '<div class="lzx-cmdk-tip"></div></div>';
        document.body.appendChild(box);
        input = box.querySelector('.lzx-cmdk-in');
        list = box.querySelector('.lzx-cmdk-list');
        tip = box.querySelector('.lzx-cmdk-tip');

        box.addEventListener('mousedown', function (e) { if (e.target === box) close(); });
        /* 触屏下末端是 click 而不是 mousedown：空白处轻点同样可以关闭 */
        box.addEventListener('click', function (e) { if (e.target === box) close(); });
        var xBtn = box.querySelector('.lzx-cmdk-x');
        if (xBtn) xBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); close(); });
        /* 手机全屏时：在面板顶栏向下滑一下也能关，避免找不到退出方式 */
        var topBar = box.querySelector('.lzx-cmdk-top'), touchY = -1;
        if (topBar) {
            topBar.addEventListener('touchstart', function (e) { touchY = e.touches && e.touches[0] ? e.touches[0].clientY : -1; }, { passive: true });
            topBar.addEventListener('touchend', function (e) {
                var y = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : touchY;
                if (touchY >= 0 && y - touchY > 48) close();
                touchY = -1;
            }, { passive: true });
        }
        /* 输入合并到下一帧：连续快打时不会每个字都排一次版 */
        var queued = 0;
        input.addEventListener('input', function () {
            if (queued) return;
            queued = requestAnimationFrame(function () { queued = 0; render(); });
        });
        list.addEventListener('click', function (e) {
            var row = e.target.closest('.lzx-cmdk-row');
            if (row) runHit(hits[+row.dataset.i]);
        });
        box.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
            else if (e.key === 'Enter') { e.preventDefault(); runHit(hits[active]); }
            else if (e.key === 'Escape') { e.preventDefault(); close(); }
        });
    }

    function relabel() {
        if (!box) return;
        input.setAttribute('placeholder', T('ph'));
        tip.textContent = T('tip');
        render();
    }

    function open(prefill) {
        /* 从手机抽屉点进来时，抽屉必须收掉：两个固定层叠着会一起掉帧 */
        if (window.LZXNav && window.LZXNav.closeMenu) window.LZXNav.closeMenu(true);
        if (!box) build();
        box.classList.add('open');
        document.body.classList.add('cmdk-open');
        window.dispatchEvent(new CustomEvent('lzx:overlay', { detail: { open: true, by: 'cmdk' } }));
        input.value = prefill || '';
        relabel();
        /* 数据没到就等，到了再补一次；已经有数据就别重排第二遍 */
        if (!items) load().then(function () { if (box.classList.contains('open')) render(); });
        setTimeout(function () {
            input.focus({ preventScroll: true });
            try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { }
        }, 20);
    }
    function close() {
        if (!box || !box.classList.contains('open')) return;
        box.classList.remove('open');
        document.body.classList.remove('cmdk-open');
        window.dispatchEvent(new CustomEvent('lzx:overlay', { detail: { open: false, by: 'cmdk' } }));
        if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur();
    }
    function toggle() { box && box.classList.contains('open') ? close() : open(); }

    /* ---------- 快捷键 ---------- */
    window.addEventListener('keydown', function (e) {
        var k = (e.key || '').toLowerCase();
        if ((e.metaKey || e.ctrlKey) && k === 'k') { e.preventDefault(); toggle(); return; }
        if (k === 'escape' && box && box.classList.contains('open')) { e.preventDefault(); close(); return; }
        if (k === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
            var t = e.target;
            var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
            if (!typing) { e.preventDefault(); open(''); }
        }
    });

    /* 导航栏入口（桌面 + 手机菜单） */
    function mountButton() {
        var nav = document.querySelector('#main-nav .nav-links');
        if (nav && !document.getElementById('cmdk-btn')) {
            var b = document.createElement('button');
            b.id = 'cmdk-btn';
            b.type = 'button';
            b.className = 'cmdk-btn';
            b.innerHTML = '<i class="fas fa-magnifying-glass" aria-hidden="true"></i><kbd>⌘K</kbd>';
            b.addEventListener('click', function () { open(''); });
            nav.insertBefore(b, nav.querySelector('.lang-switch'));
        }
        var mob = document.querySelector('#m-nav-list, .m-nav-list, .m-nav');
        if (mob && !mob.querySelector('.cmdk-m')) {
            var m = document.createElement('button');
            m.type = 'button';
            m.className = 'm-nav-link cmdk-m';
            m.innerHTML = '<i class="fas fa-magnifying-glass" aria-hidden="true"></i> ' + (lang() === 'zh' ? '搜索' : 'Search');
            m.addEventListener('click', function () { open(''); });
            mob.insertBefore(m, mob.firstChild);
        }
    }

    window.addEventListener('lzx-language-change', function () {
        if (box && box.classList.contains('open')) relabel();
        var m = document.querySelector('.cmdk-m');
        if (m) m.innerHTML = '<i class="fas fa-magnifying-glass" aria-hidden="true"></i> ' + (lang() === 'zh' ? '搜索' : 'Search');
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mountButton(); warm(); });
    else { mountButton(); warm(); }

    /* 空闲时先把索引取回来，点搜索时第一帧就有结果，不用等请求 */
    function warm() {
        function go() { load(); if (!box) build(); }
        if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 });
        else setTimeout(go, 1200);
    }

    window.LZXCmdK = { open: open, close: close, toggle: toggle };
})();
