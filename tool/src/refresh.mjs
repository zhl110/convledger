// 后台刷新，前台不卡（PRD-refresh.md）。
//
// 病根是实测出来的：本会话 272MB 源，build() 一次 11.6 秒，而它是同步的——旧 data.json
// 处理器 await 它的那 11.6 秒里整个 hub 停摆（App 壳、别的会话、连 /health 都答不了）。
// store 里已经有完整派生结构，把已有的画出来只要 readView（149ms），根本不必等 build。
//
// 所以分成两条线程：主线程只服务缓存、只做便宜的事（stat 签名、读 notes/requests 小表、
// 算 lagSec）；build/readView/statusSnapshot 这些重算挪进一个懒起的 worker，算完整份 post
// 回来，主线程原子换缓存。请求一律即时返回，后台还没算完就返回上一次真实构建并标 refreshing。
//
// 【2026-11-13 卡死修复】主线程里曾留着「worker 起不来就内联算一遍」的兜底，以及
// /projects.json、项目页直接同步调 projectsOf / projectLive / insights 的路径。2836 本账本时
// 这些单次 9.7–13.5 秒，5 秒轮询让事件循环永远清不空，连 /health 都排不上队（页面
// Failed to fetch）。现在主线程**没有任何全库重活**：status/sessions/usage/projects/project
// 一律走 worker + 单飞缓存，缓存冷开返回结构完整的空壳并标 refreshing，绝不 await 重算、
// 绝不内联兜底。worker 挂了就留旧快照并标失败，文件变化或手动重试再恢复。
//
// worker 懒起 + unref：--rebuild 0 且模型层没变的自测路径从不 spawn 它；hub stop() 时 terminate。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { readView } from './view.mjs';
import { readNotes, readRequests } from './notes.mjs';
// 宿主进程探测走异步 execFile：主线程不等 tasklist/PowerShell，worker 线程里不做同步进程探测。
// 主线程拿到的 running 通过 job 传给 worker，statusSnapshot 收到它就不再自己探测。
import { cachedRunningHosts, detectRunningHostsAsync, statusEnvironment, statusScope, liveAgentSnapshotAsync } from './status.mjs';
import { cacheIdentity, failureFreshnessState, freshness, freshnessError } from './freshness.mjs';

// core＝readView 真正读的结构与模型层；human＝人写的两张小表。分开签名，才能把
// 「写了一条标注」这种便宜变化内联补掉，而把「模型层改写/重建」交给后台 worker。
const CORE_FILES = ['ledger.json', 'facts.json', 'claims.json', 'index.md', 'summaries.json', 'phases.json', 'chapters.json', 'topics.json'];
const HUMAN_FILES = ['notes.json', 'requests.jsonl'];

const sigFiles = (dir, files) => files.map((f) => {
  try { const s = fs.statSync(path.join(dir, f)); return `${s.mtimeMs}:${s.size}`; } catch { return '0'; }
}).join('|');
export const coreSig = (dir) => sigFiles(dir, CORE_FILES);
export const humanSig = (dir) => sigFiles(dir, HUMAN_FILES);

export const appSnapshotFile = (root) => path.join(path.resolve(root, '..'), 'state', 'app-snapshot.json');
export function readAppSnapshot(root, { home, env = process.env } = {}) {
  try {
    const doc = JSON.parse(fs.readFileSync(appSnapshotFile(root), 'utf8'));
    if (doc?.schema === 2 && doc.scope === statusScope(root, { home, env }) && doc.payload?.status && doc.payload?.sessions) return doc;
  } catch { /* 没有或损坏的首屏快照退回空壳 */ }
  return null;
}
export function writeAppSnapshot(root, { status, sessions, revision, freshness: state, home, env = process.env }) {
  const file = appSnapshotFile(root);
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify({ schema: 2, scope: statusScope(root, { home, env }), savedAt: new Date().toISOString(), freshness: state ?? null, revision, payload: { status, sessions } }));
    fs.renameSync(tmp, file);
  } catch { try { fs.rmSync(tmp, { force: true }); } catch { /* 首屏缓存写不出不影响本轮响应 */ } }
}
export function appRevision(status, sessions) {
  const stableSessions = {
    ...sessions,
    at: null,
    freshness: null,
    groups: (sessions.groups || []).map((g) => ({
      ...g,
      sessions: (g.sessions || []).map(({ idleMin, ...s }) => s),
    })),
  };
  const stable = { status: { ...status, at: null, freshness: null }, sessions: stableSessions };
  return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

/** 内联补丁人写层：字段与 readView 的 notes/meta 逐字一致（view.mjs 的 humanNotes/requestsPending）。
 *  绕过 hub 直接改文件（closeRequest）也靠 mtime 签名当场认出来，下一轮 GET 立刻新鲜。 */
export function patchHuman(payload, dir) {
  const human = readNotes(dir);
  const queue = readRequests(dir);
  payload.notes = human.notes;
  payload.meta.humanNotes = human.notes.length;
  payload.meta.requestsPending = queue.rows.filter((r) => !r.done).length;
  if (queue.bad) payload.meta.requestsBad = queue.bad; else delete payload.meta.requestsBad;
}

/** 落后秒数＝源最后写入 − 账本构建（源不比账本新就是 0）。口径与旧 data.json 处理器逐字一致。 */
export function applyDynamicMeta(payload) {
  try {
    const src = payload.meta?.sourceFile;
    const builtMs = Date.parse(payload.meta?.builtAt ?? '');
    delete payload.meta.sourceError;
    if (src) {
      const srcMs = fs.statSync(src).mtimeMs;
      payload.meta.sourceMtime = new Date(srcMs).toISOString();
      payload.meta.lagSec = Number.isFinite(builtMs) ? Math.max(0, Math.round((srcMs - builtMs) / 1000)) : null;
    } else payload.meta.lagSec = null;
  } catch (error) {
    payload.meta.lagSec = null;
    payload.meta.sourceError = freshnessError(error, 'source-unreadable');
  }
}

/** 一个 hub 一份刷新管理器：懒起单例 worker + 视图缓存 + App 快照缓存。 */
export function createRefresh() {
  let worker = null;
  let seq = 0;
  const pending = new Map();        // job id -> {resolve,reject}
  const views = new Map();          // dir -> {core,human,payload}
  const jobs = new Map();           // dir -> {pending,lastBuiltMs}
  const builds = new Map();         // dir -> {pending,payload}：未建账会话的占位与在飞 build
  let sweepPending = false;         // 在飞的自动建账 sweep（一次只跑一个）
  // 全库级快照的统一缓存：key -> {payload,at,job}。at=0 表示还没有真实数据，
  // 此时返回结构完整的空壳，等 worker 算完原子替换；同一 key 同时只飞一个 job。
  const cache = new Map();

  function workerError(error, worker = false) {
    const value = typeof error === 'string' ? new Error(error) : error;
    const e = new Error(String(value?.message ?? value ?? '后台刷新失败').split('\n')[0]);
    e.code = value?.code || (worker ? 'worker-failed' : 'read-failed');
    e.worker = worker;
    return e;
  }

  function dropWorker() {
    for (const [, p] of pending) p.reject(workerError('刷新 worker 已退出', true));
    pending.clear();
    activeJobs.clear();
    worker = null;
  }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('./refresh-worker.mjs', import.meta.url));
    worker.unref();   // 不占住事件循环：自测进程能正常退出
    worker.on('message', (m) => {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.ok) p.resolve(m); else p.reject(workerError(m.error || '后台刷新失败', true));
    });
    worker.on('error', (e) => { for (const [, p] of pending) p.reject(workerError(e, true)); pending.clear(); activeJobs.clear(); try { worker.terminate(); } catch { /* 已死 */ } worker = null; });
    worker.on('exit', dropWorker);
    return worker;
  }

  // 在飞的 worker job：看板顶部用它把「正在更新」细化成「正在更新面板/项目/用量/建账」。
  const activeJobs = new Map();

  function dispatch(job) {
    const w = ensureWorker();
    const id = ++seq;
    activeJobs.set(id, { kind: job.kind, at: Date.now() });
    return new Promise((resolve, reject) => {
      pending.set(id, {
        resolve: (m) => { activeJobs.delete(id); resolve(m); },
        reject: (e) => { activeJobs.delete(id); reject(e); },
      });
      w.postMessage({ ...job, id });
    });
  }

  /** 当前在飞的 worker 步骤（最近在前），供 status.json 带给看板。 */
  function runningJobs() {
    return [...activeJobs.entries()].map(([id, j]) => ({ id, kind: j.kind, at: new Date(j.at).toISOString() })).reverse();
  }

  const sessionKey = (root, st) => cacheIdentity(root, `session:${st.id || path.basename(st.dir)}`);
  const setSessionFailure = (st, error) => {
    st.lastError = String(error?.message ?? error).split('\n')[0];
    st.error = freshnessError(error, failureFreshnessState(error, { worker: error?.worker }));
    st.errorState = failureFreshnessState(error, { worker: error?.worker });
    st.generatedAt = new Date().toISOString();
    st.retryAt = Date.now() + 15000;
  };
  const clearSessionFailure = (st) => {
    st.lastError = null;
    st.error = null;
    st.errorState = null;
    st.failedCore = null;
    st.retryAt = 0;
    st.generatedAt = new Date().toISOString();
  };
  const viewFreshness = (st, { payload = null, pending = false, building = false, hasData = false, stale = false } = {}) => {
    let state = 'fresh';
    if (st.error) state = st.errorState || failureFreshnessState(st.error, { worker: st.error.code === 'worker-failed' });
    else if (payload?.meta?.sourceError) state = 'source-unreadable';
    else if (pending || (building && hasData)) state = 'refreshing';
    else if (building || stale || !hasData) state = 'stale';
    return freshness({
      state,
      generatedAt: st.generatedAt || new Date().toISOString(),
      lastSuccessAt: st.lastSuccessAt ?? null,
      error: st.error ?? payload?.meta?.sourceError ?? null,
    });
  };

  /** 后台重算一段会话的视图：源比账本新且 TTL 到就 build，否则只 readView。一次只跑一个。 */
  function backgroundView(root, st, js, rebuildSec, coreChanged, force = false) {
    if (js.pending) return;
    const key = sessionKey(root, st);
    const entry = views.get(key);
    const sf = entry?.payload?.meta?.sourceFile || null;
    if (force && sf && !fs.existsSync(sf)) {
      const error = new Error(`来源会话不可读：${sf}`);
      error.code = 'source-unreadable';
      st.failedSourceMs = 0;
      setSessionFailure(st, error);
      return;
    }
    let srcMs = 0;
    if (sf) { try { srcMs = fs.statSync(sf).mtimeMs; } catch { /* 源被清了：不 build */ } }
    const builtMs = Date.parse(entry?.payload?.meta?.builtAt ?? '') || 0;
    const ttlOk = rebuildSec > 0 && (Date.now() - js.lastBuiltMs >= rebuildSec * 1000);
    const needBuild = ttlOk && srcMs > builtMs;   // 源没比账本新就不 build：看静止会话零 CPU
    const sourceRecovered = !!st.error && st.errorState === 'source-unreadable' && srcMs > 0 && srcMs !== st.failedSourceMs;
    const retryDue = !!st.error && Date.now() >= (st.retryAt || 0);
    if (!force && !needBuild && !coreChanged && !sourceRecovered && !retryDue) return;
    js.pending = true;
    dispatch({ kind: 'view', root, dir: st.dir, rebuild: needBuild })
      .then((m) => {
        js.pending = false; js.lastBuiltMs = Date.now();
        views.set(key, { core: m.core, human: m.human, payload: m.payload });
        st.lastSuccessAt = new Date().toISOString();
        st.failedCore = null;
        clearSessionFailure(st);
      })
      .catch((e) => {
        js.pending = false; js.lastBuiltMs = Date.now();
        st.failedCore = coreSig(st.dir);
        setSessionFailure(st, e);
      });
  }

  /** 未建账会话的占位载荷：空结构＋building 标记。前台据此显示「正在建账」骨架，不崩。 */
  function buildingPlaceholder(st) {
    return {
      schema: 1,
      meta: {
        sessionId: st.id, building: true, refreshing: true,
        sourceFile: st.sourceFile ?? null, segs: 0, verified: 0, boundaries: 0,
      },
      nodes: [], tasks: [], steps: [], phases: [], chapters: [], notes: [],
      brief: null, tail: null,
    };
  }

  /** 冷开遇 ledger 不存在：派后台 build，即时回占位（绝不内联 build）。建完下一轮出真视图。 */
  function buildingView(root, st, force = false) {
    const key = sessionKey(root, st);
    let b = builds.get(key);
    if (!b) { b = { pending: false, payload: buildingPlaceholder(st) }; builds.set(key, b); }
    if (force) clearSessionFailure(st);
    const sourceReady = !!st.sourceFile && fs.existsSync(st.sourceFile);
    let sourceStamp = '0';
    if (sourceReady) { try { const s = fs.statSync(st.sourceFile); sourceStamp = `${s.mtimeMs}:${s.size}`; } catch { /* 下方按不可读处理 */ } }
    const sourceChanged = b.sourceStamp !== undefined && b.sourceStamp !== sourceStamp;
    b.sourceStamp = sourceStamp;
    if (!sourceReady && !b.pending) {
      const error = new Error(`来源会话不可读：${st.sourceFile || '没有来源文件'}`);
      error.code = 'source-unreadable';
      setSessionFailure(st, error);
    }
    if (!b.pending && sourceReady && (force || !st.error || sourceChanged || Date.now() >= (st.retryAt || 0))) {
      b.pending = true;
      dispatch({ kind: 'build', root, dir: st.dir, sourceFile: st.sourceFile })
        .then(() => { b.pending = false; builds.delete(key); clearSessionFailure(st); })
        .catch((e) => { b.pending = false; setSessionFailure(st, e); });
    }
    b.payload.meta.building = b.pending;
    b.payload.meta.refreshing = b.pending;
    const value = viewFreshness(st, { pending: b.pending, building: b.pending, hasData: !!st.lastSuccessAt });
    return { payload: b.payload, refreshing: b.pending, freshness: value };
  }

  /** 即时返回会话视图（命中缓存 0ms）。冷开内联 readView 一次；重算一律后台。 */
  function getView(root, st, rebuildSec, { fresh = false } = {}) {
    const key = sessionKey(root, st);
    st.generatedAt ||= new Date().toISOString();
    // 未建账（打开一段旧对话）：后台建账＋占位，不在主线程 build（PRD-load §2.4）。
    if (!fs.existsSync(path.join(st.dir, 'ledger.json'))) return buildingView(root, st, fresh);
    const core = coreSig(st.dir), human = humanSig(st.dir);
    let js = jobs.get(key);
    if (!js) { js = { pending: false, lastBuiltMs: 0 }; jobs.set(key, js); }
    let entry = views.get(key);
    let coreChanged = false;
    if (!entry) {
      // 冷开：store 已有完整结构，readView 一次就能画（最坏 149ms，仅一次）。绝不内联 build。
      try {
        const payload = readView(st.dir);
        entry = { core, human, payload };
        views.set(key, entry);
        js.lastBuiltMs = Date.parse(payload.meta?.builtAt ?? '') || 0;
        st.lastSuccessAt = new Date().toISOString();
        clearSessionFailure(st);
      } catch (error) {
        setSessionFailure(st, error);
        const payload = buildingPlaceholder(st);
        payload.meta.building = false;
        payload.meta.refreshing = false;
        if (Date.now() < (st.retryAt || 0)) return { payload, refreshing: false, freshness: viewFreshness(st) };
        entry = { core: '', human: '', payload };
        views.set(key, entry);
        coreChanged = true;
      }
    } else if (entry.core !== core) {
      coreChanged = st.failedCore !== core;   // 失败已见过的签名按退避重试，新变化立即重算
    } else if (entry.human !== human) {
      try {
        patchHuman(entry.payload, st.dir);
        entry.human = human;
      } catch (error) { setSessionFailure(st, error); }
    }
    if (fresh) { clearSessionFailure(st); js.lastBuiltMs = 0; coreChanged = true; }
    backgroundView(root, st, js, rebuildSec, coreChanged, fresh);
    applyDynamicMeta(entry.payload);
    const stale = !js.pending && entry.core !== coreSig(st.dir);
    return { payload: entry.payload, refreshing: js.pending, freshness: viewFreshness(st, { payload: entry.payload, pending: js.pending, hasData: true, stale }) };
  }

  const EMPTY_STATUS = {
    at: new Date().toISOString(), hosts: [], lessons: [], memories: [], dims: [], recent: [], repo: '',
    totals: { sessions: 0, segments: 0, blocks: 0, sums: 0, phases: 0, titles: 0, verified: 0, live: 0, chapters: 0, lessons: 0, memory: {} },
  };
  const EMPTY_SESSIONS = { groups: [], current: null, counts: { sessions: 0, skipped: 0 } };
  const EMPTY_PROJECT_DETAIL = {
    live: { ok: false, at: new Date().toISOString(), members: 0, liveCount: 0, session: null, step: null, pendingBytes: null },
    insights: { experience: { groups: [], total: 0, sessions: 0 }, profile: { project: {}, user: {} }, memory: null },
    context: null,
    portrait: null,
    contextCache: null,
  };
  const EMPTY_USAGE = {
    ok: false, at: new Date().toISOString(), refreshing: true, basis: '', scanned: { files: 0, hostFiles: 0, errors: [] },
    totals: {}, sources: [], sessions: [], injections: [], readback: {},
  };

  /** 唯一的全库快照通道：命中即回；过期/冷开回旧值或空壳 + 派一个后台 job；绝不阻塞请求。
   *  冷开给后台 1.5s 宽限：小夹具（worker 里 status→projects 串行排队）能出真数据，
   *  真机 2836 本算不完就回空壳并标 refreshing，5 秒后轮询补上。等待是 await（不占事件循环），
   *  /health 与别的请求照常即时响应——这才是不卡死的关键，不是把等待压到 0。
   *  job 可以是 worker 任务（对象/返回对象的函数），也可以是 { local: async fn }——
   *  local 在主线程异步算（execFile 不阻塞事件循环；worker 里 spawnSync 会死锁，探测类必须走这条）。 */
  const COLD_WAIT_MS = 1500;
  async function cached(key, ttlMs, job, fallback, pick, { fresh = false, signature = null, outputSignature = null, signatureProbe = null, accept = null, coldWaitMs = COLD_WAIT_MS } = {}) {
    let e = cache.get(key);
    if (!e) {
      e = { payload: fallback, at: 0, job: null, revision: null, generatedAt: new Date().toISOString(), lastSuccessAt: null, error: null, errorState: null, signature: null, inputSignature: null, retryAt: 0, probe: null, probeRetryAt: 0, stale: false };
      cache.set(key, e);
    }
    const input = typeof signature === 'function' ? signature() : signature;
    if (input !== null && input !== undefined) {
      if (e.signature !== null && e.signature !== input) e.stale = true;
      else e.stale = false;
    }
    if (fresh) { e.at = 0; e.error = null; e.errorState = null; e.retryAt = 0; e.generatedAt = new Date().toISOString(); }
    const changed = input !== null && input !== undefined && e.inputSignature !== null && e.inputSignature !== input;
    if (!fresh && e.error && !changed && Date.now() < (e.retryAt || 0)) {
      if (signatureProbe && e.inputSignature !== null && !e.probe && Date.now() >= (e.probeRetryAt || 0)) {
        e.probe = dispatch(signatureProbe())
          .then((m) => {
            if (m.signature !== null && m.signature !== undefined && m.signature !== e.inputSignature) {
              e.inputSignature = m.signature;
              e.stale = true;
              e.retryAt = 0;
            }
          })
          .catch(() => { e.probeRetryAt = Date.now() + 15000; })
          .finally(() => { e.probe = null; });
      }
      return result();
    }
    if (e.at && !e.stale && Date.now() - e.at < ttlMs) return result();
    if (!e.job) {
      e.generatedAt = new Date().toISOString();
      const settle = (m) => {
        if (accept && !accept(m)) {
          const error = new Error('后台结果不完整，已保留上一次成功载荷');
          error.code = 'partial-failed';
          throw error;
        }
        e.payload = pick(m);
        e.at = Date.now();
        e.revision = m.revision ?? e.revision;
        e.lastSuccessAt = new Date().toISOString();
        e.generatedAt = e.lastSuccessAt;
        e.error = null;
        e.errorState = null;
        e.retryAt = 0;
        e.probeRetryAt = 0;
        e.stale = false;
        const observed = input ?? outputSignature?.(m) ?? null;
        e.signature = observed ?? e.signature;
        e.inputSignature = observed ?? e.inputSignature;
      };
      const fail = (error) => {
        e.errorState = failureFreshnessState(error, { worker: error?.worker });
        e.error = freshnessError(error, e.errorState);
        e.generatedAt = new Date().toISOString();
        e.at = e.lastSuccessAt ? Date.parse(e.lastSuccessAt) : 0;
        e.retryAt = Date.now() + 15000;
      };
      const raw = typeof job === 'function' ? job() : job;
      e.job = raw && typeof raw.local === 'function'
        ? Promise.resolve().then(raw.local).then(settle).catch(fail).finally(() => { e.job = null; })
        : dispatch(raw).then(settle).catch(fail).finally(() => { e.job = null; });
    }
    // 只有真正的空壳才等 worker；磁盘快照/旧真实载荷立即回，后台继续校准。
    if (!e.at && e.payload === fallback) await Promise.race([e.job, new Promise((r) => setTimeout(r, coldWaitMs))]);
    return result();

    function result() {
      let state = e.error ? (e.errorState || failureFreshnessState(e.error, { worker: e.error.code === 'worker-failed' })) : (e.job ? 'refreshing' : (e.stale ? 'stale' : (e.at ? 'fresh' : 'refreshing')));
      return {
        payload: e.payload,
        refreshing: !!e.job,
        revision: e.revision,
        freshness: freshness({ state, generatedAt: e.generatedAt, lastSuccessAt: e.lastSuccessAt, error: e.error }),
      };
    }
  }

  /** App 快照（status + sessions 共用一份）：冷开也给结构完整的空壳，5 秒后轮询出真数据。
   *  进程探测在后台异步进行，首轮先用活动证据，后续轮次复用 30 秒进程缓存。
   *  磁盘快照存在时当作刚出炉的一轮：开屏直接吃现成画面、不派强制校准（2026-12-05）——
   *  旧版只要磁盘有快照就 fresh:true，每次冷开都全量重算＋挂「正在更新面板」。
   *  数据多大都不该堵打开那一瞬；TTL 8 秒后照样有一轮后台校准，真实年龄仍在 savedAt 里。 */
  async function appSnapshot(root, opts = {}) {
    const fallback = { status: EMPTY_STATUS, sessions: EMPTY_SESSIONS };
    const home = opts.home;
    const env = opts.env || process.env;
    const key = cacheIdentity(root, `app:${statusScope(root, { home, env })}`);
    if (!cache.has(key)) {
      const disk = readAppSnapshot(root, { home, env });
      cache.set(key, {
        payload: disk?.payload ?? fallback,
        at: disk ? Date.now() : 0,
        job: null,
        revision: disk?.revision ?? null,
        generatedAt: disk?.savedAt || new Date().toISOString(),
        lastSuccessAt: disk?.savedAt ?? null,
        error: null,
        errorState: null,
        signature: null,
        stale: false,
        forceStatus: false,
      });
    }
    const forceStatus = !!cache.get(key)?.forceStatus;
    if (forceStatus) cache.get(key).forceStatus = false;
    return cached(key, 8000, () => {
      detectRunningHostsAsync();
      return { kind: 'status', root, home, env: statusEnvironment(env), running: cachedRunningHosts(), force: !!opts.fresh || forceStatus };
    }, fallback, (m) => ({ status: m.status, sessions: m.sessions }), { ...opts, fresh: !!opts.fresh });
  }

  /** 自动建账 sweep：派给后台 worker，串行、封顶。主线程只负责派发，不 listSessions/build。
   *  一次只跑一个（sweepPending）；off 模式直接不派。节流（15s）由调用方 map 把握。 */
  function sweep(root, { mode = 'active', liveMin = 15, cap = 1 } = {}) {
    if (sweepPending || mode === 'off') return;
    sweepPending = true;
    dispatch({ kind: 'sweep', root, mode, liveMin, cap })
      .then(() => { sweepPending = false; })
      .catch(() => { sweepPending = false; });
  }

  /** 用量统计：首次要读几百 MB 宿主日志，只能走 worker；主线程冷开也即时回空壳。 */
  async function getUsage(root, { fresh = false } = {}) {
    return cached(cacheIdentity(root, 'usage'), 30000, { kind: 'usage', root, force: fresh },
      EMPTY_USAGE, (m) => m.payload, {
        fresh,
        accept: (m) => {
          if (!m.payload?.scanned?.errors?.length) return true;
          const error = new Error(m.payload.scanned.errors[0]);
          error.code = 'source-unreadable';
          throw error;
        },
      });
  }

  /** 宿主实时通道的缓存版：主线程异步算（reg/tasklist 全 execFile），15s 内回缓存、单飞重算。
   *  原版每请求同步 spawnSync tasklist+reg×3+wscript，单次实测 2.4s、看板 5s 轮询＝
   *  hub 主线程一半时间在堵，看板开着就卡。连接/断开等操作用 invalidateApp 主动失效。 */
  const EMPTY_AGENTS = { at: null, hosts: [], discovered: { candidates: [], suspected: [] }, bookkeeper: null };
  async function getAgents(root, { home = os.homedir(), env = process.env } = {}) {
    detectRunningHostsAsync();
    return cached(cacheIdentity(root, 'agents'), 15000, () => ({
      local: async () => ({ payload: await liveAgentSnapshotAsync(root, { home, env }) }),
    }), EMPTY_AGENTS, (m) => m.payload, { coldWaitMs: 4000 });
  }

  /** 项目清单：projectsOf 要遍历全部账本（实测 11.7s），只能走 worker。 */
  async function getProjects(root, { fresh = false } = {}) {
    return cached(cacheIdentity(root, 'projects'), 15000, { kind: 'projects', root },
      { projects: [], membersByKey: {}, rootKeys: [] },
      (m) => ({ projects: m.projects, membersByKey: m.membersByKey ?? {}, rootKeys: m.rootKeys ?? [] }), { fresh });
  }

  /** 项目页实时/经验/画像/记忆欠项与单项目上下文：重活合成一个后台 job。 */
  async function getProjectDetail(root, key, { fresh = false, project = null, signature = null } = {}) {
    return cached(cacheIdentity(root, `project:${key}`), 15000, { kind: 'project', root, key, project },
      EMPTY_PROJECT_DETAIL, (m) => ({ live: m.live, insights: m.insights, context: m.context ?? null, contextCache: m.contextCache ?? null, portrait: m.portrait ?? null }), {
        fresh,
        signature,
        outputSignature: (m) => m.context?.dependencies?.signature ?? null,
        signatureProbe: () => ({ kind: 'project-signature', root, key, project }),
        accept: (m) => !m.context?.error && !Object.keys(m.insights?.failures ?? {}).length,
      });
  }

  return {
    getView,
    runningJobs,
    getUsage,
    getAgents,
    getProjects,
    getProjectDetail,
    sweep,
    async getStatus(root, opts = {}) { const a = await appSnapshot(root, opts); return { payload: a.payload.status, refreshing: a.refreshing, freshness: a.freshness }; },
    async getSessions(root, opts = {}) { const a = await appSnapshot(root, opts); return { payload: a.payload.sessions, refreshing: a.refreshing, revision: a.revision, freshness: a.freshness }; },
    invalidateApp(root) {
      const prefix = root ? `${cacheIdentity(root, '')}` : '';
      for (const [key, e] of cache) {
        if ((key.includes('\0app:') || key.includes('\0agents')) && (!root || key.startsWith(prefix))) {
          e.at = 0; e.error = null; e.errorState = null; e.stale = true; e.forceStatus = true;
        }
      }
    },
    stop() { if (worker) { try { worker.terminate(); } catch { /* 已死 */ } } dropWorker(); for (const e of cache.values()) e.job = null; sweepPending = false; },
  };
}