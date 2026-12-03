import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderSkill, skillTargets } from '../skill/install.mjs';

export const TOOL = path.dirname(path.dirname(fileURLToPath(import.meta.url))).replace(/\\/g, '/');
export const CLOCK_SLACK_MS = 2000;
const SRC_DIRS = ['src', 'web', 'hooks', 'bin', 'app', 'skill/convledger'];
const CODE_DIRS = ['src', 'web', 'hooks', 'bin', 'app'];
// 内容指纹只认代码面；README、docs/img、out 这类文档/派生改动不算「代码变了」。
const FINGERPRINT_DIRS = CODE_DIRS;

export const deployFile = (tool = TOOL) => path.join(tool, 'out', 'state', 'deploy.json');
export const hubFile = (tool = TOOL) => path.join(tool, 'out', 'hub.json');

export function gitHead(repo = path.dirname(TOOL)) {
  try {
    const r = spawnSync('git', ['rev-parse', '--short=8', 'HEAD'], { cwd: repo, encoding: 'utf8', windowsHide: true, timeout: 3000 });
    return r.status === 0 ? (String(r.stdout || '').trim() || null) : null;
  } catch { return null; }
}

/** 文件内容指纹：只遍历代码目录，按「相对路径 + 内容」算 hash，与 mtime 无关。
 *  文件被原样重写（如 hook 安装器重落一遍）不会改变指纹，也就不该报「旧版」。 */
export function codeFingerprint(tool = TOOL, dirs = FINGERPRINT_DIRS) {
  const parts = [];
  const walk = (dir, rel = '') => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'out' || entry.name === '.git') continue;
      const abs = path.join(dir, entry.name);
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(abs, r);
      else if (entry.isFile()) {
        try { parts.push(`${r}\0${crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex')}`); }
        catch { /* 读不到就不算 */ }
      }
    }
  };
  for (const dir of dirs) walk(path.join(tool, dir));
  return parts.length ? crypto.createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 24) : null;
}

export const skillDocFingerprint = (tool = TOOL) => {
  try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(tool, 'skill', 'convledger', 'SKILL.md'))).digest('hex').slice(0, 24); }
  catch { return null; }
};

function newestFile(tool, dirs) {
  let max = 0;
  const walk = (dir, depth = 0) => {
    if (depth > 3) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'out' || entry.name === '.git') continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file, depth + 1);
      else if (entry.isFile()) { try { max = Math.max(max, fs.statSync(file).mtimeMs); } catch { /* 读不到就不算 */ } }
    }
  };
  for (const dir of dirs) walk(path.join(tool, dir));
  return max;
}

// mtime 仅作兼容老 hub / 老水位的回退判据，新判定一律走内容指纹。
export const sourceStamp = (tool = TOOL) => newestFile(tool, SRC_DIRS);
export const codeStamp = (tool = TOOL, dirs = CODE_DIRS) => newestFile(tool, dirs);

export function readDeploy(tool = TOOL) {
  try { return JSON.parse(fs.readFileSync(deployFile(tool), 'utf8')); } catch { return null; }
}

export function writeDeploy(tool = TOOL, row = {}) {
  const file = deployFile(tool);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...row, at: new Date().toISOString() }, null, 1) + '\n');
}

export function skillsState(tool = TOOL, { home, env = process.env } = {}) {
  try {
    const raw = fs.readFileSync(path.join(tool, 'skill', 'convledger', 'SKILL.md'), 'utf8');
    const want = renderSkill(raw, path.dirname(tool));
    const stale = [];
    for (const { client, dir } of skillTargets(home && env ? { home, env } : undefined)) {
      let have = null;
      try { have = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'); } catch { /* 没装 */ }
      if (have !== want) stale.push(client);
    }
    return { ok: stale.length === 0, stale };
  } catch (e) { return { ok: false, stale: [], error: String(e?.message ?? e) }; }
}

export function hubStartedAt(tool = TOOL) {
  try { return Date.parse(JSON.parse(fs.readFileSync(hubFile(tool), 'utf8')).startedAt) || 0; } catch { return 0; }
}

/** hub 启动时记下的代码指纹（老 hub 没有这个字段 → 回退 mtime 判据）。 */
export function hubCodeHash(tool = TOOL) {
  try { return JSON.parse(fs.readFileSync(hubFile(tool), 'utf8')).codeHash || null; } catch { return null; }
}

/** 还需要提示升级吗？新判据优先比内容指纹；没有指纹的历史记录回退到 HEAD/mtime。 */
export function noticeFor({ head, deployedHead, hubStart, stamp, codeHash = null, hubHash = null, deployedHash = null }) {
  const deployStale = codeHash && deployedHash ? deployedHash !== codeHash : (!!head && deployedHead !== head);
  const hubStale = codeHash && hubHash ? hubHash !== codeHash : (hubStart > 0 && hubStart < stamp - CLOCK_SLACK_MS);
  return deployStale || hubStale;
}

export function deriveVersionState({ head = null, deployedHead = null, hubStart = 0, stamp = 0,
  skillsOk = false, skillDocOk = false, staleSkills = [], hasDeploy = false, hasHub = false,
  codeHash = null, hubHash = null, deployedHash = null } = {}) {
  const hubMatches = !!hasHub && !!codeHash && !!hubHash && hubHash === codeHash;
  if (hasHub && codeHash && hubHash && !hubMatches) {
    return { state: 'running-old', detail: `Hub 运行的代码指纹 ${hubHash} ≠ 当前源码 ${codeHash}` };
  }
  if (hasHub && !(codeHash && hubHash) && hubStart > 0 && stamp > 0 && hubStart < stamp - CLOCK_SLACK_MS) {
    return { state: 'running-old', detail: `Hub 启动于 ${new Date(hubStart).toISOString()}，早于源码改动 ${new Date(stamp).toISOString()}` };
  }
  // 根治国语：真正决定「能不能用」的是运行中的 hub 与已装副本，不是上次升级留下的登记簿。
  // hub 跑的就是当前源码、八家副本与正本实时一致时，登记簿指纹/正本快照滞后不构成「版本过期」——
  // 这种滞后由 hub 启动时自动对齐（alignDeployWatermark），不该让每个宿主卡一起变红。
  const liveCurrent = hubMatches && skillsOk;
  if (hasDeploy && codeHash && deployedHash && deployedHash !== codeHash && !liveCurrent) {
    return { state: 'outdated', detail: `部署代码指纹 ${deployedHash} ≠ 当前源码 ${codeHash}` };
  }
  if (hasDeploy && !(codeHash && deployedHash) && head && deployedHead !== head && !liveCurrent) {
    return { state: 'outdated', detail: `部署水位 ${deployedHead || '未知'} ≠ 代码 ${head}` };
  }
  // 副本没同步是真问题，任何情况下都要报；正本快照滞后在 liveCurrent 下只留提示不染红。
  if (hasDeploy && !skillsOk) return { state: 'outdated', detail: `Skill 副本未同步：${staleSkills.join(' / ') || '存在差异'}` };
  if (hasDeploy && !skillDocOk && !liveCurrent) return { state: 'outdated', detail: 'Skill 正本落后于代码' };
  if (!hasDeploy && !hasHub) return { state: 'off', detail: '没有部署水位或 Hub 记录' };
  if (!hasDeploy || !hasHub || !head) return { state: 'partial', detail: '部署水位、Hub 记录或 Git 版本不完整' };
  return { state: 'installed', detail: `部署 ${head}，Hub 运行当前代码` };
}

/** hub 以新代码启动成功后把部署水位对齐到当前代码：登记簿滞后不再让每张宿主卡显示「版本过期」。
 *  只在 hub 指纹确认等于当前源码时才写，避免把旧代码误记成新水位；正本内容 hash 不动，
 *  SKILL.md 真改了仍由 skillDocState 报 doc-changed，§15 的正本/副本守卫不削弱。 */
export function alignDeployWatermark(tool = TOOL, { hubHash = null, hubStartedAt = null } = {}) {
  const codeHash = codeFingerprint(tool);
  if (!codeHash || !hubHash || hubHash !== codeHash) return { aligned: false, reason: 'hub-hash-mismatch' };
  const deployed = readDeploy(tool);
  if (!deployed) return { aligned: false, reason: 'no-deploy' };
  if (deployed.codeHash === codeHash && deployed.skillCodeHash === codeHash) return { aligned: false, reason: 'already-current' };
  writeDeploy(tool, {
    ...deployed,
    ...(hubStartedAt ? { hubStartedAt } : {}),
    head: gitHead(path.dirname(tool)) || deployed.head,
    codeHash,
    skillCodeHash: codeHash,
  });
  return { aligned: true, codeHash };
}

/** 正本是否落后：用内容指纹快照比对，不看 mtime。
 *  code-changed = 代码变了、正本没跟上（要改正本）；doc-changed = 正本改了、副本没跟上（要跑 install）。
 *  没有快照的历史水位不误报。 */
export function skillDocState(tool = TOOL) {
  const docHash = skillDocFingerprint(tool);
  if (!docHash) return { ok: false, detail: '找不到 Skill 正本' };
  const deployed = readDeploy(tool);
  const codeHash = codeFingerprint(tool);
  if (!deployed?.skillCodeHash || !deployed?.skillDocHash) return { ok: true, detail: '还没有正本同步快照，跳过' };
  if (codeHash && codeHash !== deployed.skillCodeHash) {
    return { ok: false, reason: 'code-changed', detail: `代码指纹 ${codeHash} ≠ 正本同步时的 ${deployed.skillCodeHash}：先改 skill/convledger/SKILL.md，再跑 node tool/skill/install.mjs` };
  }
  if (docHash !== deployed.skillDocHash) {
    return { ok: false, reason: 'doc-changed', detail: '正本已改动但八家副本未同步：跑 node tool/skill/install.mjs' };
  }
  return { ok: true, detail: '正本与代码指纹同步' };
}

export function toolVersionState({ tool = TOOL, home, env = process.env } = {}) {
  const head = gitHead(path.dirname(tool));
  const deployed = readDeploy(tool);
  const stamp = sourceStamp(tool);
  const hubStart = hubStartedAt(tool);
  const skills = skillsState(tool, { home, env });
  const skillDoc = skillDocState(tool);
  const codeHash = codeFingerprint(tool);
  const hubHash = hubCodeHash(tool);
  const deployedHash = deployed?.codeHash ?? null;
  const result = deriveVersionState({
    head, deployedHead: deployed?.head ?? null, hubStart, stamp,
    skillsOk: skills.ok, skillDocOk: skillDoc.ok, staleSkills: skills.stale,
    hasDeploy: !!deployed, hasHub: hubStart > 0,
    codeHash, hubHash, deployedHash,
  });
  return { ...result, head, deployedHead: deployed?.head ?? null, hubStart, stamp, skills, skillDoc, codeHash, hubHash, deployedHash };
}
