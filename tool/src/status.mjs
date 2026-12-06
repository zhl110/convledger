// 状态看板：本机各 agent 的接入状态、钩子/Skill 是否到位、账本与记忆的总量、最近一次宿主事件。
// 只读、只做机械统计；写操作（装 hooks / 装 Skill / 连接）由页面显式点按钮触发。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { hostRows } from './setup.mjs';
import { discover, findExe, startMenuShortcuts } from './discover.mjs';
import { readUninstallEntries, readUninstallEntriesAsync } from './registry.mjs';
import { libraryOf } from './library.mjs';
import { skillTargets } from '../skill/install.mjs';
import { readUserMemories, projectMemoryDir } from './memories.mjs';
import { cacheIdentity } from './freshness.mjs';
import { deriveHostState, latestIntegrationReceipt, recordIntegrationReceipt, sanitizeIntegrationOutput } from './integration-state.mjs';
import { toolVersionState } from './version-state.mjs';
import { readBookkeeperState, bookkeeperHosts } from './bookkeeper-dispatch.mjs';
import { readPrefs } from './prefs.mjs';

const SCRIPT_MARK = 'ledger-brief.mjs';
const DIMS = ['目标', '边界', '规则', '偏好', '背景', '验收', '分工', '反馈', '性格'];
const CACHE = new Map();
const STATUS_ENV_KEYS = [
  'QODER_CONFIG_DIR', 'QODER_CN_CONFIG_DIR', 'CLAUDE_CONFIG_DIR', 'WORKBUDDY_CONFIG_DIR',
  'OPENCODE_CONFIG_DIR', 'CODEX_HOME', 'TRAE_CONFIG_DIR', 'CODEBUDDY_HOME',
  'APPDATA', 'LOCALAPPDATA', 'ProgramData', 'CONVLEDGER_OPENCODE_DB',
];

export function statusEnvironment(env = process.env) {
  return Object.fromEntries(STATUS_ENV_KEYS.map((name) => [name, String(env[name] ?? '')]));
}

export function statusScope(root, { home = os.homedir(), env = process.env } = {}) {
  return cacheIdentity(root, `status:v2:${path.resolve(home)}|${JSON.stringify(statusEnvironment(env))}`);
}

export function invalidateStatusCache() {
  CACHE.clear();
}

/** 从进程名/命令行里认宿主：纯函数，便于自测。
 *  每个宿主给 { any, interactive }：OpenCode 关掉界面后会留 `serve --service`，
 *  那种只算「后台服务在跑」，不算界面在线。 */
export function matchHostProcesses(lines = []) {
  const low = lines.map((l) => String(l || '').toLowerCase());
  const serviceOnly = (l) => /serve\s+--service/.test(l) || /[\\/-]-service\b/.test(l);
  const exe = (n) => new RegExp(`(^|[\\\\/ "'=])${n}(\\.exe)?([\\s"'/]|$)`);
  const host = (test) => {
    const hits = low.filter(test);
    return { any: hits.length > 0, interactive: hits.some((l) => !serviceOnly(l)) };
  };
  return {
    qoder: host((l) => /qoder\.exe/.test(l) || exe('qoder').test(l)),
    'qoder-cn': host((l) => /qoder-cn\.exe/.test(l) || exe('qoder-cn').test(l)),
    'claude-code': host((l) => /@anthropic-ai[\\/]claude-code/.test(l) || /claude-code/.test(l) || /claude\.exe/.test(l) || exe('claude').test(l)),
    workbuddy: host((l) => /workbuddy\.exe/.test(l) || exe('workbuddy').test(l)),
    opencode: host((l) => /opencode\.exe/.test(l) || exe('opencode').test(l)),
    codex: host((l) => /codex\.exe/.test(l) || exe('codex').test(l)),
  };
}

let RUN = { at: 0, map: null };
let RUN_PENDING = null;
const RUN_TTL = 30000;
const execFileAsync = promisify(execFile);
const OPENCODE_STATE = fileURLToPath(new URL('../opencode-state.vbs', import.meta.url));

function withOpenCodeState(lines, name, code) {
  const state = code === 1 ? 'opencode.exe serve --service' : 'opencode.exe';
  return [
    ...lines.filter((l) => !/^opencode\.exe$/i.test(name(l))),
    state,
  ];
}

/** Windows 进程行：tasklist 只有名字；OpenCode 在跑时由无控制台的 WMI 帮手区分界面与服务。 */
function winProcessLines() {
  const r = spawnSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  if (r.status !== 0) return null;
  const lines = String(r.stdout || '').split(/\r?\n/).filter(Boolean);
  const name = (l) => (String(l).match(/^"([^"]+)"/) || [])[1] || '';
  if (!lines.some((l) => /^opencode\.exe$/i.test(name(l)))) return lines;
  const p = spawnSync('wscript.exe', [OPENCODE_STATE], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  return withOpenCodeState(lines, name, p.status);
}

/** 本机正在跑的宿主进程。win 走 tasklist（+ OpenCode 命令行）；其他平台用 ps。
 *  ttl 可注入：看板的实时 Agent 通道用 3 秒，避免 30 秒缓存把「刚关掉」显示成在线。 */
export function detectRunningHosts(now = Date.now(), ttl = RUN_TTL) {
  if (RUN.map && now - RUN.at < ttl) return RUN.map;
  let lines = null;
  try {
    if (process.platform === 'win32') lines = winProcessLines();
    else {
      const r = spawnSync('ps', ['-ax', '-o', 'command='], { encoding: 'utf8', timeout: 5000 });
      if (r.status === 0) lines = String(r.stdout || '').split('\n').filter(Boolean);
    }
  } catch { lines = null; }
  RUN = { at: now, map: lines ? matchHostProcesses(lines) : null };
  return RUN.map;
}

async function winProcessLinesAsync() {
  const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  const lines = String(stdout || '').split(/\r?\n/).filter(Boolean);
  const name = (l) => (String(l).match(/^"([^"]+)"/) || [])[1] || '';
  if (!lines.some((l) => /^opencode\.exe$/i.test(name(l)))) return lines;
  let code = null;
  try {
    await execFileAsync('wscript.exe', [OPENCODE_STATE], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  } catch (error) { code = Number(error.code); }
  return withOpenCodeState(lines, name, code);
}

export function cachedRunningHosts(now = Date.now()) {
  return RUN.map && now - RUN.at < RUN_TTL ? RUN.map : null;
}

export function detectRunningHostsAsync(now = Date.now()) {
  if (RUN.map && now - RUN.at < RUN_TTL) return Promise.resolve(RUN.map);
  if (RUN_PENDING) return RUN_PENDING;
  RUN_PENDING = (async () => {
    let lines = null;
    try {
      if (process.platform === 'win32') lines = await winProcessLinesAsync();
      else {
        const { stdout } = await execFileAsync('ps', ['-ax', '-o', 'command='], { encoding: 'utf8', timeout: 5000 });
        lines = String(stdout || '').split('\n').filter(Boolean);
      }
    } catch { lines = null; }
    RUN = { at: Date.now(), map: lines ? matchHostProcesses(lines) : null };
    return RUN.map;
  })().finally(() => { RUN_PENDING = null; });
  return RUN_PENDING;
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function ourHandlers(obj) {
  const out = {};
  for (const [ev, defs] of Object.entries(obj?.hooks || {})) {
    let n = 0;
    for (const d of defs || []) {
      for (const h of d.hooks || []) {
        if ([h.command, h.commandWindows, (h.args || []).join(' ')].some((c) => String(c || '').replace(/\\/g, '/').includes(SCRIPT_MARK))) n++;
      }
    }
    if (n) out[ev] = n;
  }
  return out;
}

function fileState(file) {
  if (!fs.existsSync(file)) return { installed: false, exists: false, events: [], file: file.replace(/\\/g, '/') };
  const obj = readJson(file);
  if (!obj) return { installed: false, exists: true, error: 'JSON 读不动', events: [], file: file.replace(/\\/g, '/') };
  const ev = ourHandlers(obj);
  return { installed: Object.keys(ev).length > 0, exists: true, events: Object.keys(ev), file: file.replace(/\\/g, '/') };
}

function pluginState(dir) {
  const file = path.join(dir, 'plugins', 'convledger.js');
  const ok = fs.existsSync(file);
  return { installed: ok, exists: ok, events: ok ? ['compacting', 'idle'] : [], file: file.replace(/\\/g, '/') };
}

function lastEventsByRunner(root, sessions, limit = 600) {
  const bySid = new Map(sessions.map((s) => [s.sid8, s.runner]));
  const file = path.join(root, '..', 'hook-probe.jsonl');
  let lines = [];
  try {
    const raw = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    lines = raw.slice(-limit);
  } catch { return { perRunner: {}, recent: [] }; }
  const perRunner = {};
  const recent = [];
  for (const line of lines) {
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    const runner = bySid.get(String(o.session || '').slice(0, 8));
    const item = { ts: o.ts, event: o.event, action: o.action, sid8: String(o.session || '').slice(0, 8), runner: runner || null };
    recent.push(item);
    if (runner) perRunner[runner] = item;
  }
  return { perRunner, recent: recent.slice(-8).reverse() };
}

function scanTotals(root) {
  const store = root;
  let lessons = 0, chapters = 0;
  const list = [];
  let dirs = [];
  try { dirs = fs.readdirSync(store); } catch { return { lessons, chapters, lessonsList: list }; }
  for (const d of dirs) {
    const dir = path.join(store, d);
    const file = path.join(dir, 'summaries.json');
    const sums = readJson(file);
    let mtime = 0;
    try { mtime = fs.statSync(file).mtimeMs; } catch { /* 没综述表 */ }
    for (const [i, b] of Object.entries(sums?.blocks || {})) {
      if (!b?.lesson || !String(b.lesson).trim()) continue;
      lessons++;
      const at = Date.parse(b.at) || mtime;
      list.push({ session: d.slice(0, 8), block: Number(i) || i, title: b.title || '', lesson: String(b.lesson), need: b.need || '', at });
    }
    const ch = readJson(path.join(dir, 'chapters.json'));
    if (Array.isArray(ch?.chapters)) chapters += ch.chapters.length;
  }
  list.sort((a, b) => (b.at - a.at) || (Number(b.block) - Number(a.block)));
  return { lessons, chapters, lessonsList: list.slice(0, 8) };
}

function memoryCounts(root) {
  let project = 0;
  const list = [];
  try {
    for (const d of fs.readdirSync(path.join(root, '..', 'projects'))) {
      const m = readJson(path.join(root, '..', 'projects', d, 'memories.json'));
      for (const e of m?.entries || []) {
        project++;
        list.push({ scope: '项目', cls: e.class || '', dim: e.dimension || '', text: String(e.text || ''), at: e.at || '' });
      }
    }
  } catch { /* 没有项目记忆 */ }
  let user = 0;
  try {
    const u = readUserMemories(root).entries || [];
    user = u.length;
    for (const e of u) list.push({ scope: '用户', cls: e.class || '', dim: e.dimension || '', text: String(e.text || ''), at: e.at || '' });
  } catch { /* 用户表读不到 */ }
  list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return { project, user, list: list.slice(0, 8) };
}

function hostConf(id, home, env) {
  if (id === 'claude-code') return env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  if (id === 'workbuddy') return env.WORKBUDDY_CONFIG_DIR || path.join(home, '.workbuddy');
  if (id === 'opencode') return env.OPENCODE_CONFIG_DIR || path.join(home, '.config', 'opencode');
  if (id === 'codex') return env.CODEX_HOME || path.join(home, '.codex');
  if (id === 'qoder-cn') return env.QODER_CN_CONFIG_DIR || path.join(home, '.qoder-cn');
  return env.QODER_CONFIG_DIR || path.join(home, '.qoder');
}

// 每家用自己的真实注册位；不能把 qoder-cn / trae-cn / codebuddy 都回落到 Qoder 的 settings.json，
// 那会把已注册的家误报成未注册。路径与 hooks/install.mjs 同源。
function mcpState(id, home, env) {
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  let file;
  if (id === 'opencode') file = path.join(env.OPENCODE_CONFIG_DIR || path.join(home, '.config', 'opencode'), 'opencode.jsonc');
  else if (id === 'codex') file = path.join(env.CODEX_HOME || path.join(home, '.codex'), 'config.toml');
  else if (id === 'claude-code') file = path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json');
  else if (id === 'workbuddy') file = path.join(env.WORKBUDDY_CONFIG_DIR || path.join(home, '.workbuddy'), 'mcp.json');
  else if (id === 'qoder-cn') file = path.join(env.QODER_CN_CONFIG_DIR || path.join(home, '.qoder-cn'), 'settings.json');
  else if (id === 'trae-cn') file = path.join(appData, 'Trae CN', 'User', 'mcp.json');
  else if (id === 'codebuddy') file = path.join(env.CODEBUDDY_HOME || home, '.codebuddy.json');
  else file = path.join(env.QODER_CONFIG_DIR || path.join(home, '.qoder'), 'settings.json');
  let installed = false;
  let error = null;
  try {
    if (id === 'opencode') installed = /"convledger"\s*:/.test(fs.readFileSync(file, 'utf8'));
    else if (id === 'codex') installed = /\[mcp_servers\.convledger\]/.test(fs.readFileSync(file, 'utf8'));
    else installed = !!JSON.parse(fs.readFileSync(file, 'utf8'))?.mcpServers?.convledger;
  } catch (e) {
    if (e?.code !== 'ENOENT' && id !== 'opencode' && id !== 'codex') error = 'JSON 读不动';
  }
  return { supported: true, installed, exists: fs.existsSync(file), error, file: file.replace(/\\/g, '/') };
}

export function integrationEvidence({ root, home = os.homedir(), env = process.env } = {}) {
  const repo = root ? path.resolve(root, '..', '..', '..') : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
  const skills = new Map(skillTargets({ home, env }).map((t) => [t.client, t.dir]));
  const out = {};
  for (const id of ['qoder', 'qoder-cn', 'claude-code', 'workbuddy', 'opencode', 'codex']) {
    let hooks;
    if (id === 'opencode') hooks = pluginState(hostConf(id, home, env));
    else if (id === 'codex') {
      const project = fileState(path.join(repo, '.codex', 'hooks.json'));
      const user = fileState(path.join(hostConf(id, home, env), 'hooks.json'));
      hooks = project.installed ? project : user;
    } else hooks = fileState(path.join(hostConf(id, home, env), 'settings.json'));
    const dir = skills.get(id);
    out[id] = {
      hooks,
      mcp: mcpState(id, home, env),
      skill: { installed: !!(dir && fs.existsSync(path.join(dir, 'SKILL.md'))), dir: dir ? dir.replace(/\\/g, '/') : null },
    };
  }
  return out;
}

export function statusSnapshot(root, { home = os.homedir(), env = process.env, now = Date.now(), force = false, running = undefined, library = null, find = null, shortcuts = null, registry = null, agentOnly = false, scan = 'lazy', scanTtl = 300000 } = {}) {
  const key = statusScope(root, { home, env });
  const cached = CACHE.get(key);
  if (!agentOnly && !force && cached && Date.now() - cached.at < 8000) return cached.data;
  // 轻量模式只探本机 Agent：不扫账本、不算经验/记忆，也不污染完整快照缓存。
  const lib = library ?? (agentOnly ? { groups: [] } : libraryOf(root, { now }));
  const sessions = (lib.groups || []).flatMap((g) => g.sessions || []);
  const rows = hostRows({ sessions, home, env });
  const probe = lastEventsByRunner(root, sessions);
  const repo = path.resolve(root, '..', '..', '..').replace(/\\/g, '/');
  // 在线＝进程在跑（qoder/workbuddy/opencode/codex 能按进程名认）；node 跑的 CLI（claude code / codex npm 版）
  // 认不出来时用「最近有写入」兜底并在界面上标明依据。30 秒缓存，别每次轮询都扫进程。
  const runningMap = running === undefined ? detectRunningHosts(now) : running;
  const lastByRunner = {};
  const builtByRunner = {};
  for (const s of sessions) {
    const rid = s.runner || 'unknown';
    if (s.built) builtByRunner[rid] = (builtByRunner[rid] || 0) + 1;
    const t = Date.parse(s.lastWriteAt || 0) || 0;
    if (t > (lastByRunner[rid] || 0)) lastByRunner[rid] = t;
  }
  const inUse = (rid) => {
    const t = lastByRunner[rid] || 0;
    return !!t && now - t < 120000;
  };
  const jsonHas = (f, get) => { try { return !!get(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { return false; } };
  const evidence = integrationEvidence({ root, home, env });
  const version = toolVersionState({ tool: path.resolve(root, '..', '..'), home, env });
  const hosts = rows.map((r) => {
    const hooks = evidence[r.id]?.hooks;
    const sk = evidence[r.id]?.skill.dir;
    const ski = !!evidence[r.id]?.skill.installed;
    const mc = evidence[r.id]?.mcp;
    const st = runningMap ? runningMap[r.id] : null;
    const active = inUse(r.id);
    const activityProves = active && (r.id === 'claude-code' || r.id === 'codex');
    const online = st ? !!st.interactive : (activityProves ? true : null);
    const service = !!(st && st.any && !st.interactive);
    const receipt = latestIntegrationReceipt(root, r.id);
    const integration = deriveHostState({
      layers: { hooks, mcp: mc, skill: evidence[r.id]?.skill },
      required: ['hooks', 'mcp', 'skill'],
      // 实时通道只看当前证据：一年前那次「连接失败」不能一直压住今天已装好的状态。
      ignoreReceipt: agentOnly, version,
    });
    return {
      id: r.id,
      label: r.label,
      sourceFound: !!r.sourceFound,
      hostFound: !!r.hostFound,
      configured: !!r.configured,
      sessions: r.sessions || 0,
      built: builtByRunner[r.id] || 0,
      cached: r.cached || 0,
      online,
      // 进程名认不出（node 跑的 claude/codex）但刚有写入：按活动判在线，并在卡片上写「按活动」。
      onlineBy: online ? (st && st.interactive ? 'process' : 'activity') : (service ? 'service' : (st ? 'none' : 'unknown')),
      service,
      inUse: active,
      lastWriteAt: lastByRunner[r.id] ? new Date(lastByRunner[r.id]).toISOString() : null,
      skill: { installed: ski, dir: sk ? sk.replace(/\\/g, '/') : null },
      hooks,
      mcp: mc,
      state: integration.state,
      stateDetail: integration.detail,
      lastOperation: receipt,
      // 四层能力：Hook 自动采集/注入、MCP 按需查写、Skill 说明书、CLI 手动全量。
      caps: { hook: !!hooks.installed, mcp: !!mc.installed, skill: ski, cli: true },
      last: probe.perRunner[r.id] || null,
      conf: r.conf || null,
      source: r.source || null,
    };
  });
  const totals = { sessions: sessions.length, segments: 0, blocks: 0, sums: 0, phases: 0, titles: 0, verified: 0, live: 0 };
  for (const s of sessions) {
    totals.segments += s.segments || 0;
    totals.live += s.live ? 1 : 0;
    const o = s.organize;
    if (o) {
      totals.blocks += o.blocks || 0;
      totals.sums += o.sums || 0;
      totals.phases += o.phases || 0;
      totals.titles += o.titles || 0;
      totals.verified += o.verified || 0;
    }
  }
  const extra = agentOnly ? { chapters: 0, lessons: 0, lessonsList: [] } : scanTotals(root);
  const memory = agentOnly ? { project: 0, user: 0, list: [] } : memoryCounts(root);
  const discovered = discover({ hosts, home, env, now, find, shortcuts, registry, scan, ttl: scanTtl });
  // 未适配家能不能直接接 MCP：登记表里写了 mcp 元数据的才算，按配置位读一次状态。
  const expand = (p) => String(p || '')
    .replace(/^~/, home)
    .replace(/%APPDATA%/gi, env.APPDATA || path.join(home, 'AppData', 'Roaming'))
    .replace(/\\/g, '/');
  for (const c of discovered.candidates || []) {
    if (!c.mcp) { c.mcp = { supported: false, auto: false }; continue; }
    if (!c.mcp.auto) { c.mcp = { supported: true, auto: false, installed: false, reason: c.mcp.why || '' }; continue; }
    const file = expand(c.mcp.file);
    c.mcp = { supported: true, auto: true, installed: jsonHas(file, (o) => o?.mcpServers?.convledger), file };
  }
  for (const c of discovered.candidates || []) {
    // 未适配家：没有 Hook；Skill 只看两家已取证的 skills 落点；CLI 只在有终端/沙箱证据的三家标可用。
    const skillDir = c.id === 'trae-cn'
      ? path.join(env.TRAE_CONFIG_DIR || path.join(home, '.trae-cn'), 'skills', 'convledger')
      : c.id === 'codebuddy'
        ? path.join(env.CODEBUDDY_HOME || home, '.codebuddy', 'skills', 'convledger')
        : null;
    const skillOn = !!(skillDir && fs.existsSync(path.join(skillDir, 'SKILL.md')));
    c.skill = skillDir
      ? { supported: true, installed: skillOn, dir: skillDir.replace(/\\/g, '/') }
      : { supported: false, installed: false, dir: null };
    c.caps = {
      hook: false,
      mcp: !!(c.mcp && c.mcp.installed),
      skill: skillOn,
      cli: ['trae-cn', 'codebuddy', 'lingxi'].includes(c.id),
    };
    const receipt = latestIntegrationReceipt(root, c.id);
    const required = [
      ...(c.skill.supported ? ['skill'] : []),
      ...(c.mcp && c.mcp.auto ? ['mcp'] : []),
    ];
    const integration = deriveHostState({ layers: { skill: c.skill, mcp: c.mcp }, required, ignoreReceipt: agentOnly, version });
    c.state = integration.state;
    c.stateDetail = integration.detail;
    c.lastOperation = receipt;
  }
  const installedIds = new Set((discovered.adapted || []).filter((r) => r.found).map((r) => r.id));
  const visibleHosts = hosts.filter((h) => installedIds.has(h.id)).map((h) => ({
    ...h,
    hostFound: true,
    installHits: (discovered.adapted.find((r) => r.id === h.id) || {}).hits || [],
  }));
  const data = {
    at: new Date(now).toISOString(),
    hosts: visibleHosts,
    discovered,
    totals: { ...totals, chapters: extra.chapters, lessons: extra.lessons, memory },
    lessons: extra.lessonsList || [],
    memories: memory.list || [],
    dims: DIMS,
    recent: probe.recent,
    repo,
    version,
  };
  if (!agentOnly) CACHE.set(key, { at: Date.now(), data });
  return data;
}

// 实时 Agent 通道的两份短缓存：PATH 与注册表各 5 秒（与看板轮询同频），
// 既不让「卸载了还显示」，也不让每 5 秒的轮询反复跑 reg.exe / 遍历 PATH。
let LIVE_REG = { at: 0, rows: null };
function liveFind(name, { home, env, now, platform }) {
  return findExe(name, { platform, env, now, ttl: 0 });
}
function liveRegistry({ platform, now }) {
  if (LIVE_REG.rows && now - LIVE_REG.at < 5000) return LIVE_REG.rows;
  const rows = readUninstallEntries({ platform });
  LIVE_REG = { at: now, rows };
  return rows;
}

let LIVE_REG_PENDING = null;
/** 注册表的异步版：同一把 5 秒短缓存，execFile 不占事件循环——hub 后台通道专用。 */
async function liveRegistryAsync({ platform, now }) {
  if (LIVE_REG.rows && now - LIVE_REG.at < 5000) return LIVE_REG.rows;
  if (LIVE_REG_PENDING) return LIVE_REG_PENDING;
  LIVE_REG_PENDING = (async () => {
    try {
      const rows = await readUninstallEntriesAsync({ platform });
      LIVE_REG = { at: Date.now(), rows };
      return rows;
    } finally { LIVE_REG_PENDING = null; }
  })();
  return LIVE_REG_PENDING;
}

/** agents 快照的异步版：reg/tasklist/wscript 全走 execFile，主线程可以安全地在后台算。
 *  同步版 liveAgentSnapshot 留给一次性 CLI 路径；hub 轮询一律走这份——旧版每请求同步
 *  spawnSync（单次实测 2.4s × 5s 轮询）把 hub 主线程堵掉一半，是看板卡顿的病根（2026-12-05）。 */
export async function liveAgentSnapshotAsync(root, { home = os.homedir(), env = process.env, now = Date.now(), platform = process.platform, running = undefined } = {}) {
  const [regRows, runMap] = await Promise.all([
    liveRegistryAsync({ platform, now }),
    running !== undefined ? Promise.resolve(running) : detectRunningHostsAsync(now),
  ]);
  const data = statusSnapshot(root, {
    home, env, now, force: true, agentOnly: true, scan: 'lazy', scanTtl: 4000,
    find: (name) => liveFind(name, { home, env, now, platform }),
    registry: regRows,
    // 带目标读回：快捷方式只有名字不算本体，目标被删就是卸载残留（纯 fs 读，不派进程）。
    shortcuts: startMenuShortcuts({ env, platform, withTargets: true }),
    running: runMap,
  });
  // root 就是 store 根（serveMap 的 --store；DEFAULT_STORE=out/store），不再是它的父目录。
  return {
    at: data.at,
    hosts: data.hosts.map(({ sessions, built, cached, sourceFound, last, ...live }) => live),
    discovered: data.discovered,
    // 前台补账动态：哪家是补账工、正补谁、暂停原因——前端用它显示顶部横条与卡片角标。
    bookkeeper: bookkeeperView(root),
  };
}

/** 看板「本机 Agent」实时快照：每次现查装机证据与配置层证据，不读账本、不读完整快照缓存。
 *  回执只作为 lastOperation 展示，不再压住当前连接状态；会话/建账数由调用方从 status 合并。 */
export function liveAgentSnapshot(root, { home = os.homedir(), env = process.env, now = Date.now(), platform = process.platform, find = null, registry = null, shortcuts = null, running = undefined } = {}) {
  const data = statusSnapshot(root, {
    home, env, now, force: true, agentOnly: true, scan: 'lazy', scanTtl: 4000,
    find: find || ((name) => liveFind(name, { home, env, now, platform })),
    registry: registry || liveRegistry({ platform, now }),
    // 带目标读回：快捷方式只有名字不算本体，目标被删就是卸载残留。
    shortcuts: shortcuts || startMenuShortcuts({ env, platform, withTargets: true }),
    running: running === undefined ? detectRunningHosts(now, 3000) : running,
  });
  // root 就是 store 根（serveMap 的 --store；DEFAULT_STORE=out/store），不再是它的父目录。
  return {
    at: data.at,
    hosts: data.hosts.map(({ sessions, built, cached, sourceFound, last, ...live }) => live),
    discovered: data.discovered,
    // 前台补账动态：哪家是补账工、正补谁、暂停原因——前端用它显示顶部横条与卡片角标。
    bookkeeper: bookkeeperView(root),
  };
}

/** 把宿主原始报错压成面板能一行放下的中文短句；完整原文仍留在 title 里可查。 */
export function bookkeeperShortReason(reason) {
  const s = String(reason || '').replace(/\u001b\[[0-9;]*m/g, '');
  if (/free usage limit reached|free limit reached/i.test(s)) return 'OpenCode 免费额度已用完';
  if (/insufficient credits?|402|429|quota|rate.?limit|额度不足|余额不足/i.test(s)) return '额度不足';
  if (/expected a string starting with/i.test(s)) return '会话 ID 格式错误';
  if (/unsupported-host/.test(s)) return '宿主未接入';
  const clean = s.replace(/^补账运行失败[：:]\s*/, '').replace(/\s+/g, ' ').trim();
  return clean.slice(0, 18);
}

/** 前台补账的面板视图：状态 + 短状态行 + 完整原文。只读，随 agents.json 实时刷新。 */
export function bookkeeperView(storeRoot) {
  let st;
  try { st = readBookkeeperState(storeRoot); } catch { st = null; }
  let hosts = [];
  try { hosts = bookkeeperHosts(readPrefs(storeRoot)); } catch { /* 读不到档位按没设 */ }
  const host = st?.host || hosts[0] || null;
  const out = {
    enabled: hosts.length > 0, host, hosts,
    state: st?.state || 'idle', target: st?.target || null, targetRunner: st?.targetRunner || null,
    reason: st?.reason || null, done: st?.done || 0, items: st?.items || 0, at: st?.at || null,
    line: null,
  };
  const why = bookkeeperShortReason(out.reason);
  if (!out.enabled) out.line = null;
  else if (out.state === 'queued') out.line = `已把「${out.targetRunner || out.target || '其他会话'}」的欠项交给「${host}」前台会话，待它接单`;
  else if (out.state === 'paused') out.line = `「${host}」补账已暂停：${out.reason || '等待额度恢复'}`;
  else if (out.state === 'failed') out.line = `「${host}」补账失败：${out.reason || '上一轮没能完成'}`;
  else if (out.state === 'running') out.line = `「${host}」正在补「${out.targetRunner || out.target || '其他会话'}」的账${out.items ? `（${out.items} 项欠账）` : ''}`;
  else out.line = out.done ? `「${host}」补账待命 · 已完成 ${out.done} 轮` : `「${host}」补账待命 · 等别人的会话产生欠账`;
  // 面板显示 short；line 保留完整原文，鼠标悬浮或 title 可查，不把长英文报错塞进卡片。
  out.title = out.line;
  out.short = !out.enabled ? null
    : out.state === 'queued' ? `补账待接单 · 已派前台`
    : out.state === 'paused' ? `补账暂停 · ${why}`
    : out.state === 'failed' ? `补账失败 · ${why}`
    : out.state === 'running' ? `正在补 ${out.targetRunner || out.target || '其他会话'} · ${out.items} 项`
    : out.done ? `补账待命 · 已完成 ${out.done} 轮` : '补账待命';
  return out;
}

/** 一键装/修/断：hooks、Skill、连接或断开。返回结构化且持久化的每一步回执。 */
export function runIntegration(client, action, { root, home = os.homedir(), env = process.env, repo = path.resolve(root, '..', '..', '..') } = {}) {
  const startedAt = new Date().toISOString();
  const steps = [];
  const childEnv = { ...process.env, ...env, HOME: home, USERPROFILE: home };
  const run = (name, script, args) => {
    let r;
    try {
      r = spawnSync(process.execPath, [path.join(repo, script), ...args], { cwd: repo, env: childEnv, encoding: 'utf8', windowsHide: true, timeout: 60000 });
    } catch (error) {
      r = { status: 1, stdout: '', stderr: String(error?.message ?? error), error };
    }
    const output = sanitizeIntegrationOutput([r.stdout, r.stderr].filter(Boolean).join('\n'));
    const exitCode = Number.isInteger(r.status) ? r.status : 1;
    steps.push({ name, layer: name, script, ok: exitCode === 0, exitCode, output: output.text, outputTruncated: output.truncated });
    return exitCode === 0;
  };
  if (action === 'connect') {
    run('Hook 与 MCP', 'tool/hooks/install.mjs', ['--client', client, '--ensure-config', '--mcp']);
    run('Skill', 'tool/skill/install.mjs', ['--client', client]);
  } else if (action === 'hooks') run('Hook', 'tool/hooks/install.mjs', ['--client', client, '--ensure-config']);
  else if (action === 'skill') run('Skill', 'tool/skill/install.mjs', ['--client', client]);
  else if (action === 'mcp') run('MCP', 'tool/hooks/install.mjs', ['--client', client, '--ensure-config', '--mcp-only', '--mcp']);
  else if (action === 'mcp-remove') run('MCP', 'tool/hooks/install.mjs', ['--client', client, '--mcp-only', '--no-mcp']);
  else if (action === 'disconnect') {
    run('Hook 与 MCP', 'tool/hooks/install.mjs', ['--client', client, '--remove']);
    run('Skill', 'tool/skill/install.mjs', ['--client', client, '--remove']);
  } else {
    steps.push({ name: '参数', layer: '参数', ok: false, exitCode: 1, output: `未知操作：${action}` });
  }
  const ok = steps.every((s) => s.ok);
  const receipt = {
    operationId: crypto.randomUUID(), host: client, client, action,
    state: ok ? 'success' : 'failed', startedAt, finishedAt: new Date().toISOString(), steps,
  };
  let persisted = true;
  let persistenceError = null;
  try { recordIntegrationReceipt(root, receipt); } catch (error) { persisted = false; persistenceError = String(error?.message ?? error); }
  invalidateStatusCache();
  return { ...receipt, ok, persisted, persistenceError };
}
