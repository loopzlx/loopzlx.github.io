/* 更新日志页 html/changelog/changelog.html —— 时间轴 + 分类筛选 + 中英切换 */
(() => {
    'use strict';

    const $ = (s) => document.querySelector(s);
    const KEY = 'lzx.lang';
    const lang = () => { try { return localStorage.getItem(KEY) === 'zh' ? 'zh' : 'en'; } catch { return 'en'; } };

    const T = {
        en: {
            title: 'Changelog', sub: (n, a, b) => `${n} releases, ${a} → ${b}`, latest: 'LATEST', chan: { snap: 'SNAPSHOT', rel: 'RELEASE', patch: 'PATCH' },
            all: 'All', search: 'Filter versions or words…', empty: 'Nothing matches that filter.',
            home: '← Home', tags: { theme: 'Theme', tools: 'Tools', wiki: 'Wiki', game: 'Game', site: 'Site' },
            snapSeries: 'snapshot series', entries: 'entries', more: (n) => `Load more · ${n} groups left`,
        },
        zh: {
            title: '更新日志', sub: (n, a, b) => `共 ${n} 个版本，${a} → ${b}`, latest: '最新', chan: { snap: '快照', rel: '里程碑', patch: '补丁' },
            all: '全部', search: '筛选版本号或关键词…', empty: '没有匹配的版本。',
            home: '← 主页', tags: { theme: '主题', tools: '工具', wiki: '百科', game: '游戏', site: '站务' },
            snapSeries: '快照系列', entries: '条', more: (n) => `继续加载 · 还有 ${n} 组`,
        },
    };

    /* 分类靠关键词判定，一条更新可以同时属于多类 */
    const RULES = [
        ['theme', /主题|配色|调色板|theme|palette|swiss|cyber|sweet|sunset|ocean|浅色|深色/i],
        ['tools', /工具|toolkit|vpn|json|yaml|base64|字符|测速|占位符|chips/i],
        ['wiki', /百科|wiki|蔚蓝|celeste|技巧|帧数|tas/i],
        ['game', /osu|gamehub|游戏|wasm|排行榜|谱面|判定/i],
        ['site', /站务|构建|发版|缓存|service worker|双语|i18n|seo|内链|无障碍|脚本|部署|域名/i],
    ];
    const tagOf = (c) => {
        const blob = c.note + ' ' + (c.noteEn || '');
        return RULES.filter(([, rx]) => rx.test(blob)).map(([k]) => k);
    };
    /* 通道标签：26w52a 这类是 SNAPSHOT；两段里程碑 8.3 与新 semver 线（2.0.0 / 2.0.1）都是 RELEASE，
       旧的 8.2.2 那批三段版本不标——所以三段要看它是不是当前 line 的版本 */
    const chanOf = (v) => {
        v = String(v || '');
        if (/^\d{2}w\d{2}[a-z]$/.test(v)) return 'snap';
        if (/^\d+\.\d+$/.test(v)) return 'rel';
        /* 三段号要看它属于谁：当前线上的 x.y.0 是里程碑，x.y.1 起是「补丁」——
           补丁也标成里程碑会让 2.1.1 / 2.1.2 / 2.1.3 三连看着像三次结构性升级。 */
        const m3 = /^(\d+\.\d+)\.(\d+)$/.exec(v);
        if (m3) {
            if (m3[2] === '0') return 'rel';                       /* x.y.0 就是里程碑（不管还是不是当前线） */
            const line = String((data && data.line) || '');
            return (line && m3[1] === line) ? 'patch' : '';        /* 当前线上的 x.y.1+ 是补丁 */
        }
        return '';
    };

    let data = null;
    let filter = 'all';
    let q = '';

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const shortDate = (d) => (d || '').replace(/-/g, '.');

    function row(c, isLatest) {
        const zh = lang() === 'zh';
        const tags = tagOf(c);
        const chan = chanOf(c.version);
        const t = T[lang()];
        return `<li class="cl-item" data-tags="${tags.join(' ')}">
            <div class="cl-node${isLatest ? ' is-latest' : ''}"><b>${esc(c.version)}</b>
                ${chan ? `<span class="cl-chan cl-chan-${chan}">${t.chan[chan]}</span>` : ''}<em>${esc(shortDate(c.date))}</em>
                ${isLatest ? `<span class="cl-badge">${t.latest}</span>` : ''}</div>
            <div class="cl-card">
                <p class="cl-note">${esc(zh ? c.note : (c.noteEn || c.note))}</p>
                <div class="cl-tags">${tags.map((k) => `<span>${t.tags[k]}</span>`).join('')}</div>
            </div>
        </li>`;
    }

    /* 连续同前缀的快照（27w53a / 27w53b / …）并成一组，默认收起。
       322 条全量铺进 DOM 一进页就要排几百个节点，手机上是肉眼可见的卡；
       平时只想看「哪几版是真里程碑」，快照细节点开再看。 */
    function groupUnits(items) {
        const out = [];
        let cur = null;
        for (const c of items) {
            const m = /^(\d{2}w\d{2})[a-z]$/.exec(String(c.version || ''));
            if (m) {
                if (cur && cur.pre === m[1]) { cur.items.push(c); continue; }
                cur = { pre: m[1], items: [c] };
                out.push(cur);
                continue;
            }
            cur = null;
            out.push({ one: c });
        }
        return out;
    }

    const openGroups = new Set();          /* 记着手动展开过的系列，重绘后保持 */
    const PAGE = 20;                       /* 每批渲染多少个「单位」（单条或一个折叠组） */
    let shown = PAGE, autoBatches = 0;

    function foldHtml(u, t) {
        const pre = u.pre, n = u.items.length;
        const first = u.items[0], last = u.items[n - 1];
        const open = openGroups.has(pre);
        const d1 = esc(shortDate(first.date)), d2 = esc(shortDate(last.date));
        return `<li class="cl-fold${open ? ' is-open' : ''}">
            <button type="button" class="cl-fold-h" aria-expanded="${open ? 'true' : 'false'}" data-pre="${pre}">
                <span class="cl-fold-t">${pre} ${t.snapSeries}</span>
                <span class="cl-fold-n">${n} ${t.entries}</span>
                <span class="cl-fold-d">${d1 === d2 ? d1 : d1 + ' – ' + d2}</span>
                <span class="cl-fold-i" aria-hidden="true">${open ? '−' : '+'}</span>
            </button>
            ${open
                ? `<ol class="cl-fold-body">` + u.items.map((c) => row(c, false)).join('') + `</ol>`
                : `<ol class="cl-fold-body" hidden></ol>`}
        </li>`;
    }

    /* 归档文件是按「什么时候归档」追加的，两段拼起来后日期并不严格递减，
       同一个 27w53 系列会被拆成三四个碎的组。渲染前统一排一遍：
       日期降序 → 同日内 semver 三段在前、两位里程碑其次、快照按字母倒序。
       （稳定排序，同一天同通道的仍保持文件里原来的先后） */
    const vkey = (v) => {
        v = String(v || '');
        let m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
        if (m) return [0, +m[1], +m[2], +m[3]];
        m = /^(\d+)\.(\d+)$/.exec(v);
        if (m) return [1, +m[1], +m[2], 0];
        m = /^(\d{2})w(\d{2})([a-z])$/.exec(v);
        if (m) return [2, +m[1], +m[2], m[3].charCodeAt(0)];
        return [3, 0, 0, 0];
    };
    const sortItems = (arr) => {
        const idx = new Map(arr.map((c, i) => [c, i]));
        return arr.slice().sort((a, b) => {
            const d = String(b.date || '').localeCompare(String(a.date || ''));
            if (d) return d;
            const ka = vkey(a.version), kb = vkey(b.version);
            if (ka[0] !== kb[0]) return ka[0] - kb[0];        /* 通道：semver → 两位里程碑 → 快照 */
            for (let i = 1; i < 4; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];   /* 同通道内：新版本在前 */
            return (idx.get(a) || 0) - (idx.get(b) || 0);
        });
    };

    function render() {
        const t = T[lang()];
        const all = data.changelog || [];
        const items = sortItems(all.filter((c) => {
            const tags = tagOf(c);
            if (filter !== 'all' && !tags.includes(filter)) return false;
            if (!q) return true;
            const s = (c.version + ' ' + c.date + ' ' + c.note + ' ' + (c.noteEn || '')).toLowerCase();
            return s.includes(q.toLowerCase());
        }));
        /* 正在筛选/搜索时不折叠：用户是来找东西的，别再让他多点一次 */
        const searching = filter !== 'all' || !!q;
        const units = searching ? items.map((c) => ({ one: c })) : groupUnits(items);

        if (units.length <= shown) autoBatches = Math.max(autoBatches, 2);  /* 一次装得下就不再自动追加 */
        const slice = units.slice(0, shown);
        let html = '';
        slice.forEach((u) => {
            if (u.one) { html += row(u.one, u.one === items[0]); return; }
            if (searching || u.items.length < 2) { u.items.forEach((c) => { html += row(c, c === items[0]); }); return; }
            html += foldHtml(u, t);
        });
        const rest = units.length - slice.length;
        if (!units.length) html = `<li class="cl-empty">${t.empty}</li>`;
        else if (rest > 0) html += `<li class="cl-more"><button type="button" class="cl-more-btn">${t.more(rest)}</button></li>`;
        $('#cl-list').innerHTML = html;
        $('#cl-count').textContent = `${items.length}/${all.length}`;
        watchMore();
    }

    /* 滚到底自动再铺一批；连着自动铺 4 批还没到底就停手，避免一次性把 322 条全拉开 */
    let io = null;
    function watchMore() {
        const btn = $('#cl-list .cl-more-btn');
        if (!btn) { if (io) { io.disconnect(); io = null; } return; }
        if (!('IntersectionObserver' in window)) return;
        if (!io) {
            io = new IntersectionObserver((es) => {
                /* 别一进页就自动灌满几批：只有用户真的往下滚过（scrollY > 200）才自动续，
                   首屏稳定停在第一批 20 个节点，滚到底再铺下一批。 */
                if (!es.some((e) => e.isIntersecting) || window.scrollY < 200) return;
                if (autoBatches >= 2) { io.disconnect(); io = null; return; }
                autoBatches += 1; shown += PAGE; render();
            }, { rootMargin: '300px 0px' });
        }
        io.disconnect();
        io.observe(btn);
    }

    function paintChrome() {
        const t = T[lang()];
        document.documentElement.lang = lang() === 'zh' ? 'zh-CN' : 'en';
        document.title = lang() === 'zh' ? '更新日志 · LOOPZLX' : 'Changelog · LOOPZLX';
        $('#cl-title').textContent = t.title;
        $('#cl-home').textContent = t.home;
        $('#cl-search').setAttribute('placeholder', t.search);
        $('#cl-search').setAttribute('aria-label', t.search);
        const list = data ? data.changelog || [] : [];
        const newest = list[0] ? list[0].version : '', oldest = list.length ? list[list.length - 1].version : '';
        $('#cl-sub').textContent = t.sub(list.length, oldest, newest);
        document.querySelectorAll('.cl-chip').forEach((b) => {
            const k = b.dataset.f;
            b.textContent = k === 'all' ? t.all : t.tags[k];
            b.classList.toggle('is-on', k === filter);
        });
        const btn = $('#cl-lang');
        if (btn) btn.textContent = lang() === 'en' ? '中文' : 'EN';
    }

    function boot() {
        Promise.all([
            fetch('../../version.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('version.json ' + r.status); return r.json(); }),
            /* 归档文件缺失或读失败不影响主列表 */
            fetch('../../version-archive.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { changelog: [] })).catch(() => ({ changelog: [] }))
        ])
            .then(([d, a]) => {
                /* line 一起带进来，chanOf 才能认出「2.0.0 / 2.0.1 属于当前里程碑线」 */
                data = { version: d.version, line: d.line, changelog: [...(d.changelog || []), ...((a && a.changelog) || [])] };
                paintChrome(); render();
            })
            .catch(() => { $('#cl-list').innerHTML = '<li class="cl-empty">version.json 读取失败</li>'; });

        /* 换了筛选条件或关键词就从头铺，免得上一次的「已铺多少」把新结果切掉 */
        const resetFeed = () => { shown = PAGE; autoBatches = 0; };
        document.querySelectorAll('.cl-chip').forEach((b) => {
            b.addEventListener('click', () => { filter = b.dataset.f; resetFeed(); paintChrome(); render(); });
        });
        $('#cl-search').addEventListener('input', (e) => { q = e.target.value.trim(); resetFeed(); render(); });

        /* 折叠组与「继续加载」都走委托：列表每次重绘，逐个绑会漏 */
        $('#cl-list').addEventListener('click', (e) => {
            const head = e.target.closest('.cl-fold-h');
            if (head) {
                const pre = head.dataset.pre;
                if (!pre) return;
                if (openGroups.has(pre)) openGroups.delete(pre); else openGroups.add(pre);
                render();
                const again = $('#cl-list .cl-fold-h[data-pre="' + pre + '"]');
                if (again) again.focus();   /* 重绘会换掉节点，焦点要还回去 */
                return;
            }
            if (e.target.closest('.cl-more-btn')) { shown += PAGE; render(); }
        });
        $('#cl-lang').addEventListener('click', () => {
            try { localStorage.setItem(KEY, lang() === 'en' ? 'zh' : 'en'); } catch { }
            paintChrome(); render();
        });
        const sel = $('#cl-theme');
        if (sel) {
            const cur = document.documentElement.className.match(/theme-[a-z-]+/);
            if (cur) sel.value = cur[0];
            sel.addEventListener('change', () => {
                document.documentElement.className = document.documentElement.className.replace(/theme-[a-z-]+/g, '').trim() + ' ' + sel.value;
                try { localStorage.setItem('theme', sel.value); } catch { }
            });
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
