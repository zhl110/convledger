// 补账/收尾档位：什么时候让当前会话的 agent 把综述、收尾、画像补上。
//
// 三层覆盖（从高到低，逐字段解析）：
//   ① 会话级   store/<sid>/session-prefs.json   —— 每一段对话可各自不同
//   ② Agent 级 prefs.json 的 hosts.<runner>     —— 每一家宿主可各自不同（看板卡片里调）
//   ③ 机器级   prefs.json 顶层                  —— 这台机器的兜底
//
// 不再有内置宿主默认：WorkBuddy 也不再被写死「压缩时」，要压缩时由用户自己设。
//
//   each     每轮：Stop 时只要有一块已收口缺综述 / 有收尾欠项就拦一次
//   every5   综述：攒到 5 块缺综述再拦；收尾：攒到 5 个真人回合再拦
//   compact  压缩时：Stop 不拦，只在压缩边界（PostCompact / SessionStart(source=compact)）提一次
// 综述与收尾各有一份档位（summaryCadence / closeoutCadence），互不代替。
// 工具只读档位并写进提示；综述/收尾仍由 agent 写、工具验，闸门不放宽。
import fs from 'node:fs';
import path from 'node:path';

export const SUMMARY_CADENCES = ['each', 'every5', 'compact'];
export const CLOSEOUT_CADENCES = ['each', 'every5', 'compact'];
export const PROFILE_CADENCES = ['auto', 'off'];
export const PROFILE_LABELS = { auto: '自动', off: '关' };
// 同一个 every5 在两层含义不同：综述数块，收尾数真人回合。界面上也要分开写。
export const CADENCE_LABELS = { each: '每轮', every5: '缺 5 块', compact: '压缩时' };
export const CLOSEOUT_LABELS = { each: '每轮', every5: '每 5 轮', compact: '压缩时' };
// 自动建账档位（PRD-load）：新机器接入不许把历史全跑一遍——默认一个都不后台建，
// 只在你打开某段会话时建那一段（PRD-load §2.4）。想要全量或活跃集，显式改档位。
//   off     完全不后台建，只靠打开某段会话时建那一段——默认
//   active  只建活跃集（当前在看 ∪ 源 15 分钟内还在写）里的未建账会话
//   all     旧行为：所有未建账会话都建（机器强、想要全量时才用）
export const AUTO_BUILD_MODES = ['off', 'active', 'all'];
export const AUTO_BUILD_LABELS = { off: '关', active: '只建活跃', all: '全部' };

// 前台档位（2026-11-25 用户口径「零前台」；2026-12-02 加「前台补账」）：当前对话的 Agent 要不要亲自去补账 / 收尾 / 画像。
//   off         零前台（默认）：不派给当前对话——接了模型后端由后台 closeout --auto 静默补；没接则欠项留着，不派。
//   on          老路：没接模型后端时，由当前对话的 Agent 按 hook 提示补自己的账。
//   bookkeeper  前台补账：这家单独起一段会话当补账专用 worker，用宿主自己的对话额度（不读 llm.json），
//              帮其它当前活跃的会话补账/收尾/画像。按 Agent 单独设，其他家仍可保持 off。
export const FOREGROUND_MODES = ['off', 'on', 'bookkeeper'];
export const FOREGROUND_LABELS = { off: '零前台', on: '自己补账', bookkeeper: '前台补账' };

// 错误守卫（PRD-guards）：auto 时 PostToolUse/Stop 才看命中；off 完全静默。
// 只做机器级开关——一条守卫是否该提示由签名决定，不按会话各自改。
export const GUARD_MODES = ['auto', 'off'];
export const GUARD_LABELS = { auto: '自动', off: '关' };

// 不再给单个宿主写死档位：所有宿主默认落到机器级，用户在看板设置里按 Agent 自己改。
// （2026-11-14 用户口径：WorkBuddy 也不再固定「压缩时」，需要时自己设。）
export const HOST_DEFAULTS = Object.freeze({});

const FILE = 'prefs.json';
const SESSION_FILE = 'session-prefs.json';
const SCHEMA = 'convledger-prefs/1';
const SESSION_SCHEMA = 'convledger-session-prefs/1';
const DEFAULTS = Object.freeze({ schema: SCHEMA, summaryCadence: 'each', closeoutCadence: 'each', profileCadence: 'auto', autoBuild: 'off', foreground: 'off', guards: 'auto', hosts: {}, updatedAt: null });

const pickCadence = (v, def) => (SUMMARY_CADENCES.includes(v) ? v : def);
const pickCloseout = (v, def) => (CLOSEOUT_CADENCES.includes(v) ? v : def);
const pickProfile = (v, def) => (PROFILE_CADENCES.includes(v) ? v : def);
const pickAutoBuild = (v, def) => (AUTO_BUILD_MODES.includes(v) ? v : def);
const pickForeground = (v, def) => (FOREGROUND_MODES.includes(v) ? v : def);
const pickGuards = (v, def) => (GUARD_MODES.includes(v) ? v : def);
// 旧文件只有 summaryCadence；若它曾是 compact，就把收尾也迁成 compact，保持旧行为。
const migrateCloseout = (summary, closeout) => pickCloseout(closeout, summary === 'compact' ? 'compact' : 'each');

// 前台补账工全机唯一（2026-12-02 用户定）：两家同时设 bookkeeper 会互派、抢同一份额度。
//   · 约束只落在 Agent 级 hosts：机器级 foreground 是所有家的默认值，不指定哪家出额度，不能当补账工
//     （bookkeeperHosts 本来就不认它）；会话级是单段对话覆盖，同样不产生新的额度主体。
//   · 抢占式：谁最后被设成 bookkeeper 谁留下，先前那家自动退回 off（不是报错卡住用户）。
//   · 纯函数：读侧归一化脏文件、写侧强制单选都调它，CLI / UI / 面板拿到同一口径。
export function enforceSingleBookkeeper(hosts, winner = null) {
  const all = hosts && typeof hosts === 'object' ? hosts : {};
  const bks = Object.keys(all).filter((k) => all[k] && all[k].foreground === 'bookkeeper');
  // 先移除所有 bookkeeper 标记，再把赢家加回来；赢家非法（没这家 / 没设 bookkeeper）时谁都不留。
  if (!bks.length) return { hosts: { ...all }, demoted: [] };
  const keep = bks.includes(winner) ? winner : bks[bks.length - 1];
  const next = { ...all };
  const demoted = [];
  for (const k of bks) {
    if (k === keep) continue;
    const one = { ...next[k] };
    one.foreground = 'off';
    next[k] = one;
    demoted.push(k);
  }
  return { hosts: next, demoted };
}

/** 机器级 prefs（含 Agent 级覆盖表 hosts）。 */
export function readPrefs(storeRoot) {
  const f = path.join(storeRoot, FILE);
  if (!fs.existsSync(f)) return { ...DEFAULTS, hosts: {} };
  try {
    const p = JSON.parse(fs.readFileSync(f, 'utf8'));
    const hosts = {};
    if (p && typeof p.hosts === 'object' && p.hosts) {
      for (const [k, v] of Object.entries(p.hosts)) {
        if (!v || typeof v !== 'object') continue;
        const one = {};
        if (v.summaryCadence !== undefined) one.summaryCadence = pickCadence(v.summaryCadence, undefined);
        if (v.closeoutCadence !== undefined) one.closeoutCadence = pickCloseout(v.closeoutCadence, undefined);
        if (v.profileCadence !== undefined) one.profileCadence = pickProfile(v.profileCadence, undefined);
        if (v.foreground !== undefined) one.foreground = pickForeground(v.foreground, undefined);
        if (one.summaryCadence === undefined) delete one.summaryCadence;
        if (one.closeoutCadence === undefined) delete one.closeoutCadence;
        if (one.profileCadence === undefined) delete one.profileCadence;
        if (one.foreground === undefined) delete one.foreground;
        if (Object.keys(one).length) hosts[k] = one;
      }
    }
    // 读侧兜底：历史脏文件若留了两家 bookkeeper，一律归一到一家，派活/面板拿到同一口径。
    const { hosts: safeHosts } = enforceSingleBookkeeper(hosts);
    const summaryCadence = pickCadence(p?.summaryCadence, DEFAULTS.summaryCadence);
    return {
      schema: SCHEMA,
      summaryCadence,
      closeoutCadence: migrateCloseout(summaryCadence, p?.closeoutCadence),
      profileCadence: pickProfile(p?.profileCadence, DEFAULTS.profileCadence),
      autoBuild: pickAutoBuild(p?.autoBuild, DEFAULTS.autoBuild),
      foreground: pickForeground(p?.foreground, DEFAULTS.foreground),
      guards: pickGuards(p?.guards, DEFAULTS.guards),
      hosts: safeHosts,
      updatedAt: p?.updatedAt ?? null,
    };
  } catch {
    // 坏文件按默认口径读，但把 corrupt 带回去，写入口会覆盖成合法 JSON。
    return { ...DEFAULTS, hosts: {}, corrupt: true };
  }
}

/** 只改调用方真的给了的键；未给就保留现值。返回新表，调用方负责展示。
 *  第三个参数 info 可选：若本次把某家新设为前台补账、把先前那家顶掉，往里写 demoted 列表，
 *  供 CLI / UI 回执提示——不写进 prefs.json 本体。 */
export function writePrefs(storeRoot, patch, info = null) {
  const cur = readPrefs(storeRoot);
  const next = {
    schema: SCHEMA,
    summaryCadence: cur.summaryCadence,
    closeoutCadence: cur.closeoutCadence,
    profileCadence: cur.profileCadence,
    autoBuild: cur.autoBuild,
    foreground: cur.foreground,
    guards: cur.guards,
    hosts: { ...(cur.hosts ?? {}) },
    updatedAt: null,
  };
  if (patch?.summaryCadence !== undefined) {
    const v = String(patch.summaryCadence);
    if (!SUMMARY_CADENCES.includes(v)) throw new Error(`summaryCadence 要是 ${SUMMARY_CADENCES.join(' / ')}，收到「${v}」`);
    next.summaryCadence = v;
  }
  if (patch?.closeoutCadence !== undefined) {
    const v = String(patch.closeoutCadence);
    if (!CLOSEOUT_CADENCES.includes(v)) throw new Error(`closeoutCadence 要是 ${CLOSEOUT_CADENCES.join(' / ')}，收到「${v}」`);
    next.closeoutCadence = v;
  }
  if (patch?.profileCadence !== undefined) {
    const v = String(patch.profileCadence);
    if (!PROFILE_CADENCES.includes(v)) throw new Error(`profileCadence 要是 ${PROFILE_CADENCES.join(' / ')}，收到「${v}」`);
    next.profileCadence = v;
  }
  if (patch?.autoBuild !== undefined) {
    const v = String(patch.autoBuild);
    if (!AUTO_BUILD_MODES.includes(v)) throw new Error(`autoBuild 要是 ${AUTO_BUILD_MODES.join(' / ')}，收到「${v}」`);
    next.autoBuild = v;
  }
  if (patch?.foreground !== undefined) {
    const v = String(patch.foreground);
    if (!FOREGROUND_MODES.includes(v)) throw new Error(`foreground 要是 ${FOREGROUND_MODES.join(' / ')}，收到「${v}」`);
    next.foreground = v;
  }
  if (patch?.guards !== undefined) {
    const v = String(patch.guards);
    if (!GUARD_MODES.includes(v)) throw new Error(`guards 要是 ${GUARD_MODES.join(' / ')}，收到「${v}」`);
    next.guards = v;
  }
  // Agent 级：patch.host = { <runner>: {summaryCadence?, profileCadence} }，逐字段覆盖；null 值＝删该级。
  let bkWinner = null; // 本次 patch 里最后被显式设成 bookkeeper 的 Agent（抢占者）
  if (patch?.host !== undefined || patch?.hosts !== undefined) {
    const incoming = patch.host ?? patch.hosts;
    for (const [runner, v] of Object.entries(incoming || {})) {
      if (v === null) { delete next.hosts[runner]; continue; }
      if (!v || typeof v !== 'object') continue;
      const one = { ...(next.hosts[runner] ?? {}) };
      if (v.summaryCadence !== undefined) one.summaryCadence = v.summaryCadence === null ? undefined : pickCadence(v.summaryCadence, one.summaryCadence);
      if (v.closeoutCadence !== undefined) one.closeoutCadence = v.closeoutCadence === null ? undefined : pickCloseout(v.closeoutCadence, one.closeoutCadence);
      if (v.profileCadence !== undefined) one.profileCadence = v.profileCadence === null ? undefined : pickProfile(v.profileCadence, one.profileCadence);
      if (v.foreground !== undefined) one.foreground = v.foreground === null ? undefined : pickForeground(v.foreground, one.foreground);
      if (one.summaryCadence === undefined) delete one.summaryCadence;
      if (one.closeoutCadence === undefined) delete one.closeoutCadence;
      if (one.profileCadence === undefined) delete one.profileCadence;
      if (one.foreground === undefined) delete one.foreground;
      if (Object.keys(one).length) next.hosts[runner] = one; else delete next.hosts[runner];
      if (one.foreground === 'bookkeeper') bkWinner = runner;
    }
  }
  // 写侧强制唯一：winner 是本次显式设的那家；若本次没设（只是改别家档位），由纯函数按末位保留。
  // 机器级 patch.foreground=bookkeeper 不参与——它不指定额度主体，bookkeeperHosts 本来就不认。
  const { hosts: onlyOne, demoted } = enforceSingleBookkeeper(next.hosts, bkWinner);
  next.hosts = onlyOne;
  if (demoted.length && info && typeof info === 'object') info.demoted = demoted;
  next.updatedAt = new Date().toISOString();
  fs.mkdirSync(storeRoot, { recursive: true });
  const f = path.join(storeRoot, FILE);
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 1));
  fs.renameSync(tmp, f);
  return next;
}

function sessionFile(storeRoot, sessionId) {
  return path.join(storeRoot, String(sessionId), SESSION_FILE);
}

/** 会话级覆盖（可只写一个键）；没有或坏文件返回 null。 */
export function readSessionPrefs(storeRoot, sessionId) {
  if (!sessionId) return null;
  try {
    const p = JSON.parse(fs.readFileSync(sessionFile(storeRoot, sessionId), 'utf8'));
    const one = {};
    if (p?.summaryCadence !== undefined) one.summaryCadence = pickCadence(p.summaryCadence, undefined);
    if (p?.closeoutCadence !== undefined) one.closeoutCadence = pickCloseout(p.closeoutCadence, undefined);
    if (p?.profileCadence !== undefined) one.profileCadence = pickProfile(p.profileCadence, undefined);
    if (p?.foreground !== undefined) one.foreground = pickForeground(p.foreground, undefined);
    if (one.summaryCadence === undefined) delete one.summaryCadence;
    if (one.closeoutCadence === undefined) delete one.closeoutCadence;
    if (one.profileCadence === undefined) delete one.profileCadence;
    if (one.foreground === undefined) delete one.foreground;
    return Object.keys(one).length ? one : null;
  } catch { return null; }
}

/** 写会话级覆盖；键传 null 表示删掉这一级、回到上层。 */
export function writeSessionPrefs(storeRoot, sessionId, patch) {
  const dir = path.join(storeRoot, String(sessionId));
  const f = sessionFile(storeRoot, sessionId);
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(f, 'utf8')) || {}; } catch { cur = {}; }
  const next = { schema: SESSION_SCHEMA, updatedAt: new Date().toISOString() };
  for (const k of ['summaryCadence', 'closeoutCadence', 'profileCadence', 'foreground']) {
    if (cur[k] !== undefined) next[k] = cur[k];
  }
  if (patch?.summaryCadence !== undefined) {
    if (patch.summaryCadence === null) delete next.summaryCadence;
    else {
      const v = String(patch.summaryCadence);
      if (!SUMMARY_CADENCES.includes(v)) throw new Error(`summaryCadence 要是 ${SUMMARY_CADENCES.join(' / ')}，收到「${v}」`);
      next.summaryCadence = v;
    }
  }
  if (patch?.closeoutCadence !== undefined) {
    if (patch.closeoutCadence === null) delete next.closeoutCadence;
    else {
      const v = String(patch.closeoutCadence);
      if (!CLOSEOUT_CADENCES.includes(v)) throw new Error(`closeoutCadence 要是 ${CLOSEOUT_CADENCES.join(' / ')}，收到「${v}」`);
      next.closeoutCadence = v;
    }
  }
  if (patch?.profileCadence !== undefined) {
    if (patch.profileCadence === null) delete next.profileCadence;
    else {
      const v = String(patch.profileCadence);
      if (!PROFILE_CADENCES.includes(v)) throw new Error(`profileCadence 要是 ${PROFILE_CADENCES.join(' / ')}，收到「${v}」`);
      next.profileCadence = v;
    }
  }
  if (patch?.foreground !== undefined) {
    if (patch.foreground === null) delete next.foreground;
    else {
      const v = String(patch.foreground);
      if (!FOREGROUND_MODES.includes(v)) throw new Error(`foreground 要是 ${FOREGROUND_MODES.join(' / ')}，收到「${v}」`);
      next.foreground = v;
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 1));
  fs.renameSync(tmp, f);
  return next;
}

/**
 * 解析某段会话的实际档位：会话级 > Agent 级(prefs.hosts) > 内置宿主默认 > 机器级。
 * runner/sessionId 缺失时自动跳过对应层。autoBuild 是机器级（后台建账与单段对话无关），原样透传。
 */
export function resolvePrefs(storeRoot, { runner = null, sessionId = null } = {}) {
  const m = readPrefs(storeRoot);
  const host = (runner && m.hosts?.[runner]) || {};
  const builtin = (runner && HOST_DEFAULTS[runner]) || {};
  const sess = readSessionPrefs(storeRoot, sessionId) || {};
  const pick = (k) => sess[k] ?? host[k] ?? builtin[k] ?? m[k];
  const source = (k) => sess[k] !== undefined ? 'session' : (host[k] !== undefined ? 'host' : (builtin[k] !== undefined ? 'host-default' : 'machine'));
  return {
    summaryCadence: pickCadence(pick('summaryCadence'), DEFAULTS.summaryCadence),
    closeoutCadence: pickCloseout(pick('closeoutCadence'), DEFAULTS.closeoutCadence),
    profileCadence: pickProfile(pick('profileCadence'), DEFAULTS.profileCadence),
    autoBuild: m.autoBuild,
    foreground: pickForeground(pick('foreground'), DEFAULTS.foreground),
    guards: m.guards,
    // 每一层的来源，便于 CLI/页面讲清楚「这个值是哪层定的」。
    sources: {
      summaryCadence: source('summaryCadence'),
      closeoutCadence: source('closeoutCadence'),
      profileCadence: source('profileCadence'),
      foreground: source('foreground'),
    },
  };
}
