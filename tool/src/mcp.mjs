// 薄 MCP（stdio）：只做协议适配，底层一律复用现有 CLI——
// 不复制闸门、不另写一套校验（PRD-interface §6）。
//
// 工具面刻意小（≤12）：读 7 + 写 4 + 错题守卫 1。结果默认 ≤4KB，超了明确标截断；
// 作用域默认跟宿主 cwd，跨会话必须显式给 session，不提供全库汇总。
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const BIN = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const MAX_CHARS = 4000;
const TIMEOUT_MS = 120000;

const str = (v) => String(v ?? '').trim();
const isInt = (v) => Number.isInteger(v) && v >= 0;

function argOk(v) {
  const s = str(v);
  if (!s || s.startsWith('-')) throw new Error(`参数不合法：${s}`);
  return s;
}

function sessionArgs(args) {
  if (args.session === undefined || args.session === null || args.session === '') return [];
  return ['--session', argOk(args.session)];
}

/** 宿主起 MCP 进程时的 cwd 不一定是项目目录；需要时让模型显式给。 */
function spawnCwd(args) {
  if (args.cwd === undefined || args.cwd === null || args.cwd === '') return process.cwd();
  const p = str(args.cwd);
  if (!path.isAbsolute(p)) throw new Error(`cwd 要绝对路径：${p}`);
  let st;
  try { st = fs.statSync(p); } catch { throw new Error(`cwd 不存在：${p}`); }
  if (!st.isDirectory()) throw new Error(`cwd 不是目录：${p}`);
  return p;
}

function clip(text, structured = false) {
  if (text.length <= MAX_CHARS) return { text, truncated: false };
  return { text: `${text.slice(0, MAX_CHARS)}\n…（已截断；${structured ? 'structuredContent 保留完整 JSON' : '用 session/after 续读，或直接跑 convledger 命令看全量'}）`, truncated: true };
}

function runCli(argv, stdinText, cwd) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...argv], { cwd: cwd || process.cwd(), windowsHide: true });
    let out = '', err = '', killed = false;
    const timer = setTimeout(() => { killed = true; try { child.kill(); } catch { /* 已退出 */ } }, TIMEOUT_MS);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; if (out.length > 256 * 1024) out = out.slice(0, 256 * 1024); });
    child.stderr.on('data', (d) => { err += d; if (err.length > 65536) err = err.slice(0, 65536); });
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out, err: `${err}\n${e.message}` }); });
    if (stdinText != null) { child.stdin.write(stdinText); child.stdin.end(); }
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) resolve({ code: 124, out, err: `${err}\n执行超时（${TIMEOUT_MS / 1000}s）` });
      else resolve({ code, out, err });
    });
  });
}

const json = (v) => JSON.stringify(v);

export const TOOLS = [
  {
    name: 'ledger_brief',
    description: '会话第一跳：最近一章/阶段、当前步、协作画像。',
    inputSchema: {
      type: 'object',
      properties: {
        chapter: { type: 'integer', minimum: 1 },
        phase: { type: 'integer', minimum: 1 },
        session: { type: 'string' }, cwd: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_context',
    description: '按需取项目上下文：目标、架构、进度、规则、经验与错误。',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string' },
        mode: { type: 'string', enum: ['pointer', 'full'] },
        cwd: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_find',
    description: '在账本里按关键词定位到段与行。',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' }, session: { type: 'string' }, cwd: { type: 'string' } },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_body',
    description: '按锚点回读原文；超长时用 after 续读。',
    inputSchema: {
      type: 'object',
      properties: {
        seg: { type: 'string' },
        after: { type: 'integer', minimum: 1 },
        session: { type: 'string' }, cwd: { type: 'string' },
      },
      required: ['seg'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_steps',
    description: '块表：每一步的主线/插曲与回读命令。',
    inputSchema: { type: 'object', properties: { session: { type: 'string' }, cwd: { type: 'string' } }, additionalProperties: false },
  },
  {
    name: 'ledger_digest',
    description: '写块综述的素材（--block 可单块/列表/区间）。',
    inputSchema: {
      type: 'object',
      properties: { block: { type: ['string', 'integer'] }, session: { type: 'string' }, cwd: { type: 'string' } },
      required: ['block'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_outstanding',
    description: '链路自检：还缺哪些综述/题名/阶段/候选/请求。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'ledger_summarise',
    description: '写块综述/任务题名；四道闸门全过才落盘。',
    inputSchema: {
      type: 'object',
      properties: { payload: { type: 'object' }, session: { type: 'string' }, cwd: { type: 'string' } },
      required: ['payload'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_structure',
    description: '写阶段或章（kind=phase|chapter），边界/锚点过闸才落盘。',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['phase', 'chapter'] },
        payload: { type: 'object' },
        session: { type: 'string' }, cwd: { type: 'string' },
      },
      required: ['kind', 'payload'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_claim',
    description: '写已证增量；六条判据全过才落盘。',
    inputSchema: {
      type: 'object',
      properties: { entries: { type: ['array', 'object'] }, session: { type: 'string' }, cwd: { type: 'string' } },
      required: ['entries'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_guard',
    description: '错题守卫：查/匹配/回执/永久；record 自报原始错题。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'match', 'report', 'record', 'put', 'feedback', 'permanent'] },
        entries: { type: ['array', 'object'] },
        id: { type: 'string' },
        outcome: { type: 'string', enum: ['fixed', 'not-applicable', 'different-cause', 'expected'] },
        reason: { type: 'string' },
        tool: { type: 'string' }, path: { type: 'string' }, command: { type: 'string' }, text: { type: 'string' },
        mode: { type: 'string', enum: ['pre', 'post'] },
        all: { type: 'boolean' },
        project: { type: 'string' }, session: { type: 'string' }, cwd: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'ledger_sync',
    description: '项目任务：progress 读进度 / status 读同步 / prepare / put。',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['progress', 'status', 'prepare', 'put'] },
        payload: { type: 'object' },
        project: { type: 'string' },
        session: { type: 'string' }, cwd: { type: 'string' },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
];

const projectArgs = (args) => (args.project ? ['--project', argOk(args.project)] : []);

async function callTool(name, args = {}) {
  const a = args && typeof args === 'object' ? args : {};
  const cwd = spawnCwd(a);
  switch (name) {
    case 'ledger_brief': {
      const argv = ['brief'];
      if (a.chapter !== undefined) argv.push('--chapter', String(a.chapter));
      if (a.phase !== undefined) argv.push('--phase', String(a.phase));
      argv.push(...sessionArgs(a));
      return runCli(argv, null, cwd);
    }
    case 'ledger_context': {
      const mode = str(a.mode || 'full');
      if (mode !== 'pointer' && mode !== 'full') throw new Error('mode 要是 pointer 或 full');
      const r = await runCli(['context', ...projectArgs(a), '--mode', mode, '--json'], null, cwd);
      if (r.code === 0) {
        const data = JSON.parse(r.out);
        r.json = data;
        r.out = mode === 'pointer' ? `${data.pointer}\n` : data.full || '';
      }
      return r;
    }
    case 'ledger_find': {
      const q = argOk(a.query);
      return runCli(['find', q, ...sessionArgs(a)], null, cwd);
    }
    case 'ledger_body': {
      const seg = argOk(a.seg);
      const argv = ['body', seg];
      if (a.after !== undefined) argv.push('--after', String(a.after));
      argv.push(...sessionArgs(a));
      return runCli(argv, null, cwd);
    }
    case 'ledger_steps':
      return runCli(['steps', ...sessionArgs(a)], null, cwd);
    case 'ledger_digest': {
      if (a.block === undefined || a.block === null || a.block === '') throw new Error('block 必填');
      return runCli(['digest', '--block', String(a.block), ...sessionArgs(a)], null, cwd);
    }
    case 'ledger_outstanding':
      return runCli(['outstanding', '--json'], null, cwd);
    case 'ledger_summarise':
      if (!a.payload || typeof a.payload !== 'object') throw new Error('payload 必须是对象');
      return runCli(['summarise', '--put', '-', ...sessionArgs(a)], json(a.payload), cwd);
    case 'ledger_structure': {
      const kind = str(a.kind);
      if (kind !== 'phase' && kind !== 'chapter') throw new Error('kind 要是 phase 或 chapter');
      if (!a.payload || typeof a.payload !== 'object') throw new Error('payload 必须是对象');
      return runCli([kind === 'phase' ? 'phases' : 'chapters', '--put', '-', ...sessionArgs(a)], json(a.payload), cwd);
    }
    case 'ledger_claim': {
      if (a.entries === undefined) throw new Error('entries 必填');
      const payload = Array.isArray(a.entries) ? a.entries : a.entries?.entries;
      if (!Array.isArray(payload)) throw new Error('entries 要是数组（或 {entries:[…]}）');
      return runCli(['claim', '--json', '-', ...sessionArgs(a)], json(payload), cwd);
    }
    case 'ledger_guard': {
      const action = str(a.action);
      const common = projectArgs(a);
      const entries = Array.isArray(a.entries) ? a.entries : a.entries?.entries;
      if (action === 'list') return runCli(['guard', ...(a.all ? ['--all'] : []), '--json', ...common], null, cwd);
      if (action === 'report') return runCli(['guard', '--report', '--json', ...common], null, cwd);
      if (action === 'match') {
        const argv = ['guard', '--match', ...common];
        if (a.mode === 'post') argv.push('--mode', 'post');
        for (const [k, flag] of [['tool', '--tool'], ['path', '--path'], ['command', '--command'], ['text', '--text']]) {
          if (a[k] !== undefined && a[k] !== null && a[k] !== '') argv.push(flag, str(a[k]));
        }
        return runCli(argv, null, cwd);
      }
      if (action === 'record') {
        if (!Array.isArray(entries) || !entries.length) throw new Error('record 需要 entries 数组');
        return runCli(['mistake', '--record', '-', '--json', ...common], json({ entries }), cwd);
      }
      if (action === 'put') {
        if (!Array.isArray(entries) || !entries.length) throw new Error('put 需要 entries 数组');
        return runCli(['guard', '--put', '-', '--json', ...common], json({ entries }), cwd);
      }
      if (action === 'feedback') {
        const id = argOk(a.id);
        const argv = ['guard', '--feedback', id, '--outcome', argOk(a.outcome), ...common];
        if (a.reason !== undefined) argv.push('--reason', str(a.reason));
        for (const [k, flag] of [['tool', '--tool'], ['path', '--path'], ['command', '--command'], ['text', '--text'], ['session', '--session']]) {
          if (a[k] !== undefined && a[k] !== null && a[k] !== '') argv.push(flag, str(a[k]));
        }
        return runCli(argv, null, cwd);
      }
      if (action === 'permanent') return runCli(['guard', '--permanent', argOk(a.id), ...common], null, cwd);
      throw new Error('action 要是 list / match / report / record / put / feedback / permanent');
    }
    case 'ledger_sync': {
      const action = str(a.action);
      if (action === 'progress') return runCli(['progress', ...projectArgs(a), '--json'], null, cwd);
      if (action === 'status') return runCli(['sync', '--status', ...projectArgs(a), '--json'], null, cwd);
      if (action === 'prepare') return runCli(['sync', '--prepare', ...projectArgs(a), ...sessionArgs(a)], null, cwd);
      if (action === 'put') {
        if (!a.payload || typeof a.payload !== 'object') throw new Error('put 需要 payload');
        return runCli(['sync', '--put', '-', ...projectArgs(a), ...sessionArgs(a)], json(a.payload), cwd);
      }
      throw new Error('action 要是 progress / status / prepare / put');
    }
    default:
      throw new Error(`未知工具：${name}`);
  }
}

function resultText(r, structured = false) {
  const text = (r.out || '').trim();
  const err = (r.err || '').trim();
  if (r.code === 0) return clip(text || '（无输出）', structured).text;
  const body = [text, err].filter(Boolean).join('\n') || `exit ${r.code}`;
  return clip(body).text;
}

function structuredResult(name, args, r) {
  if (r.code !== 0) return null;
  if (name === 'ledger_context') return r.json ?? null;
  if (name !== 'ledger_sync' || !['progress', 'status'].includes(args?.action)) return null;
  try { return JSON.parse(r.out); } catch { return null; }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handle(msg) {
  const id = msg?.id;
  const method = msg?.method;
  if (msg?.jsonrpc !== '2.0' || typeof method !== 'string') {
    if (id !== undefined) send({ jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: '不是合法 JSON-RPC 2.0' } });
    return;
  }
  if (id === undefined) return;   // 通知不需要回包
  try {
    if (method === 'initialize') {
      const pv = typeof msg.params?.protocolVersion === 'string' ? msg.params.protocolVersion : '2024-11-05';
      send({ jsonrpc: '2.0', id, result: { protocolVersion: pv, capabilities: { tools: {} }, serverInfo: { name: 'convledger', version: VERSION } } });
      return;
    }
    if (method === 'ping') { send({ jsonrpc: '2.0', id, result: {} }); return; }
    if (method === 'tools/list') { send({ jsonrpc: '2.0', id, result: { tools: TOOLS } }); return; }
    if (method === 'tools/call') {
      const name = str(msg.params?.name);
      if (!TOOLS.some((t) => t.name === name)) {
        send({ jsonrpc: '2.0', id, error: { code: -32602, message: `未知工具：${name}` } });
        return;
      }
      let r;
      try { r = await callTool(name, msg.params?.arguments ?? {}); }
      catch (e) { send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: String(e?.message ?? e) }], isError: true } }); return; }
      const structured = structuredResult(name, msg.params?.arguments, r);
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: resultText(r, !!structured) }], ...(structured ? { structuredContent: structured } : {}), isError: r.code !== 0 } });
      return;
    }
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `不支持的方法：${method}` } });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(e?.message ?? e).split('\n')[0] } });
  }
}

/** 启动 stdio 循环；stdout 只写 JSON-RPC，诊断一律走 stderr。 */
export function runMcpServer() {
  // 一行启动留痕：宿主连接失败时，先分清「没拉起」还是「拉起了但握手失败」。
  try {
    const f = new URL('../out/mcp-start.log', import.meta.url);
    fs.appendFileSync(f, `${new Date().toISOString()} pid=${process.pid} cwd=${process.cwd()}\n`);
  } catch { /* 留痕失败不影响服务 */ }
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  let pending = 0;
  let closed = false;
  const done = () => {
    pending--;
    if (closed && pending === 0) process.exit(0);
  };
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); }
    catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON 解析失败' } }); return; }
    pending++;
    handle(msg)
      .catch((e) => process.stderr.write(`[convledger-mcp] ${String(e?.message ?? e)}\n`))
      .finally(done);
  });
  // 管道/宿主关 stdin 时别把还在跑的 CLI 调用截断：等挂起请求回完再退。
  process.stdin.on('close', () => {
    rl.close();
    closed = true;
    if (pending === 0) process.exit(0);
  });
}

// 宿主直接 `node mcp.mjs` 起服务：没有这段，脚本只导出不启动，连接会瞬间断开。
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) runMcpServer();
