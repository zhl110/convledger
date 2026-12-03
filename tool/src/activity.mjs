// 看板顶部「正在更新最新信息」的细活动来源：追加式活动表（JSONL）。
//
// 纪律：
//   - 只追加、不覆盖用户数据；只保留最近 N 条（环形裁剪），超时的条目读的时候不算「正在做」；
//   - 活动表存在 tool/out/activity.jsonl（派生数据，不进 Git），读不到就回空，不阻塞看板；
//   - 纯函数式：read/write 都可注入 fs 与 now，便于自测。
import fs from 'node:fs';
import path from 'node:path';

export const ACTIVITY_TTL_MS = 10 * 60 * 1000;   // 超过 10 分钟没心跳就不算「正在做」
export const ACTIVITY_KEEP = 50;
export const KINDS = ['worker', 'closeout', 'hook'];

export const activityFile = (toolRoot) => path.join(toolRoot, 'out', 'activity.jsonl');

const str = (v) => String(v ?? '').trim();
const valid = (r) => r && typeof r === 'object' && KINDS.includes(r.kind) && Number.isFinite(Date.parse(r.at || ''));

function tailJsonl(file, fsApi) {
  try {
    return String(fsApi.readFileSync(file, 'utf8')).split('\n').filter(Boolean)
      .map((line) => { try { return JSON.parse(line); } catch { return null; } })
      .filter(valid);
  } catch { return []; }
}

/** 读当前活跃活动：过滤过期、按 kind+host+detail 去重取最新一条，最近在前。 */
export function readActivities({ toolRoot, fsApi = fs, now = Date.now(), ttlMs = ACTIVITY_TTL_MS } = {}) {
  if (!toolRoot) return [];
  const rows = tailJsonl(activityFile(toolRoot), fsApi);
  const fresh = rows.filter((r) => now - Date.parse(r.at) <= ttlMs);
  const seen = new Set();
  const out = [];
  for (const r of fresh.reverse()) {
    const key = `${r.kind}|${r.host || ''}|${r.detail || ''}|${r.session || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      at: r.at, kind: r.kind, host: str(r.host) || null,
      detail: str(r.detail) || '更新中', session: str(r.session) || null,
    });
  }
  return out.slice(0, 20);
}

/**
 * 清掉某次补账留下的活动：活动表是派生数据，补账结束（含失败）后那一串「正在补 X」
 * 就不再成立，必须当场撤掉，不能靠 10 分钟 TTL 慢慢过期——否则 host 早关了还挂着
 * 「Qoder 正在补用户画像」。只删自己 session 的行，别人的活动不动。
 */
export function clearActivities({ toolRoot, session, fsApi = fs } = {}) {
  if (!toolRoot || !session) return { ok: false, error: '缺 toolRoot 或 session' };
  const file = activityFile(toolRoot);
  try {
    const rows = tailJsonl(file, fsApi);
    const keep = rows.filter((r) => str(r.session) !== str(session));
    const tmp = `${file}.${process.pid}.tmp`;
    fsApi.writeFileSync(tmp, keep.length ? keep.map((r) => JSON.stringify(r)).join('\n') + '\n' : '');
    fsApi.renameSync(tmp, file);
    return { ok: true, removed: rows.length - keep.length };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}

/** 追加一条活动；同键的旧活动由读取端按最新去重，不需要在写端改文件。 */
export function writeActivity({ toolRoot, fsApi = fs, now = Date.now(), kind, host = null, detail = '', session = null } = {}) {
  if (!toolRoot || !KINDS.includes(kind)) return { ok: false, error: '缺 toolRoot 或 kind 非法' };
  const file = activityFile(toolRoot);
  const entry = { at: new Date(now).toISOString(), kind, host: str(host) || null, detail: str(detail).slice(0, 120), session: str(session) || null };
  try {
    fsApi.mkdirSync(path.dirname(file), { recursive: true });
    const rows = tailJsonl(file, fsApi).filter((r) => now - Date.parse(r.at) <= ACTIVITY_TTL_MS);
    rows.push(entry);
    const keep = rows.slice(-ACTIVITY_KEEP);
    const tmp = `${file}.${process.pid}.tmp`;
    fsApi.writeFileSync(tmp, keep.map((r) => JSON.stringify(r)).join('\n') + '\n');
    fsApi.renameSync(tmp, file);
    return { ok: true, entry };
  } catch (e) { return { ok: false, error: String(e?.message ?? e) }; }
}
