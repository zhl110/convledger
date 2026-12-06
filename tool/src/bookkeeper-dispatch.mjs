// 前台补账派活器（2026-12-02 用户终版口径，RULES §19）：
//   把某家 Agent 设为「前台补账」⇒ 那家是补账工。任意会话 Stop / 压缩边界把「当前活跃、
//   有欠项的会话」写成补账工队列里的 brief；**补账工自己的前台会话** hook / 插件把 brief
//   注入那段可见对话，用宿主自己的登录态与额度完成。绝不 detached 拉起宿主 CLI（中转代理
//   会触发平台风控，也用不了 OpenCode Zen 的每日免费额度）。
//
// 本模块只做纯数据 + 队列 + 判据（RULES §17 可脱离宿主跑）；注入由各家 hook / 插件完成。
import fs from 'node:fs';
import path from 'node:path';
import { LIVE_MIN } from './library.mjs';
import { outstandingFor } from './outstanding.mjs';
import { isInternal } from './internal.mjs';
import { readPrefs } from './prefs.mjs';
import { pickSummaryBatch } from './summary-batch.mjs';

export const BK_FILE = 'bookkeeper-state.json';
export const BK_DEDUP_MIN = 10;      // 同一批欠项静默多久，欠项一变指纹就变
export const BK_PAUSE_COOLDOWN_MIN = 30; // 额度暂停后多久自动试一次恢复
export const BK_MAX_ITEMS = 6;       // 提示正文最多列几项
export const BK_FOLLOWUP_MAX = 6;    // 补后复查连续派活上限，防「跑了但没清欠项」无限空转
export const BK_QUEUE_DIR = 'bookkeeper-queue';
export const BK_WORKER_FILE = 'bookkeeper-worker.json';

export const stateFile = (storeRoot) => path.join(storeRoot, BK_FILE);
export const queueFile = (storeRoot, host) => path.join(storeRoot, BK_QUEUE_DIR,
  `${String(host || 'default').replace(/[^\w.-]/g, '_')}.json`);
export const workerFile = (storeRoot) => path.join(storeRoot, BK_WORKER_FILE);

/** 补账工队列：一家一份待办。派活只写文件，不 spawn、不调宿主 API。 */
export function enqueueBookkeeperTask(storeRoot, task) {
  const file = queueFile(storeRoot, task?.host);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...task, at: task?.at || new Date().toISOString() }, null, 1));
  return file;
}

/** 补账工自己的前台会话来取任务：rename 原子取走，防同一 brief 被两个插件实例重复注入。
 *  只读再删在多实例（service + 每个 TUI 各一份插件）下会撞：两个实例都读到同一份 brief、
 *  都注入一次，烧两份额度。rename 到带 pid 的名字是原子操作，抢到的那份才能读。 */
export function takeBookkeeperTask(storeRoot, host) {
  const file = queueFile(storeRoot, host);
  const claimed = `${file}.${process.pid}.${Date.now()}.claimed`;
  try {
    fs.renameSync(file, claimed);   // 抢不到（文件已被别人 rename 走）会抛 ENOENT，直接 null
    let task;
    try { task = JSON.parse(fs.readFileSync(claimed, 'utf8')); }
    finally { try { fs.rmSync(claimed, { force: true }); } catch { /* 残留不影响判据 */ } }
    return task;
  } catch { return null; }
}

/** 常驻补账会话登记：一段会话一旦接过单/被指定，就记下来作为后续主动注入的落点。
 *  跨重启复用，才不用每次都靠用户先发一条消息把 brief 带进来。 */
export function readBookkeeperWorker(storeRoot) {
  try {
    const d = JSON.parse(fs.readFileSync(workerFile(storeRoot), 'utf8'));
    return { host: d.host ?? null, sid: d.sid ?? null, at: d.at ?? null, mode: d.mode ?? null };
  } catch {
    return { host: null, sid: null, at: null, mode: null };
  }
}

/** mode: 'auto'（第一次注入自动认下）| 'pinned'（用户指定，不许被别人顶掉）。 */
export function writeBookkeeperWorker(storeRoot, { host = 'opencode', sid, mode = 'auto' } = {}) {
  if (!sid) return null;
  const cur = readBookkeeperWorker(storeRoot);
  if (cur.mode === 'pinned' && mode !== 'pinned') return cur;   // 用户钉住的会话不被自动登记覆盖
  const next = { host, sid, mode, at: new Date().toISOString() };
  try {
    fs.mkdirSync(storeRoot, { recursive: true });
    const f = workerFile(storeRoot);
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 1));
    fs.renameSync(tmp, f);
  } catch { /* 写不了就只在内存里返回，下次重试 */ }
  return next;
}

export function clearBookkeeperWorker(storeRoot) {
  try { fs.rmSync(workerFile(storeRoot), { force: true }); } catch { /* 幂等 */ }
}

/** 前台会话已接单：状态从 queued 转 running，面板显示「正在补谁」。
 *  workerSid 记下接单的那段补账工会话，收口时只认它，防止别人聊天顺手把状态收掉。 */
export function markBookkeeperRunning(storeRoot, host, task, workerSid = null) {
  const st = writeBookkeeperState(storeRoot, { state: 'running', host,
    target: task?.sid8 || null, targetSid: task?.sid || null, targetRunner: task?.targetRunner || null,
    fingerprint: task?.fingerprint ?? null, items: Number(task?.items) || 0,
    workerSid: workerSid || null,
    reason: null, pausedAt: null, lastResult: null });
  // 第一次接单的那段会话自动成为常驻补账会话；之后定时器就能直接往它注入，不用用户先发消息。
  if (workerSid) writeBookkeeperWorker(storeRoot, { host, sid: workerSid, mode: 'auto' });
  return st;
}

/** 补账工前台会话 Stop 时收口：先落 idle，再按真实欠项决定是否派下一批。 */
export function finishBookkeeperRound(storeRoot, { cur = null } = {}) {
  const st = cur || readBookkeeperState(storeRoot);
  if (st.state !== 'running') return { skip: 'bk-not-running' };
  writeBookkeeperState(storeRoot, { state: 'idle', reason: null, pausedAt: null,
    lastResult: 'ok', done: (st.done || 0) + 1 });
  const f = bookkeeperFollowup({ storeRoot, targetSid: st.targetSid, runner: st.targetRunner, cur: st });
  if (f.d?.dispatched) writeBookkeeperState(storeRoot, { chain: f.chain + 1 });
  else if (f.skip === 'bk-followup-cap') writeBookkeeperState(storeRoot,
    { state: 'paused', pausedAt: new Date().toISOString(), reason: f.reason, lastResult: 'followup-cap', chain: 0 });
  return f;
}

/** 补账状态（面板与派活共用）。null 安全，永远返回对象。 */
export function readBookkeeperState(storeRoot) {
  try {
    const d = JSON.parse(fs.readFileSync(stateFile(storeRoot), 'utf8'));
    if (!d || typeof d !== 'object') throw new Error('bad');
    return {
      state: d.state || 'idle', host: d.host ?? null, target: d.target ?? null, targetSid: d.targetSid ?? null,
      targetRunner: d.targetRunner ?? null, targets: Array.isArray(d.targets) ? d.targets : [],
      fingerprint: d.fingerprint ?? null, at: d.at ?? null, pausedAt: d.pausedAt ?? null,
      reason: d.reason ?? null, done: Number(d.done) || 0, items: Number(d.items) || 0,
      chain: Number(d.chain) || 0,
      workerSid: d.workerSid ?? null, lastResult: d.lastResult ?? null,
    };
  } catch {
    return { state: 'idle', host: null, target: null, targetSid: null, targetRunner: null, targets: [],
      fingerprint: null, at: null, pausedAt: null, reason: null, done: 0, items: 0, chain: 0,
      workerSid: null, lastResult: null };
  }
}

export function writeBookkeeperState(storeRoot, patch) {
  const cur = readBookkeeperState(storeRoot);
  const next = { ...cur, ...patch, at: patch.at ?? new Date().toISOString() };
  try {
    fs.mkdirSync(storeRoot, { recursive: true });
    fs.writeFileSync(stateFile(storeRoot), JSON.stringify(next, null, 1));
    return next;
  } catch { return next; }
}

/** 机器上有哪几家设了「前台补账」。只认 Agent 级显式档位——额度主体必须是具体宿主。
 *  机器级 foreground 是所有家的默认值，不指定哪家出额度，不能当补账工。 */
export function bookkeeperHosts(prefs) {
  const hosts = [];
  for (const [runner, v] of Object.entries(prefs?.hosts || {})) {
    if (v && v.foreground === 'bookkeeper') hosts.push(runner);
  }
  return hosts.sort();
}

/** 补账目标的指纹：目标会话 + 欠项集合 + 本轮批次；清掉一块就换下一批。 */
export function dispatchFingerprint(sid, items, batch) {
  return `${String(sid).slice(0, 8)}::${(items || []).join('|')}::${(batch || []).join(',')}`;
}

/** 暂停中是否该尝试恢复：过了冷却期就放一次，让额度恢复后能自动续上。 */
export function pauseExpired(state, now = Date.now()) {
  if (state?.state !== 'paused' || !state.pausedAt) return false;
  return (now - Date.parse(state.pausedAt)) >= BK_PAUSE_COOLDOWN_MIN * 60000;
}

/** 给补账工前台会话的指令。真机第一轮 51 次工具调用里 40+ 次是翻源码找五格字数、
 *  stdin 写法、sync 字段——额度花在探索工具实现上，不是补账。指令必须一次把
 *  「做什么 / 怎么写 / 不许做什么」说全，让模型照着跑就能落盘（2026-12-03 用户定）。 */
export function buildBookkeeperBrief({ host = 'bookkeeper', targets = [], storeRoot = null, toolRoot = null, maxItems = 6 } = {}) {
  const q = (s) => `"${String(s).replace(/\\/g, '/')}"`;
  const cli = toolRoot ? `node ${q(`${String(toolRoot).replace(/\\/g, '/')}/bin/convledger.mjs`)}` : 'convledger';
  const storeArg = storeRoot ? ` --store ${q(storeRoot)}` : '';
  const lines = [
    `[convledger · 前台补账] 你是「${host}」补账工：用**你自己宿主自己的对话额度**（不接 llm.json、不要 API Key、不开子代理），在**当前这段可见会话**里完成下面这一轮补账。`,
    '硬边界：只跑下面列出的命令；不读源码、不搜目录、不试错命令、不跑 outstanding；记忆/画像/阶段/章节不归本轮；目标会话还在增长，新增欠项下一轮再说；中途插入的其它 convledger 提示一律忽略。做完就停，只报「补了哪几块、版本号」。',
  ];
  for (const t of targets) {
    const sid8 = String(t.sid || t.sid8 || '').slice(0, 8);
    const shown = (t.items || []).slice(0, maxItems).map((x) => String(x).slice(0, 160));
    const rest = (t.items || []).length - shown.length;
    lines.push(`· 目标 ${sid8}${t.runner ? `（${t.runner}）` : ''}${t.project ? ` · ${t.project}` : ''}：${shown.join('；')}${rest > 0 ? `；还有 ${rest} 项` : ''}`);
    const batch = t.batch || t.missingBlocks || [];
    const base = storeRoot ? `${String(storeRoot).replace(/\\/g, '/')}/bk-${sid8}` : `bk-${sid8}`;
    if (batch.length) {
      lines.push(`  ① 取素材（只跑一次）：${cli} digest --block ${batch.join(',')} --session ${sid8}${storeArg}`);
      lines.push(`  ② 把①的素材改写成严格 JSON 写到 ${q(`${base}-summaries.json`)}：`);
      lines.push(`     {"blocks":[{"i":19,"segs":["照抄素材「段=」后的段 id"],"short":"≤6格动作短语","title":"≤20字标题","said":"≤50字用户要求","answered":"≤65字答复要点","done":"≤42字实际做成"}]}`);
      lines.push(`     i/segs 逐项照抄，每格一句，不截原话、不编；然后 ${cli} summarise --put ${q(`${base}-summaries.json`)} --session ${sid8}${storeArg}`);
    }
    const project = t.project || '<项目键>';
    lines.push(`  ③ 收尾：${cli} sync --prepare --project ${project} --session ${sid8}${storeArg}`);
    lines.push(`     把 prepare 的 JSON 改写到 ${q(`${base}-sync.json`)}：{"batchId":"照抄","baseRevision":照抄,"milestoneChanges":[],"taskChanges":[],"events":[],"candidates":[],"dispositions":[{"line":照抄 unit.line,"state":"bound|no-change","note":"≤40字"}]}，每个 unit 恰一条；然后 ${cli} sync --put ${q(`${base}-sync.json`)} --project ${project} --session ${sid8}${storeArg}`);
  }
  lines.push('③ 跑完即结束：欠项清掉后系统会自动派下一批，不要自己复查或继续处理剩余欠项。');
  return lines.join('\n');
}

/** 派活决策：读盘算口径、写队列与状态；真正的执行交给补账工自己的前台会话。 */
export function bookkeeperDispatch({
  storeRoot, sid, cwd = null, now = Date.now(), runner = null,
  prefs = null, toolRoot = null, maxItems = BK_MAX_ITEMS,
} = {}) {
  const pf = prefs || readPrefs(storeRoot);
  const hosts = bookkeeperHosts(pf);
  if (!hosts.length) return { skip: 'bk-no-host' };
  // 补账工自己的会话不作为目标：OpenCode 派出去的那段 worker 也在账本里，别让它补自己、无限派生。
  if (runner && hosts.includes(runner)) return { skip: 'bk-host-session', host: hosts[0] };
  if (isInternal(storeRoot, sid)) return { skip: 'bk-internal', host: hosts[0] };

  const state = readBookkeeperState(storeRoot);
  let resumed = false;
  if (state.state === 'paused') {
    if (!pauseExpired(state, now)) return { skip: 'bk-paused', host: state.host || hosts[0], reason: state.reason };
    resumed = true;   // 冷却期到：当新一轮，下面的指纹去重要跳过
  }

  // 活跃口径与 library.statusOf 一致：源 mtime ≤ LIVE_MIN，旧对话打开不算。
  let led;
  try { led = JSON.parse(fs.readFileSync(path.join(storeRoot, String(sid), 'ledger.json'), 'utf8')); }
  catch { return { skip: 'bk-no-ledger', host: hosts[0] }; }
  let mtime = 0;
  try { mtime = fs.statSync(led.sourceFile).mtimeMs; } catch { return { skip: 'bk-no-source', host: hosts[0] }; }
  if (!mtime || (now - mtime) > LIVE_MIN * 60000) return { skip: 'bk-idle', host: hosts[0] };

  let o;
  try { o = outstandingFor({ storeRoot, sessionId: sid, cwd: led.cwd || cwd || null, memory: false }); }
  catch { return { skip: 'bk-outstanding-failed', host: hosts[0] }; }
  const items = o.items || [];
  if (!items.length) return { skip: 'bk-no-debt', host: hosts[0] };
  const missing = o.missingBlocks || [];
  const batch = pickSummaryBatch(missing, o.blocks || 0);
  const fp = dispatchFingerprint(sid, items, batch);

  // 同一批已经派过且没过期 → 不重复消耗额度（不管上一轮是跑完 idle 还在 running）。
  if (!resumed && state.fingerprint === fp && state.at && (now - Date.parse(state.at)) < BK_DEDUP_MIN * 60000) {
    return { skip: 'bk-already-dispatched', host: state.host || hosts[0], fingerprint: fp };
  }
  // 指纹变了但上一轮还在跑/还没被前台会话接单 → 等它落地，别两轮并发抢同一份额度。
  if ((state.state === 'running' || state.state === 'queued') && state.at && (now - Date.parse(state.at)) < BK_DEDUP_MIN * 60000) {
    return { skip: state.state === 'queued' ? 'bk-queued' : 'bk-running', host: state.host || hosts[0], reason: '上一轮补账还在进行' };
  }

  const host = hosts[0]; // 多家都设了就按 id 排序取第一家，避免互派
  const sid8 = String(sid).slice(0, 8);
  const brief = buildBookkeeperBrief({
    host, toolRoot, storeRoot, maxItems,
    targets: [{ sid8, runner: runner || led.runner || null, project: o.project || null,
      items, batch }],
  });
  const task = { host, sid, sid8, targetRunner: runner || led.runner || null,
    brief, fingerprint: fp, items: items.length, at: new Date().toISOString() };
  enqueueBookkeeperTask(storeRoot, task);
  writeBookkeeperState(storeRoot, {
    state: 'queued', host, target: sid8, targetSid: sid, targetRunner: task.targetRunner,
    targets: [sid8], fingerprint: fp, pausedAt: null, reason: null,
    done: 0, items: items.length, lastResult: null,
  });
  return { dispatched: true, queued: true, host, sid, sid8, runner: task.targetRunner,
    brief, storeRoot, toolRoot, fingerprint: fp, items: items.length };
}

/** B1 补后复查：一轮跑完再查目标会话的真实欠项。还清就收工；还有欠项就按新指纹派下一批
 *   （指纹没变会被 bookkeeperDispatch 的 10 分钟去重挡掉，不会空转烧额度）。
 *  只做判定与队列写入——执行在补账工自己的前台会话里。 */
export function bookkeeperFollowup({ storeRoot, targetSid, runner = null, toolRoot = null,
  cur = null, max = BK_FOLLOWUP_MAX, now = Date.now() } = {}) {
  if (!targetSid) return { skip: 'bk-no-target' };
  let led;
  try { led = JSON.parse(fs.readFileSync(path.join(storeRoot, String(targetSid), 'ledger.json'), 'utf8')); }
  catch { return { skip: 'bk-no-ledger' }; }
  let o;
  try { o = outstandingFor({ storeRoot, sessionId: String(targetSid), cwd: led.cwd || null, memory: false }); }
  catch { return { skip: 'bk-outstanding-failed' }; }
  const remaining = (o.items || []).length;
  if (!remaining) return { skip: 'bk-debt-cleared', remaining: 0 };
  const chain = Number(cur?.chain) || 0;
  if (chain >= max) return { skip: 'bk-followup-cap', remaining, chain,
    reason: `已连续补 ${chain} 轮仍有 ${remaining} 项欠项，先停手检查，避免空转` };
  const d = bookkeeperDispatch({ storeRoot, sid: String(targetSid), runner: runner || led.runner || null,
    cwd: led.cwd || null, toolRoot, now, prefs: readPrefs(storeRoot) });
  return { remaining, chain, d };
}
