/* 主页仓库区：data/repos.json 快照秒开 → 之后静默换一次 GitHub 实时 star（本地缓存 6h，失败维持快照）。
   原先是 main.js 里的一段，拆出来便于单独改仓库区；依赖通过 window.LZXRepos.create(ctx) 注入：
   ctx = { escH, biText, hydrateBi, GH_USER, PINNED_REPOS, LANG_COLORS, lang }（lang 是 () => 'zh' | 'en'）。 */
(function () {
    'use strict';

    function create(ctx) {
        var escH = ctx.escH, biText = ctx.biText, hydrateBi = ctx.hydrateBi;
        var GH_USER = ctx.GH_USER, PINNED_REPOS = ctx.PINNED_REPOS, LANG_COLORS = ctx.LANG_COLORS;
        var lang = ctx.lang || function () { return 'en'; };

        var LIVE_KEY = 'lzx.repos.live';
        var pick = function (x, short, long, dft) { return (x[short] != null && x[short] !== '' ? x[short] : (x[long] != null ? x[long] : dft)); };

        function normRepo(x) {
            return {
                name: x.name, desc: pick(x, 'desc', 'description', ''), lang: pick(x, 'lang', 'language', ''),
                stars: Number(pick(x, 'stars', 'stargazers_count', 0)) || 0, forks: pick(x, 'forks', 'forks_count', 0),
                url: pick(x, 'url', 'html_url', ''), pushed: pick(x, 'pushed', 'pushed_at', ''), home: pick(x, 'home', 'homepage', ''),
                fork: !!x.fork, archived: !!x.archived
            };
        }

        /* 排序：PINNED_REPOS 里的置顶 → 其余 star 多的在前 → 同 star 按最近推送 */
        function buildTop(all) {
            var clean = (Array.isArray(all) ? all : []).map(normRepo).filter(function (x) { return !x.fork && !x.archived && x.name; });
            var pinIdx = function (n) { var i = PINNED_REPOS.indexOf(n); return i < 0 ? PINNED_REPOS.length : i; };
            return clean.sort(function (a, b) { return (pinIdx(a.name) - pinIdx(b.name)) || (b.stars - a.stars) || String(b.pushed || '').localeCompare(String(a.pushed || '')); }).slice(0, 3);
        }

        async function fetchTopRepos() {
            var K = 'lzx.repos.cache';
            try { var c = JSON.parse(sessionStorage.getItem(K) || 'null'); if (c && Date.now() - c.t < 300000) return c.v; } catch (e) {}
            var r = await fetch('data/repos.json', { cache: 'no-cache' });
            if (!r.ok) throw new Error('http ' + r.status);
            var payload = await r.json();
            var v = buildTop(Array.isArray(payload) ? payload : (payload.repos || []));
            try { sessionStorage.setItem(K, JSON.stringify({ t: Date.now(), v: v })); } catch (e) {}
            return v;
        }

        /* 真实 star 数会变，快照会过期：首屏之后静默拉一次 api.github.com（匿名 60 次/小时按 IP 计，每次访问最多 1 次）
           失败也记一笔冷却（10 分钟）：匿名打 api.github.com 基本会被 403/CORS 拒，
           不记冷却的话每次访问都要多等一次注定失败的请求，控制台还留一行红字 */
        var LIVE_FAIL_KEY = 'lzx.repos.livefail';
        async function fetchLiveRepos() {
            try { var c = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); if (c && Date.now() - c.t < 21600000 && Array.isArray(c.v)) return c.v; } catch (e) {}
            try { var f = +localStorage.getItem(LIVE_FAIL_KEY) || 0; if (Date.now() - f < 600000) return null; } catch (e) {}
            try {
                var r = await fetch('https://api.github.com/users/' + GH_USER + '/repos?per_page=100&sort=pushed');
                if (!r.ok) { try { localStorage.setItem(LIVE_FAIL_KEY, String(Date.now())); } catch (e) {} return null; }
                var arr = await r.json();
                if (!Array.isArray(arr)) { try { localStorage.setItem(LIVE_FAIL_KEY, String(Date.now())); } catch (e) {} return null; }
                try { localStorage.setItem(LIVE_KEY, JSON.stringify({ t: Date.now(), v: arr })); localStorage.removeItem(LIVE_FAIL_KEY); } catch (e) {}
                return arr;
            } catch (e) { try { localStorage.setItem(LIVE_FAIL_KEY, String(Date.now())); } catch (e2) {} return null; }
        }

        function repoCard(x) {
            var col = LANG_COLORS[x.lang] || 'var(--primary)';
            var d = x.pushed ? new Date(x.pushed).toLocaleDateString(lang() === 'zh' ? 'zh-CN' : 'en-US') : '';
            return '<a class="project-item repo-card reveal glass-card rounded-2xl overflow-hidden group" data-act="repo" href="' + escH(x.url) + '" target="_blank" rel="noopener noreferrer" aria-label="' + escH(x.name) + '">' +
                '<div class="p-6 md:p-8 flex flex-col h-full min-h-[190px]">' +
                '<div class="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest mb-3" style="color:var(--primary-ink)"><i class="fab fa-github"></i><span>' + GH_USER + '</span></div>' +
                '<h3 class="text-lg md:text-xl font-bold text-white mb-2 tracking-wide break-words">' + escH(x.name) + '</h3>' +
                '<p class="text-gray-400 text-sm font-light mb-4 flex-1">' + (escH(x.desc) || '<span style="opacity:.5">—</span>') + '</p>' +
                '<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-400 font-mono">' +
                (x.lang ? '<span><i class="repo-dot" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + col + ';margin-right:5px"></i>' + escH(x.lang) + '</span>' : '') +
                '<span><i class="fas fa-star"></i> ' + x.stars + '</span><span><i class="fas fa-code-branch"></i> ' + x.forks + '</span>' +
                (d ? '<span style="margin-left:auto">' + escH(d) + '</span>' : '') +
                '</div></div></a>';
        }

        async function initRepos(grid) {
            var f = document.querySelector('#projects .filter-btn'); if (f && f.parentElement) f.parentElement.style.display = 'none';
            var h = document.querySelector('#projects h2');
            if (h) biText(h, 'GitHub 仓库', 'GitHub Repositories');
            grid.innerHTML = '<p class="text-gray-400 text-sm font-mono" id="repo-state">loading…</p>';
            try {
                var list = await fetchTopRepos();
                if (!list.length) throw new Error('empty');
                var paint = function (arr) {
                    grid.innerHTML = arr.map(repoCard).join('');
                    hydrateBi(grid);
                    grid.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('active', 'visible', 'is-visible', 'in'); });
                };
                paint(list);
                /* 静默升级：快照先上屏，再拿实时 star 数换一次；列表没变化就不碰 DOM（不闪） */
                fetchLiveRepos().then(function (live) {
                    if (!live) return;
                    var fresh = buildTop(live);
                    var sig = function (arr) { return arr.map(function (x) { return x.name + ':' + x.stars; }).join('|'); };
                    if (fresh.length && sig(fresh) !== sig(list)) paint(fresh);
                });
            } catch (e) {
                var fallback = lang() === 'zh' ? '暂时读取不到仓库列表，点此打开 GitHub ↗' : 'Could not load repositories right now — open GitHub ↗';
                grid.innerHTML = '<a class="project-item repo-card glass-card rounded-2xl overflow-hidden" data-act="repo" href="https://github.com/' + GH_USER + '?tab=repositories" target="_blank" rel="noopener noreferrer"><div class="p-6 md:p-8"><h3 class="text-lg font-bold text-white mb-2">github.com/' + GH_USER + '</h3><p class="text-gray-400 text-sm" data-bi-zh="暂时读取不到仓库列表，点此打开 GitHub ↗" data-bi-en="Could not load repositories right now — open GitHub ↗">' + fallback + '</p></div></a>';
                hydrateBi(grid);
            }
        }

        return { initRepos: initRepos, buildTop: buildTop, fetchTopRepos: fetchTopRepos, repoCard: repoCard };
    }

    window.LZXRepos = { create: create };
})();
