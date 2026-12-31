/* 合并首屏 CSS：fonts → style → tailwind.local → icons 拼成一份 css/app.css。
   原来每页要发 2～4 个阻塞请求（style 61KB + fonts + icons + tailwind），慢网下要排队排到两三秒；
   合并成一份后每页一个请求，且全站共用同一个 URL，逛多页只下一份。

   顺序不能动：
     - fonts 先：只是 @font-face 声明，越早越好
     - style 主体
     - icons 最后：mask 原子类，放最后可以覆盖前面的
     - tailwind.local 不进这个包：只有 8 个根页面用到，它单独跟在 app.css 后面。
       类名不重叠（tailwind 是 .flex/.p-* 工具类，icons 是 .fa-*），但顺序仍是 app.css → tailwind，
       保持和原来"tailwind 在 style 之后、icons 在最后"的层叠结论一致

   缓存串用「内容哈希」而不是版本号：CSS 没改就不动，回访用户一直吃缓存；
   CSS 一改哈希就变，所有页面同时换新，不会出现新 HTML 配旧 CSS。
   原文件仍留在仓库与线上（万一有页面漏改也能跑），但不进 sw 预缓存。 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const PARTS = ['css/fonts.css', 'css/style.css', 'css/icons.css'];
const label = (p) => '/* ===== ' + p + ' ===== */';
const merged = PARTS.map((p) => label(p) + '\n' + rd(p).trimEnd()).join('\n\n') + '\n';

const hash = crypto.createHash('sha256').update(merged).digest('hex').slice(0, 10);
const target = path.join(ROOT, 'css/app.css');
const prev = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
const cssChanged = prev !== merged;
if (cssChanged) fs.writeFileSync(target, merged);

/* 把所有页面里的 app.css?v= 换成当前哈希 */
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', '_site', 'docs', 'tests', 'tools', 'content']);
let touched = 0;
(function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!rel && SKIP_DIRS.has(e.name)) continue;
        if (e.isDirectory() && e.name.startsWith('.')) continue;
        const r = rel ? rel + '/' + e.name : e.name;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { walk(p, r); continue; }
        if (!e.name.endsWith('.html')) continue;
        const before = fs.readFileSync(p, 'utf8');
        const after = before.replace(/(css\/app\.css\?v=)[A-Za-z0-9]+/g, '$1' + hash);
        if (after !== before) { fs.writeFileSync(p, after); touched++; }
    }
})(ROOT, '');

const kb = (n) => (n / 1024).toFixed(1) + 'KB';
console.log('→ css/app.css ' + kb(Buffer.byteLength(merged)) + '（' + PARTS.length + ' 份合并）· v=' + hash +
    (cssChanged ? ' · 内容有变' : ' · 内容未变') + ' · 页面引用更新 ' + touched + ' 个');
