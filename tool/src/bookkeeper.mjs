// 前台补账（foreground=bookkeeper）：这家会话用**宿主自己的对话额度**帮「当前活跃的其他会话」
// 补账 / 收尾 / 画像。不读 llm.json、不起 closeout --auto、不派子代理——那些是模型后端那条路。
//
// 这里只做数据层两件事：① 挑出「活跃 + 有欠项 + 不是自己 + 不是内部 worker」的目标会话；
// ② 把欠项写成一段可执行的提示。判据能脱离 UI 单独跑通（RULES §17），hook 只负责注入。
import fs from 'node:fs';
import path from 'node:path';
import { LIVE_MIN } from './library.mjs';
import { outstandingFor } from './outstanding.mjs';
import { isInternal } from './internal.mjs';
import { resolvePrefs } from './prefs.mjs';
import { pickSummaryBatch } from './summary-batch.mjs';
import { buildBookkeeperBrief } from './bookkeeper-dispatch.mjs';

export const BOOKKEEPER_MAX_TARGETS = 2;   // 一轮最多帮几家：把上下文留给真正要补的素材
export const BOOKKEEPER_DEDUP_MIN = 10;    // 同一批欠项静默多久；欠项一变指纹就变，立即重派

/** 当前活跃、有欠项、可补的其它会话。
 *  活跃口径与 library.statusOf 完全一致：源 mtime ≤ liveMin，旧对话打开也不算。
 *  memory:false——全局记忆扫描属于画像那一条，不让每家目标各扫一遍（RULES §13）。 */
export function bookkeeperTargets({
  storeRoot, selfSid = null, now = Date.now(), liveMin = LIVE_MIN,
  maxTargets = BOOKKEEPER_MAX_TARGETS,
} = {}) {
  let names = [];
  try { names = fs.readdirSync(storeRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); }
  catch { return []; }
  const rows = [];
  for (const sid of names) {
    if (sid === selfSid || isInternal(storeRoot, sid)) continue;
    let led;
    try { led = JSON.parse(fs.readFileSync(path.join(storeRoot, sid, 'ledger.json'), 'utf8')); }
    catch { continue; }
    // 另一台补账 worker 不互为目标：否则两家对着彼此的欠项来回派，谁也补不完。
    try { if (resolvePrefs(storeRoot, { runner: led.runner, sessionId: sid }).foreground === 'bookkeeper') continue; }
    catch { /* 档位读不了就按普通会话处理 */ }
    const src = led.sourceFile;
    if (!src) continue;
    let mtime = 0;
    try { mtime = fs.statSync(src).mtimeMs; } catch { continue; }
    if (!mtime || (now - mtime) > liveMin * 60000) continue;
    let o;
    try { o = outstandingFor({ storeRoot, sessionId: sid, cwd: led.cwd || null, memory: false }); }
    catch { continue; }
    const items = o.items || [];
    if (!items.length) continue;
    const missing = o.missingBlocks || [];
    rows.push({
      sid, sid8: String(sid).slice(0, 8), runner: led.runner || null,
      cwd: led.cwd || null, project: o.project || null,
      items, blocks: o.blocks || 0, missingBlocks: missing,
      batch: pickSummaryBatch(missing, o.blocks || 0),
      lastWriteAt: mtime,
    });
  }
  rows.sort((a, b) => b.lastWriteAt - a.lastWriteAt || String(a.sid).localeCompare(String(b.sid)));
  return rows.slice(0, maxTargets);
}

/** 目标 + 欠项 + 本轮批次的指纹；同一批只提示一次，补完一块欠项变了就再派。 */
export function bookkeeperFingerprint(targets) {
  return (targets || []).map((t) => `${t.sid8}:${t.items.join('|')}:${t.batch.join(',')}`).join(';');
}

/** 补账 worker 的提示正文：与生产派活器共用同一份生成逻辑，避免两套口径
 *  （旧版这里还带「画像」指令，正是补账时被模型做多余动作的来源）。 */
export function bookkeeperBrief({ targets = [], storeRoot = null } = {}) {
  return buildBookkeeperBrief({ host: 'opencode', targets, storeRoot });
}
