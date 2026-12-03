// LLM 调用留痕：页面「设置」里用真实调用结果回答「这条 key 的模型到底能不能用、
// 后台是不是正在跑」。只记结果，不记 key/apiKey；文件在 store 下，已被 gitignore。
import fs from 'node:fs';
import path from 'node:path';

const FILE = 'llm-status.json';
const LOCK_FRESH_MS = 10 * 60 * 1000;

const clean = (s, n = 200) => String(s ?? '')
  .replace(/sk-[A-Za-z0-9_-]{6,}/g, 'sk-…')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, n);

function fileOf(root) { return path.join(root, FILE); }

export function readLlmStatus(root) {
  try {
    const j = JSON.parse(fs.readFileSync(fileOf(root), 'utf8'));
    return j && typeof j === 'object' ? j : {};
  } catch { return {}; }
}

/** 成功/失败都记：last 给页面显示，models 给模型小圆点，calls 给累计数。
 *  narrow 的探活（只测钥匙串里某一条）只记这条的成败，不替全局宣布断供。 */
export function recordLlmCall(root, { ok, ms = 0, model = '', endpoint = '', purpose = '补账', error = '', reply = '', attempts = [], eligible = null, pool = null, narrow = false } = {}) {
  if (!root) return;
  const at = new Date().toISOString();
  const cur = readLlmStatus(root);
  const last = {
    ok: !!ok,
    at,
    ms: Math.max(0, Number(ms) || 0),
    model: clean(model, 80),
    endpoint: clean(endpoint, 120),
    purpose: clean(purpose, 20),
    error: ok ? '' : clean(error, 800),
    reply: ok ? clean(reply, 40) : '',
    attempts: (Array.isArray(attempts) ? attempts : []).slice(0, 200).map((a) => ({
      endpoint: clean(a.endpoint, 120), model: clean(a.model, 80), ok: !!a.ok,
      status: Number(a.status) || 0, ms: Math.max(0, Number(a.ms) || 0),
      withdrawn: !!a.withdrawn, error: clean(a.error, 300),
    })),
  };
  if (typeof eligible === 'boolean') last.eligible = eligible;
  const models = { ...(cur.models && typeof cur.models === 'object' ? cur.models : {}) };
  for (const a of last.attempts) {
    if (!a.model) continue;
    models[a.model] = { ok: a.ok, at, ms: a.ms, purpose: last.purpose, error: a.error,
      endpoint: a.endpoint, withdrawn: a.withdrawn };
  }
  if (last.model && !last.attempts.length) models[last.model] = { ok: last.ok, at, ms: last.ms, purpose: last.purpose, error: last.error };
  const calls = {
    total: Number(cur.calls?.total ?? 0) + 1,
    ok: Number(cur.calls?.ok ?? 0) + (ok ? 1 : 0),
    fail: Number(cur.calls?.fail ?? 0) + (ok ? 0 : 1),
  };
  // 断供状态：一次真实调用把所有接口与模型都试败才记；任意一次真实成功就清。
  // 测试通在昂贵模型上不能算恢复（allowExpensive 只给显式探活），否则页面刚说
  // 「不可用」又被测试结果洗白，后台下一次照样全失败。
  const prev = cur.outage && typeof cur.outage === 'object' ? cur.outage : null;
  let outage = prev;
  if (!ok && last.attempts.length && !narrow) {
    const failed = last.attempts.filter((a) => !a.ok);
    const triedModels = [...new Set(failed.map((a) => a.model).filter(Boolean))];
    const triedEndpoints = [...new Set(failed.map((a) => a.endpoint).filter(Boolean))];
    const poolStats = pool && typeof pool === 'object'
      ? { endpoints: Math.max(0, Number(pool.endpoints) || 0), models: Math.max(0, Number(pool.models) || 0) }
      : null;
    // 只试了一个接口的临时配置也要把「当前配置只有这么多」写出来，
    // 否则用户会把一次单接口探活误读成「所有已接接口都不可用」。
    const scope = poolStats && poolStats.endpoints
      ? `（当前配置 ${poolStats.models} 个模型 / ${poolStats.endpoints} 个接口）`
      : '';
    outage = {
      since: prev?.since || at,
      at,
      models: triedModels.length,
      endpoints: triedEndpoints,
      ...(poolStats ? { pool: poolStats } : {}),
      error: clean(last.error, 800),
      attempts: failed.slice(0, 40).map((a) => ({
        endpoint: a.endpoint, model: a.model, status: a.status,
        withdrawn: a.withdrawn, error: a.error,
      })),
      text: `模型全部不可用：已试 ${triedModels.length} 个模型 / ${triedEndpoints.length} 个接口${scope}`,
    };
  } else if (ok && !(last.purpose === '测试' && last.eligible === false)) {
    outage = null;
  }
  const out = { schema: 1, updatedAt: at, last, models, calls, outage };
  try {
    fs.mkdirSync(root, { recursive: true });
    const tmp = `${fileOf(root)}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(out, null, 1));
    fs.renameSync(tmp, fileOf(root));
  } catch { /* 留痕写不了不影响调用本身 */ }
}

/** 还在跑的后台补账：锁文件每轮 touch，10 分钟内有更新才算。 */
export function closeoutLocks(root) {
  try {
    const now = Date.now();
    return fs.readdirSync(root)
      .filter((f) => /^closeout-[0-9a-f]{8}\.lock$/.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(root, f));
        return { session: f.slice(9, 17), since: st.mtime.toISOString(), ageSec: Math.round((now - st.mtimeMs) / 1000) };
      })
      .filter((x) => x.ageSec * 1000 < LOCK_FRESH_MS)
      .sort((a, b) => a.ageSec - b.ageSec);
  } catch { return []; }
}

/** 最近一次后台补账的结果文件（成功写得几项、失败在哪）。 */
export function lastCloseout(root, sessionId = null) {
  try {
    let best = null;
    let bestMs = 0;
    const wanted = sessionId ? String(sessionId).slice(0, 8) : null;
    for (const f of fs.readdirSync(root)) {
      if (!/^closeout-result-[0-9a-f]{8}\.json$/.test(f)) continue;
      if (wanted && f.slice(16, 24) !== wanted) continue;
      const st = fs.statSync(path.join(root, f));
      if (st.mtimeMs > bestMs) { bestMs = st.mtimeMs; best = f; }
    }
    if (!best) return null;
    const o = JSON.parse(fs.readFileSync(path.join(root, best), 'utf8'));
    return {
      session: best.slice(16, 24),
      at: o.at ?? null,
      written: Number(o.written ?? 0),
      done: !!o.done,
      error: clean(o.error || (Array.isArray(o.failures) ? o.failures.join('；') : ''), 800),
      failures: Array.isArray(o.failures) ? o.failures.slice(0, 8).map((x) => clean(x, 500)) : [],
    };
  } catch { return null; }
}

/** 当前断供快照；没有或已恢复返回 null。 */
export function readLlmOutage(root) {
  const o = readLlmStatus(root).outage;
  return o && typeof o === 'object' ? o : null;
}

/** 页面用的一份快照：上次调用 + 每个模型的结果 + 后台是否在跑 + 上次补账结果。 */
export function liveStatus(root) {
  const st = readLlmStatus(root);
  return {
    at: new Date().toISOString(),
    last: st.last ?? null,
    models: st.models && typeof st.models === 'object' ? st.models : {},
    calls: st.calls ?? null,
    running: closeoutLocks(root),
    lastCloseout: lastCloseout(root),
    outage: st.outage && typeof st.outage === 'object' ? st.outage : null,
  };
}
