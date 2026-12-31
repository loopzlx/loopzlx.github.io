/* 生成 index.html：单一真源是 load.html。
   两页原本是「启动动画页 → 跳 load.html」，首访要连走两次导航，光 TTFB 就付两遍。
   现在 index.html = load.html 的完整内容（head / 加载器 / 注入流程）+ 一层盖在上面的启动动画，
   boot-load.js 在动画播放期间就并行取首页片段，动画放完自己淡出，不再跳转。
   load.html 保留给旧链接与本地测试用。

   index-boot.css / index-boot.html 是启动层自己的样式与节点，改这里即可，别直接改 index.html（会被覆盖）。 */
import fs from 'node:fs';

const rd = (p) => fs.readFileSync(p, 'utf8');
const load = rd('load.html');
const bootCss = rd('tools/index-boot.css').trimEnd();
const bootDom = rd('tools/index-boot.html').trimEnd();

const headEnd = load.indexOf('</head>');
if (headEnd < 0) throw new Error('load.html 里找不到 </head>');
const head = load.slice(0, headEnd + '</head>'.length);

const styleM = load.match(/<\/head>\s*<style>\n([\s\S]*?)<\/style>\s*<body>/);
if (!styleM) throw new Error('load.html 里找不到加载器内联样式块');
const loaderCss = styleM[1].trimEnd();

const bodyEnd = load.lastIndexOf('</body>');
if (bodyEnd < 0) throw new Error('load.html 里找不到 </body>');

const out = [
  head,
  '<style>',
  loaderCss,
  '</style>',
  '<style>',
  bootCss,
  '</style>',
  '<body>',
  '<div id="app"></div>',
  '<div id="lzx-boot" class="lzx-skel" role="status" aria-live="polite">',
  '  <div class="lzx-ldr" aria-hidden="true"><div class="lzx-ldr-sq"><i></i></div></div>',
  '  <span class="lzx-skel-sr">Loading</span>',
  '</div>',
  bootDom,
  '<script src="js/app/boot-load.js"></script>',
  '<script src="js/app/boot-index.js"></script>',
  '</body>',
  '</html>',
  '',
].join('\n');

fs.writeFileSync('index.html', out);
console.log('→ index.html 由 load.html + 启动层生成（' + out.length + ' 字节）');
