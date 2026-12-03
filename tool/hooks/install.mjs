#!/usr/bin/env node
// 注册/卸载 convledger 的会话事件 hook。配置只能写用户级 settings.json（本机
// QODER_CONFIG_DIR 就指向 ~/.qoder，没有独立的项目级文件），所以挂上之后对**所有项目的会话**生效。
// 只动我们自己的条目，其余键与他人 hook 原样保留。
//
//   node hooks/install.mjs                     # 默认装 Qoder（旧行为不变）
//   node hooks/install.mjs --client claude-code # 装 Claude Code（~/.claude/settings.json）
//   node hooks/install.mjs --client workbuddy  # 装 WorkBuddy
//   node hooks/install.mjs --client codex      # 装 Codex（~/.codex/hooks.json，beta）
//   node hooks/install.mjs --client all        # 六家都装（没检测到的宿主会跳过）
//   … --remove / --probe / --errors
//   --errors：给非 Qoder 宿主也注册 PostToolUse 错题采集（未取证宿主先别开）。
//
// handler 形状按宿主分：Qoder 吃 {command:<exe>, args:[…]}；Claude Code / WorkBuddy 只吃
// {command:"<shell 串>"}；Codex 的 hooks.json 用 {type:'command', command, commandWindows, timeout}；
// OpenCode 走插件文件。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const TOOL_ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/')));
const SCRIPT = `${TOOL_ROOT}/hooks/ledger-brief.mjs`;
const PREFIX = 'convledger-';

const argv = process.argv.slice(2);
const has = (n) => argv.includes(n);
const valueOf = (n) => { const i = argv.indexOf(n); return i > -1 ? argv[i + 1] : null; };
const REMOVE = has('--remove');
const PROBE = has('--probe');
const ERRORS = has('--errors');
const MCP = has('--mcp');
const NO_MCP = has('--no-mcp');
const MCP_ONLY = has('--mcp-only');   // 只动 MCP 条目，不碰 hooks（安装器自测与单摘 MCP 用）
const ENSURE_CONFIG = has('--ensure-config');
const MCP_SCRIPT = path.join(TOOL_ROOT, 'src', 'mcp.mjs').replace(/\\/g, '/');
const MCP_KEY = 'convledger';
const clientArg = valueOf('--client') ?? 'qoder';

const legal = ['qoder', 'qoder-cn', 'claude-code', 'workbuddy', 'codex', 'opencode', 'trae-cn', 'codebuddy', 'all'];
const MCP_ONLY_CLIENTS = new Set(['trae-cn', 'codebuddy']);   // 只接 MCP，不猜 hooks/skill
if (!legal.includes(clientArg)) {
  console.log(`✗ --client 只认 ${legal.join(' | ')}，拿到的是「${clientArg}」`);
  process.exit(1);
}

const home = os.homedir();
const quote = (s) => (/[\s"']/.test(s) ? `"${s}"` : s);
// WorkBuddy/Claude Code 把 command 字符串交给 bash -c 执行：Windows 反斜杠会被 bash 吃掉，
// 真实表现是 exit 127「C:Users…node.exe: command not found」，hook 看起来注册了却一次都没跑。
// 正斜杠在 bash 与 cmd.exe 都认；这两种宿主的路径统一规范化并始终加引号。
const shellCmd = (...parts) => parts.map((p) => `"${String(p).replace(/\\/g, '/')}"`).join(' ');

// Qoder 的 hook 由 PATH 解析 node；安装器可能由别的宿主临时 Node 启动，不能固化 process.execPath。
const CLIENTS = {
  qoder: {
    label: 'Qoder',
    file: () => `${(process.env.QODER_CONFIG_DIR || path.join(home, '.qoder')).replace(/\\/g, '/')}/settings.json`,
    handler: (name, timeout) => ({
      type: 'command', command: 'node', args: [SCRIPT, '--origin', 'host'],
      name: `${PREFIX}${name}`, timeout, statusMessage: `convledger ${name}`,
    }),
  },
  'qoder-cn': {
    label: 'Qoder CN',
    file: () => `${(process.env.QODER_CN_CONFIG_DIR || path.join(home, '.qoder-cn')).replace(/\\/g, '/')}/settings.json`,
    handler: (name, timeout) => ({
      type: 'command', command: 'node', args: [SCRIPT, '--origin', 'host'],
      name: `${PREFIX}${name}`, timeout, statusMessage: `convledger ${name}`,
    }),
  },
  'claude-code': {
    label: 'Claude Code',
    file: () => `${(process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')).replace(/\\/g, '/')}/settings.json`,
    handler: (name, timeout) => ({
      type: 'command',
      command: `${shellCmd(process.execPath, SCRIPT)} --origin host`,
      timeout,
    }),
  },
  workbuddy: {
    label: 'WorkBuddy',
    file: () => `${(process.env.WORKBUDDY_CONFIG_DIR || path.join(home, '.workbuddy')).replace(/\\/g, '/')}/settings.json`,
    handler: (name, timeout) => ({
      type: 'command',
      command: `${shellCmd(process.execPath, SCRIPT)} --origin host`,
      timeout,
    }),
  },
};

// 认领自己的条目：Qoder 侧靠 name 前缀，WorkBuddy 侧没有 name 字段（那是它的方言外的键），
// 靠命令行里出现本仓脚本路径。两种都认得，卸载才不会漏或误伤别人的 hook。
const MINE = (h) => String(h?.name || '').startsWith(PREFIX)
  || [h?.command, h?.commandWindows, (h?.args || []).join(' ')].some((c) => {
    const s = String(c || '').replace(/\\/g, '/').toLowerCase();
    return s.includes(SCRIPT.toLowerCase()) || s.includes('codex-hook.cmd');
  });

/** 摘掉我们自己的条目；空掉的 handler 数组和事件键一并清，别人的不动。 */
function strip(hooks) {
  let n = 0;
  for (const [ev, defs] of Object.entries(hooks || {})) {
    const kept = [];
    for (const def of defs || []) {
      const mine = (def.hooks || []).filter(MINE);
      n += mine.length;
      const rest = (def.hooks || []).filter((h) => !MINE(h));
      if (rest.length) kept.push({ ...def, hooks: rest });
    }
    if (kept.length) hooks[ev] = kept; else delete hooks[ev];
  }
  return n;
}

const def = (client, ev, name, timeout, extra) => ({ [ev]: [{ ...(extra || {}), hooks: [CLIENTS[client].handler(name, timeout)] }] });

/** 六家的 MCP 注册位：Qoder/Qoder CN/Claude/WorkBuddy 是 mcpServers，OpenCode 是 jsonc，Codex 是 toml。 */
function mcpTarget(client) {
  const dir = (envKey, fallback) => (process.env[envKey] || fallback).replace(/\\/g, '/');
  if (client === 'qoder') return { file: `${dir('QODER_CONFIG_DIR', path.join(home, '.qoder'))}/settings.json`, kind: 'servers' };
  if (client === 'qoder-cn') return { file: `${dir('QODER_CN_CONFIG_DIR', path.join(home, '.qoder-cn'))}/settings.json`, kind: 'servers' };
  if (client === 'claude-code') {
    const d = (process.env.CLAUDE_CONFIG_DIR || home).replace(/\\/g, '/');
    return { file: `${d}/.claude.json`, kind: 'servers', typed: true };
  }
  if (client === 'workbuddy') return { file: `${dir('WORKBUDDY_CONFIG_DIR', path.join(home, '.workbuddy'))}/mcp.json`, kind: 'servers' };
  if (client === 'opencode') return { file: `${dir('OPENCODE_CONFIG_DIR', path.join(home, '.config', 'opencode'))}/opencode.jsonc`, kind: 'jsonc' };
  if (client === 'codex') return { file: `${dir('CODEX_HOME', path.join(home, '.codex'))}/config.toml`, kind: 'toml' };
  if (client === 'trae-cn') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return { file: `${appData.replace(/\\/g, '/')}/Trae CN/User/mcp.json`, kind: 'servers' };
  }
  if (client === 'codebuddy') {
    return { file: `${(process.env.CODEBUDDY_HOME || home).replace(/\\/g, '/')}/.codebuddy.json`, kind: 'servers' };
  }
  return null;
}

// 用裸 `node`：Qoder 对带空格的绝对命令路径会 connect_failed，现有能连的服务也都是裸 `node`。
const MCP_ENTRY = { command: 'node', args: [MCP_SCRIPT] };
const OPENCODE_ENTRY = { type: 'local', command: ['node', MCP_SCRIPT], enabled: true };

function mcpEntry(client) {
  return client === 'claude-code' ? { type: 'stdio', ...MCP_ENTRY } : { ...MCP_ENTRY };
}

function writeWithBackup(file, raw, body) {
  if (raw) fs.writeFileSync(`${file}.bak-convledger`, raw);
  fs.writeFileSync(file, body);
}

/** JSONC（OpenCode）只做文本级插入/删除，保留用户注释与其它键。 */
function skipJsonString(t, i) {
  i++;
  while (i < t.length) {
    if (t[i] === '\\') { i += 2; continue; }
    if (t[i] === '"') return i + 1;
    i++;
  }
  return i;
}
function matchBrace(t, i) {
  const open = t[i], close = open === '{' ? '}' : ']';
  let depth = 0;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (c === '"') { j = skipJsonString(t, j) - 1; continue; }
    if (c === '/' && t[j + 1] === '/') { const n = t.indexOf('\n', j); j = n < 0 ? t.length : n; continue; }
    if (c === '/' && t[j + 1] === '*') { const n = t.indexOf('*/', j + 2); j = n < 0 ? t.length : n + 1; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (!depth) return j; }
  }
  return -1;
}
function findMcpObject(t) {
  const m = /"mcp"\s*:\s*\{/.exec(t);
  if (!m) return null;
  const open = t.indexOf('{', m.index);
  const close = matchBrace(t, open);
  return close < 0 ? null : { open, close, start: open + 1, end: close };
}
function editOpencode(file, { remove }) {
  if (!fs.existsSync(file)) throw new Error(`没有 ${file}`);
  const raw = fs.readFileSync(file, 'utf8');
  const block = findMcpObject(raw);
  if (!block) throw new Error(`${file} 里没有 "mcp": { … }`);
  const key = /"convledger"\s*:/.exec(raw.slice(block.start, block.end));
  if (remove) {
    if (!key) return false;
    const a0 = block.start + key.index;
    const valOpen = raw.indexOf('{', a0 + key[0].length - 1);
    const valClose = matchBrace(raw, valOpen);
    if (valClose < 0) throw new Error(`${file} 的 convledger 条目括号不配对`);
    let a = a0, b = valClose + 1;
    let j = b; while (/\s/.test(raw[j] || '')) j++;
    if (raw[j] === ',') b = j + 1;
    else { let k = a - 1; while (/\s/.test(raw[k] || '')) k--; if (raw[k] === ',') a = k; }
    writeWithBackup(file, raw, raw.slice(0, a) + raw.slice(b));
    return true;
  }
  if (key) return false;
  const ins = `\n    "convledger": ${JSON.stringify(OPENCODE_ENTRY)},`;
  writeWithBackup(file, raw, raw.slice(0, block.start) + ins + raw.slice(block.start));
  return true;
}

/** Codex config.toml：追加/摘掉一个带标记的 [mcp_servers.convledger] 表。 */
function removeTomlBlock(t) {
  const lines = t.split(/\r?\n/);
  const out = [];
  let skip = false;
  let droppedHeader = false;
  for (const line of lines) {
    if (/^#\s*convledger-mcp\s*$/.test(line)) { skip = true; droppedHeader = false; continue; }
    if (skip) {
      if (!droppedHeader) { droppedHeader = true; continue; }   // 先吞掉我们自己的表头
      if (/^\[/.test(line)) { skip = false; out.push(line); }
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}
function editCodex(file, { remove }) {
  const raw = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const cleaned = removeTomlBlock(raw);
  if (remove) {
    if (cleaned === raw) return false;
    writeWithBackup(file, raw, cleaned.replace(/\n{3,}/g, '\n\n'));
    return true;
  }
  if (/\[mcp_servers\.convledger\]/.test(raw)) return false;
  const block = `# convledger-mcp\n[mcp_servers.convledger]\ncommand = "node"\nargs = ["${MCP_SCRIPT}"]\n`;
  const body = (cleaned.trim() ? `${cleaned.replace(/\s+$/, '')}\n\n` : '') + block;
  writeWithBackup(file, raw, body);
  return true;
}

/** add / remove 我们自己的 MCP 条目；别人的服务与顶层键原样保留。 */
function applyMcp(client, { remove }) {
  const t = mcpTarget(client);
  if (!t) { console.log(`· ${client}：没有 MCP 注册位，跳过`); return true; }
  const dir = path.posix.dirname(t.file);
  if (!fs.existsSync(dir)) {
    if (!ENSURE_CONFIG || remove) { console.log(`· ${client}：没有 ${dir}，跳过 MCP`); return true; }
    fs.mkdirSync(dir, { recursive: true });
  }
  if (t.kind === 'jsonc' && !fs.existsSync(t.file)) {
    if (!ENSURE_CONFIG || remove) { console.log(`· ${client}：没有 ${t.file}，跳过 MCP`); return true; }
    fs.writeFileSync(t.file, '{\n  "mcp": {}\n}\n', 'utf8');
  }
  try {
    if (t.kind === 'jsonc') {
      const changed = editOpencode(t.file, { remove });
      console.log(`${changed ? '✓' : '·'} ${client}：MCP ${changed ? (remove ? '已摘除' : '已注册') : '已是当前值'} → ${t.file}`);
      return true;
    }
    if (t.kind === 'toml') {
      const changed = editCodex(t.file, { remove });
      console.log(`${changed ? '✓' : '·'} ${client}：MCP ${changed ? (remove ? '已摘除' : '已注册') : '已是当前值'} → ${t.file}`);
      return true;
    }
    let obj = {};
    let raw = '';
    if (fs.existsSync(t.file)) {
      raw = fs.readFileSync(t.file, 'utf8');
      try { obj = JSON.parse(raw || '{}'); }
      catch (e) { console.log(`✗ ${t.file} 不是合法 JSON：${e.message}　（MCP 不写）`); return false; }
    }
    obj.mcpServers = obj.mcpServers || {};
    const had = Object.prototype.hasOwnProperty.call(obj.mcpServers, MCP_KEY);
    if (remove) {
      if (!had) { console.log(`· ${client}：没有注册过 MCP`); return true; }
      delete obj.mcpServers[MCP_KEY];
      if (!Object.keys(obj.mcpServers).length) delete obj.mcpServers;
    } else {
      obj.mcpServers[MCP_KEY] = mcpEntry(client);
    }
    writeWithBackup(t.file, raw, JSON.stringify(obj, null, 2) + '\n');
    console.log(`✓ ${client}：MCP 已${remove ? '摘除' : '注册'} → ${t.file}${raw ? `（备份 ${t.file}.bak-convledger）` : ''}`);
    return true;
  } catch (e) {
    console.log(`✗ ${client}：MCP ${remove ? '摘除' : '注册'}失败——${String(e?.message ?? e).split('\n')[0]}`);
    return false;
  }
}

function installOne(client) {
  const c = CLIENTS[client];
  const FILE = c.file();
  const DIR = path.posix.dirname(FILE);
  let obj = {}, existed = false, raw = '';
  if (fs.existsSync(FILE)) {
    raw = fs.readFileSync(FILE, 'utf8');
    existed = true;
    try { obj = JSON.parse(raw || '{}'); }
    catch (e) { console.log(`✗ ${FILE} 不是合法 JSON：${e.message}　（不写，先让你手工修）`); return false; }
  }
  // 判据是"宿主的配置目录在不在"，不是"settings.json 在不在"：
  // 新装的宿主本来就没有 settings.json，按文件判会把第一次注册直接跳过（实跑踩过）。
  if (!fs.existsSync(DIR)) {
    if (!ENSURE_CONFIG) {
      console.log(`· ${c.label}：没有 ${DIR}（这台机器没检测到这个宿主），跳过`);
      return true;
    }
    fs.mkdirSync(DIR, { recursive: true });
  }
  if (!existed && REMOVE) {
    console.log(`· ${c.label}：没有 ${FILE}，无需卸载`);
    return applyMcp(client, { remove: true });
  }
  obj.hooks = obj.hooks || {};
  const removed = strip(obj.hooks);

  if (REMOVE) {
    if (!Object.keys(obj.hooks).length) delete obj.hooks;
    fs.writeFileSync(FILE, JSON.stringify(obj, null, 2) + '\n');
    console.log(`✓ ${c.label}：已摘掉 ${removed} 条 convledger hook（${FILE}）；其余配置键原样`);
    return applyMcp(client, { remove: true });
  }
  if (MCP_ONLY) {
    let ok = true;
    if (MCP) ok = applyMcp(client, { remove: false }) && ok;
    if (NO_MCP) ok = applyMcp(client, { remove: true }) && ok;
    return ok;
  }

  // 追加而不是挤掉：同一个事件下别人也可能挂了 hook（测试夹具、其他工具），
  // 我们只摘自己的条目，再加自己的；直接 Object.assign 会把整个数组换掉。
  const addDef = (d) => { for (const [ev, arr] of Object.entries(d)) obj.hooks[ev] = [...(obj.hooks[ev] ?? []), ...arr]; };
  // WorkBuddy 的 handler 组要带 matcher，否则它重启/重装后认不出这组条目会丢。
  const addEv = (ev, name, timeout) => addDef(def(client, ev, name, timeout, client === 'workbuddy' ? { matcher: '' } : undefined));
  addEv('SessionStart', 'brief-start', 45);
  addEv('PreCompact', 'rebuild', 60);
  addEv('PostCompact', 'brief', 45);
  // 收尾检查：只对有任务模型的项目、且本轮有新人类消息时提示一次（handler 自己判定）
  addEv('Stop', 'closeout', 30);
  // 错题采集：Qoder 的 PostToolUse 已取证；Claude Code / WorkBuddy 的 PostToolUseFailure 也已取证；
  // 其余宿主等逐家取证后再用 --errors 显式打开。
  const capture = ERRORS || client === 'qoder' || client === 'qoder-cn';
  if (capture) {
    // PreToolUse 记「准备做什么」：命令卡住/被中断时工具不返回失败信号，只能从意图的反面推。
    addEv('PreToolUse', 'intent', 15);
    addEv('PostToolUse', 'mistakes', 15);
    if (client === 'claude-code' || client === 'workbuddy') addEv('PostToolUseFailure', 'mistakes-fail', 15);
  }
  if (PROBE) addDef(def(client, 'PostToolUse', 'probe', 15, { matcher: 'Bash' }));

  if (existed) fs.writeFileSync(`${FILE}.bak-convledger`, raw);   // 覆盖式备份：只保最近一次改动前原文
  fs.writeFileSync(FILE, JSON.stringify(obj, null, 2) + '\n');

  const back = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const events = Object.keys(back.hooks || {}).filter((e) => (back.hooks[e] || []).some((d) => (d.hooks || []).some(MINE)));
  console.log(`✓ ${c.label}：写回 ${FILE}`);
  console.log(`  convledger hook 挂在：${events.join(' / ') || '（无）'}${capture ? '（含错题采集 PostToolUse）' : ''}${PROBE ? '（含一次性探活 PostToolUse）' : ''}`);
  console.log(`  摘掉旧条目 ${removed} 条 · 备份 ${FILE}.bak-convledger（原有 ${raw.length} 字节）· 其他顶层键 ${Object.keys(back).join(', ') || '（无）'}`);
  let ok = true;
  if (MCP) ok = applyMcp(client, { remove: false }) && ok;
  if (NO_MCP) ok = applyMcp(client, { remove: true }) && ok;
  return ok;
}

/* OpenCode 不走 settings.json：V2（2.x）只认 ~/.config/opencode/plugins/ 下的
   Plugin.define({ id, setup }) 形状（旧的命名导出返回 hook 对象在 2.x 里不会被激活）。
   插件只做转发：compaction → brief、session.execution.succeeded → 查 model-policy → 自身 closeout；判据都在 CLI。 */
function opencodeDir() {
  const base = process.env.OPENCODE_CONFIG_DIR || path.join(home, '.config', 'opencode');
  return `${base.replace(/\\/g, '/')}/plugins`;
}
function installOpencode() {
  const dir = opencodeDir();
  const file = `${dir}/convledger.js`;
  const legacy = `${path.posix.dirname(dir)}/plugin/convledger.js`;
  if (MCP_ONLY) {
    let ok = true;
    if (MCP) ok = applyMcp('opencode', { remove: false }) && ok;
    if (NO_MCP) ok = applyMcp('opencode', { remove: true }) && ok;
    return ok;
  }
  if (REMOVE) {
    let n = 0;
    for (const f of [file, legacy]) {
      if (fs.existsSync(f)) { fs.rmSync(f); console.log(`✓ OpenCode：已删 ${f}`); n++; }
    }
    if (!n) console.log('· OpenCode：没有已安装的插件，无需卸载');
    return applyMcp('opencode', { remove: true });
  }
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(path.dirname(fileURLToPath(import.meta.url)), 'opencode-plugin.js');
  const body = fs.readFileSync(src, 'utf8')
    .replaceAll('__CONVLEDGER_CLI__', `${TOOL_ROOT.replace(/\\/g, '/')}/hooks/opencode.mjs`)
    .replaceAll('__CONVLEDGER_MAIN__', `${TOOL_ROOT.replace(/\\/g, '/')}/bin/convledger.mjs`)
    .replaceAll('__CONVLEDGER_LOG__', `${TOOL_ROOT.replace(/\\/g, '/')}/out/hook-probe.jsonl`);
  fs.writeFileSync(file, body);
  if (fs.existsSync(legacy)) { fs.rmSync(legacy); console.log(`· OpenCode：删掉旧的 V1 插件 ${legacy}（2.x 不会激活它）`); }
  console.log(`✓ OpenCode：已安装 ${file}（${body.length} 字节）`);
  console.log('  事件：session.hook("compaction") → brief · 定时器 → 主动把前台补账队列 brief 注入常驻补账会话（不用用户先发消息）· session.execution.succeeded → 兜底/收口 → model-policy → ConvLedger 自身 closeout\n  改完插件要重启 OpenCode：常驻 service 不会热加载用户目录里的插件文件');
  return true;
}

/* Codex 不走 settings.json：用户级 hooks 放在 ~/.codex/hooks.json（CODEX_HOME 可改），
   形状是 { hooks: { SessionStart: [{ hooks: [{ type:'command', command, commandWindows, timeout }] }] } }。
   事件名、输入字段与输出字段（hookSpecificOutput.additionalContext）和另外三家同源，handler 直接复用。
   ⚠ Codex 的 hooks 还是 beta：装完可能要在它自己的界面里确认信任；本机没有 Codex CLI 样本，未做投递实测。 */
function codexDir() {
  return (process.env.CODEX_HOME || path.join(home, '.codex')).replace(/\\/g, '/');
}
function installCodex() {
  const dir = codexDir();
  if (MCP_ONLY) {
    let ok = true;
    if (MCP) ok = applyMcp('codex', { remove: false }) && ok;
    if (NO_MCP) ok = applyMcp('codex', { remove: true }) && ok;
    return ok;
  }
  // Codex 读项目级 .codex/hooks.json；在仓库根里跑安装器时优先写项目级，用户级只作旧版兜底。
  const inRepo = fs.existsSync(path.join(process.cwd(), 'tool', 'bin', 'convledger.mjs'));
  const projectRoot = inRepo ? process.cwd() : null;
  const file = projectRoot ? path.join(projectRoot, '.codex', 'hooks.json') : `${dir}/hooks.json`;
  if (!fs.existsSync(dir)) {
    if (!ENSURE_CONFIG) { console.log(`· Codex：没有 ${dir}（这台机器没检测到 Codex），跳过`); return true; }
    fs.mkdirSync(dir, { recursive: true });
  }
  if (projectRoot) fs.mkdirSync(path.dirname(file), { recursive: true });
  let obj = {}, existed = false, raw = '';
  if (fs.existsSync(file)) {
    raw = fs.readFileSync(file, 'utf8');
    existed = true;
    try { obj = JSON.parse(raw || '{}'); }
    catch (e) { console.log(`✗ ${file} 不是合法 JSON：${e.message}　（不写，先让你手工修）`); return false; }
  }
  obj.hooks = obj.hooks || {};
  let removed = 0;
  for (const [ev, defs] of Object.entries(obj.hooks)) {
    const kept = [];
    for (const d of defs || []) {
      const mine = (d.hooks || []).filter(MINE);
      removed += mine.length;
      const rest = (d.hooks || []).filter((h) => !MINE(h));
      if (rest.length) kept.push({ ...d, hooks: rest });
    }
    if (kept.length) obj.hooks[ev] = kept; else delete obj.hooks[ev];
  }
  if (REMOVE) {
    if (!existed) { console.log('· Codex：没有 hooks.json，无需卸载'); return applyMcp('codex', { remove: true }); }
    if (!Object.keys(obj.hooks).length) delete obj.hooks;
    fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
    console.log(`✓ Codex：已摘掉 ${removed} 条 convledger hook（${file}）；其余键原样`);
    return applyMcp('codex', { remove: true });
  }
  // Windows 上直接写两段带引号的命令会被 Codex 的启动器拆坏；写成 .cmd 再引用它。
  let cmd = `${quote(process.execPath)} ${quote(SCRIPT)} --origin host`;
  if (projectRoot && process.platform === 'win32') {
    const wrap = path.join(projectRoot, 'tool', 'hooks', 'codex-hook.cmd');
    fs.mkdirSync(path.dirname(wrap), { recursive: true });
    fs.writeFileSync(wrap, `@echo off\r\n"${process.execPath}" "${SCRIPT}" --origin host\r\nexit /b %ERRORLEVEL%\r\n`);
    cmd = quote(wrap);
  }
  const add = (ev, timeout) => {
    obj.hooks[ev] = [...(obj.hooks[ev] ?? []), { hooks: [{ type: 'command', command: cmd, commandWindows: cmd, timeout }] }];
  };
  // Codex 公开可用的只有 SessionStart / Stop 两类；PreCompact/PostCompact 写了也不会触发。
  add('SessionStart', 45); add('Stop', 30);
  if (existed) fs.writeFileSync(`${file}.bak-convledger`, raw);
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
  console.log(`✓ Codex：写回 ${file}`);
  console.log(`  hook 挂在：SessionStart / Stop · 备份 ${file}.bak-convledger`);
  console.log('  注意：Codex hooks 仍属 beta，需要在 Codex 配置里开 features.codex_hooks=true，并确认信任；本机没有 Codex 会话，投递未实测');
  return true;
}

const targets = clientArg === 'all' ? ['qoder', 'qoder-cn', 'claude-code', 'workbuddy', 'codex', 'opencode'] : [clientArg];
let ok = true;
for (const t of targets) {
  if (MCP_ONLY_CLIENTS.has(t)) {
    if (MCP) ok = applyMcp(t, { remove: false }) && ok;
    if (NO_MCP || REMOVE) ok = applyMcp(t, { remove: true }) && ok;
    continue;
  }
  const good = t === 'opencode' ? installOpencode() : t === 'codex' ? installCodex() : installOne(t);
  if ((t === 'opencode' || t === 'codex') && !MCP_ONLY) {
    if (MCP) ok = applyMcp(t, { remove: false }) && ok;
    if (NO_MCP) ok = applyMcp(t, { remove: true }) && ok;
  }
  ok = good && ok;
}
console.log(`  node=${process.execPath}\n  script=${SCRIPT}`);
process.exit(ok ? 0 : 1);
