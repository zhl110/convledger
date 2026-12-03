// 后台刷新 worker（PRD-refresh.md）。重算都在这条线程上跑，主线程只服务缓存。
// 收 job：view＝(可选 build+writeStore)+readView；status＝statusSnapshot+libraryOf。
// 算完整份 post 回主线程，由主线程原子换缓存——主线程从不 readView 一个半写的 store。
import { parentPort } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import { syncArchive } from './store.mjs';
import { indexWindowed } from './window.mjs';
import { readView } from './view.mjs';
import { statusSnapshot, statusScope } from './status.mjs';
import { libraryOf } from './library.mjs';
import { listSessions } from './project.mjs';
import { coreSig, humanSig, appRevision, writeAppSnapshot } from './refresh.mjs';
import { usageReport } from './usage.mjs';
import { projectsOf } from './projects.mjs';
import { projectView } from './progress.mjs';
import { projectLive } from './project-live.mjs';
import { readState } from './state-io.mjs';
import { projectExperience, projectProfile } from './insights.mjs';
import { memoryDue } from './profile-auto.mjs';
import { buildProjectContext, writeProjectContextCache, readProjectContextCache, projectContextSignature } from './project-context.mjs';
import { buildProjectPortrait } from './project-portrait.mjs';

let lastAppRevision = '';
let lastAppScope = '';

async function viewJob({ root, dir, rebuild }) {
  if (rebuild) {
    const ledger = JSON.parse(fs.readFileSync(path.join(dir, 'ledger.json'), 'utf8'));
    if (ledger.runner === 'opencode') {
      // 懒 import：非 opencode 会话不必把 node:sqlite 拉进 worker
      try { const { syncOpencodeSession } = await import('./opencode.mjs'); syncOpencodeSession(ledger.sessionId); } catch { /* 投影失败不挡重建 */ }
    }
    const sourceFile = ledger.sourceFile;
    if (sourceFile && fs.existsSync(sourceFile)) {
      syncArchive(dir, sourceFile);
      indexWindowed(sourceFile, { storeRoot: root });
    }
  }
  const payload = readView(dir);
  return { payload, core: coreSig(dir), human: humanSig(dir) };
}

// 自动建账 sweep（PRD-load §2.2）：廉价 stat 枚举源 → 滤未建账 → active 模式只留 live →
// 每轮封顶 cap、串行 build。整段在 worker 上跑，主线程永远空闲。off 一个不建，all 建全部。
function sweepJob({ root, mode, liveMin, cap }) {
  if (mode === 'off') return { built: [] };
  const have = new Set(fs.existsSync(root)
    ? fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'ledger.json')))
    : []);
  const now = Date.now();
  let fresh = listSessions().filter((s) => s.bytes > 20000 && !have.has(s.sessionId));
  if (mode === 'active') fresh = fresh.filter((s) => (now - (Date.parse(s.mtime) || 0)) <= liveMin * 60000);
  const built = [];
  // listSessions 已按 mtime 倒序：最新的先建。封顶 cap（默认 1）＋主线程 15s 节流＝有界。
  for (const s of fresh.slice(0, Math.max(1, cap || 1))) {
    try { indexWindowed(s.file, { storeRoot: root }); built.push(s.sessionId); } catch { /* 一段建不起来不拖垮别的 */ }
  }
  return { built };
}

// 打开未建账会话（PRD-load §2.4 / RULES §13）：长历史只建尾部一片，建完落盘＋归档，
// 下一轮 poll 出真视图；更早的记录由 Stop 每轮补一片，首次打开绝不整段全建。
function buildJob({ root, dir, sourceFile }) {
  if (!sourceFile || !fs.existsSync(sourceFile)) {
    const error = new Error(`来源会话不可读：${sourceFile || '没有来源文件'}`);
    error.code = 'source-unreadable';
    throw error;
  }
  indexWindowed(sourceFile, { storeRoot: root });
  try { syncArchive(dir, sourceFile); } catch { /* 归档失败不挡建账 */ }
  return { dir, built: true };
}

// 项目清单：名字来自 projectsOf（全库），行数据只读 progress-state.json。
// 原来这段在 map 主线程同步跑，单次 11.7 秒，5 秒轮询直接把 hub 卡死。
function projectsJob({ root }) {
  const dir = path.resolve(root, '..', 'projects');
  let all = [], identityError = null;
  try { all = projectsOf(root, { withSteps: false }).projects; } catch (e) { identityError = e; /* 保留项目行读取，但整份结果判失败 */ }
  const names = new Map(all.map((p) => [p.key, p.name]));
  const roots = new Map(all.map((p) => [p.key, p.root]));
  // 空状态页要列项目成员，也一并随缓存回来，省得主线程再扫一次全库。
  const membersByKey = Object.fromEntries(all.map((p) => [p.key, p.members ?? []]));
  const rootKeys = all.filter((p) => p.root).map((p) => p.key);
  const rows = [];
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch { /* 还没有 projects 目录 */ }
  for (const key of entries) {
    if (!/^p-[0-9a-f]{12}$/.test(key) || !fs.existsSync(path.join(dir, key, 'progress-state.json'))) continue;
    try {
      const state = readState(root, key).state;
      const v = projectView(state);
      rows.push({ key, name: names.get(key) ?? key, root: roots.get(key) ?? '', revision: state.revision, tasks: v.tasks.length, counts: v.counts.project });
    } catch (e) {
      rows.push({ key, name: names.get(key) ?? key, root: roots.get(key) ?? '', revision: null, tasks: null, counts: null, error: String(e?.message ?? e).split('\n')[0] });
    }
  }
  rows.sort((a, b) => b.revision - a.revision || a.name.localeCompare(b.name));
  const failures = rows.filter((row) => row.error);
  if (identityError || failures.length) {
    const error = new Error([
      identityError?.message,
      ...failures.map((row) => `${row.name}: ${row.error}`),
    ].filter(Boolean).join('；'));
    error.code = 'partial-failed';
    throw error;
  }
  return { projects: rows, membersByKey, rootKeys };
}

function resolveProject(root, key, project) {
  if (project?.root) return project;
  return projectsOf(root, { withSteps: false }).projects.find((p) => p.key === key) ?? null;
}

// 项目页的四条全库重活合成一趟：live / 经验 / 画像 / 记忆欠项。
function projectJob({ root, key, project }) {
  let state = null;
  try { state = readState(root, key).state; } catch { /* 没有状态文件时按空状态渲染 */ }
  let resolved = resolveProject(root, key, project);
  let live = null;
  let experience = { groups: [], total: 0, sessions: 0 };
  let profile = { project: {}, user: {} };
  let memory = null;
  let context = null;
  const failures = {};
  try { live = projectLive(root, key, state, { project: resolved }); } catch (e) { failures.live = String(e?.message ?? e).split('\n')[0]; }
  try {
    if (!resolved) throw new Error('项目身份不可用：没有对应会话或项目根目录');
    context = buildProjectContext({ root, project: resolved, mode: 'full' });
  } catch (e) {
    context = {
      schema: 'convledger-project-context/1', mode: 'full', project: { key },
      generatedAt: new Date().toISOString(), revision: state?.revision ?? null, full: null,
      error: { code: e?.code || 'context-error', message: String(e?.message ?? e).split('\n')[0] },
    };
  }
  // 结构化项目画像：确定性派生，失败只留缺口，不连坐 context / live / insights
  let portrait = null;
  try {
    if (!resolved) throw new Error('项目身份不可用：没有对应会话或项目根目录');
    portrait = buildProjectPortrait({ root, project: resolved, context });
  } catch (e) {
    portrait = { schema: 'convledger-project-portrait/2', revision: state?.revision ?? null, sections: [], sources: [],
      coverage: { total: 0, ready: 0, partial: 0, missing: 0, 'not-applicable': 0 }, error: { code: 'portrait-error', message: String(e?.message ?? e).split('\n')[0] } };
  }
  try { experience = projectExperience(root, key); } catch (e) { failures.experience = String(e?.message ?? e).split('\n')[0]; }
  try { profile = projectProfile(root, key); } catch (e) { failures.profile = String(e?.message ?? e).split('\n')[0]; }
  try { memory = memoryDue(root, key); } catch (e) { failures.memory = String(e?.message ?? e).split('\n')[0]; }
  let contextCache = null;
  if (!context.error && !Object.keys(failures).length) {
    try {
      writeProjectContextCache(root, key, context);
      const saved = readProjectContextCache(root, key);
      contextCache = { cachedAt: saved.cachedAt, stale: saved.stale, valid: saved.valid };
    } catch (e) { failures.contextCache = String(e?.message ?? e).split('\n')[0]; }
  }
  if (context.error || Object.keys(failures).length) {
    const error = new Error([
      context.error?.message,
      ...Object.entries(failures).map(([part, message]) => `${part}: ${message}`),
    ].filter(Boolean).join('；'));
    error.code = 'partial-failed';
    throw error;
  }
  return { live, insights: { experience, profile, memory, failures }, context, contextCache, portrait };
}

parentPort.on('message', async (job) => {
  const { id, kind } = job;
  try {
    if (kind === 'view') {
      const r = await viewJob(job);
      parentPort.postMessage({ id, ok: true, ...r });
    } else if (kind === 'status') {
      // running 由主线程算好传进来（tasklist 的 spawnSync 在 worker 里会死锁）；收到就跳过探测。
      const now = Date.now();
      const sessions = libraryOf(job.root, { current: null, now });
      const status = statusSnapshot(job.root, { running: job.running, now, library: sessions, home: job.home, env: job.env || process.env, force: !!job.force });
      const revision = appRevision(status, sessions);
      const scope = statusScope(job.root, { home: job.home, env: job.env || process.env });
      if (revision !== lastAppRevision || scope !== lastAppScope) {
        writeAppSnapshot(job.root, { status, sessions, revision, home: job.home, env: job.env || process.env });
        lastAppRevision = revision;
        lastAppScope = scope;
      }
      parentPort.postMessage({ id, ok: true, status, sessions, revision });
    } else if (kind === 'usage') {
      parentPort.postMessage({ id, ok: true, payload: usageReport(job.root, { force: !!job.force }) });
    } else if (kind === 'projects') {
      parentPort.postMessage({ id, ok: true, ...projectsJob(job) });
    } else if (kind === 'project') {
      parentPort.postMessage({ id, ok: true, ...projectJob(job) });
    } else if (kind === 'project-signature') {
      const resolved = resolveProject(job.root, job.key, job.project);
      if (!resolved) throw new Error('项目身份不可用：没有对应会话或项目根目录');
      const signature = projectContextSignature({ root: job.root, project: resolved });
      parentPort.postMessage({ id, ok: true, signature });
    } else if (kind === 'sweep') {
      parentPort.postMessage({ id, ok: true, ...sweepJob(job) });
    } else if (kind === 'build') {
      parentPort.postMessage({ id, ok: true, ...buildJob(job) });
    } else {
      parentPort.postMessage({ id, ok: false, error: `未知刷新任务：${kind}` });
    }
  } catch (e) {
    parentPort.postMessage({ id, ok: false, error: { code: e?.code || 'generate-failed', message: String(e?.message ?? e).split('\n')[0] } });
  }
});