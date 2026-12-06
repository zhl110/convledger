// 功能注册表：看板「功能」区的单一数据源。
//
// 纪律：state() 只读小文件，不扫全库、不调模型；单项抛错只把该项标 error，
// 不影响其它项与页面（PRD-features §3）。新增/删减功能必须同步这里与页面
// 的 data-feature，自测会拦漏登记。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readPrefs, AUTO_BUILD_LABELS, CADENCE_LABELS, CLOSEOUT_LABELS, PROFILE_LABELS,
} from './prefs.mjs';
import { readLlm, llmOn } from './llm.mjs';
import { readSummaryResult } from './mistakes.mjs';
import { integrationEvidence } from './status.mjs';
import { toolVersionState } from './version-state.mjs';

const REPO = new URL('../../', import.meta.url);
const STATUSES = new Set(['on', 'off', 'error', 'unavailable']);

const on = (detail = '') => ({ on: true, detail });
const off = (detail = '') => ({ on: false, detail });

function hasFile(rel) {
  try { return fs.existsSync(new URL(rel, REPO)); } catch { return false; }
}

const PREFS_ERROR = 'prefs.json 读不出来（档位未知）';

function prefsState(root) {
  if (!root) return { prefs: null, corrupt: false };
  try {
    const prefs = readPrefs(root);
    return { prefs, corrupt: !!prefs?.corrupt };
  } catch { return { prefs: null, corrupt: true }; }
}

/** guards-summary.json：文件不存在＝还没写过摘要，0 条是事实；读/解析失败不能冒充 0 条。 */
function guardsSummary(root) {
  try {
    return { ok: true, doc: JSON.parse(fs.readFileSync(path.join(root, 'guards-summary.json'), 'utf8')) };
  } catch (e) {
    return e?.code === 'ENOENT' ? { ok: true, doc: null } : { ok: false, error: 'guards-summary.json 读不出来' };
  }
}

function llmState(root) {
  try {
    const c = readLlm(root);
    if (c.corrupt) return { error: 'llm.json 读不出来' };
    if (!c.configured) return off('未接入');
    if (!llmOn(root)) return off('已断开');
    return { on: true, detail: c.model || '已接入' };
  } catch { return { error: '模型配置读取失败' }; }
}

// group 只用固定几类；title 是界面语义，不写解释。
export const FEATURES = [
  // ── 账本 ──
  {
    id: 'ledger', title: '建账', group: '账本', view: 'board', entry: '/app?view=board',
    doc: 'tool/PRD-load.md',
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.autoBuild || 'off';
      return { on: m !== 'off', detail: AUTO_BUILD_LABELS[m] || m };
    },
  },
  {
    id: 'summaries', title: '块综述', group: '账本', view: 'board', entry: '/app?view=board',
    doc: 'tool/PRD-brief.md',
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.summaryCadence || 'each';
      return on(CADENCE_LABELS[m] || m);
    },
  },
  { id: 'phases', title: '阶段', group: '账本', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-phases.md', module: 'tool/src/phases.mjs', state: () => on() },
  { id: 'chapters', title: '章', group: '账本', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-chapters.md', module: 'tool/src/chapters.mjs', state: () => on() },
  {
    id: 'closeout', title: '收尾同步', group: '账本', view: 'board', entry: '/app?view=board',
    doc: 'tool/PRD-closeout-bg.md',
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.closeoutCadence || 'each';
      return on(CLOSEOUT_LABELS[m] || m);
    },
  },
  { id: 'export', title: '导出', group: '账本', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-export.md', module: 'tool/src/export.mjs', state: () => on() },

  // ── 项目 ──
  { id: 'project-context', title: '项目上下文', group: '项目', view: 'work', entry: '/app?view=work', doc: 'tool/PRD-project-context.md', module: 'tool/src/project-context.mjs', state: () => on('CLI / MCP / 按需') },

  // ── 记忆 ──
  { id: 'project-memory', title: '项目记忆', group: '记忆', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-memory.md', module: 'tool/src/memories.mjs', state: () => on() },
  {
    id: 'profile', title: '用户画像', group: '记忆', view: 'profile', entry: '/app?view=profile',
    doc: 'tool/PRD-memory.md',
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.profileCadence || 'auto';
      return { on: m === 'auto', detail: PROFILE_LABELS[m] || m };
    },
  },
  {
    id: 'guards', title: '错误守卫', group: '记忆', view: 'board', entry: '/app?view=board',
    doc: 'tool/PRD-guards.md', module: 'tool/src/guards.mjs',
    // 只读写操作后刷新的一份小摘要，不扫项目目录。
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.guards || 'auto';
      if (m === 'off') return off('关');
      const s = guardsSummary(root);
      if (!s.ok) return { error: s.error };
      return on(`${s.doc?.active ?? 0} 条`);
    },
  },
  {
    id: 'mistakes', title: '错题本', group: '记忆', view: 'mistakes', entry: '/app?view=mistakes',
    doc: 'tool/PRD-mistakes.md', module: 'tool/src/mistakes.mjs',
    state: ({ root }) => {
      const { prefs, corrupt } = prefsState(root);
      if (corrupt) return { error: PREFS_ERROR };
      const m = prefs?.guards || 'auto';
      if (m === 'off') return off('关');
      const s = readSummaryResult(root);
      if (!s.ok) return { error: s.error };
      return on(s.summary.totals.pending ? `${s.summary.totals.pending} 待补修法` : '无待补');
    },
  },

  // ── 接入 ──
  { id: 'hosts', title: '本机 Agent', group: '接入', view: 'board', entry: '/app?view=board', doc: 'tool/HOSTS.md', state: () => on('六家') },
  {
    id: 'hooks', title: '钩子', group: '接入', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-hook.md',
    state: ({ root, home, env }) => {
      const rows = Object.values(integrationEvidence({ root, home, env }));
      const installed = rows.filter((r) => r.hooks.installed).length;
      const errors = rows.filter((r) => r.hooks.error).length;
      return errors ? { error: `${errors} 家 Hook 配置读不到` } : installed ? on(`${installed}/6 家`) : off('未注册');
    },
  },
  {
    id: 'skill', title: 'Skill', group: '接入', view: 'board', entry: '/app?view=board', doc: 'tool/skill/convledger/SKILL.md',
    state: ({ root, home, env }) => {
      const rows = Object.values(integrationEvidence({ root, home, env }));
      const installed = rows.filter((r) => r.skill.installed).length;
      return installed ? on(`${installed}/6 家`) : off('未安装');
    },
  },
  { id: 'discovery', title: '发现', group: '接入', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-agent-discovery-v2.md', state: () => on('登记表') },
  { id: 'llm', title: '模型后端', group: '接入', view: 'settings', entry: '/app?view=settings', doc: 'tool/PRD-llm-backend.md', state: ({ root }) => llmState(root) },
  {
    id: 'mcp', title: 'MCP', group: '接入', view: 'board', entry: '/app?view=board',
    doc: 'tool/PRD-interface.md',
    state: ({ home = os.homedir(), env = process.env }) => {
      // 全部宿主的真实注册位都要查：不能只看 settings.json，也不能把 qoder-cn / trae-cn /
      // codebuddy 错回落到 Qoder 的路径（2026-11-27 实测误报）。路径与 hooks/install.mjs 同源。
      const hasJson = (f) => { try { return !!JSON.parse(fs.readFileSync(f, 'utf8'))?.mcpServers?.convledger; } catch { return false; } };
      const hasText = (f, re) => { try { return re.test(fs.readFileSync(f, 'utf8')); } catch { return false; } };
      const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
      const checks = [
        ['Qoder', hasJson(path.join(env.QODER_CONFIG_DIR || path.join(home, '.qoder'), 'settings.json'))],
        ['Qoder CN', hasJson(path.join(env.QODER_CN_CONFIG_DIR || path.join(home, '.qoder-cn'), 'settings.json'))],
        ['Claude', hasJson(path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json'))],
        ['WorkBuddy', hasJson(path.join(env.WORKBUDDY_CONFIG_DIR || path.join(home, '.workbuddy'), 'mcp.json'))],
        ['OpenCode', hasText(path.join(env.OPENCODE_CONFIG_DIR || path.join(home, '.config', 'opencode'), 'opencode.jsonc'), /"convledger"\s*:/)],
        ['Codex', hasText(path.join(env.CODEX_HOME || path.join(home, '.codex'), 'config.toml'), /\[mcp_servers\.convledger\]/)],
        ['Trae CN', hasJson(path.join(appData, 'Trae CN', 'User', 'mcp.json'))],
        ['CodeBuddy', hasJson(path.join(env.CODEBUDDY_HOME || home, '.codebuddy.json'))],
      ];
      const hits = checks.filter(([, ok]) => ok).map(([n]) => n);
      return hits.length ? on(hits.join(' / ')) : off('未注册');
    },
  },
  { id: 'worker', title: '后台收尾', group: '接入', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-closeout-bg.md', module: 'tool/src/closeout-auto.mjs', state: () => on('复用单会话') },

  // ── 界面 ──
  { id: 'board', title: '看板', group: '界面', view: 'board', entry: '/app', doc: 'tool/PRD-maphub.md', state: () => on() },
  { id: 'sessions', title: '会话库', group: '界面', view: 'sessions', entry: '/app?view=sessions', doc: 'tool/PRD-library.md', state: () => on() },
  { id: 'canvas', title: '会话地图', group: '界面', view: 'canvas', entry: '/app?view=canvas', doc: 'tool/PRD-canvas.md', state: () => on() },
  { id: 'work', title: '项目工作台', group: '界面', view: 'work', entry: '/app?view=work', doc: 'tool/PRD-project-context.md', state: () => on() },
  { id: 'usage', title: '用量', group: '界面', view: 'usage', entry: '/app?view=usage', doc: 'tool/PRD-usage.md', state: () => on() },
  { id: 'settings', title: '模型配置', group: '界面', view: 'settings', entry: '/app?view=settings', doc: 'tool/PRD-llm-backend.md', state: () => on() },
  { id: 'guide', title: '使用说明', group: '界面', view: 'guide', entry: '/app?view=guide', doc: 'README.md', state: () => on() },
  { id: 'reward', title: '赞赏', group: '界面', view: 'board', entry: '/app?view=board', doc: 'README.md', state: () => on('微信 · 支付宝') },

  // ── 运维 ──
  {
    id: 'upgrade', title: '升级', group: '运维', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-setup.md',
    state: ({ root, home, env }) => {
      const v = toolVersionState({ tool: path.resolve(root, '..', '..'), home, env });
      const labels = { off: '未部署', partial: '部署不完整', installed: '已是最新', outdated: '版本过期', 'running-old': 'Hub 运行旧版', failed: '升级失败' };
      return { on: v.state === 'installed', detail: labels[v.state] || v.detail };
    },
  },
  { id: 'pause', title: '全局暂停', group: '运维', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-maphub.md', state: () => on() },
  { id: 'tray', title: '托盘与应用窗', group: '运维', view: 'board', entry: '/app?view=board', doc: 'tool/PRD-maphub.md', state: () => on() },
];

/** 请求时计算：不读快照缓存；每项独立 try/catch，单项失败不连坐。 */
export function buildFeatures({ root, home = os.homedir(), env = process.env, features = FEATURES, now = () => new Date().toISOString() } = {}) {
  const t0 = Date.now();
  const items = features.map((f) => {
    const started = Date.now();
    let st;
    if (f.module && !hasFile(f.module)) {
      st = { unavailable: true, detail: '模块缺失' };
    } else {
      try { st = f.state ? f.state({ root, home, env }) : { on: true }; }
      catch (e) { st = { error: String(e?.message ?? e).split('\n')[0] }; }
    }
    const status = st?.unavailable ? 'unavailable' : st?.error ? 'error' : st?.on === false ? 'off' : 'on';
    return {
      id: f.id,
      title: f.title,
      group: f.group,
      view: f.view ?? null,
      entry: f.entry ?? null,
      doc: f.doc ?? null,
      status: STATUSES.has(status) ? status : 'error',
      detail: String(st?.detail || (st?.error ?? '') || ''),
      ms: Date.now() - started,
    };
  });
  return { schemaVersion: 1, generatedAt: now(), tookMs: Date.now() - t0, features: items };
}
