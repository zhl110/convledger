// 错误守卫：把「已经犯过的错」记成可判定的签名，再撞上时提示换办法。
//
// 与其它表的边界（PRD-guards §4）：
//   - 独立文件：out/projects/<键>/guards.json、out/user/guards.json；
//   - 不写 summaries / phases / claims / memories，也不改它们的 schema；
//   - 匹配是纯函数，不调模型；命中计数写自己的表。
// 路径口径与 state-io（项目）和 memories（用户表）一致，但不 import 它们，保持故障隔离。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { tok } from './lib.mjs';

export const GUARD_SCHEMA = 'convledger-guards/1';
export const GUARD_LIMITS = { MAX_ACTIVE: 50, MAX_PROMPT: 3, PROMPT_TOK: 200, ALERT_TOK: 150 };
export const SEVERITIES = ['warn', 'hard'];
export const FEEDBACK_OUTCOMES = ['fixed', 'not-applicable', 'different-cause', 'expected'];

const projectsDir = (root) => path.resolve(root, '..', 'projects');
export const guardsDir = (root, key) => path.join(projectsDir(root), key);
export const guardsFile = (root, key) => path.join(guardsDir(root, key), 'guards.json');
export const userGuardsFile = (root) => path.resolve(root, '..', 'user', 'guards.json');
export const summaryFile = (root) => path.join(root, 'guards-summary.json');

const str = (v) => String(v ?? '').trim();
const arr = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

function readDoc(file, scope = 'project') {
  if (!fs.existsSync(file)) return { schema: GUARD_SCHEMA, scope, entries: [], existed: false, corrupt: false };
  try {
    const p = JSON.parse(fs.readFileSync(file, 'utf8'));
    const entries = (Array.isArray(p?.entries) ? p.entries : []).map((e) => ({ ...e, scope }));
    return { schema: GUARD_SCHEMA, scope, entries, existed: true, corrupt: p?.schema !== GUARD_SCHEMA };
  } catch {
    return { schema: GUARD_SCHEMA, scope, entries: [], existed: true, corrupt: true };
  }
}

function writeDoc(file, scope, entries) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  const body = JSON.stringify({ schema: GUARD_SCHEMA, scope, updatedAt: new Date().toISOString(), entries }, null, 1);
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, body); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  return file;
}

export function readGuards(root, projectKey) {
  return readDoc(guardsFile(root, projectKey), 'project');
}
export function readUserGuards(root) {
  return readDoc(userGuardsFile(root), 'user');
}

/** 项目表 + 用户表合并；同签名用户表优先，项目表保留但不重复注入。 */
export function readAllGuards(root, projectKey) {
  const user = readUserGuards(root).entries.map((e) => ({ ...e, scope: 'user' }));
  const project = readGuards(root, projectKey).entries.map((e) => ({ ...e, scope: 'project' }));
  const seen = new Set(user.map((e) => guardSignature(e)));
  return [...user, ...project.filter((e) => !seen.has(guardSignature(e)))];
}

/** 错题本页要看的跨项目守卫：用户表一次，项目表按项目名标注；同签名用户表优先。 */
export function readAllGuardsAcrossProjects(root, { all = false } = {}) {
  const rows = [];
  const user = readUserGuards(root).entries.map((e) => ({ ...e, scope: 'user', project: null, projectName: '全局' }));
  rows.push(...user);
  const seen = new Set(user.map((e) => guardSignature(e)));
  let dirs = [];
  try { dirs = fs.readdirSync(projectsDir(root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
  catch { dirs = []; }
  for (const key of dirs.slice(0, 500)) {
    let name = key;
    try { name = JSON.parse(fs.readFileSync(path.join(projectsDir(root), key, 'project.json'), 'utf8')).name || key; } catch { /* 用键 */ }
    for (const e of readGuards(root, key).entries) {
      const sig = guardSignature(e);
      if (seen.has(sig)) continue;
      rows.push({ ...e, scope: 'project', project: key, projectName: name });
    }
  }
  return rows.filter((e) => all || e.status !== 'retired');
}

const reOf = (s) => { try { return new RegExp(String(s), 'i'); } catch { return null; } };

function globRe(glob) {
  const g = str(glob).replace(/\\/g, '/');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        // `**/x` 要能匹配 x 与 a/b/x：前面的目录段零个或多个。
        if (g[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
        else { re += '.*'; i++; }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
}

const normPath = (p) => str(p).replace(/\\/g, '/');

export function guardSignature(g) {
  const w = g?.when ?? {};
  const nw = g?.notWhen ?? {};
  const key = {
    tools: arr(w.tools).map((s) => s.toLowerCase()).sort(),
    pathGlobs: arr(w.pathGlobs).map(normPath).sort(),
    commandPatterns: arr(w.commandPatterns).sort(),
    keywords: arr(w.keywords).sort(),
    symptom: arr(g?.symptom?.patterns).sort(),
    errorNorm: str(g?.error?.norm),
    notWhen: {
      tools: arr(nw.tools).map((s) => s.toLowerCase()).sort(),
      pathGlobs: arr(nw.pathGlobs).map(normPath).sort(),
      commandPatterns: arr(nw.commandPatterns).sort(),
      keywords: arr(nw.keywords).sort(),
    },
  };
  return crypto.createHash('sha256').update(JSON.stringify(key)).digest('hex').slice(0, 16);
}

/** 单条过闸：fix 必填且是动作；when 至少一维；触发必须可判定；锚点或用户口述来源。 */
export function validateGuard(input) {
  const errors = [];
  const g = input && typeof input === 'object' ? input : {};
  const title = str(g.title);
  if (title.length < 2 || title.length > 60) errors.push('title 要 2–60 字');
  const fix = str(g.fix);
  if (fix.length < 4 || fix.length > 200) errors.push('fix 要 4–200 字，写清动作（不许「小心一点」）');
  if (/^(注意|小心|谨慎|谨慎一点)/.test(fix) && fix.length < 12) errors.push('fix 只写了提醒，没有可执行动作');

  const basis = str(g.basis || 'model');
  if (basis !== 'model' && basis !== 'user') errors.push('basis 要是 model 或 user');

  const when = g.when ?? {};
  const tools = arr(when.tools), pathGlobs = arr(when.pathGlobs);
  const commandPatterns = arr(when.commandPatterns), keywords = arr(when.keywords);
  if (!tools.length && !pathGlobs.length && !commandPatterns.length && !keywords.length) {
    errors.push('when 至少给一个匹配维度（tools / pathGlobs / commandPatterns / keywords）');
  }
  for (const p of commandPatterns) if (!reOf(p)) errors.push(`commandPatterns 不是合法正则：${p}`);
  for (const p of pathGlobs) { try { globRe(p); } catch { errors.push(`pathGlobs 不合法：${p}`); } }

  const symptom = arr(g.symptom?.patterns);
  for (const p of symptom) {
    if (!reOf(p)) errors.push(`symptom 不是合法正则：${p}`);
    // 泛词会命中所有报错：至少要有一个稳定字面量/错误码，或用户明确口述。
    const literal = p.replace(/[\\^$.*+?()[\]{}|]/g, '').trim();
    if (basis !== 'user' && literal.length < 4 && !/^\d{3}$/.test(literal) && !/[A-Za-z_-]{2,}\d{2,}/.test(p)) {
      errors.push(`symptom 太泛：${p}（要 ≥4 字稳定字面量或错误码）`);
    }
  }
  if (!symptom.length && !commandPatterns.length && !pathGlobs.length && basis !== 'user') {
    errors.push('至少要有 symptom / commandPatterns / pathGlobs 之一：光靠关键词会误报');
  }

  const nw = g.notWhen && typeof g.notWhen === 'object' ? g.notWhen : {};
  const nwTools = arr(nw.tools), nwPaths = arr(nw.pathGlobs), nwCmds = arr(nw.commandPatterns), nwKeys = arr(nw.keywords);
  for (const p of nwCmds) if (!reOf(p)) errors.push(`notWhen.commandPatterns 不是合法正则：${p}`);
  for (const p of nwPaths) { try { globRe(p); } catch { errors.push(`notWhen.pathGlobs 不合法：${p}`); } }
  const notWhen = (nwTools.length || nwPaths.length || nwCmds.length || nwKeys.length)
    ? { tools: nwTools, pathGlobs: nwPaths, commandPatterns: nwCmds, keywords: nwKeys }
    : null;

  let useInstead = null;
  if (g.useInstead && typeof g.useInstead === 'object') {
    const tool = str(g.useInstead.tool), command = str(g.useInstead.command), noteStr = str(g.useInstead.note);
    if (!tool && !command && !noteStr) errors.push('useInstead 至少要 tool / command / note 之一');
    if (command && command.length > 200) errors.push('useInstead.command 要 ≤200 字');
    if (/^(注意|小心|谨慎|用正确方式)/.test(command) && command.length < 12) errors.push('useInstead.command 只写了提醒，没有可执行写法');
    if (tool || command || noteStr) useInstead = { tool: tool || null, command: command || null, note: noteStr || null };
  }

  const error = g.error && typeof g.error === 'object'
    ? { class: str(g.error.class) || null, norm: str(g.error.norm) || null }
    : null;

  const severity = str(g.severity || 'warn');
  if (!SEVERITIES.includes(severity)) errors.push(`severity 要是 ${SEVERITIES.join(' / ')}`);
  const anchors = Array.isArray(g.anchors) ? g.anchors.filter((a) => a && str(a.session) && str(a.seg)) : [];
  if (!anchors.length && basis !== 'user') errors.push('锚点必填（session + seg）；用户口述来源才可空');
  if (g.id != null && !/^G\d{3}$/.test(str(g.id))) errors.push('id 要形如 G001');

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    entry: {
      id: str(g.id) || null,
      title,
      when: { tools, pathGlobs, commandPatterns, keywords },
      notWhen,
      symptom: { patterns: symptom },
      error,
      useInstead,
      fix,
      anchors: anchors.map((a) => ({ session: str(a.session), seg: str(a.seg), hash: str(a.hash || '') })),
      exceptions: Array.isArray(g.exceptions) ? g.exceptions : [],
      fixVariants: [],
      severity,
      basis,
      source: str(g.source || (basis === 'user' ? 'user' : 'manual')),
      status: 'active',
      hits: 0, avoided: 0, lastHit: null, lastCtx: null, hitSessions: [],
      falsePositive: 0, falsePositiveSessions: [], mismatch: 0, needsReview: false,
      permanent: false, candidatePermanent: false, scope: 'project',
      createdAt: new Date().toISOString(),
    },
  };
}

const nextId = (entries) => {
  let max = 0;
  for (const e of entries) {
    const m = /^G(\d{3})$/.exec(str(e?.id));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `G${String(max + 1).padStart(3, '0')}`;
};

/** 整批过闸 + 按签名去重 + 单项目上限；一条不过整批不写。 */
export function putGuards(root, projectKey, entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (!list.length) return { ok: false, errors: ['守卫是空的：要 {"entries":[…]}}'], entries: [] };
  const doc = readGuards(root, projectKey);
  if (doc.corrupt) return { ok: false, errors: [`${guardsFile(root, projectKey)} 损坏，拒绝覆盖`], entries: doc.entries };
  const working = doc.entries.map((e) => ({ ...e }));
  const errors = [];
  const added = [], revised = [];
  for (const raw of list) {
    const v = validateGuard(raw);
    if (!v.ok) { errors.push(...v.errors); continue; }
    const sig = guardSignature(v.entry);
    const hit = working.find((e) => guardSignature(e) === sig);
    if (hit) {
      const oldUse = hit.useInstead?.command || hit.useInstead?.note || null;
      const newUse = v.entry.useInstead?.command || v.entry.useInstead?.note || null;
      let variants = Array.isArray(hit.fixVariants) ? [...hit.fixVariants] : [];
      let ambiguous = false;
      if (oldUse && newUse && oldUse !== newUse) {
        ambiguous = true;
        variants.push(
          { useInstead: hit.useInstead, at: hit.createdAt || new Date().toISOString() },
          { useInstead: v.entry.useInstead, at: v.entry.createdAt },
        );
        const seen = new Set();
        variants = variants.filter((x) => { const k = JSON.stringify(x.useInstead); if (seen.has(k)) return false; seen.add(k); return true; });
      }
      const patch = {
        ...hit, ...v.entry, id: hit.id,
        hits: hit.hits ?? 0, avoided: hit.avoided ?? 0, createdAt: hit.createdAt,
        lastHit: hit.lastHit ?? null, lastCtx: hit.lastCtx ?? null, hitSessions: hit.hitSessions ?? [],
        falsePositive: hit.falsePositive ?? 0, falsePositiveSessions: hit.falsePositiveSessions ?? [],
        mismatch: hit.mismatch ?? 0, needsReview: ambiguous ? true : (hit.needsReview ?? false),
        permanent: hit.permanent ?? false, candidatePermanent: hit.candidatePermanent ?? false, scope: hit.scope ?? 'project',
        exceptions: Array.isArray(raw.exceptions) ? v.entry.exceptions : (hit.exceptions ?? []),
        useInstead: ambiguous ? hit.useInstead : v.entry.useInstead,
        fixVariants: variants,
      };
      Object.assign(hit, patch);
      revised.push(hit.id);
    } else {
      v.entry.id = v.entry.id || nextId(working);
      if (working.some((e) => e.id === v.entry.id)) { errors.push(`id ${v.entry.id} 已存在`); continue; }
      working.push(v.entry);
      added.push(v.entry.id);
    }
  }
  if (errors.length) return { ok: false, errors, entries: doc.entries };
  const active = working.filter((e) => e.status !== 'retired').length;
  if (active > GUARD_LIMITS.MAX_ACTIVE) {
    return { ok: false, errors: [`启用中的守卫 ${active} 条，超过上限 ${GUARD_LIMITS.MAX_ACTIVE}；先退役旧的`], entries: doc.entries };
  }
  const file = writeDoc(guardsFile(root, projectKey), 'project', working);
  refreshSummary(root);
  return { ok: true, errors: [], added, revised, entries: working, file };
}

/** 命中/采纳计数：只改自己的表；会话里 10 分钟去重由调用方负责。 */
export function recordHit(root, projectKey, id, { avoided = false, scope = 'project', ctx = null, session = null } = {}) {
  const file = scope === 'user' ? userGuardsFile(root) : guardsFile(root, projectKey);
  const doc = readDoc(file, scope);
  const e = doc.entries.find((x) => x.id === id);
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  if (avoided) e.avoided = (e.avoided ?? 0) + 1;
  else {
    e.hits = (e.hits ?? 0) + 1;
    e.lastHit = new Date().toISOString();
    if (session) e.hitSessions = [...new Set([...(e.hitSessions ?? []), session])];
    if ((e.hitSessions ?? []).length >= 2) e.candidatePermanent = true;
    if (ctx) e.lastCtx = {
      tool: str(ctx.tool) || null,
      path: str(ctx.path) || null,
      command: str(ctx.command).slice(0, 300) || null,
      text: str(ctx.text).slice(0, 200) || null,
    };
  }
  writeDoc(file, scope, doc.entries);
  refreshSummary(root);
  return { ok: true, entry: e };
}

export function retireGuard(root, projectKey, id) {
  const doc = readGuards(root, projectKey);
  const e = doc.entries.find((x) => x.id === id);
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  e.status = 'retired';
  e.retiredAt = new Date().toISOString();
  writeDoc(guardsFile(root, projectKey), 'project', doc.entries);
  refreshSummary(root);
  return { ok: true, entry: e, scope: 'project' };
}

/** 错题本页的退役：用户表优先，其次项目表；不改其它字段。 */
export function retireAnyGuard(root, projectKey, id) {
  let scope = 'user';
  let doc = readUserGuards(root);
  let e = doc.entries.find((x) => x.id === id);
  if (!e) {
    scope = 'project';
    doc = readGuards(root, projectKey);
    e = doc.entries.find((x) => x.id === id);
  }
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  e.status = 'retired';
  e.retiredAt = new Date().toISOString();
  writeDoc(scope === 'user' ? userGuardsFile(root) : guardsFile(root, projectKey), scope, doc.entries);
  refreshSummary(root);
  return { ok: true, entry: e, scope };
}

/** 同一签名在 ≥2 个项目出现，才允许晋升到用户表（与 memory --promote 同一口径）。 */
export function promoteGuard(root, projectKey, id) {
  const doc = readGuards(root, projectKey);
  const e = doc.entries.find((x) => x.id === id);
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  const sig = guardSignature(e);
  const sources = [];
  let dirs = [];
  try { dirs = fs.readdirSync(projectsDir(root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
  catch { dirs = []; }
  for (const key of dirs.slice(0, 500)) {
    const d = readGuards(root, key);
    if (d.entries.some((x) => guardSignature(x) === sig)) sources.push(key);
  }
  if (!sources.includes(projectKey)) sources.push(projectKey);
  const uniq = [...new Set(sources)];
  if (uniq.length < 2) return { ok: false, errors: [`同一签名只在 ${uniq.length} 个项目出现，晋升要 ≥2 个`], sources: uniq };
  const udoc = readUserGuards(root);
  const hit = udoc.entries.find((x) => guardSignature(x) === sig);
  if (hit) Object.assign(hit, { ...e, id: hit.id, basis: 'model', source: 'promote', promotedFrom: uniq, scope: 'user' });
  else udoc.entries.push({ ...e, id: nextId(udoc.entries), basis: 'model', source: 'promote', promotedFrom: uniq, scope: 'user' });
  const file = writeDoc(userGuardsFile(root), 'user', udoc.entries);
  refreshSummary(root);
  return { ok: true, sources: uniq, file };
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reasonWords = (s) => [...new Set((String(s ?? '').match(/[\p{L}\p{N}_-]{2,}/gu) || []))].slice(0, 4);

function whenFromCtx(ctx = {}) {
  const when = { tools: [], pathGlobs: [], commandPatterns: [], keywords: [] };
  if (str(ctx.tool)) when.tools = [str(ctx.tool)];
  if (str(ctx.path)) when.pathGlobs = [normPath(ctx.path)];
  if (str(ctx.command)) when.commandPatterns = [`^${escapeRe(str(ctx.command).replace(/\s+/g, ' ').trim())}$`];
  if (str(ctx.text)) when.keywords = reasonWords(ctx.text);
  return (when.tools.length || when.pathGlobs.length || when.commandPatterns.length || when.keywords.length) ? when : null;
}

function addException(e, { when = null, reason = '', by = 'agent', at = new Date().toISOString(), ctx = null } = {}) {
  const w = when || whenFromCtx(ctx) || (reasonWords(reason).length
    ? { tools: [], pathGlobs: [], commandPatterns: [], keywords: reasonWords(reason) }
    : null);
  if (!w) return false;
  const list = (e.exceptions = Array.isArray(e.exceptions) ? e.exceptions : []);
  const key = JSON.stringify(w);
  const hit = list.find((x) => JSON.stringify(x?.when) === key);
  if (hit) Object.assign(hit, { reason: str(reason), at, by });
  else list.push({ id: `X${String(list.length + 1).padStart(3, '0')}`, when: w, reason: str(reason), at, by });
  return true;
}

/** 手动永久：绕过「≥2 项目」规则，立即写用户表；同签名已有则更新。 */
export function makePermanent(root, projectKey, id) {
  const doc = readGuards(root, projectKey);
  const e = doc.entries.find((x) => x.id === id);
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  const sig = guardSignature(e);
  const udoc = readUserGuards(root);
  const hit = udoc.entries.find((x) => guardSignature(x) === sig);
  if (!hit && udoc.entries.length >= 200) return { ok: false, errors: ['用户守卫已满 200 条；先退役旧的'] };
  const at = new Date().toISOString();
  const copy = {
    ...e, id: hit?.id || nextId(udoc.entries), scope: 'user', permanent: true,
    candidatePermanent: false, source: 'manual', promotedAt: at,
    promotedFrom: [...new Set([...(e.promotedFrom || []), projectKey])],
  };
  if (hit) Object.assign(hit, copy);
  else udoc.entries.push(copy);
  const file = writeDoc(userGuardsFile(root), 'user', udoc.entries);
  refreshSummary(root);
  return { ok: true, id: copy.id, file, entry: copy };
}

/** 回执：fixed / not-applicable / different-cause / expected；误报累计到阈值就停注。 */
export function feedbackGuard(root, projectKey, id, outcome, { reason = '', ctx = null, by = 'agent', session = null } = {}) {
  if (!FEEDBACK_OUTCOMES.includes(outcome)) return { ok: false, errors: [`outcome 要是 ${FEEDBACK_OUTCOMES.join(' / ')}`] };
  let scope = 'user';
  let doc = readUserGuards(root);
  let e = doc.entries.find((x) => x.id === id);
  if (!e) {
    scope = 'project';
    doc = readGuards(root, projectKey);
    e = doc.entries.find((x) => x.id === id);
  }
  if (!e) return { ok: false, errors: [`没有守卫 ${id}`] };
  const at = new Date().toISOString();
  const useCtx = ctx || e.lastCtx || {};
  if (outcome === 'fixed') {
    e.avoided = (e.avoided ?? 0) + 1;
  } else if (outcome === 'not-applicable') {
    e.falsePositive = (e.falsePositive ?? 0) + 1;
    if (session) e.falsePositiveSessions = [...new Set([...(e.falsePositiveSessions ?? []), session])];
    addException(e, { reason, by, at, ctx: useCtx });
  } else if (outcome === 'expected') {
    addException(e, { reason: reason || '本场景应如此', by, at, ctx: useCtx });
  } else if (outcome === 'different-cause') {
    e.mismatch = (e.mismatch ?? 0) + 1;
  }
  if ((e.falsePositive ?? 0) >= 3 || new Set(e.falsePositiveSessions ?? []).size >= 2) e.needsReview = true;
  e.lastFeedback = { outcome, reason: str(reason).slice(0, 200), at, by, session };
  const file = writeDoc(scope === 'user' ? userGuardsFile(root) : guardsFile(root, projectKey), scope, doc.entries);
  refreshSummary(root);
  return { ok: true, entry: e, scope, file };
}

// tools / pathGlobs 是约束（给了就必须对），commandPatterns / keywords 是 pre 的触发器。
// 不能把两者当成「或」——否则 tools:['Bash'] 会把「已显式带编码」的安全命令也误报。
function dimsAny(w, ctx = {}) {
  if (!w) return false;
  const tool = str(ctx.tool), p = str(ctx.path), cmd = str(ctx.command);
  const hay = `${str(ctx.text)}\n${cmd}`.toLowerCase();
  if (arr(w.tools).length && tool && arr(w.tools).map((s) => s.toLowerCase()).includes(tool.toLowerCase())) return true;
  if (arr(w.pathGlobs).length && p && arr(w.pathGlobs).some((g) => { try { return globRe(g).test(normPath(p)); } catch { return false; } })) return true;
  if (arr(w.commandPatterns).length && cmd && arr(w.commandPatterns).some((r) => reOf(r)?.test(cmd))) return true;
  if (arr(w.keywords).length && arr(w.keywords).some((k) => hay.includes(k.toLowerCase()))) return true;
  return false;
}

function dimsConstraints(w, ctx) {
  if (arr(w.tools).length && str(ctx.tool)) {
    if (!arr(w.tools).map((s) => s.toLowerCase()).includes(str(ctx.tool).toLowerCase())) return false;
  }
  if (arr(w.pathGlobs).length && str(ctx.path)) {
    const p = normPath(ctx.path);
    if (!arr(w.pathGlobs).some((g) => { try { return globRe(g).test(p); } catch { return false; } })) return false;
  }
  return true;
}

function whenCheck(e, ctx, mode) {
  if (e?.status === 'retired' || e?.needsReview) return false;
  if (dimsAny(e?.notWhen, ctx)) return false;                 // 例外上下文：不提醒
  if ((e?.exceptions ?? []).some((x) => dimsAny(x?.when, ctx))) return false;  // 本场景应如此
  const w = e.when ?? {};
  if (!dimsConstraints(w, ctx)) return false;
  if (mode === 'post') return true;   // symptom / error.norm 由调用处单独判
  if (arr(w.commandPatterns).length) {
    const cmd = str(ctx.command);
    return !!cmd && arr(w.commandPatterns).some((r) => reOf(r)?.test(cmd));
  }
  if (arr(w.keywords).length) {
    const hay = `${str(ctx.text)}\n${str(ctx.command)}`.toLowerCase();
    return arr(w.keywords).some((k) => hay.includes(k.toLowerCase()));
  }
  return true;   // 只有约束：工具/路径对上就算命中
}

/**
 * 匹配：pre 看约束 + 命令/关键词；post 先看 error.norm，再退回 symptom。
 * 纯函数，正则或文件异常都不抛给调用方。
 */
export function matchGuards(entries, ctx = {}, { mode = 'pre' } = {}) {
  const out = [];
  for (const e of entries) {
    try {
      if (!whenCheck(e, ctx, mode)) continue;
      if (mode === 'pre') { out.push(e); continue; }
      const norm = str(e?.error?.norm);
      if (norm) {
        const hay = `${str(ctx.errorNorm)}\n${str(ctx.text)}`.toLowerCase();
        if (!hay.includes(norm.toLowerCase())) continue;
        out.push(e);
        continue;
      }
      const symptom = arr(e?.symptom?.patterns);
      const text = str(ctx.text);
      if (!symptom.length || !text) continue;
      if (!symptom.some((r) => reOf(r)?.test(text))) continue;
      out.push(e);
    } catch { /* 单条坏了跳过，不连坐 */ }
  }
  return out;
}

export function guardPrompt(e) {
  const at = Array.isArray(e?.anchors) ? e.anchors[0] : null;
  const symRaw = arr(e?.symptom?.patterns)[0] || str(e?.error?.norm) || '同类报错';
  const sym = String(symRaw).replace(/\\/g, '').replace(/[()[\]{}^$.*+?|]/g, '').trim().slice(0, 24) || '同类报错';
  const use = e?.useInstead?.command
    ? `${e.useInstead.tool ? e.useInstead.tool + ' · ' : ''}${e.useInstead.command}`
    : (e?.fix || '按原法继续');
  const raw = `[错题${e.id}·疑似] 若同因（${sym}）：改用 ${String(use).slice(0, 90)}。不是同因就按原法继续，并跑 convledger guard --feedback ${e.id} --outcome different-cause。原文 ${at ? `${at.session}:${at.seg}` : '—'}`;
  if (tok(raw) <= GUARD_LIMITS.ALERT_TOK) return raw;
  let s = raw;
  while (s.length > 20 && tok(s) > GUARD_LIMITS.ALERT_TOK) s = s.slice(0, Math.floor(s.length * 0.9));
  return s + '…';
}

export function guardReport(root, projectKey, { all = false } = {}) {
  const entries = readAllGuards(root, projectKey);
  const rows = entries
    .filter((e) => all || e.status !== 'retired')
    .sort((a, b) => (b.hits ?? 0) - (a.hits ?? 0));
  const total = { active: 0, retired: 0, hits: 0, avoided: 0, permanent: 0 };
  for (const e of entries) {
    if (e.status === 'retired') total.retired++; else total.active++;
    if (e.permanent) total.permanent++;
    total.hits += e.hits ?? 0;
    total.avoided += e.avoided ?? 0;
  }
  return { ...total, file: guardsFile(root, projectKey), userFile: userGuardsFile(root), entries: rows };
}

/** 给看板/features 用的小摘要；只在写操作后刷新，读的时候只读这一份。 */
export function refreshSummary(root) {
  let dirs = [];
  try { dirs = fs.readdirSync(projectsDir(root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
  catch { dirs = []; }
  let active = 0, projects = 0;
  const byProject = {};
  for (const key of dirs.slice(0, 500)) {
    const d = readGuards(root, key);
    if (d.corrupt) continue;
    const n = d.entries.filter((e) => e.status !== 'retired').length;
    if (!n) continue;
    byProject[key] = n;
    active += n;
    projects++;
  }
  const userDoc = readUserGuards(root);
  const user = userDoc.entries.filter((e) => e.status !== 'retired').length;
  const permanent = userDoc.entries.filter((e) => e.permanent && e.status !== 'retired').length;
  const doc = { schema: 'convledger-guards-summary/1', updatedAt: new Date().toISOString(), active, projects, user, permanent, byProject };
  try {
    const file = summaryFile(root);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
    fs.renameSync(tmp, file);
  } catch { /* 摘要写不出不影响守卫本体 */ }
  return doc;
}

export function readGuardSummary(root) {
  try { return JSON.parse(fs.readFileSync(summaryFile(root), 'utf8')); }
  catch { return { schema: 'convledger-guards-summary/1', active: 0, projects: 0, user: 0, permanent: 0, byProject: {} }; }
}
