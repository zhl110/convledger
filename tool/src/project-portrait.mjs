// 工作台「内容与架构」的确定性项目画像生成器（跨项目适配版）。
// 只从仓库文档、源码结构、项目任务/git 派生；不调模型、不读会话正文、不在主线程扫全库（由 worker 调用）。
// 产物是 blocks 化的 12 章画像；章节内容走 project-profile 的角色发现，按项目类型判适用性。
// 本项目专属文档（MECHANISM/PRD/PLAN/RULES）仍是高优先级候选，探测到就优先用，不退化。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { sha } from './lib.mjs';
import { document, proseLines, sectionOf, repositoryRoot } from './project-context.mjs';
import { buildProjectProfile, chapterApplicable } from './project-profile.mjs';

export const PORTRAIT_SCHEMA = 'convledger-project-portrait/2';

/** 12 章固定大纲：即使不适用也不静默缺章，标 not-applicable 留在页面上。 */
export const PORTRAIT_CHAPTERS = [
  { id: 'identity', order: 1, title: '身份与目的', question: '这是什么、为谁解决什么' },
  { id: 'boundary', order: 2, title: '范围与边界', question: '做什么、不做什么' },
  { id: 'status', order: 3, title: '当前状态', question: '进行到哪里、还差什么' },
  { id: 'overview', order: 4, title: '系统总览', question: '从输入到产出怎么走' },
  { id: 'modules', order: 5, title: '模块与依赖', question: '代码分几块、谁依赖谁' },
  { id: 'data', order: 6, title: '领域与数据', question: '核心实体与账本层级' },
  { id: 'interfaces', order: 7, title: '接口与契约', question: '有哪些命令与入口' },
  { id: 'lifecycle', order: 8, title: '数据流与生命周期', question: '采集到收尾怎么流转' },
  { id: 'capabilities', order: 9, title: '能力与宿主', question: '谁接入、怎么接入' },
  { id: 'engineering', order: 10, title: '工程与运行', question: '怎么起、怎么测、怎么升级' },
  { id: 'rules', order: 11, title: '规则、经验与错误', question: '要守什么、踩过什么坑' },
  { id: 'gaps', order: 12, title: '缺口与来源', question: '哪里未知、内容从哪来' },
];

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const clip = (v, n = 96) => clean(v).length <= n ? clean(v) : `${clean(v).slice(0, n - 1)}…`;
const facts = (items, source = null) => ({ type: 'facts', items: items.filter((x) => x && x.text).map((x) => typeof x === 'string' ? { text: x, source } : x) });
const table = (head, rows, source = null) => ({ type: 'table', head, rows: rows.filter((r) => Array.isArray(r) && r.length).map((r) => r.map((c) => clean(c))), source });
const flow = (nodes, edges, source = null) => ({ type: 'flow', nodes: nodes.filter(Boolean).map((n) => (typeof n === 'string' ? { label: n } : n)), edges: edges || [], source });
const stats = (items) => ({ type: 'stats', items: items.filter((x) => x && x.label) });
const refs = (items) => ({ type: 'refs', items: items.filter((x) => x && x.label) });

/** 从 Markdown 表格行解析为二维数组；只取管道表，不猜其它文本。 */
function parseTable(section, maxRows = 12) {
  if (!section) return [];
  const rows = [];
  let fenced = false;
  let sawSeparator = false;
  for (const line of section.lines) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const t = line.trim();
    if (!t.startsWith('|')) continue;
    const cells = t.split('|').slice(1, -1).map((c) => clean(c));
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) { sawSeparator = true; continue; }
    if (!cells.some(Boolean)) continue;
    if (!sawSeparator && rows.length) rows.shift();
    rows.push(cells);
    if (rows.length >= maxRows) break;
  }
  return rows;
}

/** 从 code fence 提取无符号节点：去掉 ASCII 框线字符与纯箭头行。 */
function flowFromFence(section, limit = 12) {
  if (!section) return [];
  const nodes = [];
  let fenced = false;
  for (const line of section.lines) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (!fenced) continue;
    let t = clean(line.replace(/[│├└┬─▼►>]/g, ' '));
    t = clean(t.replace(/^[├└│\s]+/, ''));
    if (!t || /^[▼►>]+$/.test(t)) continue;
    if (t.length < 4 || t.length > 80) continue;
    nodes.push(t);
    if (nodes.length >= limit) break;
  }
  return nodes;
}

function gitCommits(ctx, n = 2) {
  try {
    const out = execFileSync('git', ['-C', ctx.repo, 'log', '-n', String(n), '--pretty=format:%h %ad %s', '--date=short'], { encoding: 'utf8', timeout: 5000 });
    return out.split('\n').filter(Boolean).map((s) => clean(s));
  } catch { return []; }
}

/**
 * 生成确定性项目画像。
 * @param {{root:string, project:object, context:object|null}} args
 */
export function buildProjectPortrait({ root, project, context = null }) {
  const repo = repositoryRoot(project?.root || root);
  const profile = buildProjectProfile(repo);
  const kind = profile.kind;
  const sources = [];
  const addSource = (s) => { if (s && !sources.some((x) => x.id === s.id)) sources.push(s); return s?.id ?? null; };
  const sections = [];
  const failures = {};

  // 角色发现结果 → 原始 section（含 code fence / 表格行）与来源
  const roleSection = (role) => {
    const r = profile.roleDocs[role];
    if (!r?.doc) return null;
    return r.doc.sections.find((s) => s.heading === r.heading) ?? null;
  };
  const roleSource = (role) => {
    const r = profile.roleDocs[role];
    return r ? addSource({ ...r.source, id: r.source.id ?? `R-${role}` }) : null;
  };

  const add = (id, { blocks = [], gaps = [], status = 'ready', sourceIds = [], applicable = true } = {}) => {
    const chapter = PORTRAIT_CHAPTERS.find((c) => c.id === id);
    const canUse = applicable && chapterApplicable(id, kind, profile);
    const finalStatus = canUse ? (blocks.length ? status : 'missing') : 'not-applicable';
    const finalBlocks = canUse ? blocks.filter(Boolean) : [facts([{ text: `本项目类型（${profile.kindLabel}）通常无需「${chapter.title}」章节，已跳过。` }])];
    // 来源可能挂在 block.source 或 block.items[].source，两处都收，保证回源按钮可用
    const blockSources = finalBlocks.flatMap((b) => [b.source, ...(b.items ?? []).map((it) => it?.source)].filter(Boolean));
    sections.push({
      id, order: chapter.order, title: chapter.title, question: chapter.question,
      status: finalStatus, applicable: canUse,
      blocks: finalBlocks,
      gaps: canUse ? gaps.map((g) => clean(g)).filter(Boolean) : [],
      sources: canUse ? [...new Set([...sourceIds, ...blockSources])] : [],
    });
  };

  // 1 身份与目的
  try {
    const sec = roleSection('identity');
    const lines = proseLines(sec).filter((l) => l.length > 6);
    const src = roleSource('identity');
    add('identity', {
      blocks: [facts(lines.slice(0, 4).map((t) => ({ text: clip(t, 110), source: src })))],
      status: lines.length ? 'ready' : 'partial',
      gaps: lines.length ? [] : [`未在 ${profile.roles.identity?.file ?? '候选文档'} 找到身份描述`],
    });
  } catch (e) { failures.identity = String(e?.message ?? e); add('identity', { status: 'missing', gaps: ['身份来源读取失败'] }); }

  // 2 范围与边界
  try {
    const sec = roleSection('boundary');
    const boundary = proseLines(sec).filter((l) => /不是|不做|只负责|不把|not|only|exclude/i.test(l));
    const generic = proseLines(sec).filter((l) => l.length > 5).slice(0, 3);
    const src = roleSource('boundary');
    const picked = boundary.length ? boundary : generic;
    add('boundary', {
      blocks: [facts(picked.slice(0, 4).map((t) => ({ text: clip(t, 110), source: src })))],
      status: picked.length ? 'ready' : 'partial',
      gaps: picked.length ? [] : ['未找到明确边界描述'],
    });
  } catch (e) { failures.boundary = String(e?.message ?? e); add('boundary', { status: 'missing', gaps: ['边界来源读取失败'] }); }

  // 3 当前状态（stats + 计划事实）—— 任务模型是所有项目通用来源
  try {
    const counts = context?.counts ?? {};
    const plan = context?.plan ?? {};
    const statItems = [
      { label: '完成', value: `${counts.done ?? '—'} / ${counts.inScope ?? '—'}`, state: 'ready' },
      { label: '进行', value: counts.active ?? '—', state: 'active' },
      { label: '待验证', value: counts.awaiting ?? '—', state: 'stale' },
      { label: '受阻', value: counts.blocked ?? '—', state: counts.blocked ? 'conflicting' : 'ready' },
      { label: '已取消', value: counts.cancelled ?? '—', state: 'missing' },
    ];
    const src = roleSource('status');
    add('status', {
      blocks: [
        stats(statItems),
        facts([
          { text: `当前阶段 · ${clip(plan.current?.text || '未写明', 90)}`, source: src },
          { text: `下一步 · ${clip(plan.next?.text || plan.plannedNext?.text || '未写明', 90)}`, source: src },
          { text: `任务模型 r${context?.revision ?? '?'}`, source: null },
          ...(plan.outOfScope || []).slice(0, 2).map((t) => ({ text: `范围外 ${t.id} ${t.short}`, source: null })),
        ]),
      ],
      status: counts.done != null ? 'ready' : 'partial',
      gaps: plan.next?.status === 'missing' ? ['未写明唯一下一步'] : [],
    });
  } catch (e) { failures.status = String(e?.message ?? e); add('status', { status: 'missing', gaps: ['状态来源读取失败'] }); }

  // 4 系统总览（主干链路 flow）
  try {
    const sec = roleSection('architecture');
    const names = flowFromFence(sec, 10);
    const prose = proseLines(sec).filter((l) => l.length > 8).slice(0, 4);
    const nodes = names.length >= 3 ? names : prose;
    const src = roleSource('architecture');
    add('overview', {
      blocks: [flow(nodes.map((n) => ({ label: clip(n, 46) })), nodes.slice(1).map((_, i) => [i, i + 1]), src)],
      status: nodes.length >= 3 ? 'ready' : 'partial',
      gaps: nodes.length < 3 ? ['未找到主干链路图或架构描述'] : [],
    });
  } catch (e) { failures.overview = String(e?.message ?? e); add('overview', { status: 'missing', gaps: ['系统总览读取失败'] }); }

  // 5 模块与依赖（按项目类型发现的源码 import 事实）
  try {
    const rows = profile.modules.rows;
    const dir = profile.modules.dir;
    const src = dir ? addSource({ id: 'S1', kind: 'code', file: dir, dir: true, hash: sha(rows.map((r) => r.join('|')).join('\n')), anchor: `code:${dir}` }) : null;
    add('modules', {
      blocks: [table(['模块文件', '直接依赖', '行数'], rows, src || null)],
      status: rows.length ? 'ready' : 'missing',
      gaps: rows.length ? [] : [`未在 ${profile.kindLabel} 常见目录找到源码`],
    });
  } catch (e) { failures.modules = String(e?.message ?? e); add('modules', { status: 'missing', gaps: ['模块扫描失败'] }); }

  // 6 领域与数据（账本层级 / 实体表）
  try {
    const sec = roleSection('data');
    const rows = parseTable(sec, 8);
    const prose = proseLines(sec).filter((l) => l.length > 6).slice(0, 3);
    const src = roleSource('data');
    add('data', {
      blocks: [
        ...(rows.length ? [table(['层级 / 实体', '由什么决定', '用途'], rows, src || null)] : []),
        facts(prose.map((t) => ({ text: clip(t, 110), source: src }))),
      ],
      status: rows.length || prose.length ? 'ready' : 'partial',
      gaps: rows.length || prose.length ? [] : ['未找到数据模型或实体描述'],
    });
  } catch (e) { failures.data = String(e?.message ?? e); add('data', { status: 'missing', gaps: ['数据模型读取失败'] }); }

  // 7 接口与契约（命令发现：package scripts / Makefile / 文档命令）
  try {
    const rows = profile.commands.map((c) => [c.label, c.cmd]);
    const src = roleSource('interfaces');
    add('interfaces', {
      blocks: [table(['入口', '命令'], rows, src || null)],
      status: rows.length ? 'ready' : 'missing',
      gaps: rows.length ? [] : ['未找到命令或入口'],
    });
  } catch (e) { failures.interfaces = String(e?.message ?? e); add('interfaces', { status: 'missing', gaps: ['命令表读取失败'] }); }

  // 8 数据流与生命周期
  try {
    const sec = roleSection('lifecycle');
    const heads = (sec?.lines ?? []).filter((l) => /^###\s/.test(l)).map((l) => clean(l.replace(/^###\s*\d+(\.\d+)?\s*/, ''))).filter(Boolean);
    const rows = parseTable(sec, 6);
    const prose = proseLines(sec).filter((l) => l.length > 8).slice(0, 3);
    const src = roleSource('lifecycle');
    const nodes = heads.length >= 2 ? heads : prose.slice(0, 4);
    add('lifecycle', {
      blocks: [
        ...(nodes.length ? [flow(nodes.map((w) => ({ label: clip(w, 44) })), nodes.slice(1).map((_, i) => [i, i + 1]), src || null)] : []),
        ...(rows.length ? [table(['阶段', '做什么', '产出'], rows, src || null)] : []),
      ],
      status: nodes.length || rows.length ? 'ready' : 'partial',
      gaps: nodes.length || rows.length ? [] : ['未找到数据流或生命周期描述'],
    });
  } catch (e) { failures.lifecycle = String(e?.message ?? e); add('lifecycle', { status: 'missing', gaps: ['生命周期读取失败'] }); }

  // 9 能力与宿主
  try {
    const sec = roleSection('capabilities');
    const rows = parseTable(sec, 10);
    const prose = proseLines(sec).filter((l) => /Hook|MCP|Skill|CLI|宿主|接入|能力|integration/i.test(l)).slice(0, 3);
    const src = roleSource('capabilities');
    add('capabilities', {
      blocks: [
        ...(rows.length ? [table(['宿主 / 能力', '接入方式', '状态'], rows, src || null)] : []),
        facts(prose.map((t) => ({ text: clip(t, 120), source: src }))),
      ],
      status: rows.length || prose.length ? 'ready' : 'partial',
      gaps: rows.length || prose.length ? [] : ['未找到宿主或能力描述'],
    });
  } catch (e) { failures.capabilities = String(e?.message ?? e); add('capabilities', { status: 'missing', gaps: ['宿主表读取失败'] }); }

  // 10 工程与运行（按项目类型的命令发现，不再写死 convledger 命令）
  try {
    const rows = profile.commands.slice(0, 8).map((c) => [c.label, c.cmd]);
    const sec = roleSection('engineering');
    const prose = proseLines(sec).filter((l) => /运行|启动|测试|构建|build|run|test|install/i.test(l)).slice(0, 4);
    const src = roleSource('engineering');
    add('engineering', {
      blocks: [
        ...(rows.length ? [table(['目的', '命令'], rows, null)] : []),
        facts(prose.map((t) => ({ text: clip(t, 120), source: src }))),
      ],
      status: rows.length || prose.length ? 'ready' : 'partial',
      gaps: rows.length || prose.length ? [] : ['未找到构建或运行方式'],
    });
  } catch (e) { failures.engineering = String(e?.message ?? e); add('engineering', { status: 'missing', gaps: ['工程信息读取失败'] }); }

  // 11 规则、经验与错误
  try {
    const coverage = context?.coverage ?? [];
    const memory = context?.memory ?? {};
    const statItems = [
      { label: '有效规则', value: (memory.rules || []).length, state: 'ready' },
      { label: '有效经验', value: (memory.experiences || []).length, state: 'ready' },
      { label: '失效记忆', value: memory.staleCount ?? 0, state: 'missing' },
      { label: '可复用错题', value: (context?.mistakes || []).length, state: 'stale' },
      { label: '活跃守卫', value: (context?.guards || []).length, state: 'ready' },
    ];
    const rows = coverage.map((c) => [c.question, c.status, (c.sources || []).join(' ')]);
    const src = roleSource('rules');
    const ruleSec = roleSection('rules');
    const ruleLines = proseLines(ruleSec).filter((l) => l.length > 5).slice(0, 4);
    // 无账本数据时，从项目文档的规则章节兜底（纯数据/文档/APP 项目都可能没有账本）
    const blocks = [
      stats(statItems),
      ...(rows.length ? [table(['覆盖项', '状态', '来源'], rows, src || null)] : []),
      ...(!rows.length && ruleLines.length ? [facts(ruleLines.map((t) => ({ text: clip(t, 120), source: src })))] : []),
    ];
    add('rules', {
      blocks,
      status: coverage.length || ruleLines.length ? 'ready' : 'partial',
      gaps: coverage.length ? coverage.filter((c) => c.status !== 'ready').map((c) => `${c.question}：${c.status}`)
        : ruleLines.length ? [] : ['账本与文档都未找到规则'],
    });
  } catch (e) { failures.rules = String(e?.message ?? e); add('rules', { status: 'missing', gaps: ['规则覆盖读取失败'] }); }

  // 12 缺口与来源
  try {
    const gaps = context?.gaps ?? {};
    const gapLines = [
      ...(gaps.recentSummaryCount != null ? [`成果标题 ${gaps.recentSummaryCount}/${gaps.sessions} 段`] : []),
      ...(gaps.agentAttribution === false ? ['git 提交不归因到某个 Agent'] : []),
      ...(gaps.humanPriority === false ? ['任务未记录人工优先级'] : []),
      ...sections.filter((s) => s.status === 'missing').map((s) => `${s.title}：缺来源`),
    ];
    const gapFacts = facts(gapLines.map((t) => ({ text: t, source: null })));
    const sourceRows = sources.map((s) => [s.id, s.kind, s.heading || s.file || s.anchor]);
    add('gaps', {
      blocks: [gapFacts, table(['来源', '类型', '锚点 / 文件'], sourceRows, null)],
      status: gapLines.length ? 'partial' : 'ready',
      gaps: gapLines,
    });
  } catch (e) { failures.gaps = String(e?.message ?? e); add('gaps', { status: 'missing', gaps: ['缺口汇总失败'] }); }

  const counts = { ready: 0, partial: 0, missing: 0, conflicting: 0, stale: 0, 'not-applicable': 0 };
  for (const s of sections) counts[s.status] = (counts[s.status] ?? 0) + 1;
  return {
    schema: PORTRAIT_SCHEMA,
    generatedAt: context?.generatedAt ?? new Date().toISOString(),
    revision: context?.revision ?? null,
    project: { key: project?.key, name: project?.name, root: project?.root, repo },
    profile: { kind: profile.kind, kindLabel: profile.kindLabel, signals: profile.signals },
    coverage: { total: sections.length, ...counts },
    sections, sources, failures,
  };
}
