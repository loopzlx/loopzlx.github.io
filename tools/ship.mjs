#!/usr/bin/env node
/* 一条命令发版：构建 → 关键 CSS → 升版本号并再构建 → 发布包自检 → 推送
 *
 * 用法：
 *   npm run ship -- --note "中文说明" --noteEn "English note"     # 日常快照
 *   npm run ship -- --release --note "…" --noteEn "…"             # 里程碑（line 抬一位，8.2 → 8.3）
 *   npm run ship -- --note "…" --no-push                         # 只到本地提交，不推
 *
 * 为什么要有它：发版顺序是有依赖的 ——
 *   · index.html 是 build-index.mjs 生成的、带 ?v=0.0.0 占位，必须由随后的 build.mjs 统一替换，
 *     单跑 build-index.mjs 会把线上钉死在 0.0.0（27w53r 的「加载中还能滑」就是这个原因）；
 *   · release.mjs 自己会 bump 版本号并重跑 build，所以发布包自检必须放在它后面，才看得到最终产物；
 *   · 顺序错了不会报错，只会悄悄发一个坏的线上版本，所以把顺序固化在脚本里，别靠记。
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const noPush = argv.includes('--no-push');
const pass = argv.filter((a) => a !== '--no-push');

const steps = [
    ['完整构建（含 check/链接/双语体检）', 'npm', ['run', 'build']],
    ['关键 CSS（首屏内联轨）', 'npm', ['run', 'build:critical']],
    ['升版本号 + 再构建 + 提交', 'node', ['tools/release.mjs', ...pass]],
    ['发布包自检', 'node', ['tools/pack-site.mjs']],
];
if (!noPush) steps.push(['推送 GitHub', 'git', ['push', 'origin', 'main']]);

for (const [label, cmd, args] of steps) {
    console.log(`\n── ${label}`);
    const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) {
        console.error(`\n✗ 停在「${label}」这一步（退出码 ${r.status}）。修好后重跑同一条命令即可；release.mjs 已升过的版本号不会重复升。`);
        process.exit(r.status || 1);
    }
}
console.log('\n✓ 发版完成。CI 与 uptime 看：gh run list -R loopzlx/loopzlx.github.io --limit 2');
