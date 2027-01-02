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
let head = load.slice(0, headEnd + '</head>'.length);

/* 首屏关键 CSS（css/critical.css，由 tools/build-critical.py 生成）：直接内联，
   把 app.css / tailwind.local.css 从阻塞改成 preload + 稍后由 JS 转成 stylesheet。
   这样首帧不用等那趟 71KB 的往返；全量到了以后覆盖同一批规则，视觉上应当看不出差别。
   critical.css 不存在就退回原来的阻塞写法。 */
let critical = '';
try { critical = rd('css/critical.css'); } catch (e) { critical = ''; }
if (critical && critical.trim()) {
  const cssLink = (f) => new RegExp('\\n<link rel="stylesheet" href="css/' + f + '[^"]*">');
  const appHref = head.match(/href="(css\/app\.css[^"]*)"/);
  const twHref = head.match(/href="(css\/tailwind\.local\.css[^"]*)"/);
  if (!appHref) throw new Error('load.html 里找不到 css/app.css 的 link');
  head = head.replace(cssLink('app\\.css'), '');
  head = head.replace(cssLink('tailwind\\.local\\.css'), '');
  // preload 保留（浏览器照样下载），加标记让 boot-index.js 在首帧之后把它转成 stylesheet
  head = head.replace(new RegExp('<link rel="preload" as="style" href="css/app\\.css[^"]*">', 'g'),
    (m) => m.replace('<link ', '<link data-lzx-defer-css '));
  if (twHref) {
    head = head.replace(new RegExp('<link rel="preload" as="style" href="css/tailwind\\.local\\.css[^"]*">', 'g'),
      (m) => m.replace('<link ', '<link data-lzx-defer-css '));
  }
  /* 内联块放 head 末尾：head 里所有 preload 先被解析到（浏览器一看到就开下载），
     样式表顺序也不受影响——app.css 之后由 JS 激活时插在自己的 preload 位置，仍排在 critical 之前，
     而 critical 是它的子集、声明相同，覆盖方向不影响结果。 */
  head = head.replace('</head>', '<style id="lzx-critical">\n' + critical.trim() + '\n</style>\n</head>');
}

const styleM = load.match(/<\/head>\s*<style>\n([\s\S]*?)<\/style>\s*<body([^>]*)>/);
if (!styleM) throw new Error('load.html 里找不到加载器内联样式块');
const loaderCss = styleM[1].trimEnd();
const bodyAttrs = styleM[2] || '';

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
  '<body' + bodyAttrs + '>',
  '<div id="app"></div>',
  '<div id="lzx-boot" class="lzx-skel" role="status" aria-live="polite">',
  '  <div class="lzx-ldr" aria-hidden="true"><div class="lzx-ldr-sq"><i></i></div></div>',
  '  <span class="lzx-skel-sr">Loading</span>',
  '</div>',
  bootDom,
  /* 带 ?v= 占位（build.mjs 随后统一替换成真实版本）：不带的话和 head 里的 preload 是两个 URL，
     浏览器会白下载一份（实测慢网多花 600ms 以上）。 */
  '<script src="js/app/boot-load.js?v=0.0.0"></script>',
  '<script src="js/app/boot-index.js?v=0.0.0"></script>',
  '</body>',
  '</html>',
  '',
].join('\n');

fs.writeFileSync('index.html', out);
console.log('→ index.html 由 load.html + 启动层生成（' + out.length + ' 字节）');
