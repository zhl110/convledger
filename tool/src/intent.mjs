// 意图账本：命令执行前先记「准备做什么」，执行后核销；没核销的就是卡住/中断/超时。
//
// 为什么需要（2026-11-27 用户三轮反馈）：错题本一直在事后靠工具返回的错误信号采集，
// 但下载卡住、用户手动中断、超时被杀时，工具根本没返回失败信号——信号源不存在，
// 再加多少正则也漏。意图在执行前写，信号一定存在；「结果缺失」本身就是可判的错误。
//
// 纪律：只追加、原子 rename、只留最近 N 条；派生数据不进 Git；fs/now 可注入便于自测；
// 任何读写失败都静默回空/回 false，绝不拖住 hook。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const INTENT_KEEP = 200;
export const INTENT_TTL_MS = 24 * 3600 * 1000;   // 超过一天的不算在途
export const intentFile = (toolRoot) => path.join(toolRoot, 'out', 'intent.jsonl');

const str = (v) => String(v ?? '').trim();

/** 宿主 hook 不给 tool_use_id（真机取证：只有 tool_name/tool_input/tool_response），
 *  所以用 (session, tool, 归一化命令) 的哈希当配对键。同一会话同一命令的重复调用会共用键——
 *  用队列语义：未核销的同键意图取最早一条核销，不会误伤。 */
export function intentKey({ session = null, tool = null, command = null, path: filePath = null } = {}) {
  const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const raw = [norm(session), norm(tool), norm(command), norm(filePath)].join('\u0001');
  return 'i-' + crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

function readRows(file, fsApi) {
  try {
    return String(fsApi.readFileSync(file, 'utf8')).split('\n').filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch { return null; } })
      .filter((r) => r && typeof r === 'object' && str(r.id));
  } catch { return []; }
}

function writeRows(file, rows, fsApi) {
  fsApi.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fsApi.writeFileSync(tmp, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  fsApi.renameSync(tmp, file);
}

/** PreToolUse：记一条在途意图。同 id 不重复写。 */
export function recordIntent({
  toolRoot, fsApi = fs, now = Date.now(), id, session = null, runner = null,
  cwd = null, tool = null, command = null, path: filePath = null, project = null,
} = {}) {
  if (!toolRoot) return { ok: false, error: '缺 toolRoot' };
  const key = str(id) || intentKey({ session, tool, command, path: filePath });
  try {
    const file = intentFile(toolRoot);
    const rows = readRows(file, fsApi);
    const dup = rows.find((r) => r.id === key && !r.done);
    if (dup) return { ok: true, added: false, entry: dup };   // 同键在途不重复写
    const entry = {
      id: key, at: new Date(now).toISOString(), done: false, doneAt: null, outcome: null,
      session: str(session) || null, runner: str(runner) || null, cwd: str(cwd) || null,
      tool: str(tool) || null, command: str(command).slice(0, 500) || null,
      path: str(filePath).slice(0, 500) || null, project: str(project) || null,
    };
    rows.push(entry);
    writeRows(file, rows.slice(-INTENT_KEEP), fsApi);
    return { ok: true, added: true, entry };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** PostToolUse / PostToolUseFailure：按 tool_use_id 或 (session,tool,command) 键核销。outcome = ok|failed。 */
export function finishIntent({ toolRoot, fsApi = fs, now = Date.now(), id, outcome = 'ok', ...rest } = {}) {
  if (!toolRoot) return { ok: false, error: '缺 toolRoot' };
  const key = str(id) || intentKey(rest);
  try {
    const file = intentFile(toolRoot);
    const rows = readRows(file, fsApi);
    let changed = false;
    for (const r of rows) {
      if (r.id !== key || r.done) continue;
      r.done = true;
      r.doneAt = new Date(now).toISOString();
      r.outcome = outcome === 'failed' ? 'failed' : 'ok';
      changed = true;
      break;                       // 同键只核销最早一条在途意图
    }
    if (changed) writeRows(file, rows.slice(-INTENT_KEEP), fsApi);
    return { ok: true, changed };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** Stop：扫未核销且在途的意图——这些就是「执行了但没结果」的疑似卡住/中断。 */
export function pendingIntents({ toolRoot, fsApi = fs, now = Date.now(), graceMs = 10 * 60 * 1000, sessions = null } = {}) {
  if (!toolRoot) return [];
  const rows = readRows(intentFile(toolRoot), fsApi);
  const want = sessions ? new Set(sessions.map(String)) : null;
  return rows.filter((r) => {
    if (r.done) return false;
    if (now - Date.parse(r.at) > INTENT_TTL_MS) return false;
    if (now - Date.parse(r.at) < graceMs) return false;   // 长命令宽限，避免误判
    if (want && !want.has(r.session)) return false;
    return true;
  });
}

/** 供自测/维护：清掉已核销与过期条目（不删在途意图）。 */
export function pruneIntents({ toolRoot, fsApi = fs, now = Date.now() } = {}) {
  if (!toolRoot) return { ok: false };
  try {
    const file = intentFile(toolRoot);
    const keep = readRows(file, fsApi).filter((r) => !r.done && now - Date.parse(r.at) <= INTENT_TTL_MS);
    writeRows(file, keep, fsApi);
    return { ok: true, kept: keep.length };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}
