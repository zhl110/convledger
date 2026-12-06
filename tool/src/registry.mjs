// Windows 卸载注册表只读查询：给「发现本机 agent」补一份系统级装机清单。
//
// 纪律（2026-11-26）：
//   - 只读 reg query，不写注册表、不调用 COM、不装任何东西；
//   - reg.exe 可能被安全策略拉黑（真机 EPERM），读不到就回空数组、静默退回其它证据，
//     绝不因为这份可选证据把发现功能弄崩；
//   - run / platform 可注入，自测用假注册表数据，不绑本机。
import { spawnSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const UNINSTALL_HIVES = [
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
];

const FIELD = /^\s+(DisplayName|DisplayVersion|Publisher|InstallLocation|UninstallString)\s+REG_SZ\s+(.*)$/i;
const KEY = /^(HKEY_(?:LOCAL_MACHINE|CURRENT_USER)\\\S+)$/i;

/** 解析 reg query /s 的输出为条目数组（纯函数，便于自测）。 */
export function parseUninstallOutput(stdout) {
  const rows = [];
  let cur = null;
  for (const line of String(stdout ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const key = line.match(KEY);
    if (key) {
      cur = { key: key[1], name: '', publisher: '', installLocation: '', uninstallString: '' };
      rows.push(cur);
      continue;
    }
    if (!cur) continue;
    const m = line.match(FIELD);
    if (!m) continue;
    const value = String(m[2] || '').trim();
    switch (m[1].toLowerCase()) {
      case 'displayname': cur.name = value; break;
      case 'publisher': cur.publisher = value; break;
      case 'installlocation': cur.installLocation = value.replace(/\\+$/, ''); break;
      case 'uninstallstring': cur.uninstallString = value; break;
      default: break;
    }
  }
  return rows.filter((r) => r.name || r.installLocation);
}

const defaultRun = (cmd, args, opts) => spawnSync(cmd, args, opts);
const execFileAsync = promisify(execFile);
const defaultRunAsync = async (cmd, args, opts) => ({ status: 0, stdout: (await execFileAsync(cmd, args, opts)).stdout });

/** 同名条目（32/64 位 hive 都登记）按 key 去重，保留信息更全的那条 */
function dedupeRegistryRows(out) {
  const seen = new Map();
  for (const e of out) {
    const k = (e.name || e.installLocation).toLowerCase();
    const prev = seen.get(k);
    if (!prev || (e.installLocation && !prev.installLocation)) seen.set(k, e);
  }
  return [...seen.values()];
}

/** 读卸载注册表。失败一律回空：这是可选证据，不该让发现功能报错。 */
export function readUninstallEntries({
  platform = process.platform,
  run = defaultRun,
  hives = UNINSTALL_HIVES,
  timeout = 8000,
} = {}) {
  if (platform !== 'win32') return [];
  const out = [];
  for (const hive of hives) {
    let r = null;
    try {
      r = run('reg.exe', ['query', hive, '/s'], {
        encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024,
      });
    } catch { continue; }
    if (!r || r.error || r.status !== 0) continue;
    for (const e of parseUninstallOutput(r.stdout)) out.push({ ...e, source: hive });
  }
  return dedupeRegistryRows(out);
}

/** 异步版：同一套解析与去重，execFile 不占事件循环——hub 后台通道专用，不再让主线程等 reg.exe。
 *  失败同样回空数组：可选证据，绝不让发现功能报错。 */
export async function readUninstallEntriesAsync({
  platform = process.platform,
  run = defaultRunAsync,
  hives = UNINSTALL_HIVES,
  timeout = 8000,
} = {}) {
  if (platform !== 'win32') return [];
  const out = [];
  for (const hive of hives) {
    let stdout = null;
    try {
      const r = await run('reg.exe', ['query', hive, '/s'], {
        encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024,
      });
      stdout = r?.stdout ?? null;
    } catch { continue; }
    if (!stdout) continue;
    for (const e of parseUninstallOutput(stdout)) out.push({ ...e, source: hive });
  }
  return dedupeRegistryRows(out);
}
