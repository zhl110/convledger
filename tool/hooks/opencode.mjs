#!/usr/bin/env node
// OpenCode 的 hook 入口：OpenCode 用插件（~/.config/opencode/plugins/*.js，V2 形状）而不是 settings.json，
// 所以逻辑放在这个 CLI 里、插件只做转发：
//   ctx.session.hook('compaction') → brief（压缩后第一跳）
//   session.idle 事件 → closeout（判定有无新素材；有就派一个后台会话去写账）
// 与 Qoder 的 ledger-brief.mjs 同一套判据：工具只读；拿不到账本就一个字都不注。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { indexWindowed } from '../src/window.mjs';
import { writeStore, freezeSource, loadLedger } from '../src/store.mjs';
import { readState, projectBriefLine } from '../src/state-io.mjs';
import { projectKey } from '../src/current.mjs';
import { readView } from '../src/view.mjs';
import { briefText, briefScenes, briefContext } from '../src/brief.mjs';
import { collabBrief } from '../src/memories.mjs';
import { readRequests } from '../src/notes.mjs';
import { outstandingFor } from '../src/outstanding.mjs';
import { isInternal } from '../src/internal.mjs';
import { takeBookkeeperTask, markBookkeeperRunning, finishBookkeeperRound, readBookkeeperState,
  readBookkeeperWorker, writeBookkeeperWorker, clearBookkeeperWorker, bookkeeperHosts,
  pauseExpired } from '../src/bookkeeper-dispatch.mjs';
import { readPrefs } from '../src/prefs.mjs';
import { syncOpencodeSession, OPENCODE_ROOT } from '../src/opencode.mjs';
import { materialUnits } from '../src/sync.mjs';
import { tok } from '../src/lib.mjs';

const TOOL_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const STORE = (process.env.CONVLEDGER_HOOK_STORE || path.join(TOOL_ROOT, 'out/store')).replace(/\\/g, '/');
const OPENCODE_OUT = (process.env.CONVLEDGER_OPENCODE_OUT || OPENCODE_ROOT).replace(/\\/g, '/');
const CLI = `${TOOL_ROOT.replace(/\\/g, '/')}/bin/convledger.mjs`;

/** brief 注入后会立刻产生一次 execution.succeeded（注入动作本身），但补账命令还没跑。
 *  真机实测：20.944 注入、21.422 就收口，digest 却在 26 秒后才执行——早收口让状态虚转
 *  running→idle、B1 复查见欠项还在又重派一批，既假「补完」又重复烧额度。收口必须等补账
 *  真的跑起来，接单后留一段最小执行窗口挡住注入触发的那次早事件。 */
const BK_FINISH_GRACE_MS = 12000;

const log = (row) => {
  try {
    const file = (process.env.CONVLEDGER_HOOK_LOG || path.join(TOOL_ROOT, 'out/hook-probe.jsonl'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), origin: 'opencode', ...row }) + '\n');
  } catch { /* 留痕失败不拖垮会话 */ }
};

/** session 前缀 → 全 id（只看已投影的目录；没有就当场同步一次）。 */
function resolveId(prefix) {
  const p = String(prefix || '').toLowerCase();
  const dirs = fs.existsSync(OPENCODE_OUT) ? fs.readdirSync(OPENCODE_OUT).filter((d) => d.startsWith('ses_')) : [];
  const hit = dirs.find((d) => d.toLowerCase().startsWith(p));
  if (hit) return hit;
  // 目录还没投影（新会话）：先全量同步一次再找
  try { syncOpencodeSession(String(prefix)); } catch { /* 由下面统一报 */ }
  const again = fs.existsSync(OPENCODE_OUT) ? fs.readdirSync(OPENCODE_OUT).filter((d) => d.startsWith('ses_')) : [];
  return again.find((d) => d.toLowerCase().startsWith(p)) ?? null;
}

function sourceFileFor(sid) {
  try { syncOpencodeSession(sid); } catch { /* 源打不开时交给 freeze/load 报 */ }
  const file = path.join(OPENCODE_OUT, sid, `${sid}.jsonl`);
  return fs.existsSync(file) ? file.replace(/\\/g, '/') : null;
}

function ensureLedger(sid, file) {
  const dir = path.join(STORE, sid);
  if (fs.existsSync(path.join(dir, 'ledger.json'))) return dir;
  indexWindowed(file, { storeRoot: STORE });
  return dir;
}

/** 压缩后第一跳：brief + 项目 pointer；去重按事件+会话（同 Qoder 的三键分层）。 */
export function briefForOpencode({ sid: prefix } = {}) {
  const sid = resolveId(prefix);
  if (!sid) return { skip: 'no-session' };
  const file = sourceFileFor(sid);
  if (!file) return { skip: 'no-projection' };
  let dir;
  try { dir = ensureLedger(sid, file); } catch (e) { return { skip: `build-failed:${String(e?.message ?? e).split('\n')[0]}` }; }
  const v = readView(dir);
  if (!v?.meta) return { skip: 'empty-view' };
  const requestRows = readRequests(dir).rows;
  const collab = (() => {
    try { return collabBrief(STORE, projectKey(v.meta.cwd), { scenes: briefScenes(v, requestRows), context: briefContext(v, requestRows) }); }
    catch { return []; }
  })();
  const pl = projectBriefLine(STORE, v.meta.cwd);
  const base = briefText(v, requestRows, collab, { reserve: pl ? tok(pl) + 2 : 0 });
  const text = pl ? `${base}\n${pl}` : base;
  const mark = path.join(dir, 'hook.json');
  let state = {};
  try { state = JSON.parse(fs.readFileSync(mark, 'utf8')); } catch { /* 首次 */ }
  const hash = `opencode:brief:${sid}:${v.meta.builtAt}`;
  if (state.briefHash === hash) return { skip: 'same-brief' };
  state.briefHash = hash;
  fs.writeFileSync(mark, JSON.stringify(state, null, 1));
  log({ event: 'opencode.brief', session: sid, action: 'inject', chars: text.length });
  return { text, sid };
}

/** 收尾检查：只核对「有没有未分析素材 + 本轮有真人消息」，不写综述、不替 agent 下结论。
 *  返回的 text 是给**后台会话**的指令（带 [convledger-internal] 哨兵），由插件开新会话发送。 */
export function closeoutForOpencode({ sid: prefix } = {}) {
  const sid = resolveId(prefix);
  if (!sid) return { skip: 'no-session' };
  // 后台会话自我排除：登记表命中、或投影第一屏就带哨兵的，一律不派，避免无限增殖。
  if (isInternal(STORE, sid)) return { skip: 'internal-session' };
  const file = sourceFileFor(sid);
  if (!file) return { skip: 'no-projection' };
  try {
    const head = fs.readFileSync(file).subarray(0, 8192).toString('utf8');
    if (head.includes('convledger-internal')) return { skip: 'internal-session' };
  } catch { /* 读不到头部就按正常会话继续，下面的 freeze 会兜错 */ }
  let ledger;
  try {
    // 收尾时账本可能还没建（新会话/子代理会话）：先建再读，否则永远 no-ledger。
    ensureLedger(sid, file);
    ledger = loadLedger(STORE, sid).ledger;
  } catch (e) { return { skip: `build-failed:${String(e?.message ?? e).split('\n')[0]}` }; }
  if (!ledger.cwd) return { skip: 'no-cwd' };
  const key = projectKey(ledger.cwd);
  let state;
  try { state = readState(STORE, key).state; } catch { return { skip: 'state-unreadable' }; }
  const from = state.checkpoints?.[sid]?.analyzedThrough ?? 0;
  const frozen = freezeSource({ sourceFile: file, runner: ledger.runner }, { fromByte: from });
  if (!frozen.file || frozen.toByte <= from) return { skip: 'no-new-material' };
  const raw = fs.readFileSync(file).subarray(frozen.fromByte, frozen.toByte).toString('utf8');
  let human = null, humanTurns = 0;
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); if (o.type === 'user' && o.humanInput) { human = o.uuid ?? 'unnamed'; humanTurns++; } } catch { /* 坏行交给 prepare */ }
  }
  if (!human) return { skip: 'no-human-message' };
  const markFile = path.join(STORE, sid, 'closeout-prompt.json');
  let mark = null;
  try { mark = JSON.parse(fs.readFileSync(markFile, 'utf8')); } catch { mark = null; }
  if (mark && mark.human === human && mark.byte >= frozen.toByte) return { skip: 'already-prompted' };
  const remaining = (frozen.records ?? []).length;
  let unitCount = 0;
  try { unitCount = materialUnits(frozen, { runner: ledger.runner, budget: Number.MAX_SAFE_INTEGER }).units.length; } catch { /* 统计失败不挡派发 */ }
  let extra = '';
  try {
    const o = outstandingFor({ storeRoot: STORE, sessionId: sid, cwd: ledger.cwd });
    if (o.items.length) extra = `\n链路欠项：${o.items.slice(0, 4).join('；')}${o.items.length > 4 ? '…' : ''}。能补就补；补不动就在回执里如实留。`;
  } catch { /* 自检失败不影响收尾提示 */ }
  const build = !state.tasks?.length
    ? `项目还没有任务表，先用 localKey 建首批任务再更新。`
    : '';
  const text = `[convledger-internal] 这是 convledger 的后台收尾会话，不要向用户复述聊天。`
    + `本会话（${sid.slice(0, 8)}）自上次收尾后有 ${humanTurns} 条真人消息、过滤后 ${unitCount} 个有效素材单元（原始 ${remaining} 行；工具回执、读/搜/运行类调用与控制/附件记录已排除）。`
    + `按顺序做：1) node "${CLI}" sync --prepare --project ${key} --session ${sid.slice(0, 8)}；`
    + `2) 按素材写 {batchId, baseRevision, taskChanges[], events[], candidates[], dispositions[]}，再 node "${CLI}" sync --put -；`
    + `${build}没有项目变化就逐条标 no-change，不要编造进度。`
    + extra;
  fs.writeFileSync(markFile, JSON.stringify({ at: new Date().toISOString(), byte: frozen.toByte, human }, null, 1));
  log({ event: 'opencode.closeout', session: sid, action: 'dispatch', remaining });
  return { text, sid, remaining };
}

/** 前台补账：补账工（OpenCode）自己的前台会话来取任务。插件拿到文本后用
 *  ctx.session.prompt 注入同一段可见会话，绝不 headless 代跑（RULES §19）。 */
export function bookkeeperForOpencode({ sid: workerSid = null } = {}) {
  const task = takeBookkeeperTask(STORE, 'opencode');
  if (!task) return { skip: 'no-task' };
  markBookkeeperRunning(STORE, 'opencode', task, workerSid);
  log({ event: 'opencode.bookkeeper', session: task.sid8, worker: workerSid, action: 'front-take', items: task.items });
  return { text: task.brief, sid: task.sid };
}

/** 定时器主动取单：不等用户发消息，补账工常驻会话自己把队列里的 brief 取走。
 *  与 execution.succeeded 那条路径共用 takeBookkeeperTask 的原子取单，谁抢到谁注入，不会双份。
 *  running/paused 时不取，避免上一轮还没收口又塞一份进去。 */
export function pumpForOpencode({ sid = null } = {}) {
  if (!sid) return { skip: 'no-worker' };
  // 换档后不再取：opencode 不是补账工就别烧它的额度
  if (!bookkeeperHosts(readPrefs(STORE)).includes('opencode')) return { skip: 'bk-not-host' };
  const st = readBookkeeperState(STORE);
  if (st.state === 'running') return { skip: 'bk-running' };
  if (st.state === 'paused' && !pauseExpired(st)) return { skip: 'bk-paused' };
  const task = takeBookkeeperTask(STORE, 'opencode');
  if (!task) return { skip: 'no-task' };
  markBookkeeperRunning(STORE, 'opencode', task, sid);
  log({ event: 'opencode.bookkeeper', session: task.sid8, worker: sid, action: 'pump-take', items: task.items });
  return { text: task.brief, sid: task.sid };
}

/** 常驻补账会话登记：get 读当前落点；pin 用户指定；clear 会话没了就清掉重建。 */
export function bookkeeperWorkerCommand(args = []) {
  const sub = args[0];
  const i = args.indexOf('--session');
  const sid = i > -1 ? args[i + 1] : null;
  if (sub === 'get') {
    // 必须本机 opencode 仍是补账工：换了档位就不再往旧会话注入
    if (!bookkeeperHosts(readPrefs(STORE)).includes('opencode')) return { skip: 'bk-not-host' };
    let w = readBookkeeperWorker(STORE);
    if (!w.sid) {
      // 迁移老装：状态里已有接过单的那段会话，直接认作常驻补账会话，不用用户再发消息
      const seeded = readBookkeeperState(STORE).workerSid;
      if (seeded) w = writeBookkeeperWorker(STORE, { host: 'opencode', sid: seeded, mode: 'auto' }) || w;
    }
    if (!w.sid) return { skip: 'no-worker' };
    return { text: w.sid, sid: w.sid, mode: w.mode };
  }
  if (sub === 'pin') {
    if (!sid) return { skip: 'no-session' };
    writeBookkeeperWorker(STORE, { host: 'opencode', sid, mode: 'pinned' });
    log({ event: 'opencode.bookkeeper', session: sid, action: 'worker-pin' });
    return { text: sid, sid };
  }
  if (sub === 'clear') {
    clearBookkeeperWorker(STORE);
    log({ event: 'opencode.bookkeeper', action: 'worker-clear' });
    return { text: 'cleared' };
  }
  return { skip: 'bad-worker-command' };
}

/** 注入失败兜底：常驻会话没了 / prompt 抛错时，别让任务卡在 running。
 *  清掉常驻登记让下轮重建，直接收口触发 B1 复查重新派——这笔 brief 丢了但欠项还在，不会真漏。 */
export function abortBookkeeperForOpencode({ sid = null } = {}) {
  clearBookkeeperWorker(STORE);
  const st = readBookkeeperState(STORE);
  if (st.state !== 'running') return { skip: 'bk-not-running' };
  const f = finishBookkeeperRound(STORE, { cur: st });
  log({ event: 'opencode.bookkeeper', session: sid, action: 'front-abort', remaining: f?.remaining ?? null });
  return { text: 'aborted' };
}

/** 补账工自己那轮会话跑完后的收口：落 idle + B1 复查欠项。没有这一步，
 *  OpenCode 说「本轮结束」但状态一直 running，面板假「正在补」、新欠项被 bk-running 挡 10 分钟。
 *  只认接单时的 workerSid，别的会话结束不误收。 */
export function finishBookkeeperForOpencode({ sid = null, now = Date.now() } = {}) {
  const st = readBookkeeperState(STORE);
  if (st.state !== 'running' || st.host !== 'opencode') return { skip: 'bk-not-running' };
  if (st.workerSid && sid && st.workerSid !== sid) return { skip: 'bk-other-worker' };
  // 接单瞬间注入 brief 本身会再触发一次 execution.succeeded；那时补账命令还没跑，
  // 收口只会让状态虚转并重复派活。留最小窗口，让真正的补账先跑起来。
  if (st.at && (now - Date.parse(st.at)) < BK_FINISH_GRACE_MS) {
    log({ event: 'opencode.bookkeeper', session: sid, action: 'front-finish-skip', reason: 'bk-too-early' });
    return { skip: 'bk-too-early' };
  }
  const f = finishBookkeeperRound(STORE, { cur: st });
  log({ event: 'opencode.bookkeeper', session: sid, action: 'front-finish',
    skip: f?.skip || null, remaining: f?.remaining ?? null, chain: f?.chain ?? null });
  return { text: 'finish', sid };
}

function main() {
  const args = process.argv.slice(2);
  const mode = args[0];
  const i = args.indexOf('--session');
  const sid = i > -1 ? args[i + 1] : null;
  const needsSession = ['brief', 'closeout', 'bookkeeper-finish', 'pump'];
  if (!mode || (needsSession.includes(mode) && !sid)) {
    process.stderr.write('用法: node hooks/opencode.mjs brief|closeout|bookkeeper-finish|bookkeeper-abort|pump --session <ses_…> | bookkeeper [--session <ses_…>] | bookkeeper-worker get|pin|clear [--session <ses_…>]\n');
    process.exit(1);
  }
  const out = mode === 'brief' ? briefForOpencode({ sid })
    : mode === 'bookkeeper' ? bookkeeperForOpencode({ sid })
      : mode === 'bookkeeper-finish' ? finishBookkeeperForOpencode({ sid })
        : mode === 'bookkeeper-abort' ? abortBookkeeperForOpencode({ sid })
          : mode === 'pump' ? pumpForOpencode({ sid })
            : mode === 'bookkeeper-worker' ? bookkeeperWorkerCommand(args.slice(1))
              : closeoutForOpencode({ sid });
  if (out.skip) { log({ action: 'skip', reason: out.skip, mode, session: sid }); return; }
  process.stdout.write(out.text + '\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) main();
