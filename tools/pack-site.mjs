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

const SKIP_TOP_DIRS = new Set(['.git', 'node_modules', '.github', '_site', 'docs', 'tests', 'tools', 'content']);
const SKIP_TOP_FILES = new Set(['.vercelignore', '.gitignore', 'package.json', 'package-lock.json', 'README.md', 'FIXES.txt']);
const SKIP_REL_DIRS = new Set(['blog/worker']);

let files = 0;
let bytes = 0;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function walk(dir, rel) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (!rel && SKIP_TOP_DIRS.has(e.name)) continue;
    if (!rel && SKIP_TOP_FILES.has(e.name)) continue;
    if (SKIP_REL_DIRS.has(r)) continue;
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

console.log(`→ _site: ${files} 个文件 / ${(bytes / 1024 / 1024).toFixed(2)}MB`);
