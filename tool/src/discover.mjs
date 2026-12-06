// 本机 agent 发现：登记表 + 受控泛扫，扫出这台电脑上装了哪些 agent；已适配的能给一键接入，
// 没适配的按接入档位（B 装 Skill / C 只读接入 / D 无入口）列出，通道没定档的不给按钮。
//
// 与 host-caps.mjs 同一条纪律：**这里只有数据，没有 if 分支**。
// 新增一个候选是加一行；能不能接入由 `adapted` 决定，而 adapted 的家必须在
// hooks/install.mjs、skill/install.mjs、project.mjs 的 ADAPTERS、host-caps.mjs 里都真有实现
// ——selftest 会逐个钉住，防止表里写着「已适配」实际接不了（那正是 HOSTS.md 记过两次的坑）。
//
// 未适配的家一律 `adapted: false`：列出来 + 给判据 + 标接入档位（access），通道没定档的不给按钮。
// 登记表（单一数据源）在 agents.registry.mjs；登记表之外的家由 scanHosts 受控泛扫兜底。
// 理由见 tool/PRD-agent-discovery.md §3：不知道 hook 形状就写配置＝给模型发空指令。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readUninstallEntries } from './registry.mjs';

const fwd = (p) => String(p || '').replace(/\\/g, '/');

/** 已适配的家：这些 id 必须与 hooks/install.mjs、skill/install.mjs、ADAPTERS、host-caps 对齐。 */
import { ADAPTED, CANDIDATES, REGISTRY } from './agents.registry.mjs';
export { ADAPTED, CANDIDATES };

/** 路径里的 ~ 与 $HOME 展开成 home；候选表只写这两种写法。 */
export function expand(p, home) {
  return fwd(String(p).replace(/^~(?=[\\/]|$)/, fwd(home)));
}

let WHERE = { at: 0, map: new Map() };
function findExeWindows(name, env) {
  const pathEnv = env.Path ?? env.PATH ?? '';
  const pathext = String(env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const names = /\.[^\\/]+$/.test(name) ? [name] : pathext.map((ext) => name + ext);
  const dirs = ['', ...String(pathEnv).split(';').filter(Boolean)];
  for (const dir of dirs) {
    for (const file of names) {
      const candidate = path.resolve(dir.replace(/^"|"$/g, ''), file);
      try { if (fs.statSync(candidate).isFile()) return fwd(candidate); } catch { }
    }
  }
  return null;
}

/** 可执行在哪：Windows 直接查 PATH，避免 where 分配控制台；其余平台用 which。 */
export function findExe(name, { platform = process.platform, env = process.env, now = Date.now(), ttl = 60000 } = {}) {
  if (now - WHERE.at > ttl) WHERE = { at: now, map: new Map() };
  if (WHERE.map.has(name)) return WHERE.map.get(name);
  let out = null;
  try {
    if (platform === 'win32') out = findExeWindows(name, env);
    else {
      const r = spawnSync('which', [name], { encoding: 'utf8', windowsHide: true, timeout: 4000 });
      if (r.status === 0) out = fwd(String(r.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0] || '') || null;
    }
  } catch { out = null; }
  WHERE.map.set(name, out);
  return out;
}

/** 扫候选：命中的才回一行，没装的不进列表（不噪声）。纯函数式——home / env / findExe 都可注入。 */
function mtimeOf(p) {
  try { return fs.statSync(p).mtime.toISOString(); } catch { return null; }
}

/** 证据分级：本体（装没装）与接入（连没连）分开。
 *  本体＝当前机器上还真实存在；接入证据（配置目录、会话、Hook/MCP/Skill）不算本体，
 *  否则卸载后残留会把「已经不存在的 Agent」继续画在看板上。 */
export const BODY_KINDS = new Set(['可执行', '注册表', '快捷方式', '进程', '目录', '疑似目录']);
export function isBodyHit(hit) {
  return !!hit && BODY_KINDS.has(String(hit.kind || ''));
}
/** 本体证据分级（功能口径）：
 *  - 表里写了 exe / 快捷方式 / 注册表判据的家：必须命中其中之一（或进程在跑）才算
 *    「这台电脑现在装着」。配置目录、会话日志、Hook/MCP/Skill 都可能卸载后残留，
 *    不能单独证明装机——否则卸载后卡片永远不消失。
 *  - 表里只有目录判据的家（WorkBuddy、灵犀等）：目录原生内容就是它唯一的本体证据，
 *    经 pathBodyEvidence 严格过滤后算数。 */
export function bodyHitsOf(entry, hits) {
  const strong = (hits || []).filter((h) => ['可执行', '注册表', '快捷方式', '进程'].includes(String(h.kind)));
  if (strong.length) return strong;
  const external = !!((entry?.exe || []).length || (entry?.shortcuts || []).length || (entry?.registryPatterns || []).length);
  if (external) return [];
  return (hits || []).filter((h) => ['目录', '疑似目录'].includes(String(h.kind)));
}
/** 快捷方式只是名字还不够：lnk 指向的目标也得在本机存在，否则是卸载残留。 */
export function shortcutTargetExists(name, entries) {
  if (!entries || typeof entries !== 'object') return false;
  const hit = entries[String(name).toLowerCase()];
  if (!hit) return false;
  if (hit === true) return true; // 测试里注入「只给名字」的旧口径，仍按存在处理
  try { return !!hit && fs.existsSync(hit) && fs.statSync(hit).isFile(); } catch { return false; }
}

/** 目录本体证据：接入器写的 hooks/MCP/Skill/插件、缓存日志、备份与空目录都不算安装。 */
const SKILL_ONLY = new Set(['skills', '.staging', 'logs', 'log', 'diagnostics', 'cache', '.cache', 'temp', 'tmp', 'backups']);
const BACKUP_FILE = /\.bak(?:[-.]|$)/i;
const INTEGRATION_KEYS = new Set(['hooks', 'mcp', 'mcpservers']);

function stripJsonComments(raw) {
  let out = '';
  let string = false;
  let line = false;
  let block = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (line) {
      if (ch === '\n') { line = false; out += ch; }
      continue;
    }
    if (block) {
      if (ch === '*' && next === '/') { block = false; i++; }
      continue;
    }
    if (string) {
      out += ch;
      if (ch === '\\') out += raw[++i] || '';
      else if (ch === '"') string = false;
      continue;
    }
    if (ch === '"') { string = true; out += ch; continue; }
    if (ch === '/' && next === '/') { line = true; i++; continue; }
    if (ch === '/' && next === '*') { block = true; i++; continue; }
    out += ch;
  }
  return out;
}

function nativeJsonEvidence(file, fsApi) {
  let raw = '';
  try { raw = fsApi.readFileSync(file, 'utf8'); } catch { return false; }
  if (!raw.trim()) return false;
  if (/\.jsonc$/i.test(file)) raw = stripJsonComments(raw);
  let obj;
  try { obj = JSON.parse(raw); } catch { return false; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  return Object.keys(obj).some((key) => !INTEGRATION_KEYS.has(key.toLowerCase()));
}

function nativeTextEvidence(file, fsApi) {
  try {
    const raw = fsApi.readFileSync(file, 'utf8');
    return raw.split(/\r?\n/).some((line) => {
      const text = line.trim();
      return text && !text.startsWith('#') && !['---', '...'].includes(text);
    });
  } catch { return false; }
}

function pluginEvidence(dir, fsApi) {
  try {
    return fsApi.readdirSync(dir).some((name) => !/^convledger(?:\.js)?$/i.test(String(name)));
  } catch { return false; }
}

function fileEvidence(file, fsApi) {
  try {
    if (!fsApi.statSync(file).isFile() || fsApi.statSync(file).size <= 0 || BACKUP_FILE.test(file)) return false;
  } catch { return false; }
  if (/\.(json|jsonc)$/i.test(file)) return nativeJsonEvidence(file, fsApi);
  if (/\.(toml|yaml|yml)$/i.test(file)) return nativeTextEvidence(file, fsApi);
  return true;
}

function directoryEvidence(dir, fsApi, depth = 0) {
  if (depth > 5) return false;
  let ents = [];
  try { ents = fsApi.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
  for (const e of ents) {
    if (e.isDirectory()) {
      if (SKILL_ONLY.has(e.name.toLowerCase())) continue;
      const child = path.join(dir, e.name);
      if (e.name === 'plugins' && !pluginEvidence(child, fsApi)) continue;
      if (directoryEvidence(child, fsApi, depth + 1)) return true;
    } else if (e.isFile() && fileEvidence(path.join(dir, e.name), fsApi)) return true;
  }
  return false;
}

export function bodyEvidence(dir, fsApi = fs) {
  return directoryEvidence(dir, fsApi);
}

/** Windows 开始菜单快捷方式名 → 一套「装了什么」的独立证据（不解析 lnk 二进制，只读文件名）。
 *  可注入 entries 便于自测；找不到目录就回空。 */
export function startMenuShortcuts({ env = process.env, platform = process.platform, entries = null, withTargets = false } = {}) {
  if (platform !== 'win32') return [];
  const roots = [
    env.APPDATA && path.join(env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    env.ProgramData && path.join(env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    env.SystemDrive && path.join(env.SystemDrive, 'ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  ].filter(Boolean);
  const names = new Map(); // 名字 → { path, target }；同名取第一个
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let es = [];
    try { es = (entries ? entries(dir) : fs.readdirSync(dir, { withFileTypes: true })); } catch { return; }
    for (const e of es) {
      const name = typeof e === 'string' ? e : e.name;
      if (/\.(lnk|url)$/i.test(name)) {
        const key = name.replace(/\.(lnk|url)$/i, '');
        if (!names.has(key)) names.set(key, { path: path.join(dir, name), target: shortcutTarget(path.join(dir, name)) });
      } else if (!entries && e.isDirectory && e.isDirectory()) walk(path.join(dir, name), depth + 1);
    }
  };
  for (const r of roots) walk(r, 0);
  if (!withTargets) return [...names.keys()];
  return [...names.entries()].map(([name, v]) => ({ name, ...v }));
}

/** 从 .lnk 二进制里尽力读目标路径（只读简单壳层，不引入 COM/WScript 依赖）。
 *  读不到目标时返回 null：这种情况下调用方按「目标不可证」处理，不把它当本体证据。 */
export function shortcutTarget(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.length < 20) return null;
    // UTF-16LE 路径片段（Windows 快捷方式最常见）
    const u16 = b.toString('utf16le');
    const m = u16.match(/[A-Za-z]:\\[^\u0000]{2,260}?\.(?:exe|cmd|bat|appref-ms|msc)/i);
    if (m) return m[0].replace(/[^\x20-\x7e\u4e00-\u9fa5]/g, '').trim();
    // ANSI 路径片段
    const a = b.toString('latin1');
    const m2 = a.match(/[A-Za-z]:\\[^\x00]{2,260}?\.(?:exe|cmd|bat|appref-ms|msc)/i);
    if (m2) return m2[0].trim();
  } catch { /* 读不到就当不可证 */ }
  return null;
}

function pathBodyEvidence(p, fsApi = fs) {
  try {
    const st = fsApi.statSync(p);
    if (st.isFile()) return fileEvidence(p, fsApi);
    return st.isDirectory() && bodyEvidence(p, fsApi);
  } catch { return false; }
}

function registryInstallExists(row, fsApi = fs) {
  const paths = [row?.installLocation, String(row?.uninstallString || '').match(/^"([^"]+)"/)?.[1]];
  return paths.filter(Boolean).some((p) => pathBodyEvidence(p, fsApi));
}

function detectEntries(entries, { home = os.homedir(), env = process.env, platform = process.platform, find = null, now = Date.now(), shortcuts = null, registry = null } = {}) {
  const exe = find || ((n) => findExe(n, { platform, now }));
  // shortcuts 可以是名字数组（旧注入口径）或带 target 的对象数组（实时口径）。
  const menuRaw = shortcuts || startMenuShortcuts({ env, platform });
  const menu = menuRaw.map((s) => (typeof s === 'string' ? { name: s } : s));
  const menuByName = new Map(menu.map((s) => [String(s.name || s).toLowerCase(), s]));
  const installed = registry || [];
  const rows = [];
  for (const c of entries) {
    const hits = [];
    const dirs = c.confEnv && env[c.confEnv] ? [env[c.confEnv]] : (c.dirs || []);
    for (const d of dirs) {
      const p = expand(d, home);
      try {
        if (fs.existsSync(p) && pathBodyEvidence(p)) hits.push({ kind: '目录', path: p, mtime: mtimeOf(p) });
      } catch { /* 读不到就当没有 */ }
    }
    for (const e of c.exe || []) {
      const p = exe(e);
      if (p) hits.push({ kind: '可执行', path: p, mtime: mtimeOf(p) });
    }
    for (const s of c.shortcuts || []) {
      const m = menuByName.get(String(s).toLowerCase());
      if (!m) continue;
      // 实时口径：lnk 目标必须还在这台机器上；目标读不到/已删＝卸载残留，不算本体。
      if (m.target === undefined || m.target === null || (typeof m.target === 'string' && fs.existsSync(m.target))) {
        hits.push({ kind: '快捷方式', path: s, target: m.target || null });
      }
    }
    // 卸载记录只补强：安装位置或卸载程序仍在，才证明这台电脑当前还有本体。
    for (const r of installed) {
      const hay = `${r.name || ''} ${r.publisher || ''}`.toLowerCase();
      if ((c.registryExclude || []).some((p) => hay.includes(String(p).toLowerCase()))) continue;
      if ((c.registryPatterns || []).some((p) => hay.includes(String(p).toLowerCase())) && registryInstallExists(r)) {
        hits.push({ kind: '注册表', path: r.installLocation ? `${r.name} · ${r.installLocation}` : r.name });
      }
    }
    if (!hits.length) continue;
    const bodyHits = bodyHitsOf(c, hits);
    // 只有配置/会话/接入痕迹、没有本体证据＝卸载残留，不当作「本机装着」。
    if (!bodyHits.length) continue;
    const newest = Math.max(0, ...hits.map((h) => Date.parse(h.mtime || '') || 0));
    rows.push({ id: c.id, label: c.label, note: c.note || null, surface: c.surface || 'agent', adapted: !!c.adapted, found: true, confidence: 'registered', access: c.access || { kind: 'none', ready: false }, mcp: c.mcp || null, hits, bodyHits, attachHits: hits.filter((x) => !bodyHits.includes(x)), mtime: newest ? new Date(newest).toISOString() : null });
  }
  return rows;
}

export function detectCandidates(opts = {}) {
  return detectEntries(CANDIDATES, opts);
}

export function detectAdapted(opts = {}) {
  return detectEntries(REGISTRY.filter((r) => r.adapted), opts);
}

/** 已适配的家：独立本体判据 + 宿主状态；接入痕迹本身不算安装证据。 */
export function adaptedRows(hosts = [], opts = {}) {
  const detected = new Map(detectAdapted(opts).map((r) => [r.id, r]));
  return hosts.map((h) => {
    const hits = [];
    const push = (hit) => {
      if (!hits.some((x) => x.kind === hit.kind && x.path === hit.path)) hits.push(hit);
    };
    for (const hit of detected.get(h.id)?.hits || []) push(hit);
    if (h.hostFound && h.conf && pathBodyEvidence(h.conf)) push({ kind: '配置目录', path: fwd(h.conf) });
    if (h.sourceEvidence || (h.sourceFound && h.source && pathBodyEvidence(h.source))) push({ kind: '会话源', path: fwd(h.source) });
    if (h.online === true) push({ kind: '进程', path: h.label });
    const registered = REGISTRY.find((r) => r.id === h.id) || {};
    // 存在只认本体证据：配置目录、会话源、连接痕迹都可能是卸载残留，不能让卡片继续显示。
    const bodyHits = bodyHitsOf(registered, hits);
    return {
      id: h.id, label: h.label, note: null, surface: registered.surface || 'agent', adapted: true,
      found: bodyHits.length > 0, configured: !!h.configured, confidence: 'registered',
      access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, hits,
      bodyHits, attachHits: hits.filter((x) => !bodyHits.includes(x)),
    };
  });
}

/** 受控泛扫的判据表：只认 agent 专属证据，先剔噪声。 */
const SCAN = {
  sessDir: /^(sessions?|history|conversations?|chats?|threads?|projects|tasks)$/i,
  cfgDir: /^(hooks|skills)$/i,
  cfgFile: /^(settings|config|configuration|mcp|auth|credentials|user_settings)\.(json|jsonc|toml|yaml|yml)$/i,
  negDir: /^(\.cache|\.local|AppData|Temp|tmp|Cache|Caches|Crashpad|logs|Logs|node_modules|\.git|Code Cache|GPUCache|Service Worker|Windows|System32|Drivers)$/i,
  negName: /(^|[-_.])(cache|logs?|tmp|temp|backup|updater|installer|telemetry|crashpad)([-_.]|$)/i,
  negPath: /(\.qoder-versions|resources[\\/]extensions|app\.asar|node_modules|\.vscode[\\/]extensions|[-_]updater|Installer|Telemetry|EBWebView|Crashpad)/i,
  // 厂商容器：只扫其下二级候选，容器自身不列（Docker 的 tasks/ 里是容器任务 json，不是会话账本）。
  vendor: /^(Baidu|Kingsoft|WPS|Microsoft|Tencent|ByteDance|Moonshot|Google|Apple|Adobe|NVIDIA|Intel|JetBrains|GitHub|Amazon|Alibaba|Docker)$/i,
  generic: /^(\.?config|\.?data|\.?local|\.?cache|Documents|Downloads|Desktop|Pictures|Videos|Music|Programs|Roaming|Local|bin|lib|share|resources|Public|\.ssh)$/i,
};

/** 会话目录里真的装着会话文件才算数（目录名像 ≠ 有账本；播放器的 Projects 里是媒体文件）。 */
const SESS_FILE = /\.(jsonl|json|db|sqlite3?)$/i;
function hasSessionFile(dir, depth = 0) {
  if (depth > 1) return false;
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
  for (const e of ents) {
    if (e.isDirectory()) { if (hasSessionFile(path.join(dir, e.name), depth + 1)) return true; continue; }
    if (SESS_FILE.test(e.name)) return true;
  }
  return false;
}

/** 一个目录里的 agent 证据：sess＝会话账本目录、cfg＝宿主配置结构、exe＝自己的可执行。
 *  只认「目录级」证据：散落的 .jsonl / .log 不算（缓存、日志、播放器都会写）。 */
function evidenceOf(dir) {
  const ev = { sess: 0, cfg: 0, exe: 0 };
  (function walk(x, depth) {
    if (depth > 2) return;
    let ents = [];
    try { ents = fs.readdirSync(x, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(x, e.name);
      if (e.isDirectory()) {
        if (depth === 0 && SCAN.sessDir.test(e.name) && hasSessionFile(p)) ev.sess += 1;
        if (depth === 0 && SCAN.cfgDir.test(e.name)) ev.cfg += 1;
        if (depth < 2 && !SCAN.negDir.test(e.name)) walk(p, depth + 1);
      } else if (depth === 0 && SCAN.cfgFile.test(e.name)) {
        ev.cfg += 1;
      } else if (depth <= 1 && /\.exe$/i.test(e.name)) {
        ev.exe += 1;
      }
    }
  })(dir, 0);
  return ev;
}

/** 扫哪些根：宿主家目录 + 各平台的应用落点。只扫一级（厂商容器再看一级）。 */
function hostRoots(home, env, platform) {
  const r = [home];
  if (platform === 'win32') {
    if (env.APPDATA) r.push(env.APPDATA);
    if (env.LOCALAPPDATA) { r.push(env.LOCALAPPDATA); r.push(path.join(env.LOCALAPPDATA, 'Programs')); }
    if (env.ProgramFiles) r.push(env.ProgramFiles);
    if (env['ProgramFiles(x86)']) r.push(env['ProgramFiles(x86)']);
    if (env.SystemDrive) r.push(path.join(env.SystemDrive, 'Program Files'));
  } else {
    r.push('/Applications', path.join(home, 'Applications'), '/opt');
  }
  return r;
}

/** 受控泛扫：登记表没写、但盘上有 agent 强证据的家 → 「疑似新家」，等确认。
 *  强证据只有两条：①非空的会话/账本目录（sessions/history/…）②宿主配置结构（hooks/skills）+ 自己的可执行。
 *  负判据：已知 agent 树内部的组件 / 通用缓存与系统目录 / 安装器更新器遥测 / 厂商容器自身。 */
let SCAN_CACHE = { key: null, at: 0, rows: [] };
let SCAN_PENDING = null;

/** 泛扫缓存键：换台电脑（home 不同）、换了已知树或忽略表都要重扫。 */
function scanKey({ home, platform, knownPaths = [], ignores = [], extraRoots = [] }) {
  return [home, platform, knownPaths.filter(Boolean).join('|'), ignores.join('|'), extraRoots.filter(Boolean).join('|')].join('::');
}

/** 请求路径上的泛扫：本机实测要读几千个目录（~1s），同步扫会把看板请求拖住（/atlas 曾因此跳回根）。
 *  所以先回上次结果（没扫过就先回空），后台补扫一次，下一次请求就带上了。 */
function scanLazy(opts, ttl = 300000) {
  const key = scanKey(opts);
  if (SCAN_CACHE.key === key && opts.now - SCAN_CACHE.at < ttl) return SCAN_CACHE.rows;
  if (SCAN_PENDING !== key) {
    SCAN_PENDING = key;
    setImmediate(() => {
      try { SCAN_CACHE = { key, at: Date.now(), rows: scanHosts({ ...opts, now: Date.now() }) }; }
      catch { SCAN_CACHE = { key, at: Date.now(), rows: [] }; }
      if (SCAN_PENDING === key) SCAN_PENDING = null;
    });
  }
  return SCAN_CACHE.key === key ? SCAN_CACHE.rows : [];
}

export function scanHosts({ home = os.homedir(), env = process.env, platform = process.platform, knownPaths = [], ignores = [], now = Date.now(), ttl = 300000, extraRoots = [] } = {}) {
  const known = knownPaths.filter(Boolean).map((p) => fwd(p).replace(/\/+$/, ''));
  // 泛扫要读几千个目录（本机实测 ~1s），而状态快照会被看板反复拉——结果按宿主缓存 5 分钟。
  const key = scanKey({ home, platform, knownPaths: known, ignores, extraRoots });
  if (SCAN_CACHE.key === key && now - SCAN_CACHE.at < ttl) return SCAN_CACHE.rows;
  const inside = (p) => known.some((k) => fwd(p) === k || fwd(p).startsWith(k + '/'));
  // 登记表里的家（含已适配的配置目录名）不算「疑似新家」——~/.claude 再被扫到也不是新发现。
  const registered = new Set();
  for (const r of REGISTRY) {
    registered.add(String(r.id).toLowerCase());
    registered.add(String(r.label).toLowerCase());
    for (const d of r.dirs || []) registered.add(fwd(d).split('/').pop().toLowerCase());
    for (const s of r.shortcuts || []) registered.add(String(s).toLowerCase());
  }
  for (const d of ['.qoder', '.qoder-cn', '.claude', '.workbuddy', '.codex', '.opencode', '.config']) registered.add(d);
  // 已适配家的衍生目录（.qoder-cn / .qodersec 等）也算自己人：目录名以已知家名开头即去重。
  const prefixes = ['.qoder', '.claude', '.codex', '.workbuddy', '.opencode'];
  const isDerivative = (name) => prefixes.some((p) => name.toLowerCase().startsWith(p));
  const rows = [];
  const seen = new Set();
  const consider = (p, name) => {
    if (seen.has(p)) return;
    seen.add(p);
    if (SCAN.negPath.test(p) || SCAN.negDir.test(name) || SCAN.negName.test(name) || SCAN.generic.test(name)) return;
    if (registered.has(name.toLowerCase()) || isDerivative(name) || inside(p) || ignores.includes(p) || ignores.includes(name)) return;
    const ev = evidenceOf(p);
    if (!(ev.sess > 0 || (ev.cfg > 0 && ev.exe > 0))) return;
    rows.push({
      id: 'x-' + (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'suspected'),
      label: name, note: null, surface: 'unknown', adapted: false, found: true, confidence: 'suspected',
      access: { kind: 'read', ready: false, need: '会话格式出处' },
      evidence: ev, hits: [{ kind: '疑似目录', path: fwd(p), mtime: mtimeOf(p) }], mtime: mtimeOf(p),
    });
  };
  // 注册表登记的安装目录本身就是一个「家」：直接判定它，不扫它的子目录。
  for (const p of extraRoots) {
    const name = path.basename(String(p).replace(/\\/g, '/'));
    if (name) consider(fwd(p), name);
  }
  for (const root of hostRoots(home, env, platform)) {
    let ents = [];
    try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (!e.isDirectory()) continue;
      const p = path.join(root, e.name);
      if (SCAN.vendor.test(e.name)) {
        let kids = [];
        try { kids = fs.readdirSync(p, { withFileTypes: true }); } catch { continue; }
        for (const k of kids) if (k.isDirectory()) consider(path.join(p, k.name), k.name);
        continue;
      }
      consider(p, e.name);
    }
  }
  SCAN_CACHE = { key, at: now, rows };
  return rows;
}

/** 发现分组：已适配家（带接入状态）+ 本机扫到的候选（只报）。 */
/** 注册表清单按进程缓存 5 分钟：它是可选证据，查不到就回空，绝不拖住看板请求。 */
let REG_CACHE = { key: null, at: 0, rows: [] };
let REG_PENDING = null;
function registryRows({ platform, now, readRegistry, ttl = 300000 }) {
  const key = String(platform);
  if (REG_CACHE.key === key && now - REG_CACHE.at < ttl) return REG_CACHE.rows;
  if (readRegistry !== readUninstallEntries) {
    let rows = [];
    try { rows = readRegistry({ platform }) || []; } catch { rows = []; }
    REG_CACHE = { key, at: now, rows };
    return rows;
  }
  if (REG_PENDING !== key) {
    REG_PENDING = key;
    setImmediate(() => {
      let rows = [];
      try { rows = readRegistry({ platform }) || []; } catch { rows = []; }
      REG_CACHE = { key, at: Date.now(), rows };
      if (REG_PENDING === key) REG_PENDING = null;
    });
  }
  return REG_CACHE.key === key ? REG_CACHE.rows : [];
}

export function discover({ hosts = [], home = os.homedir(), env = process.env, platform = process.platform, find = null, now = Date.now(), ignores = [], scan = 'lazy', shortcuts = null, registry = null, readRegistry = readUninstallEntries, ttl = 300000 } = {}) {
  // 实时通道用注入 registry（5 秒短缓存）；普通路径保留注册表 5 分钟缓存。
  const installed = registry || registryRows({ platform, now, readRegistry, ttl });
  const evidenceOpts = { home, env, platform, find, now, shortcuts, registry: installed };
  const adapted = adaptedRows(hosts, evidenceOpts).map((r) => {
    const h = hosts.find((x) => x.id === r.id) || {};
    return { ...r, online: h.online ?? null, onlineBy: h.onlineBy || null, sessions: h.sessions || 0, built: h.built || 0 };
  });
  const candidates = detectCandidates(evidenceOpts);
  // 泛扫兜底：登记表没写、盘上有强证据的家列成「疑似新家」，等用户确认；已登记的家名不再重复列。
  const taken = new Set();
  for (const r of REGISTRY) {
    taken.add(r.id);
    taken.add(r.label);
    for (const d of r.dirs || []) taken.add(fwd(d).split('/').pop());
    for (const s of r.shortcuts || []) taken.add(String(s).toLowerCase());
  }
  // 已适配家的配置目录名（~/.claude 等）也算「已知的自己人」：泛扫再撞见不该列成疑似新家。
  // 与 setup.mjs 的 HOSTS 配置位同源，这里只写目录名做去重，不改变证据判定。
  for (const d of ['.qoder', '.qoder-cn', '.claude', '.workbuddy', '.codex', '.opencode', '.config']) taken.add(d);
  const knownPaths = hosts.flatMap((h) => [h.conf, h.source]).filter(Boolean);
  // 卸载登记的安装位置补进泛扫根：装在 D 盘自定义目录的 agent 才有机会被扫到。
  const extraRoots = installed.map((e) => e.installLocation).filter(Boolean).slice(0, 40);
  // scan: 'lazy' 请求路径（默认，不挡看板）｜'now' 主动重扫（发现面板/测试）｜'off' 不扫
  const opts = { home, env, platform, knownPaths, ignores, now, extraRoots };
  // 实时通道传 ttl=4000：4 秒内复用，过期后后台重扫、下一轮就反映——不再 5 分钟滞后。
  const rows = scan === 'now' ? scanHosts(opts, ttl) : (scan === 'off' ? [] : scanLazy(opts, ttl));
  // 疑似目录也是本体证据，统一带上分级字段。
  for (const r of rows) { r.bodyHits = r.hits.filter(isBodyHit); r.attachHits = r.hits.filter((x) => !isBodyHit(x)); }
  const derivative = (x) => ['.qoder', '.claude', '.codex', '.workbuddy', '.opencode'].some((p) => String(x).toLowerCase().startsWith(p));
  const suspected = rows.filter((r) => !taken.has(r.id) && !taken.has(r.label) && !derivative(r.label));
  const suspectedAt = SCAN_CACHE.key === scanKey(opts) ? new Date(SCAN_CACHE.at).toISOString() : null;
  return { adapted, candidates, suspected, suspectedAt };
}
