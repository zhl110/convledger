#!/usr/bin/env node
// 代码更新后把本机工具同步到最新状态：各宿主 Skill 副本、常驻 hub、版本水位。
// 只动 tool/out 下的派生状态与已装副本；不搬账本、不删目录。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { probeHub } from './map.mjs';
import { ensureHub, writeShortcuts } from './setup.mjs';
import { main as installSkills } from '../skill/install.mjs';
import { installGitHook } from '../hooks/git-post-merge.mjs';
import {
  CLOCK_SLACK_MS, deployFile, gitHead, sourceStamp, codeStamp, skillDocState,
  readDeploy, writeDeploy, skillsState, hubStartedAt, noticeFor, hubFile,
  codeFingerprint, skillDocFingerprint, hubCodeHash, deriveVersionState, alignDeployWatermark,
} from './version-state.mjs';

export {
  CLOCK_SLACK_MS, deployFile, gitHead, sourceStamp, codeStamp, skillDocState,
  readDeploy, writeDeploy, skillsState, hubStartedAt, noticeFor, hubFile,
  codeFingerprint, skillDocFingerprint, hubCodeHash, deriveVersionState, alignDeployWatermark,
} from './version-state.mjs';

export const TOOL = path.dirname(path.dirname(fileURLToPath(import.meta.url))).replace(/\\/g, '/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const heldLocks = new Map();

export const upgradeLockFile = (tool = TOOL) => path.join(tool, 'out', 'state', 'upgrade.lock');

export function configuredHubPort(tool = TOOL) {
  try {
    const port = Number(JSON.parse(fs.readFileSync(hubFile(tool), 'utf8')).port);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) return port;
  } catch { /* 没记录就用默认端口 */ }
  return 8765;
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return e?.code === 'EPERM'; }
}

export function acquireUpgradeLock(tool = TOOL, { fsApi = fs, pid = process.pid } = {}) {
  const held = heldLocks.get(tool);
  if (held) {
    if (held.pid === pid) return { ...held, owned: false };
    return { ok: false, reason: `另一个升级正在运行（pid ${held.pid}）`, file: held.file, pid: held.pid };
  }
  const file = upgradeLockFile(tool);
  fsApi.mkdirSync(path.dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = crypto.randomUUID();
    try {
      const fd = fsApi.openSync(file, 'wx');
      try { fsApi.writeFileSync(fd, JSON.stringify({ token, pid, startedAt: new Date().toISOString() })); }
      finally { fsApi.closeSync(fd); }
      const lock = { ok: true, token, pid, file, tool, owned: true };
      heldLocks.set(tool, lock);
      return lock;
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e;
      let row = null;
      try { row = JSON.parse(String(fsApi.readFileSync(file, 'utf8'))); } catch { /* 损坏锁按残留处理 */ }
      if (row?.pid !== pid && processAlive(row?.pid)) {
        return { ok: false, reason: `另一个升级正在运行（pid ${row.pid}）`, file, pid: row.pid };
      }
      // 不自动删死进程锁：两个恢复者同时 unlink 时可能删掉对方刚建的新锁。
      return { ok: false, stale: true, file, pid: row?.pid ?? null,
        reason: `发现残留升级锁（pid ${row?.pid ?? '未知'}）；确认没有升级进程后删除 ${file} 再重试` };
    }
  }
  return { ok: false, reason: '升级锁竞争失败，请稍后重试', file };
}

export function releaseUpgradeLock(lock, { fsApi = fs } = {}) {
  if (!lock?.owned) return;
  const held = heldLocks.get(lock.tool);
  if (held?.token === lock.token) heldLocks.delete(lock.tool);
  try {
    const row = JSON.parse(String(fsApi.readFileSync(lock.file, 'utf8')));
    if (row.token === lock.token) fsApi.unlinkSync(lock.file);
  } catch { /* 锁已不在 */ }
}
/** 本机暂停标记：存在时宿主事件与自动升级都只停旧 hub、不再新起常驻服务。
 *  删掉 tool/out/HUB-PAUSED 即恢复（或显式跑 convledger map）。 */
export const pauseFile = (tool = TOOL) => path.join(tool, 'out', 'HUB-PAUSED');
export function hubPaused(tool = TOOL) {
  try { return fs.existsSync(pauseFile(tool)); } catch { return false; }
}
/** 恢复：删掉暂停标记。明确要启动时（双击图标 / convledger map / setup --hub）调用。 */
export function clearPaused(tool = TOOL) {
  try { fs.rmSync(pauseFile(tool), { force: true }); return true; } catch { return false; }
}

/** /health 偶尔会超时，但进程其实还占着端口。重启前连 hub.json 里记的 pid 一起停，
 *  否则 ensureHub 会「复用」那个旧 hub，还把它的 pid 当成新起的报出来。 */
export function recordedHubPid(tool = TOOL, port = 8765) {
  try {
    const info = JSON.parse(fs.readFileSync(hubFile(tool), 'utf8'));
    const recordedPort = Number.isInteger(info.port) ? info.port : 8765;
    if (recordedPort !== port) return null;   // 别的端口的 hub 不关这次的事（自测用 59999 隔离真 8765）
    if (Number.isInteger(info.pid) && info.pid > 0) {
      try { process.kill(info.pid, 0); return info.pid; } catch { /* 已经退出 */ }
    }
  } catch { /* 没有 pid 记录 */ }
  return null;
}

/** hook 用：不联网，只读文件；落后时给一行可行动提示，否则空串。 */
export function upgradeNotice(tool = TOOL) {
  try {
    const deployed = readDeploy(tool);
    if (!noticeFor({ head: gitHead(), deployedHead: deployed?.head ?? null, hubStart: hubStartedAt(tool), stamp: sourceStamp(tool),
      codeHash: codeFingerprint(tool), hubHash: hubCodeHash(tool), deployedHash: deployed?.codeHash ?? null })) return '';
    return `[convledger · 工具版本] 代码已更新，工作台或已装副本还在旧版 → 先跑 node ${TOOL}/src/cli.mjs upgrade`;
  } catch { return ''; }
}

export async function checkUpgrade(tool = TOOL, { port = 8765, store = path.join(tool, 'out', 'store') } = {}) {
  const head = gitHead(path.dirname(tool));
  const deployed = readDeploy(tool);
  const stamp = sourceStamp(tool);
  const paused = hubPaused(tool);
  const hub = await probeHub(port, { tries: 2, timeout: 1500 });
  const recordedPid = hub ? null : recordedHubPid(tool, port);
  const skills = skillsState(tool);
  const skillDoc = skillDocState(tool);
  const codeHash = codeFingerprint(tool);
  const hubHash = hub?.codeHash ?? hubCodeHash(tool);
  const deployedHash = deployed?.codeHash ?? null;
  // 新 hub 带 codeHash：只比内容。老 hub 没这个字段才回退到启动时间/mtime。
  const hubOk = !!hub && (codeHash && hubHash ? hubHash === codeHash : Date.parse(hub.startedAt) >= stamp - CLOCK_SLACK_MS);
  const deployOk = !!deployed && (codeHash && deployedHash ? deployedHash === codeHash : !!head && deployed.head === head);
  const items = [
    { name: 'skills', ok: skills.ok, detail: skills.ok ? '八家副本与正本一致' : `未同步：${skills.stale.join(' / ') || skills.error || '?'}` },
    { name: 'skilldoc', ok: skillDoc.ok, detail: `正本 ${skillDoc.detail}` },
    { name: 'hub', ok: paused ? !hub : hubOk,
      detail: paused ? (hub ? `已暂停但仍有 hub 在跑（pid ${hub.pid}）` : '已暂停常驻 hub（out/HUB-PAUSED）')
        : hub ? `pid ${hub.pid} · 启动 ${hub.startedAt}${hubOk ? '' : (codeHash && hubHash ? '（运行旧代码）' : '（早于源码改动）')}`
        : recordedPid ? `pid ${recordedPid} 还在，但 ${port} 的 /health 没探到` : `端口 ${port} 没有 hub` },
    { name: 'deploy', ok: deployOk, detail: deployed
      ? (codeHash && deployedHash ? `水位指纹 ${deployedHash}${deployOk ? '' : ` ≠ 代码 ${codeHash}`}` : `水位 ${deployed.head}${head && deployed.head !== head ? ` ≠ 代码 ${head}` : ''}`)
      : '从未登记' },
  ];
  return { ok: items.every((i) => i.ok), head, stamp, hub, recordedPid, items, codeHash, hubHash, deployedHash };
}

/** 把副本、hub、水位一次拉齐。幂等：已经是最新的就只回报，不重启。 */
export async function runUpgrade(tool = TOOL, { port = 8765, store = path.join(tool, 'out', 'store'), rebuildSec = 20, checkOnly = false } = {}) {
  const before = await checkUpgrade(tool, { port, store });
  if (checkOnly) return { ...before, actions: [] };
  const lock = acquireUpgradeLock(tool);
  if (!lock.ok) throw new Error(lock.reason);
  try {
    const actions = [];

    const shortcuts = writeShortcuts(path.dirname(tool));
  if (shortcuts.ok) actions.push('刷新桌面与开始菜单快捷方式');
  else if (process.platform === 'win32') throw new Error(`快捷方式刷新失败：${shortcuts.reason || '未知原因'}`);
  const repo = path.dirname(tool);
  if (fs.existsSync(path.join(repo, '.git'))) {
    installGitHook(repo);
    actions.push('安装 git post-merge 自动同步');
  }

  const docStale = !before.items.find((i) => i.name === 'skilldoc')?.ok;
  const skillsOk = !!before.items.find((i) => i.name === 'skills')?.ok;
  if (docStale && !skillsOk) {
    // 正本旧且副本也不一致：先改正本，本轮不把旧版刷到八家（白刷还会掩盖问题）。
    actions.push('Skill 正本落后于代码且副本未同步：先改 skill/convledger/SKILL.md，再跑 node tool/skill/install.mjs');
  } else if (!skillsOk) {
    const rc = installSkills([]);
    actions.push(rc === 0 ? '同步八家 Skill 副本' : '同步 Skill 副本失败');
  } else if (docStale && skillsOk) {
    // 副本一致说明正本已按新内容渲染过，只是快照还停在旧指纹——当场登记新快照，
    // 否则 skilldoc 永远红、水位永远不登记，形成死锁。
    const deployed = readDeploy(tool);
    writeDeploy(tool, { ...deployed, skillCodeHash: before.codeHash, skillDocHash: skillDocFingerprint(tool) });
    actions.push('正本与副本已同步，刷新正本同步快照');
  }

  if (!before.items.find((i) => i.name === 'hub').ok) {
    // HTTP 探不到也别放过 hub.json 里那个还活着的 pid：不停它，ensureHub 会把旧进程
    // 当「复用」，旧模块继续跑，升级看着成功其实没换。
    const pids = [...new Set([before.hub?.pid, before.recordedPid, recordedHubPid(tool, port)]
      .filter((p) => Number.isInteger(p) && p > 0))];
    for (const pid of pids) { try { process.kill(pid); } catch { /* 已经退出 */ } }
    for (let i = 0; i < 30; i++) {
      await sleep(200);
      if (!(await probeHub(port, { tries: 1, timeout: 500 }))) break;
    }
    if (pids.length) actions.push(`停掉旧 hub（pid ${pids.join('/')}）`);
    if (hubPaused(tool)) {
      // 暂停是用户显式状态：只把残留的旧服务停干净，绝不自作主张再拉起来。
      actions.push('本机已暂停常驻 hub（out/HUB-PAUSED），只停旧服务、不新起');
    } else {
      const r = await ensureHub(store, port, rebuildSec);
      if (!r || r.skipped) actions.push('起 hub 被跳过（测试隔离）');
      else {
        let up = null;
        const freshHash = before.codeHash;
        for (let i = 0; i < 40; i++) {
          await sleep(250);
          up = await probeHub(port, { tries: 1, timeout: 800 });
          if (up && (freshHash && up.codeHash ? up.codeHash === freshHash : Date.parse(up.startedAt) >= before.stamp - CLOCK_SLACK_MS)) break;
        }
        const fresh = !!up && (freshHash && up.codeHash ? up.codeHash === freshHash : Date.parse(up.startedAt) >= before.stamp - CLOCK_SLACK_MS);
        actions.push(fresh ? `起新 hub（pid ${up.pid} · 端口 ${port}）`
          : up ? `端口上仍是旧 hub（pid ${up.pid} · 启动 ${up.startedAt}）` : '起 hub 超时');
      }
    }
  }

  const after = await checkUpgrade(tool, { port, store });
  if (after.head && after.items.filter((i) => i.name !== 'deploy').every((i) => i.ok)) {
    writeDeploy(tool, {
      head: after.head, hubStartedAt: after.hub?.startedAt ?? null,
      codeHash: after.codeHash, skillCodeHash: after.codeHash, skillDocHash: skillDocFingerprint(tool),
    });
    actions.push(`登记版本水位 ${after.head}（代码指纹 ${after.codeHash}）`);
  }
    return { ...(await checkUpgrade(tool, { port, store })), actions, wasOk: before.ok };
  } finally {
    releaseUpgradeLock(lock);
  }
}

export function upgradeLines(r) {
  const lines = [`工具版本 ${r.head ?? '(非 git 检出)'} · 源码改动 ${new Date(r.stamp).toLocaleString('zh-CN')}`];
  for (const i of r.items) lines.push(`${i.ok ? '✓' : '✗'} ${i.name}：${i.detail}`);
  if (r.actions?.length) lines.push(`动作：${r.actions.join(' → ')}`);
  // 有动作时结论说的是「这次做完了没」，不是「本来就是最新」——两者别混成一句。
  lines.push(r.actions?.length
    ? (r.ok ? '→ 本次已同步到位' : '→ 同步后仍有不同步项')
    : (r.ok ? '→ 已是最新' : '→ 仍有不同步项'));
  return lines.join('\n');
}
