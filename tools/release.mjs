#!/usr/bin/env node
/* 一键发版：升版本号 → 写 changelog → 跑完整构建与体检 → 提交（可选推送）
 *
 * 用法：
 *   node tools/release.mjs --patch --note "中文说明" --noteEn "English note"
 *   node tools/release.mjs --minor --note "…" --noteEn "…"            # 有功能级改动
 *   node tools/release.mjs --patch --note "…" --noteEn "…" --push     # 直接推 GitHub
 *   node tools/release.mjs --patch --internal --note "…"             # 纯维护条目：只进 changelog，不上首页
 *   不带 --note 时用 git 最近一条提交标题兜底（仍建议手写）
 *
 * 推送需要一个 PAT：export GITHUB_TOKEN=ghp_xxx 之后加 --push
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d = '') => {
    const i = args.indexOf(f);
    return i >= 0 && args[i + 1] ? args[i + 1] : d;
};

const VJ = path.join(ROOT, 'version.json');
const cfg = JSON.parse(fs.readFileSync(VJ, 'utf8'));

/* ---------- 1. 算新版本号（两条通道，version.json 的 channel 决定走哪条） ----------
   semver（2027-01-01 起的默认）：2.0.0 → 2.0.1 → 2.1.0 → 3.0.0，默认 patch，--release 抬 minor；
   snapshot（老通道，仍可用）：日常发版 = 快照号 26w52a（年两位 + ISO 周 + 当日序号 a/b/c…），
   --release 把 line 抬一位（8.2 → 8.3），那一版就叫 8.3。
   version.json 的 version 始终是唯一缓存串（?v= / SW 缓存名都取它），line 只表示当前里程碑线。
   --patch / --minor 老用法保留：--minor 等同 --release，--patch 等同默认快照。 */
const lineMatch = /^(\d+)\.(\d+)/.exec(String(cfg.line || cfg.version));
const lineMaj = lineMatch ? +lineMatch[1] : 8;
const lineMin = lineMatch ? +lineMatch[2] : 2;

function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil((((t - y0) / 86400000) + 1) / 7);
}
function archivedEntries() {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'version-archive.json'), 'utf8')).changelog || []; } catch { return []; }
}
/* 26w52a → 26w52b → …；跨周自动换前缀，跨年也不会撞（27w01a） */
function snapshotId() {
    const d = new Date();
    let yr = d.getFullYear(), wk = isoWeek(d);
    const all = [...(cfg.changelog || []), ...archivedEntries()];
    const topFor = (pre) => {
        let top = '';
        for (const e of all) {
            const m = /^(\d{2}w\d{2})([a-z])$/.exec(String(e.version || ''));
            if (m && m[1] === pre && (!top || m[2] > top)) top = m[2];
        }
        return top;
    };
    let pre = String(yr).slice(-2) + 'w' + String(wk).padStart(2, '0');
    let top = topFor(pre);
    /* 当天快照字母用尽（…z）时进位到下一周，而不是生成非法的「{」；
       进位后要重新扫描下一周已有的条目，否则会一直返回同一个号 */
    if (top === 'z') {
        wk += 1;
        if (wk > 53) { wk = 1; yr += 1; }
        pre = String(yr).slice(-2) + 'w' + String(wk).padStart(2, '0');
        top = topFor(pre);
    }
    return pre + String.fromCharCode(top ? top.charCodeAt(0) + 1 : 97);
}

const milestone = has('--release') || has('--minor') || has('--major');
const channel = String(cfg.channel || 'snapshot');
let line, next;

if (channel === 'semver') {
    /* semver 通道（2027-01-01 起从 2.0.0 重新起算）：
       默认派发 patch（2.0.0 → 2.0.1）；--release / --minor 抬 minor（→ 2.1.0）；--major 抬 major（→ 3.0.0）。
       想临时打一个老式周序号快照（27w01a 这种），加 --snapshot：它不改 line，只在当前线上插一条快照号，
       下一条 semver 版本会从 version 里的三段号继续算，两条通道互不覆盖。 */
    if (has('--snapshot')) {
        /* 只在当前线上插一条快照号，不动 line —— 下一条 semver 版本继续从三段号往后算 */
        next = snapshotId();
        line = `${lineMaj}.${lineMin}`;
    } else {
        const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(cfg.version));
        const sv = m ? { maj: +m[1], min: +m[2], pat: +m[3] } : { maj: lineMaj, min: lineMin, pat: 0 };
        if (has('--major')) { next = `${sv.maj + 1}.0.0`; line = `${sv.maj + 1}.0`; }
        else if (milestone) { next = `${sv.maj}.${sv.min + 1}.0`; line = `${sv.maj}.${sv.min + 1}`; }
        else { next = `${sv.maj}.${sv.min}.${sv.pat + 1}`; line = `${sv.maj}.${sv.min}`; }
    }
} else {
    line = has('--major') ? `${lineMaj + 1}.0` : (milestone ? `${lineMaj}.${lineMin + 1}` : `${lineMaj}.${lineMin}`);
    next = milestone ? line : snapshotId();

    /* 线号冷却（只对快照通道有意义）：里程碑只该给结构性改动 */
    if (milestone) {
        const today0 = new Date().toISOString().slice(0, 10);
        const prevMile = (cfg.changelog || []).find((e) => /^\d+\.\d+$/.test(String(e.version)));
        if (prevMile && prevMile.date) {
            const days = Math.round((Date.parse(today0) - Date.parse(prevMile.date)) / 86400000);
            if (days >= 0 && days < 60) {
                console.warn(`[提示] 距上个里程碑 ${prevMile.version}（${prevMile.date}）仅 ${days} 天。按约定线号只留给结构性改动/值得写博客的版本，日常发版请用快照。`);
            }
        }
    }
}
cfg.line = line;

/* --dry：只算将要用的版本号，不写文件、不构建。想确认「这一下会发成 2.0.1 还是 2.1.0」时用它 */
if (has('--dry')) {
    console.log(`[dry] 通道 ${channel} → 下一个版本 ${next}（line ${line}），当前 ${cfg.version}`);
    process.exit(0);
}

function sh(cmd, argv, opts = {}) {
    return execFileSync(cmd, argv, { cwd: ROOT, encoding: 'utf8', stdio: opts.quiet ? 'pipe' : 'inherit', ...opts });
}

/* ---------- 2. changelog ---------- */
let note = val('--note');
let noteEn = val('--noteEn');
if (!note) {
    try { note = sh('git', ['log', '-1', '--pretty=%s'], { quiet: true }).trim(); } catch { note = 'Misc fixes.'; }
}
if (!noteEn) noteEn = note;

const today = new Date().toISOString().slice(0, 10);
cfg.version = next;
const entry = { version: next, line, date: today, note, noteEn };
if (has('--internal')) entry.internal = true;
/* 最近 25 条留在 version.json（首屏 / 首页 / 更新日志都读它），更早的滚进 version-archive.json，
   避免 version.json 无限膨胀；更新日志页会同时读两份文件。 */
const KEEP_CHANGELOG = 25;
const allEntries = [entry, ...(cfg.changelog || [])];
cfg.changelog = allEntries.slice(0, KEEP_CHANGELOG);
const moved = allEntries.slice(KEEP_CHANGELOG);
fs.writeFileSync(VJ, JSON.stringify(cfg, null, 2) + '\n');
console.log(`version.json → ${next}（里程碑线 ${line}）`);
if (moved.length) {
    const AJ = path.join(ROOT, 'version-archive.json');
    let archive = { changelog: [] };
    try { archive = JSON.parse(fs.readFileSync(AJ, 'utf8')); } catch { /* 首次归档 */ }
    archive.changelog = [...moved, ...(archive.changelog || [])];
    fs.writeFileSync(AJ, JSON.stringify(archive, null, 2) + '\n');
    console.log(`version-archive.json → 归档 ${moved.length} 条（version.json 保留最新 ${KEEP_CHANGELOG} 条）`);
}

/* ---------- 3. 构建 + 体检（任一环节失败就停，不提交） ---------- */
try {
    sh('npm', ['run', 'build']);
} catch (e) {
    console.error('\n构建或体检失败，版本号已写在 version.json，修好后重跑同一命令即可（不会重复升版）');
    process.exit(1);
}

/* ---------- 4. 提交 ---------- */
const short = note.length > 60 ? note.slice(0, 60) + '…' : note;
sh('git', ['add', '-A']);
try {
    sh('git', ['commit', '-m', `release: v${next} — ${short}`]);
    console.log(`已提交：release: v${next} — ${short}`);
} catch {
    console.log('没有需要提交的改动（可能已经提交过）');
}

/* ---------- 5. 可选推送 ---------- */
if (has('--push')) {
    const token = process.env.GITHUB_TOKEN;
    if (!token) { console.error('缺少 GITHUB_TOKEN，跳过推送'); process.exit(1); }
    sh('git', ['push', `https://loopzlx:${token}@github.com/loopzlx/loopzlx.github.io.git`, 'main']);
    console.log('已推送到 GitHub，约 30–90 秒后线上生效');
} else {
    console.log(`\n下一步：git push（或加 --push 让脚本推，需要 GITHUB_TOKEN 环境变量）`);
}
