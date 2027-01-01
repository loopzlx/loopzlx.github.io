#!/usr/bin/env node
/* 打发布包：把「要上线的站点文件」复制到 _site/。
   GitHub Pages 与 Vercel 共用这一份规则，避免两处排除列表各写一遍、慢慢漂移
   （之前 Vercel 的 outputDirectory 直接是仓库根，tools/ content/ docs/ 也跟着上了线）。
   排除：版本库与开发目录、以及 blog/worker（loopzlx-oauth 的源码副本，只作参考，不该出现在静态站）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');

const SKIP_TOP_DIRS = new Set(['.git', 'node_modules', '.github', '_site', 'docs', 'tests', 'tools', 'content', 'archive']);   /* archive = 已下线但保留的源码，不上线 */
const SKIP_TOP_FILES = new Set(['.vercelignore', '.gitignore', 'package.json', 'package-lock.json', 'README.md', 'FIXES.txt', 'AGENTS.md', 'SITE.md']);
const SKIP_REL_DIRS = new Set(['blog/worker']);
/* critical.css 只是内联进 index.html 的源文件，内容已经在那份 HTML 里，不用再上一次线 */
const SKIP_REL_FILES = new Set(['css/critical.css', 'css/critical-blog.css']);

/* 打包后自检：白名单必须齐、黑名单必须无。规则写错时在这里就红，不要等上线才发现源码跟着发布了 */
const MUST_HAVE = ['index.html', 'load.html', 'sw.js', 'css/app.css', 'js/bundles/core.js', 'version.json', 'manifest.json', '404.html', 'robots.txt', 'sitemap.xml'];
const MUST_NOT = ['tools/pack-site.mjs', 'content/blog', 'docs/index.md', 'tests/01-smoke.py', 'blog/worker', 'package.json', 'AGENTS.md', 'SITE.md'];
/* 产物数量落在历史区间内：多了说明漏排目录，少了说明漏复制文件 */
const MIN_FILES = 300;
const MAX_FILES = 900;

let files = 0;
let bytes = 0;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (!rel && SKIP_TOP_DIRS.has(e.name)) continue;
    if (!rel && SKIP_TOP_FILES.has(e.name)) continue;
    if (SKIP_REL_DIRS.has(r) || SKIP_REL_FILES.has(r)) continue;
    const src = path.join(dir, e.name);
    const dst = path.join(OUT, r);
    if (e.isDirectory()) { walk(src, r); continue; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    files += 1;
    bytes += fs.statSync(src).size;
  }
}

walk(ROOT, '');

/* GitHub Pages 用 .nojekyll 关掉 Jekyll 处理，否则下划线开头的文件会被吞 */
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
files += 1;

/* ---- 自检 ---- */
const bad = [];
for (const rel of MUST_HAVE) if (!fs.existsSync(path.join(OUT, rel))) bad.push('缺少 ' + rel);
for (const rel of MUST_NOT) if (fs.existsSync(path.join(OUT, rel))) bad.push('不该发布 ' + rel);
if (files < MIN_FILES) bad.push(`产物只有 ${files} 个文件，少于下限 ${MIN_FILES}（可能漏复制）`);
if (files > MAX_FILES) bad.push(`产物有 ${files} 个文件，超过上限 ${MAX_FILES}（可能漏排除目录）`);

console.log(`→ _site: ${files} 个文件 / ${(bytes / 1024 / 1024).toFixed(2)}MB`);
if (bad.length) {
  console.error('✗ 发布包自检失败：\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log(`✓ 发布包自检通过（必备 ${MUST_HAVE.length} 项齐全，开发目录未混入）`);
