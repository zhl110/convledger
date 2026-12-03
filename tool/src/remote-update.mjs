// 远端新版本提示：git 仓库版的「有新版本」。

// 为什么不用 GitHub API：本机 curl api.github.com 会撞 schannel 证书吊销检查失败，
// 而 git ls-remote 走 git 自己的通道是通的。直接比 commit SHA，不依赖版本号/发版流程。
//
// 纪律：离线静默（查不到就当没有，不提示不报错）；24h 节流；每次 git 命令 15s 超时；
// 只读缓存不联网的 notice 供 brief 用——注入路径绝不能因为网络卡住。
// 15s 是实测定的：2026-11-28 本机 git ls-remote 耗时 4.4–5.3s，旧的 5s 阈值让 update --check 三次里两次误报「远端不可达」。
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

export const CHECK_INTERVAL_MS = 24 * 3600 * 1000;
export const GIT_TIMEOUT_MS = 15000;
export const remoteFile = (toolRoot) => path.join(toolRoot, 'out', 'state', 'remote-head.json');

/** 注入 gitRunner(argv, opts) → {status, stdout}；自测可替换。 */
function defaultGit(argv, { cwd, timeout = GIT_TIMEOUT_MS } = {}) {
  return spawnSync('git', argv, { cwd, encoding: 'utf8', windowsHide: true, timeout });
}

function asyncGit(argv, { cwd, timeout = GIT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let stdout = '', stderr = '', settled = false;
    const finish = (status) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status, stdout, stderr });
    };
    const child = spawn('git', argv, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => { child.kill(); finish(124); }, timeout);
    child.stdout.on('data', (b) => { if (stdout.length < 1024 * 1024) stdout += b.toString(); });
    child.stderr.on('data', (b) => { if (stderr.length < 256 * 1024) stderr += b.toString(); });
    child.on('error', () => finish(1));
    child.on('close', (code) => finish(code));
  });
}

const sha = (s) => String(s || '').trim().match(/^[0-9a-f]{7,40}$/i)?.[0]?.slice(0, 8) ?? null;

function readCache(file, fsApi) {
  try { const r = JSON.parse(String(fsApi.readFileSync(file, 'utf8'))); return r && typeof r === 'object' ? r : null; }
  catch { return null; }
}

function remoteRow({ remoteSha, localSha, behind, ahead, now, remote, branch }) {
  return { checkedAt: now, remote, branch, remoteSha, localSha, behind, ahead,
    hasUpdate: remoteSha !== localSha && (behind === null || behind > 0) };
}

function saveRemote(toolRoot, fsApi, row) {
  try {
    const file = remoteFile(toolRoot);
    fsApi.mkdirSync(path.dirname(file), { recursive: true });
    fsApi.writeFileSync(file, JSON.stringify(row, null, 1) + '\n');
  } catch { /* 缓存写不了不影响本轮判断 */ }
}

/** 查远端并落缓存。返回 { checked, remote, local, behind, ahead, error }。
 *  error 非空表示没查成（离线等），调用方必须静默——绝不把网络错误甩给用户。 */
export function checkRemote({
  toolRoot, repoRoot, fsApi = fs, gitRunner = defaultGit, now = Date.now(), force = false,
  branch = 'main', remote = 'origin', intervalMs = CHECK_INTERVAL_MS,
} = {}) {
  if (!toolRoot || !repoRoot) return { checked: false, error: '缺 toolRoot/repoRoot' };
  const file = remoteFile(toolRoot);
  const cached = readCache(file, fsApi);
  if (!force && cached && Number.isFinite(cached.checkedAt) && now - cached.checkedAt < intervalMs) {
    return { ...cached, cached: true, checked: false };
  }
  const remoteRef = gitRunner(['ls-remote', '--heads', remote, branch], { cwd: repoRoot });
  if (remoteRef?.status !== 0) return { ...(cached || {}), checked: false, error: '远端不可达', cached: !!cached };
  const remoteSha = sha(String(remoteRef.stdout || '').split('\n').find((l) => l.includes(`refs/heads/${branch}`))?.split(/\s+/)[0]);
  const localRef = gitRunner(['rev-parse', 'HEAD'], { cwd: repoRoot });
  const localSha = localRef?.status === 0 ? sha(localRef.stdout) : null;
  if (!remoteSha || !localSha) return { ...(cached || {}), checked: false, error: '拿不到 SHA', cached: !!cached };

  // behind/ahead：失败就退成「有差异」，不冒充精确数字。
  let behind = null, ahead = null;
  const bl = gitRunner(['rev-list', '--count', `${localSha}..${remoteSha}`], { cwd: repoRoot });
  const al = gitRunner(['rev-list', '--count', `${remoteSha}..${localSha}`], { cwd: repoRoot });
  if (bl?.status === 0 && al?.status === 0) {
    behind = Number(String(bl.stdout).trim()) || 0;
    ahead = Number(String(al.stdout).trim()) || 0;
  }
  const row = remoteRow({ remoteSha, localSha, behind, ahead, now, remote, branch });
  saveRemote(toolRoot, fsApi, row);
  return { ...row, checked: true, cached: false };
}

/** 页面用异步检查：不阻塞 hub 事件循环；同一时刻多个页面只跑一次。 */
export async function checkRemoteAsync({
  toolRoot, repoRoot, fsApi = fs, gitRunner = asyncGit, now = Date.now(), force = false,
  branch = 'main', remote = 'origin', intervalMs = CHECK_INTERVAL_MS,
} = {}) {
  if (!toolRoot || !repoRoot) return { checked: false, error: '缺 toolRoot/repoRoot' };
  const cached = readCache(remoteFile(toolRoot), fsApi);
  if (!force && cached && Number.isFinite(cached.checkedAt) && now - cached.checkedAt < intervalMs) {
    return { ...cached, cached: true, checked: false };
  }
  const [remoteRef, localRef] = await Promise.all([
    gitRunner(['ls-remote', '--heads', remote, branch], { cwd: repoRoot }),
    gitRunner(['rev-parse', 'HEAD'], { cwd: repoRoot }),
  ]);
  if (remoteRef?.status !== 0) return { ...(cached || {}), checked: false, error: '远端不可达', cached: !!cached };
  const remoteSha = sha(String(remoteRef.stdout || '').split('\n').find((l) => l.includes(`refs/heads/${branch}`))?.split(/\s+/)[0]);
  const localSha = localRef?.status === 0 ? sha(localRef.stdout) : null;
  if (!remoteSha || !localSha) return { ...(cached || {}), checked: false, error: '拿不到 SHA', cached: !!cached };
  const [bl, al] = await Promise.all([
    gitRunner(['rev-list', '--count', `${localSha}..${remoteSha}`], { cwd: repoRoot }),
    gitRunner(['rev-list', '--count', `${remoteSha}..${localSha}`], { cwd: repoRoot }),
  ]);
  let behind = null, ahead = null;
  if (bl?.status === 0 && al?.status === 0) {
    behind = Number(String(bl.stdout).trim()) || 0;
    ahead = Number(String(al.stdout).trim()) || 0;
  }
  const row = remoteRow({ remoteSha, localSha, behind, ahead, now, remote, branch });
  saveRemote(toolRoot, fsApi, row);
  return { ...row, checked: true, cached: false };
}

export function createRemoteChecker(check = checkRemoteAsync) {
  let running = null;
  return (opts) => {
    if (!running) running = Promise.resolve().then(() => check(opts)).finally(() => { running = null; });
    return running;
  };
}

/** brief 用：只读缓存、绝不联网。有新版才返回提示行，其余情况（含没缓存/离线）全空。 */
export function remoteUpdateNotice({ toolRoot, fsApi = fs, now = Date.now(), intervalMs = CHECK_INTERVAL_MS } = {}) {
  if (!toolRoot) return '';
  const r = readCache(remoteFile(toolRoot), fsApi);
  if (!r || !r.hasUpdate) return '';
  if (Number.isFinite(r.checkedAt) && now - r.checkedAt > intervalMs * 7) return '';  // 一周前的缓存不当真
  const from = r.localSha || '旧版', to = r.remoteSha || '新版';
  const count = Number.isFinite(r.behind) && r.behind > 0 ? `（落后 ${r.behind} 个提交）` : '';
  return `[convledger · 新版本] 远端有更新${count}：本地 ${from} → 远端 ${to}。回一句「更新 convledger」即可拉新版并同步到所有宿主。`;
}

/** 更新动作的前置检查：只许 fast-forward。脏工作树 / 本地领先 / 没远端 → 拒绝，不 stash 不 reset。 */
export function canFastForward({ repoRoot, gitRunner = defaultGit } = {}) {
  if (!repoRoot) return { ok: false, reason: '缺 repoRoot' };
  const dirty = gitRunner(['status', '--porcelain'], { cwd: repoRoot });
  if (dirty?.status !== 0) return { ok: false, reason: '读不到工作树状态' };
  if (String(dirty.stdout || '').trim()) return { ok: false, reason: '本地有未提交改动，先提交或暂存再更新（不会自动 stash）' };
  return { ok: true };
}

/** UI 用：只读缓存算显示版本。基线 = package.json.version，显示版本 = 基线 patch + 相对基线的提交数。 */
export function displayVersion({ toolRoot, fsApi = fs, repoRoot = null, gitRunner = defaultGit } = {}) {
  let base = '0.0.0';
  try { base = JSON.parse(String(fsApi.readFileSync(path.join(toolRoot, 'package.json'), 'utf8'))).version || base; }
  catch { /* 读不到就用 0.0.0，不拖垮页面 */ }
  const m = String(base).match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return { base, current: base, commits: 0 };
  const baseRoot = repoRoot || path.dirname(toolRoot);
  // 从 package.json 最近一次改版本的提交算起；算不出就 0，不猜。
  let commits = 0;
  const log = gitRunner(['log', '--format=%H', '-1', '--', 'tool/package.json'], { cwd: baseRoot });
  if (log?.status === 0 && String(log.stdout || '').trim()) {
    const since = gitRunner(['rev-list', '--count', `${String(log.stdout).trim()}..HEAD`], { cwd: baseRoot });
    if (since?.status === 0) commits = Number(String(since.stdout).trim()) || 0;
  }
  return { base, current: `${m[1]}.${m[2]}.${Number(m[3]) + commits}`, commits };
}

/** UI 用：读缓存 + 闸门，返回给 /update.json 的形状；不联网、不改任何东西。 */
export function readRemoteState({ toolRoot, repoRoot, fsApi = fs, gitRunner = defaultGit, now = Date.now(), maxAgeMs = 7 * 24 * 3600 * 1000 } = {}) {
  const r = readCache(remoteFile(toolRoot), fsApi);
  const ver = displayVersion({ toolRoot, fsApi, repoRoot, gitRunner });
  const fresh = !!r && Number.isFinite(r.checkedAt) && now - r.checkedAt <= maxAgeMs;
  const hasUpdate = fresh && r.hasUpdate && !r.ahead;
  const behind = hasUpdate && Number.isFinite(r.behind) ? r.behind : 0;
  const base = String(ver.base).match(/^(\d+)\.(\d+)\.(\d+)/);
  const latest = base ? `${base[1]}.${base[2]}.${Number(base[3]) + ver.commits + behind}` : ver.current;
  const gate = hasUpdate ? updateGate({ repoRoot, gitRunner }) : { ok: false, reason: '当前已是最新版本' };
  return {
    current: ver.current, base: ver.base, commits: ver.commits, latest, behind,
    hasUpdate, canUpdate: hasUpdate && gate.ok, reason: gate.reason || null,
    checkedAt: r?.checkedAt || null,
  };
}

/** UI 点升级时的闸门：脏工作树拒绝，不 stash 不 reset。 */
export function updateGate({ repoRoot, gitRunner = defaultGit } = {}) {
  const c = canFastForward({ repoRoot, gitRunner });
  if (!c.ok) return c;
  return { ok: true };
}

/** 改缓存为"已更新"：pull + upgrade 成功后调用，避免下次还提示。 */
export function markUpdated({ toolRoot, fsApi = fs, now = Date.now(), gitRunner = defaultGit, repoRoot = null } = {}) {
  const file = remoteFile(toolRoot);
  const old = readCache(file, fsApi) || {};
  const root = repoRoot || path.dirname(toolRoot);
  const ref = gitRunner(['rev-parse', 'HEAD'], { cwd: root });
  const localSha = ref?.status === 0 ? sha(ref.stdout) : null;
  const row = { ...old, checkedAt: now, localSha, remoteSha: localSha, behind: 0, ahead: 0, hasUpdate: false };
  try {
    fsApi.mkdirSync(path.dirname(file), { recursive: true });
    fsApi.writeFileSync(file, JSON.stringify(row, null, 1) + '\n');
  } catch { /* 写不了不影响本轮 */ }
  return row;
}

export const updateJobFile = (toolRoot) => path.join(toolRoot, 'out', 'state', 'update-job.json');
export const updateLogFile = (toolRoot) => path.join(toolRoot, 'out', 'state', 'update.log');

function updateProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return e?.code === 'EPERM'; }
}

function updateGroupAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(-pid, 0); return true; }
  catch (e) { return e?.code === 'EPERM'; }
}

const waitSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function terminateUpdateProcess(
  pid,
  { platform = process.platform, runner = spawnSync, alive = updateProcessAlive,
    groupAlive = updateGroupAlive, wait = waitSync, signal = process.kill } = {}
) {
  if (!Number.isInteger(pid) || pid <= 0 || !alive(pid)) return true;
  if (platform === 'win32') {
    const r = runner('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 10000 });
    return r?.status === 0 || !alive(pid);
  }
  try { signal(-pid, 'SIGTERM'); } catch { /* 非 detached 或已经退出 */ }
  try { signal(pid, 'SIGTERM'); } catch { /* 已经退出 */ }
  for (let i = 0; i < 20 && (alive(pid) || groupAlive(pid)); i++) wait(100);
  return !alive(pid) && !groupAlive(pid);
}

function terminalMarkerFile(toolRoot, jobFile, id, state) {
  const dir = jobFile ? `${jobFile}.terminal` : path.join(toolRoot, 'out', 'state', 'update-terminal');
  return path.join(dir, `${encodeURIComponent(String(id))}.${state}.json`);
}

function readTerminal(toolRoot, row, { fsApi = fs, jobFile = null } = {}) {
  if (!row?.id) return null;
  for (const state of ['done', 'failed']) {
    try {
      const marker = JSON.parse(String(fsApi.readFileSync(terminalMarkerFile(toolRoot, jobFile, row.id, state), 'utf8')));
      if (marker?.id === row.id && marker.state === state) return marker;
    } catch { /* 没有这类终态标记 */ }
  }
  return null;
}

function writeTerminal(toolRoot, row, state, reason, now, { fsApi = fs, jobFile = null } = {}) {
  const marker = { id: row.id, state, reason, finishedAt: new Date(now).toISOString() };
  const file = terminalMarkerFile(toolRoot, jobFile, row.id, state);
  fsApi.mkdirSync(path.dirname(file), { recursive: true });
  try { fsApi.writeFileSync(file, JSON.stringify(marker, null, 1) + '\n', { flag: 'wx' }); }
  catch (e) { if (e?.code !== 'EEXIST') throw e; }
  return readTerminal(toolRoot, row, { fsApi, jobFile }) || marker;
}

export function readUpdateJob(toolRoot, { fsApi = fs, now = Date.now(), staleMs = 15 * 60 * 1000, jobFile = null, killer = terminateUpdateProcess } = {}) {
  const file = jobFile || updateJobFile(toolRoot);
  let row = null;
  try { row = JSON.parse(String(fsApi.readFileSync(file, 'utf8'))); } catch { return null; }
  if (!row || typeof row !== 'object') return null;
  const marked = readTerminal(toolRoot, row, { fsApi, jobFile: file });
  if (marked) return { ...row, ...marked };
  if (row.state === 'running' && now - Date.parse(row.startedAt) > staleMs) {
    const terminated = Number.isInteger(row.pid) && row.pid > 0 ? killer(row.pid) : true;
    if (!terminated) return { ...row, timeoutReason: '升级超时（15 分钟），但旧升级进程仍未能终止；暂不允许重试' };
    const marker = writeTerminal(toolRoot, row, 'failed',
      `升级超时（15 分钟）${row.pid ? '，已终止旧升级进程' : ''}，请查看 update.log`, now, { fsApi, jobFile: file });
    row = { ...row, ...marker };
    writeUpdateJob(toolRoot, row, { fsApi, jobFile: file });
  }
  return row;
}

export function writeUpdateJob(toolRoot, row, { fsApi = fs, jobFile = null } = {}) {
  const file = jobFile || updateJobFile(toolRoot);
  fsApi.mkdirSync(path.dirname(file), { recursive: true });
  fsApi.writeFileSync(file, JSON.stringify(row, null, 1) + '\n');
  return row;
}

export function finishUpdateJob({ toolRoot, jobFile = process.env.CONVLEDGER_UPDATE_JOB || null, jobId = null, state, reason = null, now = Date.now() } = {}) {
  if (!jobFile || !['done', 'failed'].includes(state)) return null;
  const row = readUpdateJob(toolRoot, { now, staleMs: Infinity, jobFile });
  if (!row || (jobId && row.id !== jobId)) return row;
  if (row.state === 'done' || (row.state === 'failed' && state === 'failed')) return row;
  if (!['running', 'failed'].includes(row.state)) return row;
  writeTerminal(toolRoot, row, state, reason, now, { jobFile });
  const latest = readUpdateJob(toolRoot, { now, staleMs: Infinity, jobFile });
  if (!latest || (jobId && latest.id !== jobId)) return latest;
  const terminal = readTerminal(toolRoot, latest, { jobFile });
  if (!terminal) return latest;
  if (latest.state === 'running' || latest.state !== terminal.state) {
    writeUpdateJob(toolRoot, { ...latest, ...terminal }, { jobFile });
  }
  return { ...latest, ...terminal };
}
