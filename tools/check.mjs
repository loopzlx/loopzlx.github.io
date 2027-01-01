// 构建期一致性校验：任何一项失败都退出 1（接在 npm run build 末尾 + CI 里）。
//   · 文章里引用的图片文件存在
//   · 文章内部链接 #/post/<slug> 指向已发布文章
//   · 所有页面的 canonical / og:url / og:image / twitter:image 与 version.json 的 siteUrl 同源
//   · blog/data/config.json 的 site / origin 同源
//   · 每篇已发布文章都有 blog/p/<slug>.html
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SITE = String(JSON.parse(rd('version.json')).siteUrl || '').replace(/\/?$/, '/');
const ORIGIN = new URL(SITE).origin;
const errs = [];
const posts = JSON.parse(rd('blog/data/posts.json')).posts.filter((p) => !p.draft);
const slugs = new Set(posts.map((p) => p.slug));

for (const p of posts) {
  const body = rd('blog/posts/' + p.slug + '.md');
  for (const m of body.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)) {
    const u = m[1]; if (/^(https?:|data:|\/\/)/.test(u)) continue;
    if (!fs.existsSync(path.join(ROOT, 'blog', u.split(/[?#]/)[0]))) errs.push(`${p.slug}: 图片不存在 ${u}`);
  }
  for (const m of body.matchAll(/\]\(#\/post\/([a-z0-9-]+)\)/g)) if (!slugs.has(m[1])) errs.push(`${p.slug}: 内部链接指向不存在的文章 ${m[1]}`);
  if (p.cover && !/^https?:/.test(p.cover) && !fs.existsSync(path.join(ROOT, 'blog', p.cover))) errs.push(`${p.slug}: 封面不存在 ${p.cover}`);
  if (!fs.existsSync(path.join(ROOT, 'blog/p', p.slug + '.html'))) errs.push(`${p.slug}: 缺少分享页 blog/p/${p.slug}.html（先运行 node tools/build-blog.mjs）`);
}
for (const f of ['index.html', 'load.html', 'html/wiki/wiki.html']) {
  const s = rd(f);
  for (const m of s.matchAll(/<(?:link rel="(?:canonical|alternate)"[^>]*href|meta (?:property="og:(?:url|image)"|name="twitter:image") content)="(https?:[^"]+)"/g)) {
    if (new URL(m[1]).origin !== ORIGIN) errs.push(`${f}: 域名 ${m[1]} 与 siteUrl(${ORIGIN}) 不一致`);
  }
}
const cfg = JSON.parse(rd('blog/data/config.json'));
for (const [k, v] of [['site', cfg.site], ['comments.oauth.origin', cfg.comments?.oauth?.origin], ['views.origin', cfg.views?.origin]]) {
  if (v && new URL(v).origin !== ORIGIN) errs.push(`blog/data/config.json: ${k}=${v} 与 siteUrl 不一致（运行 node tools/build.mjs）`);
}

/* ---- 缓存串一致性：入口页里的 ?v= 必须就是 version.json 的版本，且不许留 0.0.0 占位 ----
   坑在哪：index.html 由 tools/build-index.mjs 生成，占位写的是 ?v=0.0.0，靠随后跑 build.mjs 统一替换。
   谁单独跑一次 build-index.mjs（或中途改坏顺序），线上就把启动脚本钉死在 ?v=0.0.0 ——
   那串永远不变、浏览器永远吃旧缓存，boot-load.js 的修复根本送不到用户手里（27w53r 就是栽在这）。
   版本不一致同理：页面引用旧串 = 用户拿到旧的 JS/CSS。 */
const VER = JSON.parse(rd('version.json')).version;
for (const f of ['index.html', 'load.html']) {
  const s = rd(f);
  const vs = [...s.matchAll(/\?v=([\w.-]+)/g)].map((m) => m[1]);
  if (!vs.length) errs.push(`${f}: 没有任何 ?v= 缓存串（入口页应该带版本号）`);
  const bad = [...new Set(vs.filter((v) => v !== VER))];
  if (bad.length) errs.push(`${f}: 缓存串与 version.json(${VER}) 不一致 → ${bad.join(', ')}（先跑完整的 npm run build）`);
}
/* GameHub 里 madeline 的地址串同理：它是 555KB 单页，串不换用户就一直在用旧页面 */
{
  const gh = rd('js/gamehub/gamehub-core.js');
  const m = /madeline\.html\?v=([\w.-]+)/.exec(gh);
  if (!m) errs.push('js/gamehub/gamehub-core.js: madeline 的地址没带 ?v= 版本串');
  else if (m[1] !== VER) errs.push(`js/gamehub/gamehub-core.js: madeline ?v=${m[1]} 与 version.json(${VER}) 不一致（先跑 npm run build）`);
}

/* ---- MADELINE 引擎脚本：页面只剩骨架，引擎是独立文件，缓存串必须是它的内容哈希 ----
   坑在哪：引擎拆出来后，如果 ?v= 忘了跟着改，用户拿到的还是旧引擎；反过来串每次发版都变，
   就白拆了（470KB 又要跟着重下）。所以这里直接比内容哈希，两边一致才算过。 */
{
  const PAGE = 'html/celeste/madeline.html';
  const ENGINE = 'html/celeste/madeline.js';
  if (!fs.existsSync(path.join(ROOT, ENGINE))) errs.push(`${ENGINE} 不存在：madeline.html 会拉不到引擎`);
  else {
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, ENGINE))).digest('hex').slice(0, 10);
    const s = rd(PAGE);
    const m = /madeline\.js\?v=([\w.-]+)/.exec(s);
    if (!m) errs.push(`${PAGE}: 没有引用 madeline.js?v=…（引擎被内联回去了？）`);
    else if (m[1] !== h) errs.push(`${PAGE}: madeline.js?v=${m[1]} 与引擎内容哈希(${h}) 不一致（先跑 npm run build）`);
    /* 引擎不该再内联回页面：页面体积一涨就说明有人把 470KB 塞回去了 */
    if (s.length > 120 * 1024) errs.push(`${PAGE}: 页面又涨到 ${(s.length / 1024).toFixed(0)}KB（引擎应留在 madeline.js 里）`);
  }
}

/* ---- 性能预算：包体积 gzip / Service Worker 预缓存总量（超了直接失败，防止悄悄变胖） ---- */
const BUDGETS = [
  /* core 是首屏门禁，卡得比原来紧（96→80）：cmdk / oauth 已经挪到 deferred，别再把首帧用不到的东西塞回来。
     deferred 只在首帧之后空闲时加载，放宽到 78 换 core 瘦 11KB —— 首屏少这 11KB 才是真收益。 */
  ['js/bundles/core.js', 80 * 1024],
  ['js/bundles/deferred.js', 78 * 1024],
  ['js/bundles/loaders.js', 20 * 1024],
];
for (const [f, limit] of BUDGETS) {
  if (!fs.existsSync(path.join(ROOT, f))) { errs.push(`${f}: 包不存在（先运行 node tools/build-bundles.mjs）`); continue; }
  const gz = zlib.gzipSync(fs.readFileSync(path.join(ROOT, f))).length;
  if (gz > limit) errs.push(`${f}: gzip ${(gz / 1024).toFixed(1)}KB 超过预算 ${(limit / 1024).toFixed(0)}KB`);
}
try {
  const swSrc = rd('sw.js');
  const swFiles = [...swSrc.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]).filter((f) => fs.existsSync(path.join(ROOT, f)));
  const total = swFiles.reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);
  const SW_LIMIT = 6 * 1024 * 1024;
  if (total > SW_LIMIT) errs.push(`sw.js 预缓存总量 ${(total / 1024 / 1024).toFixed(2)}MB 超过预算 ${(SW_LIMIT / 1024 / 1024).toFixed(0)}MB（${swFiles.length} 个文件）`);
  else console.log(`✓ 性能预算通过：core ${(zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'js/bundles/core.js'))).length / 1024).toFixed(1)}KB gzip · deferred ${(zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'js/bundles/deferred.js'))).length / 1024).toFixed(1)}KB · loaders ${(zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'js/bundles/loaders.js'))).length / 1024).toFixed(1)}KB · 预缓存 ${(total / 1024 / 1024).toFixed(2)}MB`);
} catch (e) { errs.push('性能预算检查失败：' + e.message); }

if (errs.length) { console.error('✗ 一致性校验失败：\n  ' + errs.join('\n  ')); process.exit(1); }
console.log(`✓ 一致性校验通过（${posts.length} 篇文章，域名 ${ORIGIN}）`);
