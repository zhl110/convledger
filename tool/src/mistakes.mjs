// 错题本：把「已经发生过的错误」记成原始事件（JSONL 追加），再给看板一份小摘要。
//
// 与 guards 的分工（PRD-mistakes §3）：
//   - 这里只回答「发生过什么」：工具报错、读法不对、瞬态、测试红；
//   - guards 回答「下次怎么判、怎么改」；本模块不生成守卫、不注入上下文。
// 独立性：只依赖 lib；不写 summaries/phases/claims/memories，不改它们的 schema。
import fs from 'node:fs';
import path from 'node:path';
import { readJsonl, sha } from './lib.mjs';

export const MISTAKE_SCHEMA = 'convledger-mistakes/1';
export const SUMMARY_SCHEMA = 'convledger-mistakes-summary/1';
export const CATEGORIES = [
  'tool_error', 'read_encoding', 'wrong_method', 'tool_unused',
  'missed_file', 'user_correction', 'test_fail', 'self_check', 'env_transient', 'capability_missing',
  // 安全策略拦截不是代码错误，也不是能靠命令「根治」的错：单独一类，写人话说明、不催修法。
  'security_blocked',
  // 命令开始执行但没返回结果（卡住/中断/超时）：从意图账本的反面推出来，不是工具报错。
  'incomplete',
];
export const STATUSES = ['raw', 'candidate', 'guarded', 'ignored', 'resolved'];
export const LIMITS = { PROJECT: 300, EXCERPT: 512, HEADLINE: 120, RECENT: 5 };

const projectsDir = (root) => path.resolve(root, '..', 'projects');
export const mistakesDir = (root, key) => path.join(projectsDir(root), key);
export const mistakesFile = (root, key) => path.join(mistakesDir(root, key), 'mistakes.jsonl');
export const summaryFile = (root) => path.resolve(root, '..', 'mistakes-summary.json');

const str = (v) => String(v ?? '').trim();
const list = (v) => (Array.isArray(v) ? v : []);
const stripAnsi = (s) => String(s ?? '').replace(/\u001b\[[0-9;]*m/g, '');
const nowIso = () => new Date().toISOString();

export function redact(s) {
  return String(s ?? '')
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}\b/g, '<redacted>')
    .replace(/\bghp_[A-Za-z0-9]{20,}\b/g, '<redacted>')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '<redacted>')
    .replace(/((?:api[_-]?key|access[_-]?token|token|password|passwd|secret)\s*[=:]\s*)([^\s"'`]+)/gi, '$1<redacted>')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+/gi, '$1<redacted>');
}

/** 只去掉易变部分（路径/行号/时间戳/地址），保留错误码与关键短语。 */
export function normalizeErrorText(s) {
  let t = String(s ?? '').toLowerCase();
  t = t.replace(/[a-z]:[\\/][^\s'"`|]+/gi, '<path>');
  t = t.replace(/(^|[\s(])\/(?:[^\s/'"`]+\/)+[^\s'"`)]+/g, '$1<path>');
  t = t.replace(/0x[0-9a-f]+/g, '<hex>');
  t = t.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g, '<uuid>');
  t = t.replace(/\b\d{4}-\d{2}-\d{2}[t ]\d{2}:\d{2}:\d{2}(?:\.\d+)?z?/g, '<time>');
  t = t.replace(/\b(line|column|col)\s*[:#]?\s*\d+/g, '$1 <n>');
  t = t.replace(/:\d+:\d+/g, ':<n>:<n>');
  return t.replace(/\s+/g, ' ').trim().slice(0, 300);
}

const firstLine = (s) => String(s ?? '').split('\n').map((x) => x.trim()).find(Boolean) || '';

export function fingerprint(payload) {
  const fp = [
    str(payload?.tool).toLowerCase(),
    normalizeErrorText(payload?.path),
    normalizeErrorText(payload?.command),
    str(payload?.category || 'tool_error'),
    normalizeErrorText(payload?.excerpt || payload?.text || payload?.headline),
  ].join('|');
  return sha(fp);
}

function contentText(v) {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map((x) => {
    if (typeof x === 'string') return x;
    return ['text', 'input_text', 'output_text'].includes(x?.type) ? String(x.text ?? '') : '';
  }).filter(Boolean).join('\n');
  if (v && typeof v === 'object') {
    const parts = [];
    for (const k of ['text', 'content', 'output', 'stdout', 'stderr']) {
      const t = contentText(v[k]);
      if (t) parts.push(t);
    }
    if (!parts.length && typeof v.message === 'string') parts.push(v.message);
    return parts.join('\n');
  }
  return '';
}

const toMs = (t) => (typeof t === 'number' ? t : Date.parse(t || 0) || 0);

/** 一家一个信封：Qoder/Claude/OpenCode 用 message，WorkBuddy 用顶层 role/content，
 *  Codex 原始 rollout 用 response_item.payload。统一成 {role, content, session}。 */
function recordView(rec) {
  if (!rec || typeof rec !== 'object') return { role: null, content: null, session: null };
  const p = rec.payload;
  const msg = rec.message || (p && (p.type === 'message' || p.role) ? p : null);
  const role = msg?.role || rec.role || (rec.type === 'user' ? 'user' : null);
  const content = msg?.content ?? rec.content;
  const session = rec.sessionId || rec.session_id || rec.sessionID || p?.session_id || null;
  return { role, content, session };
}

function parseArgs(v) {
  if (v && typeof v === 'object') return v;
  if (typeof v !== 'string' || !v.trim()) return {};
  try { return JSON.parse(v); } catch { return {}; }
}

/** 把不同宿主的原始信封折成扫描器认识的 tool_use/tool_result。
 *  WorkBuddy：扁平 function_call / function_call_result；Codex rollout：response_item.payload。 */
function normalizeScanRecord(rec) {
  if (!rec || typeof rec !== 'object') return rec;
  if (rec.type === 'function_call') {
    return {
      ...rec,
      message: { content: [{ type: 'tool_use', id: rec.callId, name: rec.name, input: parseArgs(rec.arguments) }] },
      sessionId: rec.sessionId,
    };
  }
  if (rec.type === 'function_call_result') {
    const text = contentText(rec.output);
    const ok = rec.status === 'completed';
    return {
      ...rec,
      message: { content: [{ type: 'tool_result', tool_use_id: rec.callId, is_error: !ok, content: text }] },
      toolUseResult: { exitCode: ok ? 0 : 1, stdout: text, stderr: '', isError: !ok },
      sessionId: rec.sessionId,
    };
  }
  const p = rec.payload;
  if (rec.type === 'response_item' && p) {
    if (p.type === 'function_call' || p.type === 'custom_tool_call') {
      return {
        ...rec,
        message: { content: [{ type: 'tool_use', id: p.call_id || p.callId || p.id, name: p.name, input: parseArgs(p.arguments ?? p.input) }] },
        sessionId: rec.sessionId || p.session_id || null,
      };
    }
    if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
      const text = contentText(p.output);
      return {
        ...rec,
        message: { content: [{ type: 'tool_result', tool_use_id: p.call_id || p.callId, is_error: false, content: text }] },
        toolUseResult: { exitCode: 0, stdout: text, stderr: '', isError: false },
        sessionId: rec.sessionId || p.session_id || null,
      };
    }
  }
  return rec;
}

function responseText(resp) {
  if (typeof resp === 'string') return stripAnsi(resp);
  if (Array.isArray(resp)) return contentText(resp);
  if (!resp || typeof resp !== 'object') return '';
  const parts = [];
  for (const k of ['stderr', 'stdout', 'output', 'text', 'message']) {
    const v = resp[k];
    if (typeof v === 'string' && v.trim()) parts.push(v);
  }
  if (resp.error) {
    if (typeof resp.error === 'string') parts.push(resp.error);
    else {
      if (typeof resp.error.message === 'string') parts.push(resp.error.message);
      if (typeof resp.error.stack === 'string') parts.push(resp.error.stack);
    }
  }
  const content = contentText(resp.content);
  if (content) parts.push(content);
  if (!parts.length) {
    try { parts.push(JSON.stringify(resp)); } catch { /* 环形对象 */ }
  }
  return stripAnsi(parts.join('\n')).slice(0, 4096);
}

const STRONG_ERROR = [
  /(?:^|\n)\s*(?:error|fatal|exception|traceback)\b/i,
  /\b(?:UnicodeDecodeError|UnicodeEncodeError|AssertionError|PermissionError|FileNotFoundError|ModuleNotFoundError|TypeError|ReferenceError|SyntaxError|KeyError|IndexError)\b/,
  /\b(?:ENOENT|EACCES|EPERM|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EADDRINUSE|EBUSY)\b/,
  /\bcommand not found\b|\bis not recognized as an internal or external command\b|\bno such file or directory\b/i,
  /\bnpm ERR!\b|\berror TS\d+\b|\btraceback \(most recent call last\)\b/i,
];

export function looksLikeErrorText(text) {
  const t = String(text ?? '');
  return STRONG_ERROR.some((re) => re.test(t));
}

/** 明确的 git 网络/推送失败措辞：即使命令末尾 `; echo $?` 把退出码吞成 0，也要认成错误。
 *  口径收窄到 git 的 fatal 行 + 代理/连接失败，不把普通正文里的 "error" 当失败。 */
const GIT_FAILURE_RE = /fatal:\s*(?:unable to access|could not read from remote repository|the remote end hung up unexpectedly|authentication failed|repository not found)|CONNECT tunnel failed|Couldn't connect to server|failed to connect to github\.com|proxy.*(?:failed|refused|502|503)|SSL_read:|unexpected eof while reading/i;

/** 通用下载/网络失败：curl/wget/npm/pip 的常见措辞。不是主手段（意图账本才是），
 *  但 PostToolUse 能直接认出来时就不必等 Stop 兜底。 */
const DOWNLOAD_FAILURE_RE = /curl:\s*\(\d+\)|operation timed out after \d+ milliseconds|unable to resolve host address|could not resolve host|npm ERR! network|network request to .* failed|getaddrinfo (?:ENOTFOUND|EAI_AGAIN)|download.*(?:stalled|failed)|failed to download|unable to download|连接超时|下载失败|无法连接到/i;

export function looksLikeGitFailure(text) {
  const s = String(text ?? '');
  return GIT_FAILURE_RE.test(s) || DOWNLOAD_FAILURE_RE.test(s);
}

/** 复合命令 `cmd; echo "EXIT=$?"` 会把真实退出码吞成 0；从输出里的回显读回来。
 *  只认显式的 `EXIT=<数字>` / `PUSH EXIT=<数字>` 这类回显，避免把普通数字当退出码。 */
export function echoedExitCode(resp) {
  if (!resp || typeof resp !== 'object') return null;
  const text = `${str(resp.stdout)}\n${str(resp.stderr)}\n${contentText(resp.content)}`;
  const m = text.match(/(?:^|\n)\s*[\w\s-]*EXIT\s*[=:]\s*(\d{1,3})\s*$/im);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function exitCodeOf(resp) {
  if (!resp || typeof resp !== 'object') return null;
  // 只认 exitCode/exit_code：WebFetch 之类会用 code 表示 HTTP 200，不能当退出码。
  const raw = resp.exitCode ?? resp.exit_code;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/** transcript 里的失败判定：显式失败优先；否则认被 echo 吞掉的退出码回显、明确的 git 网络失败措辞。 */
function transcriptFailed(b, result, command = '') {
  if (b?.is_error === true) return true;
  if (result?.isError === true) return true;
  const code = exitCodeOf(result);
  if (code !== null && code !== 0) return true;
  if (code === 0) {
    const echoed = echoedExitCode(result);
    if (echoed !== null && echoed !== 0) return true;
    const text = `${str(result?.stdout)}\n${str(result?.stderr)}\n${str(b?.content)}`;
    if (looksLikeGitFailure(text)) return true;
  }
  return false;
}

export function isErrorResponse(resp, { tool = '', command = '' } = {}) {
  if (typeof resp === 'string' || Array.isArray(resp)) {
    // 字符串回执没有 is_error 可依：只对 shell/命令类工具做文本判错，
    // 避免把用户文件内容里出现的 "Error:" 当成工具失败。
    const shellish = /^(?:bash|shell|zsh|sh|powershell|pwsh|cmd|terminal|exec|run|command)$/i.test(str(tool)) || !!str(command);
    return shellish ? looksLikeErrorText(contentText(resp)) : false;
  }
  if (!resp || typeof resp !== 'object') return false;
  if (resp.is_error === true || resp.isError === true) return true;
  if (resp.success === false || resp.ok === false) return true;
  const kind = str(resp.kind || resp.status).toLowerCase();
  if (['error', 'failed', 'failure', 'denied'].includes(kind)) return true;
  const code = exitCodeOf(resp);
  const echoed = echoedExitCode(resp);
  // 复合命令吞了退出码：输出里回显的真码优先。
  if (code === 0 && echoed !== null && echoed !== 0) return true;
  // 对命令类回执，认明确的 git 网络失败措辞（不认泛化的 "error"，避免把读到的文件正文当报错）。
  const shellish = /^(?:bash|shell|zsh|sh|powershell|pwsh|cmd|terminal|exec|run|command)$/i.test(str(tool)) || !!str(command);
  if (code === 0 && shellish && looksLikeGitFailure(`${str(resp.stdout)}\n${str(resp.stderr)}\n${contentText(resp.content)}`)) return true;
  if (code !== null) return code !== 0;
  if (resp.error) return true;
  if (str(resp.stderr)) return true;
  // 明确给了 kind/exitCode 且都没报错时，不再按正文猜——正文可能只是被读取的文件内容。
  return false;
}

const EXPECTED_CMDS = new Set(['grep', 'rg', 'ag', 'ack', 'diff', 'test', '[', 'findstr']);

/** 预期非零：grep 没匹配、diff 有差异、显式 --expect-fail / || true。 */
export function expectedNonZero(tool, command, resp) {
  const code = exitCodeOf(resp);
  if (code !== 1) return false;
  const c = str(command).replace(/\s+/g, ' ');
  if (!c) return false;
  if (/\|\|\s*true\b/i.test(c) || /\bif\s+!/i.test(c) || /--expect-(?:fail|error)\b/i.test(c)) return true;
  // 复合命令里任何一段是 grep/diff/... 时，退出 1 通常就是“没匹配”，不能只认第一个词。
  const segs = c.split(/\s*(?:&&|\|\||;|\|)\s*/).map((x) => x.trim()).filter(Boolean);
  const firsts = segs.map((seg) => seg.split(' ')[0].toLowerCase());
  if (firsts.some((f) => EXPECTED_CMDS.has(f))) return true;
  if (segs.some((seg) => /^git\s+grep\b/.test(seg))) return true;
  if (segs.some((seg) => /^git\s+diff\b/.test(seg) && /--quiet|--exit-code/.test(seg))) return true;
  return false;
}

/** 安全策略拦截：只认明确措辞，口径收窄，不误伤真错误（用户 2026-11-26 口径）。 */
const SECURITY_BLOCK_RE = /command blocked for security|blocked for security|COM object instantiation can run arbitrary code|operation blocked by (?:the )?security polic|被安全策略拦截|安全策略.*拦截/i;

/** 给安全拦截写人话说明：发生了什么、为什么、怎么处理。不生成假命令。 */
export function securityBlockedExplanation({ tool = '', command = '', text = '' } = {}) {
  const isCom = /COM object|New-Object\s+-ComObject|WScript\.Shell|PowerShell/i.test(`${command}\n${text}`);
  const what = isCom
    ? '某个命令要用 PowerShell 的 COM 对象（能执行任意代码的 Windows 组件），被本机安全策略拦下了。'
    : '某个命令被本机安全策略拦下了（这类命令能绕过常规校验执行别的代码）。';
  const why = '这是安全护栏在起作用，不是代码错误，也不是权限没配好；换个等价但不需要该组件的只读做法就能继续。';
  const how = '处理方式：用只读手段拿同样的结果（例如直接解析文件字节/用已有 CLI），或让用户在受控环境里显式放行；不要试图绕过安全策略本身。';
  return `${what}${why}${how}`;
}

export function categoryOf({ command = '', text = '' } = {}) {
  const s = `${command}\n${text}`;
  if (SECURITY_BLOCK_RE.test(s)) return 'security_blocked';
  if (/\b(?:ETIMEDOUT|ECONNRESET|ECONNREFUSED|EADDRINUSE|EBUSY|EAGAIN)\b|rate limit|too many requests|\b429\b|temporarily unavailable|being used by another process|port .* in use/i.test(s)
    || looksLikeGitFailure(s)) return 'env_transient';
  if (/Unicode(?:Decode|Encode)Error|codec can't (?:decode|encode)|illegal byte sequence|incorrect string value|invalid utf-?8|mojibake|�/i.test(s)) return 'read_encoding';
  if (/\b(?:AssertionError|tests? failed|\d+ (?:tests? )?failed)\b|npm ERR!|error TS\d+|^\s*FAIL\b/mi.test(s)) return 'test_fail';
  if (/\bENOENT\b|no such file|does not exist|cannot find (?:the )?path/i.test(s)) return 'missed_file';
  if (/not installed|no such executable|native_browser_viewport_unavailable|missing dependency|not available in your country/i.test(s)) return 'capability_missing';
  return 'tool_error';
}

const firstMeaningful = (s) => {
  for (const raw of String(s ?? '').split('\n')) {
    const line = raw.replace(/^#{1,6}\s*/, '').trim();
    if (!line) continue;
    if (/^(?:error|错误)[:：]?$/i.test(line)) continue;
    return line;
  }
  return '';
};

/** 从错误文本里抽「明确让你去执行的命令」。
 *  2026-11-26 真机教训：旧正则把 "COM object instantiation can run arbitrary code (e.g. …)"
 *  里的 run 当祈使动词，抓了 `arbitrary code (…)` 当修法命令，看板还给了「复制即根治」。
 *  收紧为：①反引号包起来的 Run/Try/Execute `cmd`；②行首/句首的祈使句 Run/Try/Execute cmd。
 *  叙述性用法（can/to/-ing run、Run 出现在句中）一律不算。 */
export function extractHint(text) {
  const s = String(text ?? '');
  if (SECURITY_BLOCK_RE.test(s)) return null; // 安全拦截没有「命令修法」，别给假根治入口
  const backtick = s.match(/\b(?:Run|Try|Please run|Execute)\s+`([^`]+)`/i);
  if (backtick) return backtick[1].trim().slice(0, 200) || null;
  // 行首或句末标点后的祈使句；前面有 can/to/will/… 的叙述用法不匹配
  const imperative = s.match(/(?:^|[.!?。！？;；]\s+|\n\s*)(?:Please\s+)?(?:Run|Try|Execute)\s+([^\n`]+)/i);
  if (!imperative) return null;
  const tail = imperative[1].trim();
  if (/^(?:can|to|will|would|should|may|might|could|not|never)\b/i.test(tail)) return null;
  return tail.replace(/[.。]\s*$/, '').slice(0, 200) || null;
}

function headlineOf({ tool, command, path: p, text }) {
  const line = firstMeaningful(text) || '工具返回错误';
  const where = str(command).slice(0, 48) || str(p).slice(-48);
  const head = `${str(tool) || 'tool'}${where ? ` · ${where}` : ''}：${line}`;
  return head.replace(/\s+/g, ' ').slice(0, LIMITS.HEADLINE);
}

/** 从 PostToolUse 载荷里判错；ok=false 时 expected=true 表示「预期非零，不该记」。 */
export function detectToolError(input = {}) {
  const tool = str(input.tool_name || input.tool);
  const ti = input.tool_input ?? input.toolInput ?? {};
  const resp = input.tool_response ?? input.tool_result ?? input.toolResult ?? input.result;
  const command = str(ti.command || ti.cmd);
  const filePath = str(ti.file_path || ti.filePath || ti.path || ti.notebook_path);
  const toolUseId = str(input.tool_use_id || input.toolUseId) || null;
  if (!resp) return { ok: false, expected: false, reason: 'no-response' };
  if (!isErrorResponse(resp, { tool, command })) return { ok: false, expected: false, reason: 'not-error' };
  if (expectedNonZero(tool, command, resp)) return { ok: false, expected: true, reason: 'expected-nonzero' };
  const raw = responseText(resp) || 'tool returned an error';
  const excerpt = redact(raw).slice(0, LIMITS.EXCERPT);
  const category = categoryOf({ command, text: excerpt });
  const blocked = category === 'security_blocked';
  return {
    ok: true,
    expected: false,
    tool,
    toolUseId,
    command: redact(command).slice(0, 500),
    path: filePath.slice(0, 500),
    excerpt,
    category,
    errorNorm: normalizeErrorText(excerpt),
    hint: extractHint(excerpt),
    // 安全拦截用人话说明「发生了什么 + 怎么处理」，不把错误原文当标题、也不给假命令。
    explanation: blocked ? securityBlockedExplanation({ tool, command, text: excerpt }) : null,
    headline: blocked
      ? `安全拦截：${str(tool) || '工具'}的一条命令被本机安全策略拦下（不是代码错误）`
      : headlineOf({ tool, command: redact(command), path: filePath, text: excerpt }),
  };
}

const pathTokens = (cmd) => {
  const m = String(cmd ?? '').match(/(?:[A-Za-z]:[\\/])?[^\s"'|;&<>]+\.([A-Za-z0-9]{1,6})(?![A-Za-z0-9_(])/g);
  return m ? [...new Set(m)] : [];
};
const pathToken = (cmd) => pathTokens(cmd).at(-1) || '';
const normTarget = (s) => String(s ?? '').replace(/\\/g, '/').toLowerCase();
const sameTarget = (a, b) => {
  const A = normTarget(a), B = normTarget(b);
  if (!A || !B) return false;
  if (A === B) return true;
  // 一个用相对路径、一个用绝对路径时，按结尾路径段匹配。
  return A.endsWith('/' + B) || B.endsWith('/' + A);
};
const normCmd = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
// 只把“同一操作的小改法”认作修法：同目标文件还不够，命令本身也要高度重合，
// 否则失败的 python 片段会被后面的 grep 冒充成修法。
/** 只读探测命令：查在不在、列目录、回显——不构成「换成别的方法把事办成」的修法。
 *  真机踩坑：reg.exe 被拦后，枚举 `command -v reg.exe` 的成功命令被 overlap 当修法。 */
const PROBE_CMD_RE = /(?:^|[;&|]\s*)(?:command\s+-v|type\b|where\b|which\b|ls\b|find\b|grep\b|cat\b|echo\b|stat\b|head\b|tail\b)\b/i;
const isProbeCommand = (s) => PROBE_CMD_RE.test(String(s ?? ''));
const cmdTokens = (s) => new Set(normCmd(s).split(/[^a-z0-9_.-]+/).filter((t) => t.length > 1));
const cmdOverlap = (a, b) => {
  const A = cmdTokens(a), B = cmdTokens(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const t of A) if (B.has(t)) hit++;
  return hit / (A.size + B.size - hit);
};
// 失败后直接改/写同一个文件，也是修法；这类成功没有可比的命令文本。
const MUTATING_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'write', 'edit', 'apply_patch', 'write_file', 'fs_write']);
const mutatesTarget = (s) => MUTATING_TOOLS.has(String(s.tool || ''))
  || /\b(?:write_text|writeFile(?:Sync)?|Set-Content|Out-File|New-Item|tee)\b/i.test(String(s.command || ''))
  || /(?:^|\s)>{1,2}\s*[^\s|&]+/.test(String(s.command || ''));

// 用户任务指令（“需要修改/新增/改成…”）不是错题；只有直接指出 agent 做错的语气才算纠正。
const CORRECTION_START_RE = /^(?:不对|错了|不是这样|不是这个|不是让你|我说过|我不是说过|你又|怎么又|别再|不要再|不要再用|别再用)/;
const CORRECTION_DIRECT_RE = /(?:你|您)(?:又|怎么又|是不是|是不是又|是不是没|没按|没用|忘了|搞错|弄错|做错|看错)|(?:你|您).{0,8}(?:不对|错了|不是这样|不是这个)/;
const CORRECTION_CUE_RE = /(不对|错了|不是这样|不是这个|应该用|不要用|别用|别再|重新|你是不是)/;
const CONTEXT_TEXT_RE = /This session is being continued|<summary>|The summary below covers|Context from:|<user_message\b|<system-reminder\b|<user_info\b|<identity_context\b/i;
const STRONG_RULE_RE = /(以后|记住|都这样|下次|永远|别再|不许再)/;
export const hasStrongCorrectionRule = (s) => STRONG_RULE_RE.test(String(s ?? ''));

/** 从 transcript 里捞「用户纠正」原话；只记有强信号的，避免把普通提问当错题。 */
export function scanTranscriptUserCorrections(content, { since = 0 } = {}) {
  const out = [];
  const seen = new Set();
  for (const line of String(content ?? '').split('\n')) {
    if (!line.trim()) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    const at = toMs(rec?.timestamp);
    if (since && at && at < since) continue;
    const v = recordView(rec);
    if (v.role !== 'user') continue;
    const text = (typeof v.content === 'string' ? v.content : contentText(v.content)).trim();
    if (!text || text.length > 2000 || CONTEXT_TEXT_RE.test(text)) continue;
    if (!CORRECTION_START_RE.test(text) && !(CORRECTION_DIRECT_RE.test(text) && CORRECTION_CUE_RE.test(text))) continue;
    const excerpt = redact(text).slice(0, LIMITS.EXCERPT);
    const key = normalizeErrorText(excerpt);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      category: 'user_correction',
      tool: 'user', toolUseId: null,
      command: null, path: null, fixedBy: null,
      excerpt, errorNorm: key,
      headline: `用户纠正：${firstLine(excerpt).slice(0, 80)}`,
      at: rec?.timestamp || null,
      session: v.session,
    });
  }
  return out;
}

/** 成功的工具调用（只取命令/路径/时间），用于识别根治命令是否真的执行成功。 */
export function scanTranscriptCommands(content) {
  const raws = [];
  for (const line of String(content ?? '').split('\n')) {
    if (!line.trim()) continue;
    try { raws.push(JSON.parse(line)); } catch { /* 半行/坏行跳过 */ }
  }
  const recs = raws.map(normalizeScanRecord);
  const calls = new Map();
  for (const rec of recs) {
    const blocks = Array.isArray(rec?.message?.content) ? rec.message.content : [];
    for (const b of blocks) {
      if (b?.type === 'tool_use' && b.id) calls.set(String(b.id), { name: b.name, input: b.input || {} });
    }
  }
  const out = [];
  for (const rec of recs) {
    const blocks = Array.isArray(rec?.message?.content) ? rec.message.content : [];
    const result = rec?.toolUseResult;
    for (const b of blocks) {
      if (b?.type !== 'tool_result') continue;
      const call = calls.get(str(b.tool_use_id));
      if (!call) continue;
      const ti = call.input || {};
      const tool = call.name || '';
      const command = tool === 'mcp_call' ? str(ti.toolName || ti.tool_name) : str(ti.command || ti.cmd);
      const failed = transcriptFailed(b, result, command);
      if (failed) continue;
      const p = str(ti.file_path || ti.filePath || ti.path || ti.notebook_path);
      out.push({ tool, command, path: p, at: rec.timestamp || null });
    }
  }
  return out;
}

/** Stop 兜底：从 transcript 里找失败的 tool_result（Qoder 的 PostToolUse 只报成功）。
 *  同一 tool_use_id 只算一次；同一目标随后用不同方法成功时，附上 fixedBy 供提炼守卫。 */
export function scanTranscriptErrors(content, { since = 0 } = {}) {
  const raws = [];
  for (const line of String(content ?? '').split('\n')) {
    if (!line.trim()) continue;
    try { raws.push(JSON.parse(line)); } catch { /* 半行/坏行跳过 */ }
  }
  const recs = raws.map(normalizeScanRecord);
  const calls = new Map();
  for (let idx = 0; idx < recs.length; idx++) {
    const blocks = Array.isArray(recs[idx]?.message?.content) ? recs[idx].message.content : [];
    for (const b of blocks) {
      if (b?.type === 'tool_use' && b.id) calls.set(String(b.id), { name: b.name, input: b.input || {}, seq: idx });
    }
  }

  const successes = [];
  for (let idx = 0; idx < recs.length; idx++) {
    const rec = recs[idx];
    const blocks = Array.isArray(rec?.message?.content) ? rec.message.content : [];
    const result = rec?.toolUseResult;
    for (const b of blocks) {
      if (b?.type !== 'tool_result') continue;
      const id = str(b.tool_use_id);
      const call = calls.get(id);
      if (!call) continue;
      const ti = call.input || {};
      const tool = call.name || '';
      const failed = transcriptFailed(b, result, str(ti.command || ti.cmd));
      if (failed) continue;
      const identity = tool === 'mcp_call' ? str(ti.toolName || ti.tool_name || tool) : tool;
      const command = tool === 'mcp_call' ? str(ti.toolName || ti.tool_name) : str(ti.command || ti.cmd);
      const p = str(ti.file_path || ti.filePath || ti.path || ti.notebook_path);
      const targets = p ? [p] : pathTokens(command);
      successes.push({ seq: idx, tool, identity, command, path: p, target: p || pathToken(command), targets });
    }
  }

  const out = [];
  const seen = new Set();
  for (let idx = 0; idx < recs.length; idx++) {
    const rec = recs[idx];
    const at = toMs(rec?.timestamp);
    if (since && at && at < since) continue;
    const blocks = Array.isArray(rec?.message?.content) ? rec.message.content : [];
    const result = rec?.toolUseResult;
    for (const b of blocks) {
      if (b?.type !== 'tool_result') continue;
      const id = str(b.tool_use_id);
      if (!id || seen.has(id)) continue;
      const call = calls.get(id);
      const ti = call?.input || {};
      const command = str(ti.command || ti.cmd);
      const filePath = str(ti.file_path || ti.filePath || ti.path || ti.notebook_path);
      const code = exitCodeOf(result);
      const failed = transcriptFailed(b, result, command);
      if (!failed) continue;
      if (expectedNonZero(call?.name, command, { exitCode: echoedExitCode(result) ?? code })) { seen.add(id); continue; }
      const text = typeof b.content === 'string' ? b.content : contentText(b.content);
      const parts = [result?.stderr, result?.stdout, text].map((x) => String(x ?? '').trim()).filter(Boolean);
      const raw = [...new Set(parts)].join('\n') || 'tool returned an error';
      const excerpt = redact(raw).slice(0, LIMITS.EXCERPT);
      const category = categoryOf({ command, text: excerpt });
      const hint = extractHint(excerpt);
      const targets = filePath ? [filePath] : pathTokens(command);
      const target = targets[0] || '';
      const sameFiles = (s) => {
        const list = s.targets?.length ? s.targets : (s.target ? [s.target] : []);
        if (!targets.length || !list.length) return !targets.length && !list.length;
        return targets.some((a) => list.some((b) => sameTarget(a, b)));
      };
      const identity = (call?.name || '') === 'mcp_call' ? str(ti.toolName || ti.tool_name || 'mcp_call') : (call?.name || '');
      const near = (s) => s.seq > idx && s.seq <= idx + 40;
      const changed = successes.filter((s) => near(s) && sameFiles(s)
        && (s.identity !== identity || normCmd(s.command) !== normCmd(command)));
      // 安全拦截没有「命令修法」：它靠改调用方式/显式放行解决，不是换成另一条命令。
      // 2026-11-26 真机：reg.exe 被拦后，一条「枚举 reg.exe/wmic.exe 在不在 PATH」的只读探测
      // 因 cmdOverlap 命中被当成修法，Stop hook 报「已解决：改用…」——误导且不真。
      const noFix = category === 'env_transient' || category === 'security_blocked';
      // 两边都没有目标文件时，纯探测命令（command -v / where / ls …）不算修法：
      // 它只是「看有没有」，不是「换方法把事办成」。有明确目标文件的仍走原判据。
      const realFix = (s) => !(!targets.length && !s.targets?.length && isProbeCommand(s.command));
      const fix = noFix ? null
        : changed.filter(realFix).find((s) => cmdOverlap(command, s.command) >= 0.4)
        || changed.filter(realFix).find(mutatesTarget)
        || (hint ? successes.filter(realFix).find((s) => near(s) && normCmd(s.command).includes(normCmd(hint))) : null);
      const retried = noFix ? null : successes.find((s) => near(s) && sameFiles(s)
        && s.identity === identity && normCmd(s.command) === normCmd(command));
      const workaround = (!noFix && !fix && !retried && category === 'capability_missing' && (call?.name || '') === 'mcp_call')
        ? successes.find((s) => s.seq > idx && s.seq <= idx + 12 && s.tool === 'mcp_call'
          && s.identity !== identity && s.identity.startsWith('mcp__'))
        : null;
      out.push({
        toolUseId: id,
        tool: call?.name || '',
        command: redact(command).slice(0, 500),
        path: filePath.slice(0, 500),
        excerpt,
        category,
        errorNorm: normalizeErrorText(excerpt),
        hint,
        headline: headlineOf({ tool: call?.name, command: redact(command), path: filePath, text: excerpt }),
        fixedBy: fix ? {
          tool: fix.tool || null,
          command: redact(fix.command).slice(0, 300) || null,
          note: mutatesTarget(fix) && !str(fix.command) ? `改用 ${fix.tool || '编辑'} 修改 ${fix.path || target || ''}`.trim() : null,
        } : null,
        retriedBy: retried ? { tool: retried.tool || null, command: redact(retried.command).slice(0, 300) || null } : null,
        workaround: workaround ? { tool: workaround.tool || null, command: redact(workaround.command).slice(0, 300) || null, note: '后续改用' } : null,
        at: rec?.timestamp || null,
        session: rec?.sessionId || rec?.session_id || null,
      });
      seen.add(id);
    }
  }
  return out;
}

function emptySummary() {
  return {
    schema: SUMMARY_SCHEMA,
    updatedAt: null,
    totals: { raw: 0, candidate: 0, guarded: 0, ignored: 0, resolved: 0, pending: 0, errors24h: 0, hits24h: 0, permanent: 0 },
    byProject: {},
    bySession: {},
    recent: [],
    fp: {},
  };
}

const validSummary = (p) => !!(p && p.schema === SUMMARY_SCHEMA && p.fp && p.totals && Array.isArray(p.recent));

export function readSummary(root) {
  try {
    const p = JSON.parse(fs.readFileSync(summaryFile(root), 'utf8'));
    if (validSummary(p)) return p;
  } catch { /* 没有或坏了都按空摘要 */ }
  return emptySummary();
}

/** 看板要能区分「没有摘要文件」和「摘要读/解析失败」，不能把失败显示成 0 待补。 */
export function readSummaryResult(root) {
  const file = summaryFile(root);
  if (!fs.existsSync(file)) return { ok: true, summary: emptySummary() };
  try {
    const p = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (validSummary(p)) return { ok: true, summary: p };
    return { ok: false, error: 'mistakes-summary.json 格式不对' };
  } catch {
    return { ok: false, error: 'mistakes-summary.json 读不出来' };
  }
}

function writeSummary(root, doc) {
  const file = summaryFile(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 1));
  fs.renameSync(tmp, file);
  return file;
}

function projectRows(root, key) {
  const file = mistakesFile(root, key);
  if (!fs.existsSync(file)) return [];
  const byFp = new Map();
  for (const rec of readJsonl(file)) {
    if (rec.type === 'unparseable') continue;
    if (rec.t === 'error' && rec.fingerprint) {
      if (!byFp.has(rec.fingerprint)) {
        const row = { ...rec };
        delete row.__line; delete row.__bytes;
        row.occurrences = 1;
        row.status = STATUSES.includes(row.status) ? row.status : 'raw';
        row.hint = row.hint || extractHint(row.excerpt);
        // 旧数据只有「### Error」这种无意义标题：读的时候按原文重算，不要求重写账本。
        if (!row.headline || /^###\s*Error\b/i.test(row.headline) || /：###\s*Error\b/i.test(row.headline)) {
          row.headline = headlineOf({ tool: row.tool, command: row.command, path: row.path, text: row.excerpt });
        }
        byFp.set(rec.fingerprint, row);
      }
    } else if (rec.t === 'status' && rec.fingerprint) {
      const row = byFp.get(rec.fingerprint);
      if (!row) continue;
      if (STATUSES.includes(rec.status)) row.status = rec.status;
      if (rec.guardId) row.guardId = rec.guardId;
      if (rec.fix) row.fix = rec.fix;
      if (rec.by) row.resolvedBy = rec.by;
      if (rec.note) row.resolveNote = rec.note;
      row.statusAt = rec.at ?? null;
      if (rec.status === 'resolved' || rec.status === 'guarded') row.resolvedAt = rec.at ?? null;
    } else if (rec.t === 'feedback' && rec.fingerprint) {
      const row = byFp.get(rec.fingerprint);
      if (!row) continue;
      if (rec.outcome === 'injected') { row.injected = (row.injected || 0) + 1; row.lastInjectedAt = rec.at ?? null; }
      if (rec.outcome === 'avoided') { row.avoided = (row.avoided || 0) + 1; row.lastAvoidedAt = rec.at ?? null; }
    }
  }
  return [...byFp.values()];
}

function carryCounts(root, key, rows) {
  const s = readSummary(root);
  for (const row of rows) {
    const prev = s.fp?.[`${key}:${row.fingerprint}`];
    if (!prev) continue;
    row.occurrences = Math.max(1, Number(prev.occurrences) || 1);
    row.lastAt = prev.lastAt || row.lastAt || row.at;
  }
  return rows;
}

export function rebuildSummary(root) {
  const doc = emptySummary();
  let dirs = [];
  try { dirs = fs.readdirSync(projectsDir(root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
  catch { dirs = []; }
  const cutoff = Date.now() - 24 * 3600 * 1000;
  const recent = [];
  for (const key of dirs.slice(0, 500)) {
    const rows = carryCounts(root, key, projectRows(root, key));
    if (!rows.length) continue;
    const counts = { raw: 0, candidate: 0, guarded: 0, ignored: 0, resolved: 0, pending: 0, errors24h: 0 };
    for (const row of rows) {
      const st = STATUSES.includes(row.status) ? row.status : 'raw';
      counts[st]++;
      if (st === 'raw' || st === 'candidate') counts.pending++;
      const at = Date.parse(row.lastAt || row.at || 0) || 0;
      if (at >= cutoff) counts.errors24h++;
      const sid = String(row.session || row.evidence?.[0]?.session || '').slice(0, 8);
      if (sid && (st === 'raw' || st === 'candidate' || st === 'guarded')) {
        const box = (doc.bySession[sid] = doc.bySession[sid] || { pending: 0, guarded: 0, errors24h: 0 });
        if (st === 'guarded') box.guarded++;
        else box.pending++;
        if (at >= cutoff) box.errors24h++;
      }
      doc.fp[`${key}:${row.fingerprint}`] = {
        id: row.id, project: key, at: row.at, lastAt: row.lastAt || row.at,
        occurrences: row.occurrences || 1, status: st, session: row.session || null, category: row.category,
      };
      recent.push({
        id: row.id, project: key, at: row.lastAt || row.at, session: row.session || null,
        title: row.headline || row.id, category: row.category || 'tool_error', status: st,
      });
    }
    doc.byProject[key] = counts;
    for (const [k, v] of Object.entries(counts)) {
      if (k === 'pending' || k === 'errors24h') continue;
      if (doc.totals[k] !== undefined) doc.totals[k] += v;
    }
    doc.totals.pending += counts.pending;
    doc.totals.errors24h += counts.errors24h;
  }
  recent.sort((a, b) => (Date.parse(b.at || 0) || 0) - (Date.parse(a.at || 0) || 0));
  doc.recent = recent.slice(0, LIMITS.RECENT);
  doc.updatedAt = nowIso();
  writeSummary(root, doc);
  return doc;
}

function loadSummary(root) {
  const s = readSummary(root);
  if (s.updatedAt) return s;
  return rebuildSummary(root);
}

function nextId(rows) {
  let max = 0;
  for (const r of rows) {
    const m = /^M(\d+)$/.exec(str(r.id));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `M${String(max + 1).padStart(3, '0')}`;
}

function appendLine(root, key, obj) {
  const file = mistakesFile(root, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(obj) + '\n');
  return file;
}

/** 容量保护：只淘汰 ignored/resolved 的最旧条目；pending/guarded 永不自动删。 */
function ensureCapacity(root, key, rows) {
  if (rows.length < LIMITS.PROJECT) return { ok: true, rows };
  const drop = rows.filter((r) => r.status === 'ignored' || r.status === 'resolved')
    .sort((a, b) => (Date.parse(a.lastAt || a.at || 0) || 0) - (Date.parse(b.lastAt || b.at || 0) || 0));
  const keep = new Set(rows.map((r) => r.fingerprint));
  for (const r of drop) {
    if (keep.size < LIMITS.PROJECT) break;
    keep.delete(r.fingerprint);
  }
  if (keep.size >= LIMITS.PROJECT) {
    return { ok: false, errors: [`项目错题已满 ${LIMITS.PROJECT} 条，且没有可淘汰的 ignored/resolved；先清理再来`] };
  }
  const left = rows.filter((r) => keep.has(r.fingerprint));
  const file = mistakesFile(root, key);
  const body = left.map((r) => JSON.stringify({ t: 'error', ...r, occurrences: undefined })).join('\n') + '\n';
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, file);
  return { ok: true, rows: left };
}

/**
 * 写一条原始错题；同指纹只更新摘要里的次数，不追加新行（PRD-mistakes §3.1）。
 * 失败不抛：调用方是 hook，必须自己决定是否静默。
 */
export function recordMistake(root, key, payload = {}) {
  if (!key) return { ok: false, errors: ['缺项目键'] };
  const at = str(payload.at) || nowIso();
  const excerpt = redact(stripAnsi(str(payload.excerpt || payload.text || ''))).slice(0, LIMITS.EXCERPT);
  const category = CATEGORIES.includes(payload.category) ? payload.category : 'tool_error';
  const entry = {
    t: 'error',
    id: str(payload.id) || null,
    at,
    session: str(payload.session) || null,
    seg: str(payload.seg) || null,
    host: str(payload.host) || null,
    tool: str(payload.tool) || null,
    toolUseId: str(payload.toolUseId) || null,
    command: redact(str(payload.command)).slice(0, 500),
    path: str(payload.path).slice(0, 500),
    category,
    headline: (str(payload.headline) || headlineOf({ tool: payload.tool, command: payload.command, path: payload.path, text: excerpt })).slice(0, LIMITS.HEADLINE),
    excerpt,
    errorNorm: str(payload.errorNorm) || normalizeErrorText(excerpt),
    // 安全拦截：人话说明落盘；hint 一律不写（没有「复制即根治」这回事）。
    explanation: category === 'security_blocked'
      ? (str(payload.explanation) || securityBlockedExplanation({ tool: payload.tool, command: payload.command, text: excerpt }))
      : null,
    hint: category === 'security_blocked' ? null : (str(payload.hint) || extractHint(excerpt)),
    fixedBy: payload.fixedBy && typeof payload.fixedBy === 'object'
      ? { tool: str(payload.fixedBy.tool) || null, command: str(payload.fixedBy.command) || null, note: str(payload.fixedBy.note) || null }
      : null,
    retriedBy: payload.retriedBy && typeof payload.retriedBy === 'object'
      ? { tool: str(payload.retriedBy.tool) || null, command: str(payload.retriedBy.command) || null }
      : null,
    workaround: payload.workaround && typeof payload.workaround === 'object'
      ? { tool: str(payload.workaround.tool) || null, command: str(payload.workaround.command) || null, note: str(payload.workaround.note) || null }
      : null,
    evidence: (list(payload.evidence).length ? list(payload.evidence) : (payload.session ? [{ session: str(payload.session), seg: str(payload.seg) || null, hash: str(payload.hash) || '' }] : []))
      .filter((a) => a && str(a.session))
      .map((a) => ({ session: str(a.session), seg: str(a.seg) || null, hash: str(a.hash) || '' })),
    status: STATUSES.includes(payload.status) ? payload.status : 'raw',
  };
  entry.fingerprint = str(payload.fingerprint) || fingerprint(entry);
  const fpKey = `${key}:${entry.fingerprint}`;
  const rows = carryCounts(root, key, projectRows(root, key));
  if (entry.toolUseId) {
    const dup = rows.find((r) => r.toolUseId === entry.toolUseId);
    if (dup) return { ok: true, added: false, deduped: true, id: dup.id, entry: { ...dup }, summary: readSummary(root) };
  }
  const summary = loadSummary(root);
  const hit = summary.fp?.[fpKey];
  if (hit) {
    hit.occurrences = (Number(hit.occurrences) || 1) + 1;
    hit.lastAt = at;
    summary.updatedAt = at;
    writeSummary(root, summary);
    const next = rebuildSummary(root);
    return { ok: true, added: false, id: hit.id, entry: { ...entry, id: hit.id, occurrences: hit.occurrences }, summary: next };
  }

  const cap = ensureCapacity(root, key, rows);
  if (!cap.ok) return { ok: false, errors: cap.errors };
  entry.id = entry.id || nextId(cap.rows);
  if (cap.rows.some((r) => r.id === entry.id)) return { ok: false, errors: [`id ${entry.id} 已存在`] };
  appendLine(root, key, entry);
  const next = rebuildSummary(root);
  return { ok: true, added: true, id: entry.id, entry: { ...entry, occurrences: 1 }, summary: next };
}

export function mistakePrompt(row) {
  const at = (row.evidence || [])[0];
  const workaround = row.fix?.type === 'workaround';
  const fix = row.fix && (row.fix.command || row.fix.note) ? (row.fix.command || row.fix.note) : (row.hint || '按上次修法处理');
  const kind = workaround ? '已绕过' : '已解决';
  // 绕过类：绕法先给（别卡住），根治命令随后给（治本）；两者可能同源也可能不同。
  const root = workaround && row.hint && row.hint !== fix ? `；根治办法 ${String(row.hint).slice(0, 120)}` : '';
  const tail = workaround && !root ? '；根治办法还没写，先用绕法顶住' : '';
  return `[错题${row.id}·复用] 上次同类错误${kind}：改用 ${String(fix).slice(0, 120)}${root}${tail}。原文 ${at && at.session ? `${at.session}${at.seg ? ':' + at.seg : ''}` : '—'}`;
}

export function readMistakes(root, key, { all = false } = {}) {
  const rows = carryCounts(root, key, projectRows(root, key));
  const filtered = rows.filter((r) => all || (r.status !== 'ignored' && r.status !== 'resolved'));
  filtered.sort((a, b) => (Date.parse(b.lastAt || b.at || 0) || 0) - (Date.parse(a.lastAt || a.at || 0) || 0));
  return { total: filtered.length, file: mistakesFile(root, key), rows: filtered };
}

/** 用户视角的两类：可解（已有绕法/修法，下次能召回）vs 暂不可解（当前没有可复用办法）。
 *  不存盘，读时派生——避免和现有 category/status/fix 三个维度打架。 */
export function solveClassOf(row) {
  const hasFix = !!(row.fix && (row.fix.command || row.fix.note || row.fix.type))
    || !!(row.fixedBy && (row.fixedBy.command || row.fixedBy.note))
    || !!(row.workaround && (row.workaround.command || row.workaround.note))
    || !!(row.retriedBy && row.retriedBy.command)
    || !!(row.hint && row.category !== 'security_blocked');
  const settled = ['resolved', 'guarded'].includes(row.status);
  return (hasFix || settled) ? 'solvable' : 'unsolved';
}

/** 看板错题本页：跨项目列出原始错题；项目名只读 project.json，不扫账本。 */
export function readAllMistakes(root, { all = false, project = null } = {}) {
  let keys = [];
  if (project) keys = [project];
  else {
    try { keys = fs.readdirSync(projectsDir(root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
    catch { keys = []; }
  }
  const rows = [];
  for (const key of keys.slice(0, 500)) {
    let name = key;
    try { name = JSON.parse(fs.readFileSync(path.join(mistakesDir(root, key), 'project.json'), 'utf8')).name || key; } catch { /* 没名字用键 */ }
    for (const r of carryCounts(root, key, projectRows(root, key))) {
      if (!all && (r.status === 'ignored' || r.status === 'resolved')) continue;
      rows.push({ ...r, project: key, projectName: name, solveClass: solveClassOf(r) });
    }
  }
  rows.sort((a, b) => (Date.parse(b.lastAt || b.at || 0) || 0) - (Date.parse(a.lastAt || a.at || 0) || 0));
  return { total: rows.length, rows };
}

export function feedbackMistake(root, key, id, outcome, { at = nowIso() } = {}) {
  if (!['injected', 'avoided'].includes(outcome)) return { ok: false, errors: ['outcome 要是 injected / avoided'] };
  const row = projectRows(root, key).find((r) => r.id === id);
  if (!row) return { ok: false, errors: [`没有错题 ${id}`] };
  appendLine(root, key, { t: 'feedback', fingerprint: row.fingerprint, outcome, at });
  const summary = rebuildSummary(root);
  return { ok: true, entry: { ...row, injected: (row.injected || 0) + (outcome === 'injected' ? 1 : 0), avoided: (row.avoided || 0) + (outcome === 'avoided' ? 1 : 0) }, summary };
}

/** 根治移除：绕过的错题在真正补全后从错题本消失（另存 root-fixed.jsonl 审计）。 */
export function rootFixMistake(root, key, id, { at = nowIso(), note = '' } = {}) {
  const row = projectRows(root, key).find((r) => r.id === id);
  if (!row) return { ok: false, errors: [`没有错题 ${id}`] };
  if (!row.fix || row.fix.type !== 'workaround') return { ok: false, errors: ['只有“已绕过”的错题需要根治移除'] };
  const file = mistakesFile(root, key);
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  const keep = [];
  let removed = 0;
  for (const line of lines) {
    let rec;
    try { rec = JSON.parse(line); } catch { keep.push(line); continue; }
    if (rec && rec.fingerprint === row.fingerprint) { removed++; continue; }
    keep.push(line);
  }
  if (!removed) return { ok: false, errors: [`错题 ${id} 没有可移除的记录`] };
  const archive = path.join(mistakesDir(root, key), 'root-fixed.jsonl');
  fs.appendFileSync(archive, JSON.stringify({ t: 'root-fixed', at, id, fingerprint: row.fingerprint, note, row }) + '\n');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, keep.join('\n') + (keep.length ? '\n' : ''));
  fs.renameSync(tmp, file);
  const summary = rebuildSummary(root);
  return { ok: true, entry: row, removed, archive, summary };
}

export function setMistakeStatus(root, key, id, status, { guardId = null, by = 'user', fix = null, note = '' } = {}) {
  if (!STATUSES.includes(status)) return { ok: false, errors: [`status 要是 ${STATUSES.join(' / ')}`] };
  const rows = projectRows(root, key);
  const row = rows.find((r) => r.id === id);
  if (!row) return { ok: false, errors: [`没有错题 ${id}`] };
  const at = nowIso();
  appendLine(root, key, {
    t: 'status', fingerprint: row.fingerprint, status, at, by,
    ...(guardId ? { guardId } : {}),
    ...(fix ? { fix } : {}),
    ...(note ? { note: String(note).slice(0, 300) } : {}),
  });
  const summary = rebuildSummary(root);
  return { ok: true, entry: { ...row, status, guardId: guardId ?? row.guardId ?? null, fix: fix ?? row.fix ?? null, resolvedBy: by, resolvedAt: at }, summary };
}
