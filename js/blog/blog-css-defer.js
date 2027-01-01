/* 博客页的「首屏不等全量 CSS」补丁（首页那份是 js/app/boot-index.js 干的活）。

   博客页是全静态页，没有启动器；head 里 critical 已经内联兜住首帧，
   css/app.css 改成 preload（浏览器照样立刻下载，只是不挡渲染），
   这个文件在 HTML 解析完时把它转回 stylesheet，视觉效果跟首页同一套。

   为什么不是内联脚本：博客页 head 里有 CSP（script-src 'self'），内联脚本会被拦掉。 */
(function () {
  var links = document.querySelectorAll('link[data-lzx-defer-css]');
  for (var i = 0; i < links.length; i++) {
    if (links[i].rel !== 'stylesheet') links[i].rel = 'stylesheet';
  }
})();
