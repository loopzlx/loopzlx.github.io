// 首屏脚本打包：把 load.html 原先串行拉的 13 个 js 拼成 2 个包。
// 源码仍是 js/app/*.js、js/loaders/*.js（逐个改，别改产物）；改完跑 npm run build 自动重拼。
// 用法：node tools/build-bundles.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
const OUT = path.join(ROOT, 'js/bundles');

/* 顺序即执行顺序，别随手调：audio-player 要先于 main，celeste 要先于 blog（后者负责触发 boot.chain） */
const BUNDLES = {
  /* core 只留「第一屏要用」的：导航、音乐条、主程序、仓库计数、精选照片墙。
     统计上报（rum，3.6KB gz）和成就 toast（achievements，4.1KB gz）首帧完全不用，
     挪到 deferred 后 core 小 7.7KB gzip，首屏门禁那一下就早一点。
     achievements 必须排在 deferred 最前：后面的 qch / savecode / effects 都会读 window.LZXAch。 */
  core: [
    'js/app/ui/site-nav.js',
    'js/app/ui/audio-player.js',
    'js/app/main-repos.js',
    'js/app/main.js',
    'js/app/ui/gallery.js',
  ],
  /* 首帧用不到：成就 toast/成就墙、统计上报、登录中心（oauth，只有存档码/评论面板会用）
     + 频谱/主题挑 submenu/离线小标（effects）+ 存档码面板与自检（savecode）+ ⌘K 命令面板（cmdk）。
     oauth 必须排在 savecode 之前：savecode 一执行就会读 window.LZXOAuth。 */
  deferred: [
    'js/app/ui/achievements.js',
    'js/app/rum.js',
    'js/app/oauth.js',
    'js/app/stats.js',
    'js/app/ui/effects.js',
    'js/app/preload.js',
    'js/app/savecode.js',
    'js/app/qch.js',
    'js/app/ui/cmdk.js',
  ],
  loaders: [
    'js/loaders/osu.js',
    'js/loaders/gamehub.js',
    'js/loaders/tools.js',
    'js/loaders/resources.js',
    'js/loaders/blog.js',
    'js/loaders/projects.js',
    'js/loaders/frames.js',
  ],
};

fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [name, files] of Object.entries(BUNDLES)) {
  const parts = files.map((f) => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '');
    return '/* ==== ' + f + ' ==== */\n' + src.replace(/\s+$/, '');
  });
  const head = '/* LOOPZLX bundle:' + name + ' v' + VERSION + ' — 由 tools/build-bundles.mjs 生成，别手改。\n' +
    '   源码：' + files.join('、') + ' */\n';
  const out = head + parts.join('\n;\n') + '\n';
  const file = path.join(OUT, name + '.js');
  const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (old !== out) { fs.writeFileSync(file, out); console.log('  bundle →', 'js/bundles/' + name + '.js', (out.length / 1024).toFixed(1) + 'KB'); }
}
for (const f of fs.readdirSync(OUT)) {
  if (f.endsWith('.js') && !BUNDLES[f.replace(/\.js$/, '')]) fs.unlinkSync(path.join(OUT, f));
}
console.log('✓ bundles', Object.keys(BUNDLES).map((k) => k + '.js').join(' + '), 'v' + VERSION);
