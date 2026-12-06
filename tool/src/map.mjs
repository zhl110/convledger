// map — 一个 hub 服务所有会话：固定端口 + 按会话路径（/s/<会话>/）。
//
// 旧口径是「一段会话一张画布、一段会话一个端口」（8765 起往后扫）：两个 agent
// 同时用就是两个端口两个网址，谁先起谁占着。现在只有一个服务、一个地址，
// 会话由路径决定；`/` 是会话库，`/s/<sid>/` 是某段会话的画布。
// 契约见 tool/PRD-maphub.md。
//
// The page (./../web) is a shell plus a JSON poll, not a server-rendered document:
// re-rendering from /data.json keeps selection and scroll alive across refreshes.
// The payload publishes only what the route layer already publishes — structure,
// anchors, one-liners. Bodies stay in the runner's JSONL: the map points at them with
// an anchor, `convledger body Sxx` re-reads them.
// 画布服务过的会话会在 store 里留一份逐字归档（source.jsonl）；源日志被运行器清掉后，
// /body 改读归档并在正文首行声明——这张画布的价值之一是让这段对话不随运行器消失。
// Bound to 127.0.0.1 and Host-fenced, the same posture other local bridges use.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadLedger, renderBody, resolveSegments, storeDir, syncArchive, archiveState } from './store.mjs';
import { readView } from './view.mjs';
import { handoffText } from './brief.mjs';
import { appendNote, appendRequest } from './notes.mjs';
import { BODY_BUDGET_TOKENS } from './cost.mjs';
import { findSession, isDefaultStore, LIVE_MIN } from './library.mjs';
import { readState, stateFile } from './state-io.mjs';
import { projectView } from './progress.mjs';
import { sourceIndex } from './project.mjs';
import { projectPageHtml, projectEmptyHtml } from './project-page.mjs';
import { readPrefs, writePrefs } from './prefs.mjs';
import { codeFingerprint, alignDeployWatermark } from './version-state.mjs';
import { readLlm, writeLlm, clearLlm, setEnabled, llmOn, maskKey, probeEndpoints, detectBridge, pickModel, pickCheapModel, classifyModel, modelPolicy, testLlm, saveKeyEntry, listSavedKeys, useSavedKey, removeSavedKey, ensureActiveSaved, setModel, updateKeyEntry, setModelPolicy, refreshModelCatalog, isOmniRoute, isLoopbackURL, KNOWN_ENDPOINTS, savedKeyConfig } from './llm.mjs';
import { liveStatus, readLlmOutage } from './llm-status.mjs';
import { runIntegration } from './status.mjs';
import { readUserMemories } from './memories.mjs';
import { readSummary, readAllMistakes, readMistakes, setMistakeStatus, rootFixMistake } from './mistakes.mjs';
import { readGuardSummary, readUserGuards, readAllGuardsAcrossProjects, makePermanent, retireAnyGuard, putGuards } from './guards.mjs';
import { ADAPTED } from './discover.mjs';
import { MCP_AUTO } from './agents.registry.mjs';
import { buildFeatures } from './features.mjs';
import { createRefresh } from './refresh.mjs';
import { readActivities } from './activity.mjs';
import { readRemoteState, checkRemoteAsync, createRemoteChecker, readUpdateJob, writeUpdateJob, finishUpdateJob, updateJobFile, updateLogFile } from './remote-update.mjs';
import { readProjectSource } from './project-context.mjs';
import { cacheIdentity, failureFreshnessState, freshness, freshnessError } from './freshness.mjs';
import { createRequestLog } from './request-log.mjs';

const WEB = new URL('../web/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
const CLI = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
const TOOL_ROOT = path.dirname(WEB.replace(/\/$/, ''));
// 说明页与左栏署名都标当前版本；唯一来源是 tool/package.json，不在页面里写死。
const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
// fixed allowlist, not a path join: the url comes from a browser.
// `/` 是会话库；`/s/<sid>/` 出流程图；`/atlas` 留作旧别名（跳到最近写入的那段会话）。
const ASSETS = {
  '/': ['hub.html', 'text/html; charset=utf-8'],
  '/hub.css': ['hub.css', 'text/css; charset=utf-8'],
  '/hub.js': ['hub.js', 'text/javascript; charset=utf-8'],
  '/atlas.css': ['atlas.css', 'text/css; charset=utf-8'],
  '/atlas.js': ['atlas.js', 'text/javascript; charset=utf-8'],
  '/architecture': ['architecture.html', 'text/html; charset=utf-8'],
  '/vendor/three.module.min.js': ['vendor/three.module.min.js', 'text/javascript; charset=utf-8'],
  // 素材库 Allo 字体：固定路由，不做路径拼接；中文不靠它渲染。
  '/fonts.css': ['fonts.css', 'text/css; charset=utf-8'],
  '/fonts/allo-ui.woff2': ['fonts/allo-ui.woff2', 'font/woff2'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
  '/icon-small.svg': ['icon-small.svg', 'image/svg+xml'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
  // 默认 ICO 也走新「账本锚点」多尺寸图；旧 convledger.ico 只有 16px 旧稿，留着会让任务栏回到旧图标。
  '/favicon.ico': ['convledger-v3.ico', 'image/x-icon'],
  '/convledger.ico': ['convledger-v3.ico', 'image/x-icon'],
  // 多尺寸 ICO：新文件名绕开 Windows 图标缓存。
  '/favicon-v3.ico': ['favicon-v3.ico', 'image/x-icon'],
  '/convledger-v3.ico': ['convledger-v3.ico', 'image/x-icon'],
  '/icon-v3.ico': ['icon-v3.ico', 'image/x-icon'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/app': ['app.html', 'text/html; charset=utf-8'],
  '/app.css': ['app.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/icons/icon-16-v2.png': ['icons/icon-16-v2.png', 'image/png'],
  '/icons/icon-24-v2.png': ['icons/icon-24-v2.png', 'image/png'],
  '/icons/icon-32-v2.png': ['icons/icon-32-v2.png', 'image/png'],
  '/icons/icon-48-v2.png': ['icons/icon-48-v2.png', 'image/png'],
  '/icons/icon-64-v2.png': ['icons/icon-64-v2.png', 'image/png'],
  '/icons/icon-192.png': ['icons/icon-192.png', 'image/png'],
  '/icons/icon-512.png': ['icons/icon-512.png', 'image/png'],
  '/icons/icon-192-v2.png': ['icons/icon-192-v2.png', 'image/png'],
  '/icons/icon-512-v2.png': ['icons/icon-512-v2.png', 'image/png'],
  '/agent-icons/qoder.png': ['agents/qoder.png', 'image/png'],
  '/agent-icons/claude-code.png': ['agents/claude-code.png', 'image/png'],
  '/agent-icons/workbuddy.png': ['agents/workbuddy.png', 'image/png'],
  '/agent-icons/opencode.png': ['agents/opencode.png', 'image/png'],
  '/agent-icons/codex.png': ['agents/codex.png', 'image/png'],
  '/agent-icons/trae-cn.png': ['agents/trae-cn.png', 'image/png'],
  '/agent-icons/kimi.png': ['agents/kimi.png', 'image/png'],
  '/agent-icons/copilot.png': ['agents/copilot.png', 'image/png'],
  '/agent-icons/codebuddy.png': ['agents/codebuddy.png', 'image/png'],
  '/agent-icons/kukuai.png': ['agents/kukuai.png', 'image/png'],
  '/agent-icons/lingxi.png': ['agents/lingxi.png', 'image/png'],
  // 赞赏收款码：走正常 token 门禁（页面带 cookie），不列 PUBLIC_STATIC。
  '/reward/wechat.png': ['reward/wechat.png', 'image/png'],
  '/reward/alipay.png': ['reward/alipay.png', 'image/png'],
};
const CANVAS = ['atlas.html', 'text/html; charset=utf-8'];

export function asset(url) {
  const hit = ASSETS[String(url).split('?')[0]];
  if (!hit) return null;
  return { type: hit[1], body: fs.readFileSync(path.join(WEB, hit[0])) };
}

const HOST_OK = (host, port) => {
  const h = String(host || '').toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === '127.0.0.1' || h === 'localhost';
};

// The page is the only legitimate writer, and it is same-origin. A cross-origin page
// cannot send application/json without a preflight this server never grants, and a
// missing Origin (curl, the probe) is allowed — the Host fence already keeps other
// hosts out. Reads stay open to both origins only in the sense that same-origin pages
// send no Origin on GET; a hostile GET cannot write anything.
const ORIGIN_OK = (origin, port) => !origin || origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;

const readBody = (req, limit = 64 * 1024) => new Promise((resolve, reject) => {
  let size = 0;
  const chunks = [];
  req.on('data', (d) => {
    size += d.length;
    if (size > limit) { reject(new Error(`请求体超过 ${limit} 字节`)); req.destroy(); return; }
    chunks.push(d);
  });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

/** hub 的探活：只认 {hub:true}。端口上活着别的服务不算数——地址稳定优先。 */
export async function probeHub(port, { tries = 2, timeout = 1500 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(timeout) });
      if (r.ok) {
        const j = await r.json();
        if (j?.hub === true) return j;
        return null;
      }
    } catch { /* 重试一次再判 */ }
  }
  return null;
}

export const hubFile = (root) => path.join(path.dirname(root), 'hub.json');
/** 门禁钥匙单独落盘：hub.json 只记进程与端口，停 hub 时会删；token 不能跟着消失，
 *  否则每次重启都换钥匙，已开着的应用窗会停在启动页（2026-11-14 用户报障）。 */
export const hubTokenFile = (root) => path.join(path.dirname(root), 'hub-token');

function listenOnce(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (e) => { server.off('listening', onListening); reject(e); };
    const onListening = () => { server.off('error', onError); resolve(); };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

const iso = (t) => {
  if (t == null || t === '') return null;
  const v = typeof t === 'string' && /^\d{10,13}$/.test(t) ? Number(t) : t;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** 每段会话一份运行态：归档同步一次。重算与节流交给 refresh 管理器（后台 worker）。 */
const SESS = new Map();   // cacheIdentity(root, `session:${id}`) -> state
function stateOf(root, id) {
  const key = cacheIdentity(root, `session:${id}`);
  let st = SESS.get(key);
  if (!st) {
    st = { id, dir: storeDir(root, id), lastError: null, error: null, generatedAt: new Date().toISOString(), lastSuccessAt: null, synced: false, sourceFile: null };
    SESS.set(key, st);
  }
  if (!st.sourceFile) {
    try { st.sourceFile = JSON.parse(fs.readFileSync(path.join(st.dir, 'ledger.json'), 'utf8')).sourceFile ?? null; } catch { /* 还没建账 */ }
    if (!st.sourceFile && isDefaultStore(root)) st.sourceFile = sourceIndex().byId.get(id)?.file ?? null;
  }
  return st;
}

function syncArchiveOnce(st) {
  if (st.synced) return;
  st.synced = true;
  try {
    const file = JSON.parse(fs.readFileSync(path.join(st.dir, 'ledger.json'), 'utf8')).sourceFile;
    if (file) syncArchive(st.dir, file);
  } catch { /* 账本还读不到：重建会把原因写进 lastError */ }
}

/** 旧别名 /atlas 落点：最近写入的那段会话（源 mtime 优先，归档/builtAt 兜底）。 */
async function newestSession(root, refresh) {
  try {
    // 从 worker 快照缓存取；缓存还没算好就返回 null，绝不在 /atlas 这一跳同步扫全库。
    const all = ((await refresh.getSessions(root)).payload.groups ?? []).flatMap((g) => g.sessions ?? []);
    all.sort((a, b) => String(b.lastWriteAt ?? b.builtAt ?? '').localeCompare(String(a.lastWriteAt ?? a.builtAt ?? '')));
    return all[0]?.id ?? null;
  } catch { return null; }
}

// 【2026-11-13 卡死修复】项目清单、项目成员、项目页 live/经验/画像/记忆欠项这些全库重活
// 原先都在主线程同步跑（projectsOf 11.7s、projectLive 9.7s），5 秒轮询把事件循环堵死。
// 现在统一由 createRefresh() 的 worker 缓存供货，主线程只回缓存、只标 refreshing。
// 新会话自动入库（PRD-load）：只对默认 store 生效（DEFAULT_STORE 由 library 统一给出）——
// 测试用的临时 store 绝不能去扫真会话。建账本身全在后台 worker，主线程只派发。
// 主线程每 15s 一次 GET 触发：空闲就派一个 sweep 给 worker。主线程不再 listSessions/build——
// 那正是多 agent＋长对话把机器卡死重启的病根（旧版在这里同步建全机旧对话）。
let sweepAt = 0;
function sweepNewSessions(root, refresh) {
  if (!isDefaultStore(root)) return;
  const now = Date.now();
  if (now - sweepAt < 15000) return;
  sweepAt = now;
  const { autoBuild } = readPrefs(root);
  refresh.sweep(root, { mode: autoBuild, liveMin: LIVE_MIN, cap: 1 });
}
export async function serveMap(opts = {}) {
  const { root, rebuildSec = 20, pidFile = null } = opts;
  const port0 = opts.port ?? opts.ports?.[0] ?? 8765;
  const startedAt = new Date().toISOString();
  // hub 记下「启动时跑的是哪份代码」。判旧版只比内容指纹，不看 mtime：
  // 文件被原样重写（hook 安装器重落一遍）不该让正在跑的最新代码被误判成旧版。
  const codeHash = codeFingerprint(path.resolve(root, '..', '..'));
  // 重算与节流全交给它：视图先回缓存、后台 worker 再算新的，前台永不阻塞。
  const refresh = createRefresh();
  const remoteChecker = opts.remoteChecker || createRemoteChecker();
  // ---- 门禁 token（2026-11-14 用户要求：浏览器 Web 入口下线，只留桌面应用窗）----
  // token 落在本机 out/hub.json。已有合法 token 就沿用——hub 重启不换钥匙，
  // 已开着的应用窗停几秒后轮询自动恢复，不用重开窗口；首次（没记录）才生成新的。
  const keyFile = opts.keyFile ?? hubTokenFile(root);
  const hubToken = (() => {
    // 先读专用钥匙文件，再兼容旧版只存在 hub.json 里的 token；都没有才生成。
    for (const f of [keyFile, pidFile]) {
      if (!f) continue;
      try {
        const raw = fs.readFileSync(f, 'utf8').trim();
        const t = raw.startsWith('{') ? JSON.parse(raw).token : raw;
        if (typeof t === 'string' && /^[0-9a-f]{48}$/.test(t)) return t;
      } catch { /* 换下一个来源 */ }
    }
    return crypto.randomBytes(24).toString('hex');
  })();
  try {
    fs.mkdirSync(path.dirname(keyFile), { recursive: true });
    fs.writeFileSync(keyFile, hubToken);
  } catch { /* 写不出钥匙文件＝老窗口下次重启会掉线；本次仍可用 */ }
  // ---- 常驻直到明确停：hub 不再按空闲时间自杀。托盘在退出时显式停它，
  // 命令行用 `convledger map --stop`；窗口关了、托盘还活着时它继续供热。

  // hub 的请求留痕器：异常全记、正常采样、超限轮转（request-log.mjs）。
  const requestLog = createRequestLog(path.join(path.dirname(root), 'hub-requests.log'));

  const server = http.createServer(async (req, res) => {
    if (!HOST_OK(req.headers.host, port0)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('只允许本机访问\n');
    }
    const u = new URL(String(req.url || '/'), `http://127.0.0.1:${port0}`);
    const url = u.pathname;
    const method = String(req.method || 'GET').toUpperCase();
    const send = (code, type, body) => {
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    const json = (code, obj) => send(code, 'application/json; charset=utf-8', JSON.stringify(obj));
    const redirect = (location) => { res.writeHead(302, { location, 'cache-control': 'no-store' }); res.end(); };
    // /health 排在所有轮询、派生与派活之前，且完全不碰磁盘：探活永远 <1ms。
    // 旧版要 readdirSync + 逐目录 existsSync（2836 次 stat），且排在重活后面，
    // 主线程被 projectSummaries 占住时连探活都排不上队 → 页面 Failed to fetch。
    if (url === '/health' && method === 'GET') {
      return json(200, { ok: true, hub: true, port: port0, pid: process.pid, startedAt, rebuildSec, sessions: null, codeHash });
    }
    // ---- 门禁：token 在 query（?k=）/ cookie（hubk）/ 头（x-hub-key）任一即可 ----
    // /health 豁免（探活只回 pid/port，不含 token）；其余一律要票。
    // 图标/清单也豁免：窗口图标（任务栏）与 PWA 清单由浏览器外壳裸取、常常不带 cookie，
    // 被挡成 403 会让任务栏回退成浏览器自己的 logo（2026-11-14 用户报障）。
    const PUBLIC_STATIC = new Set(['/favicon.ico', '/convledger.ico', '/manifest.webmanifest',
      '/favicon.svg', '/icon.svg', '/icon-small.svg',
      '/icons/icon-16-v2.png', '/icons/icon-24-v2.png', '/icons/icon-32-v2.png',
      '/icons/icon-48-v2.png', '/icons/icon-64-v2.png',
      '/icons/icon-192.png', '/icons/icon-512.png',
      '/icons/icon-192-v2.png', '/icons/icon-512-v2.png']);
    const qk = u.searchParams.get('k') || '';
    const cookieKey = String(req.headers.cookie || '').match(/(?:^|;\s*)hubk=([0-9a-f]+)/)?.[1] || '';
    const supplied = [qk,
      cookieKey,
      String(req.headers['x-hub-key'] || '')]
      .find((v) => v.length === hubToken.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(hubToken)));
    const isPublic = method === 'GET' && PUBLIC_STATIC.has(url);
    // 请求留痕：异常全记、正常 GET 采样、文件有界轮转（request-log.mjs；旧版每请求同步写一行，
    // 21 天 21 万行/16.9MB，全部挂在主线程上）。只记路径与钥匙来源位，不记 token 本身。
    const note = `${qk ? 'k' : '-'}${req.headers.cookie ? 'c' : '-'}${req.headers['x-hub-key'] ? 'h' : '-'} → ${supplied ? 'pass' : isPublic ? 'pub' : '403'}`;
    requestLog(`${new Date().toISOString()} ${method} ${url.slice(0, 120)} auth=${note}`, { status: !supplied && !isPublic ? 403 : 200, method });
    if (!supplied && !isPublic) {
      return send(403, 'text/plain; charset=utf-8', '403 · 本看板只对桌面应用窗口开放（浏览器 Web 入口已下线）。\n从桌面图标打开，或跑 convledger app。\n');
    }
    // 带 ?k= 的响应刷新 cookie：老窗口里可能还躺着上一任 token 的 cookie，
    // 只补「没有 cookie」会让 /app.js 继续拿旧钥匙 403、启动页永远转圈（2026-11-14 事故）。
    if (qk === supplied && cookieKey !== hubToken) {
      res.setHeader('set-cookie', `hubk=${hubToken}; Path=/; SameSite=Strict; Max-Age=31536000`);
    }
    if (method === 'GET') sweepNewSessions(root, refresh);

    try {
      // ---- 项目工作台：/p/<键>/（只读，服务端渲染） ----
      const pm = url.match(/^\/p\/([^/]+)(\/.*)?$/);
      if (pm) {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        let key = pm[1];
        try { key = decodeURIComponent(key); } catch { /* 非法转义按原样找 */ }
        if (!/^p-[0-9a-f]{12}$/.test(key)) return send(404, 'text/plain; charset=utf-8', `项目键不合法：${String(key).slice(0, 40)}\n`);
        const rest = pm[2] ?? '';
        if (!rest) return redirect(`/p/${key}/`);
        const from = u.searchParams.get('from') || '';
        // 没有状态文件不是“错误页”：从画布点过来的人要知道为什么空、下一步做什么、怎么回去。
        // 这个键在本机有会话就渲染空状态页；一个会话都没有才回 404（页面同样带导航）。
        if (!fs.existsSync(stateFile(root, key))) {
          // 取这个项目键下"有哪些会话、叫什么"。默认 store（真机几千本）走 worker 缓存，绝不
          // 主线程同步 projectsOf（11.7s 会堵死事件循环）；非默认 store（测试/临时夹具，很小）
          // 直接同步 projectsOf——冷开缓存是空壳，只有它才能准确判出"有会话、只是还没跑收尾"。
          let members = [];
          let name = '';
          if (isDefaultStore(root)) {
            const cachedProjects = (await refresh.getProjects(root)).payload;
            members = cachedProjects.membersByKey?.[key] ?? [];
            name = (cachedProjects.projects ?? []).find((p) => p.key === key)?.name ?? '';
          } else {
            try {
              // 动态 import：主线程静态依赖里不许出现 projectsOf（卡死根因闸门）；
              // 这里只在非默认 store（测试/临时夹具，体量小）时，按需惰性加载一次。
              const { projectsOf } = await import('./projects.mjs');
              const project = projectsOf(root, { withSteps: false }).projects.find((p) => p.key === key) ?? null;
              members = project?.members ?? [];
              name = project?.name ?? '';
            } catch { /* 取不到就按未知项目处理 */ }
          }
          const sessions = [...members].sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || String(b.lastAt ?? '').localeCompare(String(a.lastAt ?? '')));
          if (!sessions.length) return send(404, 'text/html; charset=utf-8', projectEmptyHtml({ key, from, known: false, cli: CLI }));
          return send(200, 'text/html; charset=utf-8', projectEmptyHtml({
            key, name, cwd: sessions[0]?.cwd ?? '', sessions, from, cli: CLI,
          }));
        }
        let state;
        try { state = readState(root, key).state; } catch (e) {
          return send(200, 'text/html; charset=utf-8', projectEmptyHtml({ key, from, error: String(e?.message ?? e).split('\n')[0], cli: CLI }));
        }
        // 项目身份来自 worker 缓存；完整上下文也由同一个单项目 job 生成，主线程不扫全库。
        const projects = (await refresh.getProjects(root)).payload;
        const row = (projects.projects ?? []).find((p) => p.key === key);
        const members = projects.membersByKey?.[key] ?? [];
        const detailResult = await refresh.getProjectDetail(root, key, {
          fresh: !!u.searchParams.get('force'),
          project: row ? { ...row, counts: { ...row.counts, sessions: members.length }, members } : null,
        });
        const detail = { ...detailResult.payload, refreshing: detailResult.refreshing, freshness: detailResult.freshness };
        const sourceMatch = rest.match(/^\/source\/([A-Z]\d+)$/);
        if (sourceMatch) {
          const result = readProjectSource(root, key, sourceMatch[1], detail.portrait?.sources ?? []);
          if (result.location) return redirect(result.location);
          return send(result.status, 'text/plain; charset=utf-8', result.text);
        }
        if (rest === '/data.json') return json(200, { ...projectView(state), ...detail, at: new Date().toISOString() });
        if (rest !== '/') return send(404, 'text/plain; charset=utf-8', `未知路径 ${url}（项目工作台：/p/<键>/、/p/<键>/data.json、/p/<键>/source/<来源ID>）\n`);
        const name = row?.name ?? key;
        return send(200, 'text/html; charset=utf-8', projectPageHtml(projectView(state), { name, key, ...detail }));
      }
      if (url === '/projects.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        const r = await refresh.getProjects(root, { fresh: !!u.searchParams.get('force') });
        return json(200, { ...r.payload, refreshing: r.refreshing, freshness: r.freshness });
      }

      // ---- 会话画布：/s/<spec>/... ----
      const m = url.match(/^\/s\/([^/]+)(\/.*)?$/);
      if (m) {
        let spec = m[1];
        try { spec = decodeURIComponent(spec); } catch { /* 非法转义按原样找，找不到就 404 */ }
        const id = findSession(root, spec);
        if (!id) return send(404, 'text/plain; charset=utf-8', `没有以 ${String(spec).slice(0, 40)} 开头的已建账会话；先 convledger sessions 看有哪些\n`);
        // 缺尾斜杠、或只给了前缀：跳到规范地址，页面里的相对路径才站得住。
        const rest = m[2] ?? '';
        if (!rest) return redirect(`/s/${id}/`);
        if (spec !== id) return redirect(`/s/${id}${rest}`);
        const st = stateOf(root, id);
        // 第一次接触这段会话就把源日志增量镜像进归档：health 也要如实报归档在不在。
        syncArchiveOnce(st);

        if (rest === '/') {
          try {
            // 常驻页不会热替换样式；给 CSS/JS 带上文件 mtime 版本，刷新一次必拿新文件。
            const cssFile = path.join(WEB, 'atlas.css');
            const jsFile = path.join(WEB, 'atlas.js');
            const ver = Math.max(fs.statSync(cssFile).mtimeMs, fs.statSync(jsFile).mtimeMs).toString(36);
            const html = fs.readFileSync(path.join(WEB, CANVAS[0]), 'utf8')
              .replace('href="/atlas.css"', `href="/atlas.css?v=${ver}"`)
              .replace('src="/atlas.js"', `src="/atlas.js?v=${ver}"`);
            return send(200, CANVAS[1], html);
          }
          catch (e) { return send(500, 'text/plain; charset=utf-8', '前端文件读不到：' + String(e.message ?? e) + '\n'); }
        }
        if (rest === '/data.json') {
          try {
            // 先回已算好的视图（readView 命中缓存 0–1ms），重算在后台 worker 里进行。
            // refreshing 告诉前台「正在更新最新信息」，画布据此转小圈，但不冻结交互。
            const { payload, refreshing, freshness: state } = refresh.getView(root, st, rebuildSec, { fresh: !!u.searchParams.get('force') });
            if (u.searchParams.get('force')) st.synced = false;
            payload.meta.refreshing = refreshing;
            payload.meta.freshness = state;
            return send(200, 'application/json; charset=utf-8', JSON.stringify({ ...payload, freshness: state }));
          }
          catch (e) {
            return json(500, { freshness: freshness({ state: failureFreshnessState(e), generatedAt: new Date().toISOString(), error: freshnessError(e) }) });
          }
        }
        if (rest === '/sessions.json') {
          if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
          // 画布内嵌的会话清单：用 worker 快照，只把 current 标记就地改成本段会话。
          // 原来 libraryOf(root,{current:id}) 在主线程同步扫全库，画布一开就卡住整个 hub。
          try {
            const result = await refresh.getSessions(root, { fresh: !!u.searchParams.get('force') });
            const p = result.payload;
            const groups = (p.groups ?? []).map((g) => ({
              ...g, sessions: (g.sessions ?? []).map((s) => ({ ...s, current: s.id === id })),
            }));
            // 顶层 current 也要标成本段会话（缓存快照本身 current=null）；画布据此认出「本页」。
            return json(200, { ...p, current: id, groups, refreshing: result.refreshing, freshness: result.freshness });
          }
          catch (e) { return json(500, { freshness: freshness({ state: failureFreshnessState(e), generatedAt: new Date().toISOString(), error: freshnessError(e) }) }); }
        }
        if (rest === '/body') {
          if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
          const specSeg = u.searchParams.get('seg');
          if (!specSeg) return send(400, 'text/plain; charset=utf-8', '要带 ?seg=S07\n');
          const { ledger } = loadLedger(root, id);
          let segs;
          try { segs = resolveSegments(ledger, specSeg); }
          catch (e) { return send(404, 'text/plain; charset=utf-8', String(e.message ?? e) + '\n'); }
          const asked = +(u.searchParams.get('max') ?? 4000);
          const max = Number.isFinite(asked) && asked > 0 ? Math.min(asked, BODY_BUDGET_TOKENS) : 4000;
          const askedAfter = +(u.searchParams.get('after') ?? 0);
          const after = Number.isInteger(askedAfter) && askedAfter >= 0 ? askedAfter : 0;
          const r = renderBody(ledger, segs, { max, after });
          return send(200, 'text/plain; charset=utf-8', r.text + (r.warnings.length ? `\n${r.warnings.join('\n')}` : '') + (r.stopped ? `\n续读：convledger body ${r.stopped.segment} --after ${r.stopped.line - 1}\n` : ''));
        }
        if (rest === '/handoff') {
          if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
          // 接手页只有一份渲染器：src/brief.mjs 的 handoffText。页面自己拼九格就会和
          // `convledger handoff` 漂开——那一页是要被粘进别的会话的，漂了就等于说谎。
          const arg = u.searchParams.get('chapter');
          const r = handoffText(readView(st.dir), arg === 'all' ? 'all' : arg ? +arg : null);
          if (r.error) return send(404, 'text/plain; charset=utf-8', r.error + '\n');
          return send(200, 'text/plain; charset=utf-8', r.text);
        }
        if (rest === '/note' || rest === '/request') {
          if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
          if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
          if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
          let body;
          try { body = JSON.parse(await readBody(req)); }
          catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
          const segsOf = () => new Set(loadLedger(root, id).ledger.segments.map((s) => s.id));
          const r = rest === '/note' ? appendNote(st.dir, body, segsOf()) : appendRequest(st.dir, body);
          if (!r.ok) return json(400, { ok: false, errors: r.errors });
          return json(200, { ok: true, ...(r.note ? { note: r.note } : {}), ...(r.request ? { request: r.request } : {}) });
        }
        if (rest === '/health') {
          // 探活只读 ledger/facts 两份 JSON，不走 readView（那要逐段读卡片）：
          // 它得永远答得快。未建账会话（正在后台建账）也答得快，如实标 building。
          let l;
          try { l = JSON.parse(fs.readFileSync(path.join(st.dir, 'ledger.json'), 'utf8')); }
          catch { return json(200, { ok: true, hub: true, session: id, building: true, segments: 0, archive: archiveState(st.dir), lastError: st.lastError }); }
          let f = {};
          try { f = JSON.parse(fs.readFileSync(path.join(st.dir, 'facts.json'), 'utf8')); } catch { /* 没 facts 就少几格 */ }
          return json(200, {
            ok: true, hub: true, session: id, runner: l.runner, cwd: l.cwd,
            models: f.session?.models ?? [], model: f.session?.model ?? null, startedAt: iso(f.session?.span?.[0]), endedAt: iso(f.session?.span?.[1]),
            segments: l.segments.length, turns: f.turns?.total, rebuiltAt: String(l.builtAt ?? '').slice(0, 16).replace('T', ' '),
            archive: archiveState(st.dir), lastError: st.lastError,
          });
        }
        return send(404, 'text/plain; charset=utf-8', `未知路径 ${url}（会话画布：/s/<id>/、/s/<id>/data.json、/s/<id>/body?seg=S07、/s/<id>/handoff?chapter=N；写：/s/<id>/note、/s/<id>/request）\n`);
      }

      // 应用壳的样式/脚本带文件版本：改完刷新一次必拿新文件，不吃旧缓存。
      if (method === 'GET' && url === '/app') {
        try {
          const ver = (f) => Math.round(fs.statSync(path.join(WEB, f)).mtimeMs).toString(36);
          const html = fs.readFileSync(path.join(WEB, 'app.html'), 'utf8')
            .replace('href="/app.css"', `href="/app.css?v=${ver('app.css')}"`)
            .replace('src="/app.js"', `src="/app.js?v=${ver('app.js')}"`)
            .replaceAll('{{VERSION}}', VERSION);
          return send(200, 'text/html; charset=utf-8', html);
        } catch (e) { return send(500, 'text/plain; charset=utf-8', '应用壳读不到：' + String(e.message ?? e) + '\n'); }
      }

      // ---- 静态资源（固定白名单） ----
      if (method === 'GET' && ASSETS[url]) {
        try { return send(200, ASSETS[url][1], asset(url).body); }
        catch (e) { return send(500, 'text/plain; charset=utf-8', '前端文件读不到：' + String(e.message ?? e) + '\n'); }
      }

      // ---- 补账档位：本机共用，页面读一次、改一次 ----
      if (url === '/prefs.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        return json(200, readPrefs(root));
      }
      if (url === '/prefs') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
        let body;
        try { body = JSON.parse(await readBody(req)); }
        catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
        try {
          const info = {};
          const prefs = writePrefs(root, body, info);
          return json(200, { ok: true, prefs, demoted: info.demoted || [] });
        }
        catch (e) { return json(400, { ok: false, errors: [String(e?.message ?? e).split('\n')[0]] }); }
      }

      // ---- 模型后端：在页面里填一个 API key 就接上（key 只存本机，回执一律脱敏） ----
      // 钥匙串：贴过的 key 记在 llm.json 的 savedKeys 里，页面上永远只见脱敏值；
      // 换端不用重贴，点列表里的「用」就切过去（2026-11-14 用户要求）。
      const llmView = () => {
        ensureActiveSaved(root);   // 老配置 / 环境变量接的 key 也收进串里，口径统一
        const c = readLlm(root);
        return {
          configured: c.configured,
          baseURL: c.baseURL ?? null,
          model: c.model ?? null,
          provider: c.provider ?? null,
          enabled: c.enabled !== false,
          autoOn: llmOn(root),
          models: Array.isArray(c.models) ? c.models : [],
          modelCount: Array.isArray(c.models) ? c.models.length : 0,
          modelInfo: c.modelInfo && typeof c.modelInfo === 'object' ? c.modelInfo : {},
          reasoningEffort: c.reasoningEffort ?? null,
          disabledModels: Array.isArray(c.disabledModels) ? c.disabledModels : [],
          allowedModels: Array.isArray(c.allowedModels) ? c.allowedModels : [],
          policy: modelPolicy(c),
          autoRoute: isOmniRoute(c),
          keyMasked: c.apiKey ? maskKey(c.apiKey) : (c.baseURL ? '本机免 key' : null),
          savedKeys: listSavedKeys(root),
          source: c.source,
          updatedAt: c.updatedAt ?? null,
          catalogRefreshedAt: c.catalogRefreshedAt ?? null,
          modelGone: !!(c.model && Array.isArray(c.models) && c.models.length && !c.models.includes(c.model)),
          live: liveStatus(root),
        };
      };
      if (url === '/llm.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        return json(200, llmView());
      }
      if (url === '/llm') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
        let body;
        try { body = JSON.parse(await readBody(req)); }
        catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
        if (body?.clear) { clearLlm(root); return json(200, { ok: true, config: llmView() }); }
        if (body?.refreshCatalog) {
          // 从当前端点重探 /models，刷掉网关已删的模型；不碰 key / 当前选择 / 弃用表。
          const r = await refreshModelCatalog(root);
          return json(r.ok ? 200 : 400, { ...r, config: llmView() });
        }
        if (Array.isArray(body?.disabledModels) || Array.isArray(body?.allowedModels)) {
          // 一次提交两张策略表：不碰 key / 端点 / 当前模型。没接模型也可以先设置。
          const r = setModelPolicy(root, {
            ...(Array.isArray(body.disabledModels) ? { disabledModels: body.disabledModels } : {}),
            ...(Array.isArray(body.allowedModels) ? { allowedModels: body.allowedModels } : {}),
          });
          return json(200, { ok: true, config: llmView(), disabledModels: r.disabledModels, allowedModels: r.allowedModels });
        }
        if (typeof body?.enabled === 'boolean' && !body?.apiKey && !body?.bridge && !body?.baseURL) {
          // 只翻开关：没接模型时开开关没有意义，明确拒绝。
          if (body.enabled && !readLlm(root).configured) {
            return json(400, { ok: false, errors: ['还没接模型——先填 key 再开这个开关'] });
          }
          setEnabled(root, body.enabled);
          return json(200, { ok: true, config: llmView() });
        }
        const key = typeof body?.apiKey === 'string' ? body.apiKey.trim() : '';
        const base = typeof body?.baseURL === 'string' ? body.baseURL.trim().replace(/\/$/, '') : '';
        const model = typeof body?.model === 'string' ? body.model.trim() : '';
        const effortGiven = !!body && Object.prototype.hasOwnProperty.call(body, 'reasoningEffort');
        const effort = effortGiven && typeof body.reasoningEffort === 'string' ? body.reasoningEffort.trim() : '';
        try {
          let picked = null;
          if (body?.bridge && !key) {
            const b = await detectBridge();
            if (!b.ok) return json(400, { ok: false, errors: [`OW Bridge 没接上：${b.reason}`] });
            picked = { baseURL: b.baseURL, apiKey: b.apiKey, models: b.models, modelInfo: b.modelInfo ?? {}, provider: 'ow-bridge', label: b.label };
          } else if (body?.magpie && !key) {
            // 本机 Magpie 网关：回环地址不校验 key，直接拿它聚合的模型目录。
            const ep = KNOWN_ENDPOINTS.find((x) => x.id === 'magpie');
            const p = await probeEndpoints('', { endpoints: [ep], timeoutMs: 2500 });
            if (!p.hit) return json(400, { ok: false, errors: [`本机 Magpie 网关没通（${ep.baseURL}）：${p.tried[0]?.reason ?? '未知原因'}`] });
            picked = { baseURL: ep.baseURL, apiKey: '', models: p.hit.models, modelInfo: p.hit.modelInfo, provider: 'magpie', label: ep.label };
          } else if (!key && !base && (model || effortGiven)) {
            // 只换模型/思考深度：key / 端点不动。OmniRoute 几百个模型，换一次不该重贴一次 key。
            const cur = readLlm(root);
            const saved = setModel(root, model || cur.model, effortGiven ? { reasoningEffort: effort } : {});
            return json(200, { ok: true, config: llmView(), note: `已切到 ${saved.model}${saved.reasoningEffort ? ` · 思考深度 ${saved.reasoningEffort}` : ''}` });
          } else if (!key && base) {
            // 本机回环端点可免 key；外网端点仍然必须给 key。
            if (!isLoopbackURL(base)) return json(400, { ok: false, errors: ['外网端点必须给 key（本机回环端点可免 key）'] });
            const p = await probeEndpoints('', { endpoints: [{ id: 'custom', label: base, baseURL: base }] });
            if (!p.hit) return json(400, { ok: false, errors: [`${base} 没通过：${p.tried[0]?.reason ?? '未知原因'}`] });
            picked = { baseURL: base, apiKey: '', models: p.hit.models, modelInfo: p.hit.modelInfo, provider: p.hit.flavor ?? 'custom', label: base };
          } else if (!key) {
            return json(400, { ok: false, errors: ['要给一个 API key（或用「读本机 OW Bridge」/「接本机 Magpie」）'] });
          } else if (base) {
            const p = await probeEndpoints(key, { endpoints: [{ id: 'custom', label: base, baseURL: base }] });
            if (!p.hit) return json(400, { ok: false, errors: [`${base} 没通过：${p.tried[0]?.reason ?? '未知原因'}`] });
            picked = { baseURL: base, apiKey: key, models: p.hit.models, modelInfo: p.hit.modelInfo, provider: p.hit.flavor ?? 'custom', label: base };
          } else {
            const p = await probeEndpoints(key);
            if (!p.hit) {
              return json(400, {
                ok: false,
                errors: ['没有一个候选端点认这个 key'],
                tried: p.tried.map((t) => ({ label: t.label, reason: t.reason ?? '不通' })),
              });
            }
            picked = { baseURL: p.hit.baseURL, apiKey: key, models: p.hit.models, modelInfo: p.hit.modelInfo, provider: p.hit.id, label: p.hit.label };
          }
          const current = readLlm(root);
          const policyCfg = { ...picked, disabledModels: current.disabledModels, allowedModels: current.allowedModels };
          if (model && !classifyModel(model, policyCfg).eligible) {
            return json(400, { ok: false, errors: [`模型 ${model} 已被免费/低价策略排除`] });
          }
          const useModel = model || pickCheapModel(picked.models, policyCfg);
          writeLlm(root, { ...picked, model: useModel, ...(effortGiven ? { reasoningEffort: effort } : {}) });
          // 接上的 key 顺手收进钥匙串：下次换回来不用重贴
          saveKeyEntry(root, {
            apiKey: picked.apiKey, baseURL: picked.baseURL, provider: picked.provider, label: picked.label,
            model: useModel, models: picked.models, modelInfo: picked.modelInfo,
            ...(effortGiven ? { reasoningEffort: effort } : {}),
          });
          return json(200, { ok: true, config: llmView(), note: useModel ? null : '已接入，但目录里没有免费或低价模型；后台已停止' });
        } catch (e) {
          return json(400, { ok: false, errors: [String(e?.message ?? e).split('\n')[0]] });
        }
      }
      if (url === '/llm/test') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        const cfg = readLlm(root);
        if (!cfg.configured) return json(400, { ok: false, errors: ['还没接模型'] });
        try {
          const r = await testLlm(cfg, { status: { root, purpose: '测试' } });
          return json(200, { ok: true, ms: r.ms, reply: r.reply, usage: r.usage, model: r.model, endpoint: r.endpoint, eligible: r.eligible, attempts: r.attempts });
        } catch (e) {
          return json(400, { ok: false, errors: [String(e?.message ?? e).split('\n')[0]] });
        }
      }
      // ---- 钥匙串操作：切到某条贴过的 key / 删一条（明文永远不出本机、不回页面） ----
      if (url === '/llm/keys') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
        let body;
        try { body = JSON.parse(await readBody(req)); }
        catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
        const action = String(body?.action || '');
        const id = String(body?.id || '').trim();
        const hasModel = !!body && Object.prototype.hasOwnProperty.call(body, 'model');
        const hasEffort = !!body && Object.prototype.hasOwnProperty.call(body, 'reasoningEffort');
        const model = hasModel ? String(body.model ?? '').trim() : '';
        const effort = hasEffort ? String(body.reasoningEffort ?? '').trim() : '';
        try {
          if (action === 'use') {
            const c = useSavedKey(root, id);
            const saved = (hasModel || hasEffort)
              ? setModel(root, model || c.model, hasEffort ? { reasoningEffort: effort } : {})
              : c;
            return json(200, {
              ok: true, config: llmView(),
              note: `已切到 ${saved.model ?? '（未选模型）'}${saved.reasoningEffort ? ` · 思考深度 ${saved.reasoningEffort}` : ''}（${saved.baseURL}）`,
            });
          }
          if (action === 'update') {
            const c = updateKeyEntry(root, id, {
              ...(hasModel ? { model } : {}),
              ...(hasEffort ? { reasoningEffort: effort } : {}),
            });
            return json(200, { ok: true, config: llmView(), note: `已更新 ${id}：${c.model ?? '（未选模型）'}${c.reasoningEffort ? ` · ${c.reasoningEffort}` : ''}` });
          }
          if (action === 'test') {
            const cfg = savedKeyConfig(root, id);
            const r = await testLlm(cfg, { status: { root, purpose: '测试' }, narrow: true });
            return json(200, { ok: true, config: llmView(), ms: r.ms, reply: r.reply, model: r.model, endpoint: r.endpoint, eligible: r.eligible, attempts: r.attempts, testId: id });
          }
          if (action === 'remove') {
            removeSavedKey(root, id);
            return json(200, { ok: true, config: llmView() });
          }
          return json(400, { ok: false, errors: [`未知操作：${action}（只认 use / update / test / remove）`] });
        } catch (e) {
          return json(400, { ok: false, errors: [String(e?.message ?? e).split('\n')[0]] });
        }
      }

      // ---- 状态看板：只读快照 + 一键接入 ----
      // 画像页：全局用户表的全部条目（跨项目共用），独立于任何项目。
      if (url === '/profile.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const doc = readUserMemories(root);
          const userGuardDoc = readUserGuards(root);
          const guards = userGuardDoc.entries
            .filter((e) => e.permanent && e.status !== 'retired')
            .map((e) => ({
              id: e.id, title: e.title, fix: e.fix, useInstead: e.useInstead ?? null,
              category: e.category ?? null, hits: e.hits ?? 0, lastHit: e.lastHit ?? null,
            }));
          const warnings = userGuardDoc.corrupt ? ['永久错题表（user/guards.json）读不出来，本次只能列出画像条目'] : [];
          return json(200, { schema: 'convledger-profile/1', at: new Date().toISOString(), entries: doc.entries || [], guards, warnings });
        } catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      // 错题本页：跨项目原始错题；请求时计算，不扫账本正文。
      if (url === '/mistakes.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const data = readAllMistakes(root, {
            all: u.searchParams.get('all') === '1',
            project: u.searchParams.get('project') || null,
          });
          const { rows, ...rest } = data;
          const permanents = readUserGuards(root).entries
            .filter((e) => e.permanent && e.status !== 'retired')
            .map((e) => ({ id: e.id, title: e.title, fix: e.fix, useInstead: e.useInstead ?? null, category: e.category ?? null, hits: e.hits ?? 0, lastHit: e.lastHit ?? null }));
          return json(200, {
            schema: 'convledger-mistakes/1', at: new Date().toISOString(),
            summary: readSummary(root), guards: readGuardSummary(root), ...rest, entries: rows, permanents,
            guardRows: readAllGuardsAcrossProjects(root).filter((e) => e.needsReview || (e.exceptions ?? []).length || e.candidatePermanent),
          });
        } catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      if (url === '/mistakes/action') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
        let body;
        try { body = JSON.parse(await readBody(req)); }
        catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
        const action = String(body?.action || '');
        const id = String(body?.id || '');
        const project = String(body?.project || '');
        try {
          if (action === 'ignore' || action === 'resolve' || action === 'workaround') {
            if (!project || !id) return json(400, { ok: false, error: '要 project + id' });
            // 绕过＝解决了这一次但病根没除：记成 resolved + fix.type=workaround，
            // 既能进召回池（下次直接给绕法），又保留「已根治」入口等根治命令。
            const fix = action === 'workaround'
              ? { type: 'workaround', command: String(body?.command || '').slice(0, 500), note: String(body?.note || '').slice(0, 300) }
              : null;
            const r = setMistakeStatus(root, project, id, action === 'ignore' ? 'ignored' : 'resolved', { fix });
            return json(r.ok ? 200 : 400, r);
          }
          if (action === 'root-fix') {
            if (!project || !id) return json(400, { ok: false, error: '要 project + id' });
            const r = rootFixMistake(root, project, id, { note: String(body?.note || '') });
            return json(r.ok ? 200 : 400, r);
          }
          if (action === 'permanent') {
            const guardId = String(body?.guardId || '');
            if (!project || !guardId) return json(400, { ok: false, error: '要 project + guardId' });
            const r = makePermanent(root, project, guardId);
            return json(r.ok ? 200 : 400, r);
          }
          if (action === 'promote') {
            if (!project || !id) return json(400, { ok: false, error: '要 project + id' });
            const row = readMistakes(root, project, { all: true }).rows.find((x) => x.id === id);
            if (!row) return json(400, { ok: false, error: `没有错题 ${id}` });
            let guardId = row.guardId || null;
            if (!guardId) {
              const fix = row.fix?.command || row.fixedBy?.command || row.hint || '';
              if (!fix) return json(400, { ok: false, error: '这条错题还没有修法/提示，等失败→成功配对或错误原文给出命令后再升' });
              const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
              const line = (String(row.excerpt || '').split('\n').map((x) => x.replace(/^#{1,6}\s*/, '').trim()).find((x) => x && !/^(error|错误)[:：]?$/i.test(x)) || row.headline || '').split(/[;；]| at /)[0].slice(0, 80);
              const when = {
                tools: row.tool ? [row.tool] : [],
                pathGlobs: row.path ? [row.path] : [],
                commandPatterns: row.command ? [`^${esc(row.command)}$`] : [],
                keywords: [],
              };
              if (!when.tools.length && !when.pathGlobs.length && !when.commandPatterns.length) {
                return json(400, { ok: false, error: '这条错题没有可判定的上下文，暂不能升永久' });
              }
              const g = {
                title: `错题：${String(row.headline || row.category).slice(0, 48)}`,
                fix: String(fix).slice(0, 200),
                when,
                symptom: { patterns: line ? [esc(line)] : [] },
                useInstead: { command: String(fix).slice(0, 200), note: null },
                anchors: (row.evidence || []).filter((a) => a && a.seg),
                basis: 'user', source: 'user', severity: 'warn',
              };
              const r = putGuards(root, project, [g]);
              if (!r.ok) return json(400, r);
              guardId = r.added[0] || r.revised[0] || null;
              if (!guardId) return json(400, { ok: false, error: '守卫没有生成' });
            }
            const p = makePermanent(root, project, guardId);
            if (!p.ok) return json(400, p);
            const s = setMistakeStatus(root, project, id, 'guarded', { guardId: p.id, by: 'user', fix: row.fix || row.fixedBy || { command: row.hint || null } });
            return json(s.ok ? 200 : 400, { ...s, guardId: p.id, project, id });
          }
          if (action === 'retire') {
            const guardId = String(body?.guardId || '');
            if (!guardId) return json(400, { ok: false, error: '要 guardId' });
            const r = retireAnyGuard(root, project, guardId);
            return json(r.ok ? 200 : 400, r);
          }
          return json(400, { ok: false, error: `未知操作：${action}（只认 ignore / resolve / permanent / retire）` });
        } catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      // 功能表：请求时计算，不走 refresh 的应用快照缓存——新增/删减下一轮轮询即反映（PRD-features §4）。
      if (url === '/features.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try { return json(200, buildFeatures({ root })); }
        catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      if (url === '/update.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          if (u.searchParams.get('refresh') === '1') {
            await remoteChecker({ toolRoot: TOOL_ROOT, repoRoot: path.dirname(TOOL_ROOT), force: true });
          }
          return json(200, { ...readRemoteState({ toolRoot: TOOL_ROOT, repoRoot: path.dirname(TOOL_ROOT) }),
            job: readUpdateJob(TOOL_ROOT) });
        } catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      if (url === '/update' && method === 'POST') {
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        let jobFile = null, jobId = null;
        try {
          await readBody(req);
          const active = readUpdateJob(TOOL_ROOT);
          if (active?.state === 'running') return json(200, { ok: true, started: true, job: active });
          await remoteChecker({ toolRoot: TOOL_ROOT, repoRoot: path.dirname(TOOL_ROOT), force: true });
          const activeAfterCheck = readUpdateJob(TOOL_ROOT);
          if (activeAfterCheck?.state === 'running') return json(200, { ok: true, started: true, job: activeAfterCheck });
          const gate = readRemoteState({ toolRoot: TOOL_ROOT, repoRoot: path.dirname(TOOL_ROOT) });
          if (!gate.hasUpdate) return json(200, { ok: true, nothing: true, current: gate.current, job: readUpdateJob(TOOL_ROOT) });
          if (!gate.canUpdate) return json(400, { ok: false, reason: gate.reason || '当前不能升级' });
          jobFile = updateJobFile(TOOL_ROOT);
          jobId = crypto.randomUUID();
          const job = writeUpdateJob(TOOL_ROOT, { id: jobId, state: 'running',
            startedAt: new Date().toISOString(), from: gate.current, target: gate.latest });
          const logFile = updateLogFile(TOOL_ROOT);
          fs.writeFileSync(logFile, '');
          const logFd = fs.openSync(logFile, 'a');
          const { spawn } = await import('node:child_process');
          let child;
          try {
            child = spawn(process.execPath, [path.join(TOOL_ROOT, 'bin', 'convledger.mjs'), 'update', '--port', String(port0)],
              { cwd: path.dirname(TOOL_ROOT), detached: true, stdio: ['ignore', logFd, logFd], windowsHide: true,
                env: { ...process.env, CONVLEDGER_UPDATE_JOB: jobFile, CONVLEDGER_UPDATE_JOB_ID: jobId } });
          } catch (e) {
            finishUpdateJob({ toolRoot: TOOL_ROOT, jobFile, jobId, state: 'failed', reason: String(e.message ?? e) });
            throw e;
          } finally { fs.closeSync(logFd); }
          if (Number.isInteger(child.pid) && child.pid > 0) {
            const current = readUpdateJob(TOOL_ROOT, { staleMs: Infinity, jobFile });
            if (current?.id === jobId && current.state === 'running') {
              writeUpdateJob(TOOL_ROOT, { ...current, pid: child.pid }, { jobFile });
            }
          }
          child.on('error', (e) => finishUpdateJob({ toolRoot: TOOL_ROOT, jobFile, jobId, state: 'failed', reason: String(e.message ?? e) }));
          child.on('close', (code) => {
            const row = readUpdateJob(TOOL_ROOT, { staleMs: Infinity, jobFile });
            if (row?.id === jobId && row.state === 'running') finishUpdateJob({ toolRoot: TOOL_ROOT, jobFile, jobId, state: 'failed',
              reason: `升级进程退出（${code}），请查看 update.log` });
          });
          child.unref();
          return json(200, { ok: true, started: true, target: gate.latest, job });
        } catch (e) {
          if (jobFile && jobId) finishUpdateJob({ toolRoot: TOOL_ROOT, jobFile, jobId, state: 'failed', reason: String(e?.message ?? e).split('\n')[0] });
          return json(500, { ok: false, reason: String(e?.message ?? e).split('\n')[0] });
        }
      }
      // 托盘气泡只读这一条：全接口断供时给一次提示，体积保持几十字节。
      if (url === '/outage.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        return json(200, { ok: true, at: new Date().toISOString(), outage: readLlmOutage(root) });
      }
      // 本机 Agent 实时通道：走 refresh 的后台缓存（15s TTL、异步探测），主线程零同步探测。
      // 看板用它覆盖旧卡片——卸载了的立即消失（重新算完后），摘掉的层立即变「部分接入/未连接」。
      if (url === '/agents.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const { payload, refreshing, freshness: state } = await refresh.getAgents(root);
          return json(200, { ...payload, refreshing, freshness: state });
        }
        catch (e) { return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] }); }
      }
      if (url === '/status.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const fresh = !!u.searchParams.get('force');
          if (fresh) refresh.invalidateApp();
          const { payload, refreshing, freshness: state } = await refresh.getStatus(root, { fresh });
          const ms = readSummary(root);
          const gs = readGuardSummary(root);
          const mistakes = {
            pending: ms.totals.pending, guarded: ms.totals.guarded,
            errors24h: ms.totals.errors24h, hits24h: ms.totals.hits24h,
            permanent: gs.permanent ?? 0, recent: ms.recent.slice(0, 5), bySession: ms.bySession,
          };
          return json(200, { ...payload, refreshing, freshness: state, mistakes, llmOutage: readLlmOutage(root),
            activities: readActivities({ toolRoot: TOOL_ROOT }), workerJobs: refresh.runningJobs() });
        }
        catch (e) { return json(500, { ok: false, freshness: freshness({ state: failureFreshnessState(e), generatedAt: new Date().toISOString(), error: freshnessError(e) }) }); }
      }
      // 用量看板：宿主日志的 token/credits 统计。首次要读几百 MB 宿主日志，
      // 一律走后台 worker；主线程即时回缓存并标 refreshing，绝不因统计停摆（PRD-usage §3.5）。
      if (url === '/usage.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const fresh = !!u.searchParams.get('force');
          const { payload, refreshing, freshness: state } = await refresh.getUsage(root, { fresh });
          return json(200, { ...payload, refreshing, freshness: state });
        } catch (e) {
          return json(500, { freshness: freshness({ state: failureFreshnessState(e), generatedAt: new Date().toISOString(), error: freshnessError(e) }) });
        }
      }
      if (url === '/status/action') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return send(415, 'text/plain; charset=utf-8', '要 application/json\n');
        let body;
        try { body = JSON.parse(await readBody(req)); }
        catch (e) { return send(400, 'text/plain; charset=utf-8', '请求体不是 JSON：' + String(e.message ?? e) + '\n'); }
        const client = String(body?.client || '');
        const action = String(body?.action || '');
        const OK_CLIENTS = [...new Set([...ADAPTED, ...MCP_AUTO])];   // hooks 六家 + 能直连 MCP 的未适配家
        if (!OK_CLIENTS.includes(client)) return json(400, { ok: false, error: `未知 agent：${client}` });
        if (!['hooks', 'skill', 'connect', 'disconnect', 'mcp', 'mcp-remove'].includes(action)) return json(400, { ok: false, error: `未知操作：${action}` });
        try {
          const r = runIntegration(client, action, { root });
          refresh.invalidateApp();   // 让下一次轮询在后台重算，立刻看到新状态
          return json(200, r);
        } catch (e) {
          return json(500, { ok: false, error: String(e?.message ?? e).split('\n')[0] });
        }
      }
      // 全局暂停：写暂停标记（之后 setup/upgrade/宿主事件都不自动起 hub），回完响应就停掉本进程、
      // 释放后台内存。恢复：双击桌面「convledger 地图」或跑 convledger map（会先删标记再起）。
      if (url === '/hub/pause') {
        if (method !== 'POST') return send(405, 'text/plain; charset=utf-8', '只支持 POST\n');
        if (!ORIGIN_OK(req.headers.origin, port0)) return send(403, 'text/plain; charset=utf-8', '只接受本页写\n');
        const marker = path.resolve(root, '..', 'HUB-PAUSED');
        try {
          fs.mkdirSync(path.dirname(marker), { recursive: true });
          fs.writeFileSync(marker, JSON.stringify({ at: new Date().toISOString(), by: 'app', port: port0 }, null, 1));
        } catch { /* 写不了标记也照样停，至少这次停住 */ }
        json(200, { ok: true, paused: true, note: '常驻服务即将停止；双击桌面「convledger 地图」或跑 convledger map 恢复' });
        try { refresh.stop(); } catch { /* 已停 */ }
        setTimeout(() => process.exit(0), 200);
        return;
      }
      if (url === '/sessions.json') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        try {
          const fresh = !!u.searchParams.get('force');
          if (fresh) refresh.invalidateApp();
          const { payload, refreshing, revision, freshness: state } = await refresh.getSessions(root, { fresh });
          const ms = readSummary(root);
          const bySession = ms.bySession || {};
          const groups = (payload.groups || []).map((g) => ({
            ...g,
            sessions: (g.sessions || []).map((s) => ({ ...s, mistakes: bySession[s.sid8] || null })),
          }));
          const body = { ...payload, groups, refreshing, freshness: state };
          const tag = `"${crypto.createHash('sha256').update(revision || '').update(JSON.stringify(ms)).update(JSON.stringify(state)).digest('hex')}"`;
          const refreshingHeader = { 'x-convledger-refreshing': refreshing ? '1' : '0', 'x-convledger-freshness': encodeURIComponent(JSON.stringify(state)) };
          const match = String(req.headers['if-none-match'] || '').split(',').some((v) => {
            const s = v.trim();
            return s === '*' || s === tag || s === `W/${tag}`;
          });
          if (match) {
            res.writeHead(304, { etag: tag, 'cache-control': 'no-cache', ...refreshingHeader });
            return res.end();
          }
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-cache', etag: tag, ...refreshingHeader });
          return res.end(JSON.stringify(body));
        }
        catch (e) { return json(500, { freshness: freshness({ state: failureFreshnessState(e), generatedAt: new Date().toISOString(), error: freshnessError(e) }) }); }
      }
      // 旧书签：状态页并入应用看板，别再维护第二份。
      if (url === '/status') return redirect('/app');
      // 用量看板是 App 壳的第六个视图；单独地址只做跳转，不维护第二份页面。
      if (url === '/usage') return redirect('/app?view=usage');
      // 旧书签：403/404 都不该出现在「我打开过这张图」的地址上。
      if (url === '/atlas') {
        const id = await newestSession(root, refresh);
        return redirect(id ? `/s/${id}/` : '/');
      }
      if (url === '/open') {
        if (method !== 'GET') return send(405, 'text/plain; charset=utf-8', '只支持 GET\n');
        const id = findSession(root, u.searchParams.get('session'));
        if (!id) return send(404, 'text/plain; charset=utf-8', `没有以 ${String(u.searchParams.get('session') ?? '').slice(0, 40)} 开头的已建账会话\n`);
        return redirect(`/s/${id}/`);
      }
      if (url === '/data.json' || url === '/body' || url === '/handoff' || url === '/note' || url === '/request') {
        return send(404, 'text/plain; charset=utf-8', `根地址不再服务单段会话的数据；会话画布在 /s/<会话>/ 下（例如 /s/<sid>/data.json）\n`);
      }
      return send(404, 'text/plain; charset=utf-8', `未知路径 ${url}（会话库 /、画布 /s/<id>/、hub 探活 /health）\n`);
    } catch (e) {
      return send(500, 'text/plain; charset=utf-8', String(e && e.message ? e.message : e) + '\n');
    }
  });

  try {
    await listenOnce(server, port0);
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    const hub = await probeHub(port0);
    if (hub) return { reused: true, hub: true, port: port0, dir: null, health: hub, lastError: null, stop: () => {} };
    throw new Error(`端口 ${port0} 被占用，而且不是本工具的 hub（先腾出来，或换 --port）`);
  }

  if (pidFile) {
    try { fs.writeFileSync(pidFile, JSON.stringify({ pid: process.pid, port: port0, startedAt, token: hubToken, codeHash })); }
    catch { /* 写不出来＝启动方拿不到 token＝谁都进不来；窗口会显示 403 页的指引 */ }
  }
  // 新 hub 确认跑的是当前代码 → 顺手把部署水位对齐。根治「改完代码、重启桌面后每张卡还显示版本过期」：
  // 过去只有 upgrade 最后一步登记水位，hub 已经换新版、登记簿却停在旧指纹。
  // 复用旧 hub 的分支在上面提前 return，走不到这里，不会把旧进程误记成新水位。
  try { alignDeployWatermark(path.resolve(root, '..', '..'), { hubHash: codeHash, hubStartedAt: startedAt }); }
  catch { /* 水位写失败不影响 hub 供数，upgrade --check 仍会如实报 */ }
  server.on('close', () => {
    if (!pidFile) return;
    try {
      const o = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
      if (o.pid === process.pid) fs.rmSync(pidFile, { force: true });
    } catch { /* 文件已经不在 */ }
  });

  return {
    server, hub: true, port: port0, startedAt, dir: null, view: null, lastError: null,
    archive: null, reused: false, token: hubToken,
    stop: () => { refresh.stop(); server.close(); server.closeAllConnections?.(); },
  };
}
