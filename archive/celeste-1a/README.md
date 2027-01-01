# Celeste 1A 复刻（已下线 · 2027-01-01）

这里放的是本站 2025–2026 期间那套**从零手写**的蔚蓝引擎：320×180 逻辑分辨率、固定 60 fps、覆盖层式的
关卡编辑器，以及被遗忘的城市 1A 的完整房间数据。

**它已经不在站点上了。** 现在的「蔚蓝」位置由 `html/celeste/madeline.html` 接手——那份是把一个现成的
浏览器物理实现整页照搬过来，本站只加外壳、主题与返回入口。

## 为什么下线

- 等于长期养着第二个引擎：每条物理常量手推、每个物件手写、每次改手感都要重跑一堆回归；
- 站点里已经有一份更接近原版的实现（MADELINE，26 类物件、17 种待机招式、可导入原版图集），
  两份“蔚蓝”同时挂着，访客也分不清该玩哪个；
- 它带来的体积与维护成本（13 个脚本 312KB + 专用 CSS + 关卡数据）与它被打开的次数不匹配。

## 下线时动了什么

| 位置 | 处理 |
|---|---|
| GameHub | 删掉 CELESTE 卡（B 站那个外部 toy 保留） |
| 首页 | 删掉 `#celeste-layer` 覆盖层容器 |
| 加载 | `js/loaders/celeste.js` 从 loaders 包移除，`window.CelesteWarp` 不再存在 |
| 命令 / 深链 | `/warp celeste`、`?celeste`、`#celeste` 转交给 MADELINE |
| 成就 | 登顶 / 无伤登顶 / 贪吃 / 造物主 收起；三界通游 → 双界通游 |
| 预缓存 | `celeste.html`、`css/celeste.css`、`img/celeste/*` 移出（84 → 80 个文件） |
| 作品详情页 | `html/projects/project-celeste.html` 重写成 MADELINE 的案例 |

## 想复活怎么办

文件都还在，只是没有任何入口引用它们：

1. 把 `js/` 挪回 `js/celeste/`、`celeste.html` 挪回 `html/celeste/`、`img/` 挪回 `img/celeste/`；
2. 从 `git log` 找回 `js/loaders/celeste.js`（下线前的最后一个版本）；
3. 首页重新加回 `#celeste-layer`/`#celeste-slot`，`tools/build-bundles.mjs` 的 loaders 数组加回那一行；
4. 把 `tools/build.mjs` 里 `SKIP_REL` 的 `celeste` 排除去掉，否则它不会进预缓存（能跑但离线拿不到）。

这类「复活清单」写在这里，是因为半年后连自己都不会记得哪些是入口、哪些是缓存规则。

## 目录

```
celeste.html      覆盖层片段（原本由 loader 注入 #celeste-slot）
celeste.css       这一层专用的样式
js/               13 个脚本：core / settings / player / entities / level / level-1a / render / sfx / ui / i18n / idlemoves / boot / editor
img/              1A 地形烘焙图（terrain-gap / terrain-lab / terrain-tower）
```
