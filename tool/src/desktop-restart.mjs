#!/usr/bin/env node
// 桌面端硬重启：关掉本项目专用 profile 的全部浏览器进程，硬停 hub 并等端口释放，
// 再用当前 token 与 fresh=1 打开全新应用窗。托盘「重启」与 CLI 共用这一条底层链路。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { appProfileDir, ensureHubAuto, isPortFree, openAppWindow, readHubToken } from './setup.mjs';
import { hubFile, probeHub } from './map.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pidAlive(pid) {
  if (!pid) return false;
  try { process.kill(Number(pid), 0); return true; }
  catch (e) { return e && e.code === 'EPERM'; }
}

function readHubInfo(root) {
  try { return JSON.parse(fs.readFileSync(hubFile(root), 'utf8')); }
  catch { return null; }
}

/** 关掉本项目专属 profile 的所有 Edge/Chrome 进程（含 renderer/gpu/网络子进程）。
 *  按 profile 目录名 + 仓库目录名双标记识别，不碰用户普通浏览器窗口。 */
export function closeAppProcesses({ platform = process.platform, profile = appProfileDir(), log = () => {} } = {}) {
  if (platform !== 'win32') return { closed: 0, remaining: 0, skipped: true };
  const marker = path.basename(path.dirname(path.dirname(path.dirname(profile)))) || 'convledger';
  const ps = String.raw`
$ErrorActionPreference='SilentlyContinue'
$t1=$env:CL_RESTART_TOKEN1
$t2=$env:CL_RESTART_TOKEN2
function Get-AppProcs {
  @(Get-CimInstance Win32_Process | Where-Object {
    ($_.Name -eq 'msedge.exe' -or $_.Name -eq 'chrome.exe') -and
    (([string]$_.CommandLine).Contains($t1) -and ([string]$_.CommandLine).Contains($t2))
  })
}
$procs=Get-AppProcs
$closed=$procs.Count
foreach($q in $procs){ try { $p=Get-Process -Id $q.ProcessId -ErrorAction SilentlyContinue; if($p -and $p.MainWindowHandle -ne 0){ $p.CloseMainWindow() | Out-Null } } catch {} }
for($i=0;$i -lt 12;$i++){ if((Get-AppProcs).Count -eq 0){ break }; Start-Sleep -Milliseconds 150 }
foreach($q in Get-AppProcs){ try { Stop-Process -Id $q.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
$left=0
for($i=0;$i -lt 40;$i++){ $left=(Get-AppProcs).Count; if($left -eq 0){ break }; Start-Sleep -Milliseconds 150 }
Write-Output ("RESTART_APP_CLEAN " + $closed + " " + $left)
if($left -gt 0){ exit 1 }
`;
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', enc], {
    encoding: 'utf8', windowsHide: true,
    env: { ...process.env, CL_RESTART_TOKEN1: 'app-profile', CL_RESTART_TOKEN2: marker },
  });
  const m = String(r.stdout ?? '').match(/RESTART_APP_CLEAN\s+(\d+)\s+(\d+)/);
  const closed = m ? Number(m[1]) : 0;
  const remaining = m ? Number(m[2]) : -1;
  if (r.error || r.status !== 0 || remaining !== 0) {
    throw new Error(`应用窗未清空（关掉 ${closed}，残留 ${remaining}）：${String(r.error?.message ?? r.stderr ?? '').split('\n')[0]}`);
  }
  // 旧启动器若被一起收掉，单实例锁会留下；确认锁指向的进程已不在后再清，
  // 否则新窗口会被 acquireAppLock 当成「另一个入口正在开」而只聚焦旧页。
  const lock = path.join(path.dirname(profile), 'app-launch.lock');
  try {
    if (fs.existsSync(lock)) {
      const info = JSON.parse(fs.readFileSync(lock, 'utf8'));
      if (!pidAlive(info?.pid) || Date.now() - Number(info?.at || 0) > 30000) fs.unlinkSync(lock);
    }
  } catch { /* 锁清不掉就交给 openAppWindow 自己的陈旧判定 */ }
  log(`app processes closed=${closed}`);
  return { closed, remaining: 0 };
}

/** 端口上还挂着我们的 hub 时，按监听者 pid 再补一刀，避免旧进程占着端口被复用。 */
function killHubListener(port) {
  const ps = String.raw`
$ErrorActionPreference='SilentlyContinue'
$rows=@(Get-NetTCPConnection -LocalPort $env:CL_RESTART_PORT -State Listen)
foreach($r in $rows){ try { Stop-Process -Id $r.OwningProcess -Force -ErrorAction SilentlyContinue } catch {} }
Write-Output 'RESTART_HUB_LISTENER_DONE'
`;
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', enc], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, CL_RESTART_PORT: String(port) },
  });
}

/** 硬停 hub：按 pid 文件里的进程停，然后等端口真的空出来；不靠「发过 SIGTERM」当成功。 */
export async function stopHubHard(root, preferred = 8765, { log = () => {} } = {}) {
  const info = readHubInfo(root);
  const port = Number(info?.port) || Number(preferred) || 8765;
  const pids = [...new Set([info?.pid].filter((p) => !!p))];
  for (const pid of pids) { try { process.kill(Number(pid)); } catch { /* 已退出 */ } }
  let free = false;
  for (let i = 0; i < 40; i++) {
    free = await isPortFree(port);
    if (!pids.some(pidAlive) && free) break;
    await sleep(150);
  }
  if (!free) {
    const hub = await probeHub(port, { tries: 1, timeout: 800 });
    if (hub) {
      killHubListener(port);
      for (let i = 0; i < 30; i++) {
        free = await isPortFree(port);
        if (free) break;
        await sleep(150);
      }
    }
  }
  try { fs.unlinkSync(hubFile(root)); } catch { /* 没有 pid 文件也允许重启 */ }
  const stopped = !pids.some(pidAlive);
  log(`hub hard-stopped pid=${info?.pid ?? '-'} port=${port} free=${free}`);
  return { port, pid: info?.pid ?? null, stopped, free };
}

/** 完整桌面重启，返回值可直接打日志/回执。 */
export async function restartDesktop(root, { port = 8765, platform = process.platform, log = () => {} } = {}) {
  const closed = closeAppProcesses({ platform, log });
  const hubStop = await stopHubHard(root, port, { log });
  const hub = await ensureHubAuto(root, port);
  if (!hub) throw new Error('重启后 hub 没能起来');
  const token = hub.token || readHubToken();
  const fresh = token
    ? `http://127.0.0.1:${hub.port}/app?k=${encodeURIComponent(token)}&fresh=1`
    : `http://127.0.0.1:${hub.port}/app?fresh=1`;
  const prev = process.env.CONVLEDGER_NO_TRAY;
  process.env.CONVLEDGER_NO_TRAY = '1'; // 托盘还在，别再拉一个
  let app;
  try { app = openAppWindow(fresh); }
  finally {
    if (prev === undefined) delete process.env.CONVLEDGER_NO_TRAY;
    else process.env.CONVLEDGER_NO_TRAY = prev;
  }
  if (app.error) throw new Error(`重启后开应用窗失败：${app.error}`);
  const after = readHubInfo(root);
  log(`restart done hubPid=${after?.pid ?? '-'} appPid=${app.pid ?? '-'} fresh=1`);
  return {
    fresh: true,
    closed,
    hubStop,
    hub: { pid: after?.pid ?? null, port: hub.port, reused: !!hub.reused },
    app: { pid: app.pid ?? null, focused: !!app.focused, spawned: !!app.spawned },
  };
}
