import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { normCwd, projectKey } from './current.mjs';
import { projectName, projectsOf } from './projects.mjs';
import { projectView, inScope } from './progress.mjs';
import { readState, stateDir, stateFile } from './state-io.mjs';
import { projectMemoryDir, userMemoryDir, readProjectMemories, memoryContext, applyFreshness, memoryEnvelope } from './memories.mjs';
import { readMistakes, readSummary, mistakesFile, summaryFile } from './mistakes.mjs';
import { readAllGuards, guardsFile, userGuardsFile } from './guards.mjs';
import { readView } from './view.mjs';
import { sha } from './lib.mjs';
import { cacheIdentity, contentSignature } from './freshness.mjs';

export const POINTER_TOKEN_BUDGET = 120;
export const FULL_TOKEN_BUDGET = 800;
const HAN = /[\u3400-\u9fff]/g;
export const COVERAGE_STATES = ['ready', 'partial', 'missing', 'conflicting', 'stale', 'unknown'];
const OPEN_STATUSES = ['blocked', 'active', 'awaiting-verification', 'planned'];
const CURRENT_HEADING = /^当前(?:阶段)?(?:\s*[:：]\s*|\s+|$)(.*)$/;

export const estimateContextTokens = (text) => {
  const s = String(text ?? '');
  const cjk = (s.match(HAN) || []).length;
  const other = s.replace(HAN, '').replace(/\s/g, '').length;
  return Math.ceil(cjk + other * 0.25);
};

export const estimateConservativeContextTokens = (text) => {
  const s = String(text ?? '');
  const cjk = (s.match(HAN) || '').length;
  const other = s.replace(HAN, '').replace(/\s/g, '').length;
  return Math.ceil(cjk * 1.5 + other * 0.3);
};

const clean = (value) => String(value ?? '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\*\*/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const firstSentence = (value, max = 90, { allowLong = false } = {}) => {
  const text = clean(value);
  if (!text) return '';
  const parts = text.split(/(?<=[。！？!?；;])\s*/).filter(Boolean);
  const sentence = parts.find((x) => x.length <= max) ?? '';
  return sentence || (allowLong || text.length <= max ? text : '');
};

const firstClause = (value, max = 45) => {
  const clause = clean(value).split(/[，,；;]/)[0] ?? '';
  return clause.length <= max ? clause : firstSentence(clause, max, { allowLong: true });
};

const detailClause = (value, max = 60) => {
  const clause = firstClause(value, max);
  const colon = clause.indexOf('：');
  return colon >= 0 && clause.slice(colon + 1).trim() ? clause.slice(colon + 1).trim() : clause;
};

const readJson = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
};

const identityOf = (root, key, cwd = '') => {
  const stored = readJson(path.join(projectMemoryDir(root, key), 'project.json'));
  const base = cwd ? normCwd(cwd) : String(stored?.root ?? '');
  return {
    key,
    name: stored?.name || projectName(base),
    root: stored?.root || base,
    counts: { sessions: 0 },
    members: [],
  };
};

export function resolveProject(root, spec = '', { cwd = '' } = {}) {
  const all = projectsOf(root, { withSteps: false }).projects;
  const value = String(spec ?? '').trim();
  if (value) {
    const byKey = all.find((p) => p.key === value);
    if (byKey) return byKey;
    const exact = all.filter((p) => p.name.toLowerCase() === value.toLowerCase());
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) {
      const error = new Error(`项目名「${value}」不唯一：${exact.map((p) => `${p.name}（${p.key}）`).join(' / ')}——用键指`);
      error.code = 'ambiguous-project';
      error.candidates = exact.map((p) => ({ key: p.key, name: p.name, root: p.root }));
      throw error;
    }
    throw new Error(`没有项目「${value}」：用 convledger projects 看（共 ${all.length} 个）`);
  }
  const normed = cwd ? normCwd(cwd) : '';
  if (normed) {
    const hit = all.find((p) => projectKey(normed) === p.key);
    if (hit) return hit;
  }
  throw new Error(`当前 cwd 没有对应项目：用 --project <键|名字> 指一个（convledger projects 看清单）`);
}

export function repositoryRoot(cwd) {
  let dir = path.resolve(String(cwd || '.'));
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return path.resolve(String(cwd || '.'));
    dir = parent;
  }
}

const documentCache = new Map();
/** 供画像生成器复用：解析仓库 Markdown 为带 hash 的章节（RULES §1）。 */
export function document(root, file) {
  const full = path.join(root, file);
  const cacheKey = `${full}\0${fs.existsSync(full) ? fs.statSync(full).mtimeMs : 0}`;
  if (documentCache.has(cacheKey)) return documentCache.get(cacheKey);
  if (!fs.existsSync(full)) return null;
  const raw = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const sections = [];
  let fenced = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { fenced = !fenced; continue; }
    if (fenced) continue;
    const match = lines[i].match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    let end = lines.length;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].match(/^(#{1,4})\s+/);
      if (next && next[1].length <= match[1].length) { end = j; break; }
    }
    sections.push({ heading: clean(match[2]), level: match[1].length, lines: lines.slice(i + 1, end) });
  }
  const doc = { file, raw, hash: sha(raw), sections };
  documentCache.set(cacheKey, doc);
  return doc;
}

export const proseLines = (section) => {
  const out = [];
  let fenced = false;
  for (const raw of section?.lines ?? []) {
    const line = raw.trim();
    if (/^```|^~~~/.test(line)) { fenced = !fenced; continue; }
    if (fenced || !line || line === '---' || line.startsWith('|') || line.startsWith('>')) continue;
    out.push(clean(line.replace(/^[-*]\s+/, '')));
  }
  return out.filter(Boolean);
};

export const sectionOf = (doc, pattern) => doc?.sections.find((s) => pattern.test(s.heading)) ?? null;

const item = (id, text, kind, extra = {}) => ({ id, text: clean(text), kind, ...extra });
const renderItems = (items) => items.filter((x) => x.text).map((x) => `- ${x.text} [${x.id}]`);

const scanSource = (project, at) => ({
  id: 'C1', kind: 'scan', anchor: `scan:project:${project.key}:members@${String(at).slice(0, 10)}`,
  scope: `${project.counts.sessions} 个成员会话`, at,
});

const memoryAnchor = (project, entry) => {
  const evidence = entry.evidence?.[0];
  if (evidence?.sid && (evidence.seg || evidence.rid)) {
    return `project:${project.key}:${evidence.sid}:${evidence.rid ?? evidence.seg}${evidence.hash ? `@${evidence.hash}` : ''}`;
  }
  return `project:${project.key}:memory:${entry.id}@r${entry.revision ?? 0}`;
};

const mistakeAnchor = (project, row) => {
  const evidence = row.evidence?.[0];
  const at = row.at ?? row.lastAt ?? 'unknown';
  return `project:${project.key}:mistake:${row.id}@${at}${evidence?.session ? `:${evidence.session}${evidence.seg ? `:${evidence.seg}` : ''}` : ''}`;
};

const mistakeText = (row) => {
  const symptom = /found 0 matches for old_string/i.test(row.errorNorm ?? '')
    ? `${row.tool || '工具'} old_string 0 匹配`
    : /执行未返回结果/.test(row.headline ?? '')
      ? `${row.tool || '工具'} 无返回（疑似中断）`
      : firstSentence(row.headline || row.excerpt, 60, { allowLong: true });
  const fix = row.fix?.command || row.fix?.note || row.hint;
  const action = firstSentence(fix, 60);
  if (['resolved', 'guarded'].includes(row.status)) return `${symptom || row.id}；改用 ${action || '修法未记录'}`;
  return `${symptom || row.id}；${action ? `可用 ${action}` : '修法未记录'}`;
};

const gitCommits = (repo) => {
  try {
    return execFileSync('git', ['-C', repo.replace(/\\/g, '/'), 'log', '-5', '--date=short', '--format=%h%x09%ad%x09%s'], {
      encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split(/\r?\n/).filter(Boolean).slice(0, 2).map((line) => {
      const [hash, date, subject] = line.split('\t');
      return { hash, date, subject: clean(subject) };
    });
  } catch { return []; }
};

const gitHead = (repo) => {
  try {
    return execFileSync('git', ['-C', repo.replace(/\\/g, '/'), 'rev-parse', 'HEAD'], {
      encoding: 'utf8', timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch { return null; }
};

const contextDependencies = ({ root, key, project, repo }) => {
  const memberIds = (project.members ?? []).map((member) => member.id).sort();
  // 候选文档覆盖本项目专属与通用项目；只把实际存在的纳入签名，换项目也能正确感知变化。
  const candidates = [
    'tool/MECHANISM.md', 'README.md', 'README.MD', 'readme.md', '.plan/PRD.md', 'PRD.md', 'docs/PRD.md',
    '.plan/PLAN.md', 'PLAN.md', 'docs/PLAN.md', 'ROADMAP.md', '.plan/progress.md', 'CHANGELOG.md',
    'RULES.md', 'AGENTS.md', 'CLAUDE.md', 'SKILL.md', 'CONTRIBUTING.md', 'ARCHITECTURE.md',
    'docs/ARCHITECTURE.md', 'docs/USAGE.md', 'USAGE.md', 'DATA.md', 'docs/DATA.md', 'SCHEMA.md',
    'schema.sql', 'FLOW.md', 'docs/FLOW.md', 'CAPABILITIES.md', 'docs/CAPABILITIES.md',
    'package.json', 'Makefile', 'pyproject.toml', 'Cargo.toml', 'go.mod',
  ];
  const files = [
    ...candidates.filter((file) => fs.existsSync(path.join(repo, file))).map((file) => path.join(repo, file)),
    stateFile(root, key),
    path.join(projectMemoryDir(root, key), 'project.json'),
    path.join(projectMemoryDir(root, key), 'memories.json'),
    path.join(userMemoryDir(root), 'memories.json'),
    guardsFile(root, key), userGuardsFile(root),
    mistakesFile(root, key), summaryFile(root),
  ];
  for (const id of memberIds) {
    const dir = path.join(root, id);
    for (const file of ['ledger.json', 'claims.json', 'facts.json', 'index.md', 'summaries.json', 'phases.json', 'chapters.json', 'topics.json', 'requests.jsonl']) {
      files.push(path.join(dir, file));
    }
  }
  const head = gitHead(repo);
  const signature = sha(JSON.stringify({ files: contentSignature(files), head, memberIds }));
  return { signature, head, memberIds };
};

export function projectContextSignature({ root, project }) {
  return contextDependencies({ root, key: project.key, project, repo: repositoryRoot(project.repo || project.root) }).signature;
}

const recentSummaryCount = (project) => project.members.reduce((count, member) => {
  try {
    const view = readView(member.dir);
    const latest = [...view.steps].reverse().find((s) => s.step === view.mainSteps) ?? view.steps.at(-1);
    return count + (latest?.sum?.title ? 1 : 0);
  } catch { return count; }
}, 0);

const completedPlanLines = (doc) => {
  const section = sectionOf(doc, /已完成|里程碑/);
  if (!section) return [];
  const rows = [];
  for (const line of section.lines) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(clean);
    if (cells.length < 2 || !cells[0] || cells[0] === '里程碑' || /^[-:\s]+$/.test(cells[0])) continue;
    const text = `${cells[0]}：${firstClause(cells[1], 60)}`;
    if (text) rows.push(text);
  }
  return rows.slice(0, 1);
};

const currentPlanText = (section) => clean(section?.heading.match(CURRENT_HEADING)?.[1] ?? '')
  || firstClause(proseLines(section)[0], 75);

const stageRefs = (text) => new Set((String(text ?? '').toUpperCase().match(/\b[DML]\d+(?:\.\d+)?\b/g) ?? [])
  .map((x) => x.trim()).filter(Boolean));

function selectNextTask(view, revision) {
  const byId = new Map(view.tasks.map((task) => [task.id, task]));
  const candidates = view.tasks.filter((task) => inScope(task) && OPEN_STATUSES.includes(task.status)
    && (task.status !== 'planned' || (task.dependsOn ?? []).filter((id) => byId.get(id)?.scope === 'in-scope').every((id) => byId.get(id)?.status === 'done')))
    .sort((a, b) => OPEN_STATUSES.indexOf(a.status) - OPEN_STATUSES.indexOf(b.status)
      || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const task = candidates[0];
  if (!task) return {
    status: 'missing', text: '没有满足范围与依赖条件的待办任务', taskId: null, ref: null,
    field: null, label: '下一步', valueState: 'missing', selectedCount: 0,
    reason: '没有纳入范围的受阻、进行中、待验或可执行未开始任务',
  };
  const { field, label } = task.focus;
  const valueState = task.fieldStates?.[field] ?? 'unknown';
  const value = task[field];
  const status = valueState === 'missing' || value === '' ? 'missing' : valueState === 'unknown' || value == null ? 'unknown' : 'ready';
  const text = status === 'missing' ? `${label}缺失` : status === 'unknown' ? `${label}未知` : `${label}：${firstClause(value, 55)}`;
  return {
    status, text, taskId: task.id, ref: `P:${task.id}@r${revision}`, field, label, valueState, selectedCount: 1,
    reason: status === 'ready' ? '' : `任务未记录${label}`,
  };
}

function sourceTable(sources, project, state) {
  const rows = [];
  const docs = sources.filter((s) => s.kind === 'doc');
  for (const group of Object.values(Object.groupBy(docs, (s) => `${s.file}@${s.hash}`))) {
    const first = group[0];
    const file = { 'tool/MECHANISM.md': 'MECH', '.plan/PRD.md': 'PRD', '.plan/PLAN.md': 'PLAN', '.plan/progress.md': 'progress', 'RULES.md': 'RULES' }[first.file] ?? first.file;
    const labels = [...new Set(group.map((s) => {
      const section = s.heading.match(/^(\d+)\./)?.[1];
      return section ? `§${section}` : s.heading.replace(/^当前阶段：.*/, '阶段').replace(/（.*）/, '').replace('明确不做', '不做').replace(/^已完成.*/, '已完成');
    }))].join('/');
    rows.push(`- [${group.map((s) => s.id).join(',')}] doc:${file}@${first.hash} ${labels}`);
  }
  for (const source of sources.filter((s) => s.kind !== 'doc')) {
    const anchor = source.kind === 'mistake'
      ? `project:P:mistake:${source.entry}@${String(source.date ?? 'unknown').slice(0, 10)}${source.session ? `:${String(source.session).slice(0, 8)}${source.seg ? `:${source.seg}` : ''}` : ''}`
      : source.kind === 'git'
        ? `git:P:${source.anchor.split('@')[0].replace(/^git:/, '')}`
        : source.anchor
          .replace(`scan:project:${project.key}`, 'scan:P')
          .replace(`summary:mistakes:${project.key}`, 'summary:P')
          .replace(`project:${project.key}`, 'project:P');
    rows.push(`- [${source.id}] ${anchor}`);
  }
  rows.push(`- [P:progress@r${state.revision}] P:progress@r${state.revision}`);
  return rows;
}

function validateGenerated({ sources, project, state, tasks, pointer, full, mode }) {
  const beforeSources = full?.split('## 来源')[0] ?? '';
  const sourceIds = new Set(sources.map((s) => s.id));
  const cited = [...beforeSources.matchAll(/\[([A-Z]\d+)\]/g)].flatMap((m) => m[1].split(','));
  const listed = [...(full?.split('## 来源')[1] ?? '').matchAll(/\[([^\]]+)\]/g)]
    .flatMap((m) => m[1].split(',')).filter((x) => /^[A-Z]\d+$/.test(x));
  const pRefs = [...beforeSources.matchAll(/\[P:([^\]]+)\]/g)].map((m) => m[1]);
  const taskIds = new Set(tasks.map((t) => t.id));
  const badPRefs = pRefs.filter((ref) => ref !== `progress@r${state.revision}` && !taskIds.has(ref.split('@')[0]));
  const uncited = beforeSources.split('\n').filter((line) => line.startsWith('- ') && !/\[[A-Z]\d+\]|\[P:/.test(line));
  const staleDocs = sources.filter((s) => s.kind === 'doc' && s.currentHash !== s.hash);
  const staleMemories = sources.filter((s) => s.kind === 'memory' && s.stale);
  const pointerTokens = estimateContextTokens(pointer);
  const pointerConservative = estimateConservativeContextTokens(pointer);
  const fullTokens = full ? estimateContextTokens(full) : null;
  const fullConservative = full ? estimateConservativeContextTokens(full) : null;
  const checks = {
    pointerBudget: pointerTokens <= POINTER_TOKEN_BUDGET && pointerConservative <= POINTER_TOKEN_BUDGET,
    fullBudget: mode === 'pointer' || (!!full && fullTokens <= FULL_TOKEN_BUDGET && fullConservative <= FULL_TOKEN_BUDGET),
    citedIdsResolve: cited.every((id) => sourceIds.has(id)),
    citedIdsListed: cited.every((id) => listed.includes(id)),
    projectRefsResolve: badPRefs.length === 0,
    docHashesCurrent: staleDocs.length === 0,
    everyContentCited: uncited.length === 0,
    memoriesNotStale: staleMemories.length === 0,
  };
  return {
    ok: Object.values(checks).every(Boolean),
    checks,
    measurement: {
      method: '启发式：CJK 每字 1 tok，其余非空白字符每字符 0.25 tok；保守上界：CJK 1.5、其余 0.3；均不是宿主真实计费',
      pointer: { chars: pointer.length, tokens: pointerTokens, conservativeTokens: pointerConservative, budget: POINTER_TOKEN_BUDGET },
      full: full ? { chars: full.length, tokens: fullTokens, conservativeTokens: fullConservative, budget: FULL_TOKEN_BUDGET } : null,
      realTokenizer: '未测',
    },
    citedIds: [...new Set(cited)], listedIds: [...new Set(listed)], badPRefs, staleDocs, staleMemories, uncited,
  };
}

export function buildProjectPointer(root, key, { cwd = '', name = '' } = {}) {
  const identity = name ? { key, name, root: cwd, counts: { sessions: 0 }, members: [] } : identityOf(root, key, cwd);
  const { state } = readState(root, key);
  const view = projectView(state);
  const counts = view.counts.project;
  const open = view.milestones.filter((m) => m.inScope > 0 && m.done < m.inScope).slice(0, 2);
  const milestones = open.map((m) => `${m.id}${m.short}`).join('、');
  const command = `convledger context --project ${key}`;
  const pointer = `项目 ${identity.name}(${key})：完成 ${counts.done}/${counts.inScope}，进行 ${counts.active}，待验 ${counts.awaiting}；未完成里程碑 ${milestones || '—'}。按需取规则/经验/错题与近期成果：${command}。`;
  const tokens = estimateContextTokens(pointer);
  const conservativeTokens = estimateConservativeContextTokens(pointer);
  if (tokens > POINTER_TOKEN_BUDGET || conservativeTokens > POINTER_TOKEN_BUDGET) {
    throw Object.assign(new Error(`项目指针超预算（${tokens}/${conservativeTokens} tok）——不输出超长注入`), { code: 'context-budget' });
  }
  return { pointer, project: { key, name: identity.name }, counts, measurement: { tokens, conservativeTokens, budget: POINTER_TOKEN_BUDGET } };
}

export function buildProjectContext({ root, project, mode = 'full', now = new Date().toISOString() }) {
  if (!project?.key) throw new Error('buildProjectContext 需要已解析项目');
  if (!['pointer', 'full'].includes(mode)) throw new Error(`未知上下文模式：${mode}`);
  const repo = repositoryRoot(project.root);
  const { pointer, counts } = buildProjectPointer(root, project.key, { cwd: project.root, name: project.name });
  const { state } = readState(root, project.key);
  const view = projectView(state);
  const openMilestones = view.milestones.filter((m) => m.inScope > 0 && m.done < m.inScope).slice(0, 2);
  if (mode === 'pointer') {
    const validation = validateGenerated({ sources: [], project, state, tasks: view.tasks, pointer, full: null, mode });
    return {
      schema: 'convledger-project-context/1', mode, project: { key: project.key, name: project.name, root: project.root, repo },
      generatedAt: now, pointer, full: null, sources: [], coverage: [], validation,
    };
  }

  const sources = [];
  let docNo = 0;
  const addDoc = (file, pattern, text, kind = 'doc') => {
    const doc = document(repo, file);
    const section = sectionOf(doc, pattern);
    if (!doc || !section) return null;
    const id = `D${++docNo}`;
    const source = { id, kind, file, heading: section.heading, hash: doc.hash, currentHash: doc.hash, anchor: `doc:${file}#${section.heading}@${doc.hash}` };
    sources.push(source);
    return item(id, text, kind, { source });
  };

  const mechanism = document(repo, 'tool/MECHANISM.md');
  const locate = sectionOf(mechanism, /一句话定位|项目目标|产品目标/);
  const purposeText = locate ? (firstSentence(proseLines(locate)[0], 80) || '') : '';
  const readme = document(repo, 'README.md');
  const readmeSection = readme?.sections.find((s) => proseLines(s).length) ?? null;
  const readmeText = readmeSection ? firstSentence(proseLines(readmeSection)[0], 80) : '';
  const purpose = (purposeText ? addDoc('tool/MECHANISM.md', /一句话定位|项目目标|产品目标/, purposeText) : null)
    ?? (readmeText ? addDoc('README.md', new RegExp(`^${readmeSection.heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), readmeText) : null);
  const archLines = locate ? proseLines(locate).slice(0, 3) : [];
  const archText = firstSentence(archLines.slice(1).join(''), 110)
    || (readmeSection ? firstSentence(proseLines(readmeSection).slice(1).join('；'), 110) : '');
  const architecture = purpose && archText ? item(purpose.id, archText, 'doc') : null;
  const boundary = addDoc('.plan/PRD.md', /明确不做|非目标/, firstSentence(proseLines(sectionOf(document(repo, '.plan/PRD.md'), /明确不做|非目标/))[0], 80));
  const planDoc = document(repo, '.plan/PLAN.md');
  const currentSections = (planDoc?.sections ?? []).filter((section) => CURRENT_HEADING.test(section.heading));
  const planCurrent = currentSections[0] ?? null;
  const planNext = sectionOf(planDoc, /^下一步/);
  const plan = addDoc('.plan/PLAN.md', CURRENT_HEADING, currentPlanText(planCurrent));
  const nextPlan = addDoc('.plan/PLAN.md', /^下一步/, detailClause(proseLines(planNext)[0], 75));
  const progressDoc = document(repo, '.plan/progress.md');
  const datedProgress = (progressDoc?.sections ?? []).filter((section) => /^\d{4}-\d{2}-\d{2}$/.test(section.heading))
    .sort((a, b) => b.heading.localeCompare(a.heading));
  const progressSection = datedProgress[0] ?? sectionOf(progressDoc, /交接上下文/);
  const progress = addDoc('.plan/progress.md', progressSection ? new RegExp(`^${progressSection.heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) : /^$/, detailClause(proseLines(progressSection)[0], 75));
  const completed = completedPlanLines(planDoc).map((text) => addDoc('.plan/PLAN.md', /已完成|里程碑/, text));
  const scan = scanSource(project, now);
  sources.push(scan);

  const memoryTable = readProjectMemories(root, project.key);
  const fresh = applyFreshness(memoryContext(root, project), memoryTable.entries);
  const effective = fresh.live.map((e) => ({ ...e, ...memoryEnvelope(e) })).filter((e) => e.validity === 'verified');
  const excluded = [...fresh.stale.map((e) => ({ ...e, ...memoryEnvelope(e, { freshness: e.stale }) })), ...fresh.live.map((e) => ({ ...e, ...memoryEnvelope(e) })).filter((e) => e.validity !== 'verified')];
  const memoryItems = (cls, prefix, max) => effective.filter((e) => e.class === cls).slice(-max).reverse().map((e, i) => {
    const id = `${prefix}${i + 1}`;
    const anchor = memoryAnchor(project, e);
    sources.push({ id, kind: 'memory', entry: e.id, anchor, basis: e.basis, validity: e.validity, hash: e.evidence?.[0]?.hash ?? null });
    return item(id, `${firstSentence(e.text, 85)}（basis=${e.basis}；validity=${e.validity}）`, 'memory', { basis: e.basis, validity: e.validity });
  });
  const experiences = memoryItems('经验', 'E', 3);
  const memoryRules = memoryItems('规则', 'M', 2);

  const ruleDoc = document(repo, 'RULES.md');
  const ruleItems = [];
  for (const number of ['3.', '15.', '13.', '16.']) {
    const section = sectionOf(ruleDoc, new RegExp(`^${number.replace('.', '\\.')}\\s`));
    if (!section) continue;
    const id = `R${ruleItems.length + 1}`;
    sources.push({ id, kind: 'doc', file: 'RULES.md', heading: section.heading, hash: ruleDoc.hash, currentHash: ruleDoc.hash, anchor: `doc:RULES.md#${section.heading}@${ruleDoc.hash}` });
    ruleItems.push(item(id, clean(section.heading.replace(/^\d+\.\s*/, '').replace(/（.*）/, '')), 'rule'));
  }
  // 通用文档兜底：账本无规则/经验时，从项目自己的规则文档按语义标题发现。
  // 只读浅层候选文件（不递归扫全库），路径写成相对 repo 供回源校验；本项目 RULES.md 命中时不触发。
  const relProjectRoot = (() => {
    try {
      const rel = path.relative(repo, path.resolve(String(project.root || repo))).replace(/\\/g, '/');
      return rel && rel !== '..' && !rel.startsWith('../') ? rel : '';
    } catch { return ''; }
  })();
  const docCandidates = [...new Set([
    // 项目自己的文档优先（repo 被上跳时，项目规则在子目录里）；再退回仓库根候选。
    ...(relProjectRoot ? ['AGENTS.md', 'RULES.md', 'CLAUDE.md', 'README.md', 'SKILL.md'].map((f) => `${relProjectRoot}/${f}`) : []),
    ...['AGENTS.md', 'RULES.md', 'CLAUDE.md', 'README.md', 'SKILL.md', 'CONTRIBUTING.md', '.plan/PRD.md'],
  ])];
  const discoverDocItems = (prefix, headingRe, max, label, excludeRe = null) => {
    const out = [];
    for (const file of docCandidates) {
      const doc = document(repo, file);
      if (!doc) continue;
      for (const section of doc.sections) {
        if (section.level === 1) continue; // H1 节含全文，标题常带「规则」字样却不是规则正文
        if (!headingRe.test(section.heading) || (excludeRe && excludeRe.test(section.heading))) continue;
        // 编号项常是长句（「1. **铁律**：……」），逐行找第一个能裁出有效短句的行。
        let text = '';
        for (const line of proseLines(section)) {
          if (line.length < 8) continue;
          text = firstSentence(line, 85) || clean(line).slice(0, 85);
          if (text.length >= 8) break;
        }
        if (!text || text.length < 8) continue;
        const id = `${prefix}${out.length + 1}`;
        sources.push({ id, kind: 'doc', file, heading: section.heading, hash: doc.hash, currentHash: doc.hash, anchor: `doc:${file}#${section.heading}@${doc.hash}` });
        out.push(item(id, `${label}：${text}`, 'doc'));
        if (out.length >= max) return out;
      }
    }
    return out;
  };
  const RULE_HEADING = /铁律|规则|规范|纪律|约束|原则|禁令|必须|红线|rules|principles|conventions/i;
  const EXPERIENCE_HEADING = /经验|踩坑|教训|learnings?|lessons?|pitfalls?/i;
  if (!ruleItems.length && !memoryRules.length) ruleItems.push(...discoverDocItems('R', RULE_HEADING, 4, '规则', /经验|踩坑|教训/));
  if (!experiences.length) experiences.push(...discoverDocItems('E', EXPERIENCE_HEADING, 3, '经验'));
  const rules = [...ruleItems.slice(0, 2), ...memoryRules, ...ruleItems.slice(2)].slice(0, 4);

  const mistakeDoc = readMistakes(root, project.key, { all: true });
  const mistakeSummary = readSummary(root);
  const mistakeCounts = mistakeSummary.byProject?.[project.key] ?? {};
  const summaryAt = mistakeSummary.updatedAt ?? now;
  sources.push({ id: 'C2', kind: 'summary', anchor: `summary:mistakes:${project.key}@${String(summaryAt).slice(0, 10)}`, counts: mistakeCounts });
  const reusableRows = mistakeDoc.rows.filter((m) => m.status !== 'ignored');
  const unresolved = reusableRows.filter((m) => ['raw', 'candidate'].includes(m.status));
  const settled = reusableRows.filter((m) => ['resolved', 'guarded'].includes(m.status));
  const reusable = [...unresolved.slice(0, 1), ...settled.slice(0, 1), ...unresolved.slice(1)].slice(0, 2);
  const mistakeItems = reusable.map((m, i) => {
    const id = `X${i + 1}`;
    sources.push({ id, kind: 'mistake', entry: m.id, status: m.status, anchor: mistakeAnchor(project, m), date: m.at ?? m.lastAt, session: m.evidence?.[0]?.session ?? m.session, seg: m.evidence?.[0]?.seg ?? m.seg });
    return item(id, mistakeText(m), 'mistake');
  });
  const guards = readAllGuards(root, project.key).filter((g) => g.status !== 'retired');
  const guard = guards[0];
  const guardItems = [];
  const guardTitle = guard ? firstSentence(guard.title, 45) : '';
  const guardFix = guard ? firstSentence(guard.fix, 55) : '';
  if (guard && guardTitle && guardFix) {
    sources.push({ id: 'U1', kind: 'guard', entry: guard.id, basis: guard.basis ?? 'model', anchor: `project:${project.key}:guard:${guard.id}@${guard.createdAt ?? now}` });
    guardItems.push(item('U1', `${guardTitle}；${guardFix}`, 'guard'));
  }

  const commits = gitCommits(repo);
  const commitItems = commits.map((c, i) => {
    const id = `G${i + 1}`;
    sources.push({ id, kind: 'git', anchor: `git:${c.hash}@${c.date}` });
    return item(id, c.subject, 'git');
  });

  const doneMilestones = view.milestones.filter((m) => m.inScope > 0 && m.done === m.inScope).map((m) => m.id);
  const next = selectNextTask(view, state.revision);
  const selectedTask = next.taskId ? view.tasks.find((task) => task.id === next.taskId) : null;
  const pending = selectedTask ? [item('N1', `${selectedTask.id} ${selectedTask.short}：${next.text}`, 'task', { ref: next.ref })] : [];
  const currentState = !planCurrent ? 'missing' : currentSections.length > 1 ? 'conflicting' : plan?.text ? 'ready' : 'missing';
  const plannedNextState = !planNext ? 'missing' : nextPlan?.text ? 'ready' : 'missing';
  const progressState = !progressSection ? 'missing' : progress?.text ? 'ready' : 'missing';
  const currentStages = stageRefs(plan?.text);
  const progressStages = stageRefs(progress?.text);
  const conflicts = [];
  if (currentSections.length > 1) conflicts.push({ kind: 'multiple-current', message: 'PLAN 有多个当前阶段标题', sources: currentSections.map(() => plan?.source?.id).filter(Boolean) });
  if (currentStages.size && progressStages.size && ![...currentStages].some((stage) => progressStages.has(stage))) {
    conflicts.push({ kind: 'stage-mismatch', message: 'PLAN 与最新 progress 的阶段不一致', sources: [plan?.source?.id, progress?.source?.id].filter(Boolean) });
  }
  const planStatus = conflicts.length ? 'conflicting'
    : currentState === 'missing' && plannedNextState === 'missing' && progressState === 'missing' ? 'missing'
      : currentState === 'missing' || plannedNextState === 'missing' || progressState === 'missing' || next.status === 'missing' ? 'partial'
        : currentState === 'unknown' || progressState === 'unknown' || next.status === 'unknown' ? 'unknown' : 'ready';
  const undecided = [
    ...conflicts.map((conflict) => conflict.message),
    ...(currentState === 'missing' ? ['PLAN 未写明当前阶段'] : []),
    ...(plannedNextState === 'missing' ? ['PLAN 未写明计划下一步'] : []),
    ...(next.status !== 'ready' ? [next.reason] : []),
  ];
  const planView = {
    status: planStatus,
    current: { status: currentState, text: plan?.text || '', sourceId: plan?.source?.id ?? null },
    plannedNext: { status: plannedNextState, text: nextPlan?.text || '', sourceId: nextPlan?.source?.id ?? null },
    progress: { status: progressState, text: progress?.text || '', date: /^\d{4}-\d{2}-\d{2}$/.test(progressSection?.heading ?? '') ? progressSection.heading : null, sourceId: progress?.source?.id ?? null },
    next,
    outOfScope: view.tasks.filter((task) => task.scope === 'suggested')
      .slice(0, 3).map((task) => ({ id: task.id, short: task.short, status: task.status, scope: task.scope })),
    scopeCounts: view.scopeCounts,
    undecided, conflicts,
  };
  const nextCoverageStatus = next.status === 'ready' ? 'ready' : plannedNextState === 'ready' ? 'partial' : next.status;
  const summaryCount = recentSummaryCount(project);
  const coverage = [
    { id: 'what', question: '项目是什么', status: purpose ? 'ready' : 'partial', sources: [purpose?.id, scan.id].filter(Boolean) },
    { id: 'where', question: '做到哪', status: planStatus, sources: [`P:progress@r${state.revision}`, plan?.source?.id, progress?.source?.id].filter(Boolean) },
    { id: 'boundary', question: '边界是什么', status: boundary ? 'ready' : 'partial', sources: [boundary?.id, scan.id].filter(Boolean) },
    { id: 'next', question: '下一步', status: nextCoverageStatus, sources: [next.ref, nextPlan?.source?.id].filter(Boolean), reason: next.status === 'ready' ? '' : next.reason },
    { id: 'rules', question: '遵守什么', status: rules.length ? 'ready' : 'partial', sources: rules.map((x) => x.id) },
    { id: 'mistakes', question: '踩过什么坑', status: mistakeItems.length ? 'ready' : 'partial', sources: mistakeItems.map((x) => x.id) },
    { id: 'others', question: '别人刚改了什么', status: 'partial', sources: commitItems.map((x) => x.id), reason: 'git 只证明仓库提交，不能归因 Agent' },
  ];

  const projectLines = [
    ...(purpose ? renderItems([purpose]) : ['- 项目说明缺失。[C1]']),
    ...(boundary ? renderItems([boundary]) : ['- 边界文档缺失。[C1]']),
  ];
  const architectureLines = architecture ? renderItems([architecture]) : ['- 架构说明缺失。[C1]'];
  const progressLines = [
    `- r${state.revision} 完成 ${counts.done}/${counts.inScope} · 进行 ${counts.active} · 待验 ${counts.awaiting} · 范围外建议 ${view.scopeCounts.suggested} · 已取消 ${view.scopeCounts.cancelled} · 范围未知 ${view.scopeCounts.unknown} · 完成里程碑 ${doneMilestones.join('/') || '—'} · 未完成 ${openMilestones.map((m) => m.id).join('/') || '—'} [P:progress@r${state.revision}]`,
    ...(plan ? renderItems([plan]) : ['- 当前计划缺失。[C1]']),
    ...(nextPlan ? renderItems([nextPlan]) : ['- 计划下一步建议缺失。[C1]']),
    ...(progress ? renderItems([progress]) : ['- 最新 progress 缺失。[C1]']),
  ];

  const render = (limits) => {
    const pickedMistakes = limits.mistakes > 0 ? mistakeItems.slice(0, limits.mistakes)
      : unresolved.length ? mistakeItems.slice(0, 1) : [];
    const picked = {
      commits: commitItems.slice(0, limits.commits),
      mistakes: pickedMistakes,
      experiences: experiences.slice(0, limits.experiences),
      rules: rules.slice(0, limits.rules),
      pending: pending.slice(0, limits.pending),
    };
    const content = [
      '# 项目上下文', `P=project:${project.key}`, '',
      '## 项目与边界', ...projectLines,
      '## 架构', ...architectureLines,
      '## 进度', ...progressLines,
      '## 下一步', ...(picked.pending.length ? picked.pending.map((x) => `- ${x.text} [${x.ref}]`) : [`- ${next.text}。[C1]`]),
      '## 规则', ...(picked.rules.length ? renderItems(picked.rules) : ['- 暂无有效规则。[C1]']),
      '## 经验', ...(picked.experiences.length ? renderItems(picked.experiences) : ['- 暂无有效经验。[C1]']),
      `## 错误 raw ${mistakeCounts.raw ?? 0} / guarded ${mistakeCounts.guarded ?? 0} / resolved ${mistakeCounts.resolved ?? 0}；守卫 ${guards.length} [C2]`,
      ...(picked.mistakes.length ? renderItems(picked.mistakes) : ['- 暂无可复用错题正文。[C2]']),
      ...renderItems(guardItems),
      '## 近期成果', ...(picked.commits.length ? renderItems(picked.commits) : ['- 仓库近期提交不可用。[C1]']),
      `## 缺口：成果标题 ${summaryCount}/${project.counts.sessions}；git 不归因 Agent；优先级未记。[C1]`,
      '## 来源',
    ];
    const used = new Set(content.join('\n').match(/\[([A-Z]\d+)\]/g)?.map((x) => x.slice(1, -1)) ?? []);
    const completedIds = new Set(completed.filter(Boolean).map((x) => x.id));
    const usedSources = sources.filter((s) => used.has(s.id) || completedIds.has(s.id));
    content.push(...sourceTable(usedSources, project, state));
    return { full: `${content.join('\n')}\n`, sources: usedSources, picked };
  };

  let limits = { commits: 2, mistakes: 2, experiences: 3, rules: 4, pending: 1 };
  let rendered = render(limits);
  const omitted = [];
  const drop = (key, from) => {
    while (limits[key] > 0) {
      limits[key]--;
      omitted.push(`${key}:${limits[key] + 1}`);
      rendered = render(limits);
      if (estimateContextTokens(rendered.full) <= FULL_TOKEN_BUDGET && estimateConservativeContextTokens(rendered.full) <= FULL_TOKEN_BUDGET) return true;
    }
    return false;
  };
  const over = () => estimateContextTokens(rendered.full) > FULL_TOKEN_BUDGET || estimateConservativeContextTokens(rendered.full) > FULL_TOKEN_BUDGET;
  if (over()) {
    for (const [key, from] of [['commits', 2], ['mistakes', 2], ['experiences', 3], ['rules', 4], ['pending', 1]]) {
      if (!over()) break;
      drop(key, from);
    }
  }
  if (over()) {
    const validation = validateGenerated({ sources: rendered.sources, project, state, tasks: view.tasks, pointer, full: null, mode });
    return {
      schema: 'convledger-project-context/1', mode, project: { key: project.key, name: project.name, root: project.root, repo },
      generatedAt: now, revision: state.revision, pointer, full: null, sources: rendered.sources, plan: planView, coverage, omitted, validation,
      error: { code: 'context-budget', message: '完整项目包压缩后仍超 800 tok——拒绝输出伪完整包' },
    };
  }

  const validation = validateGenerated({
    sources: rendered.sources, project, state, tasks: view.tasks,
    pointer, full: rendered.full, mode,
  });
  return {
    schema: 'convledger-project-context/1', mode, project: { key: project.key, name: project.name, root: project.root, repo },
    generatedAt: now, revision: state.revision, pointer, full: rendered.full, sources: rendered.sources, coverage, omitted, validation,
    counts, plan: planView, completedPlans: completed.filter(Boolean),
    memory: { experiences: rendered.picked.experiences, rules: rendered.picked.rules, excluded, staleCount: excluded.length },
    mistakes: rendered.picked.mistakes, guards: guardItems, recentCommits: rendered.picked.commits,
    dependencies: contextDependencies({ root, key: project.key, project, repo }),
    gaps: { recentSummaryCount: summaryCount, sessions: project.counts.sessions, agentAttribution: false, humanPriority: false },
  };
}

export function readProjectSource(root, key, id, extraSources = []) {
  const cache = readProjectContextCache(root, key);
  const source = [...(cache?.context?.sources ?? []), ...(Array.isArray(extraSources) ? extraSources : [])].find((s) => s.id === id);
  if (!source) return { status: 404, text: `没有可读来源 ${id}\n` };
  // 画像的代码来源：回源到仓库相对文件，不越界；目录则列文件清单
  if (source.kind === 'code') {
    const repo = fs.realpathSync(repositoryRoot(cache.context.project?.repo || cache.context.project?.root || root));
    const full = path.resolve(repo, source.file);
    const relative = path.relative(repo, full);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return { status: 400, text: '来源路径越界\n' };
    let real;
    try { real = fs.realpathSync(full); } catch { return { status: 409, text: '源码不可读；刷新项目上下文后重试\n' }; }
    const realRel = path.relative(repo, real);
    if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) return { status: 400, text: '来源路径越界\n' };
    try {
      if (fs.statSync(real).isDirectory()) {
        const names = fs.readdirSync(real).filter((f) => f.endsWith('.mjs')).sort();
        return { status: 200, text: `${source.file}\n${names.map((f) => `  ${f}`).join('\n')}\n` };
      }
      return { status: 200, text: fs.readFileSync(real, 'utf8') };
    } catch { return { status: 409, text: '源码不可读；刷新项目上下文后重试\n' }; }
  }
  if (source.kind !== 'doc') {
    const target = source.kind === 'mistake' || source.kind === 'summary' ? '/app?view=mistakes'
      : source.kind === 'memory' || source.kind === 'guard' ? '/app?view=profile'
        : source.session ? `/s/${encodeURIComponent(source.session)}/${source.seg ? `?seg=${encodeURIComponent(source.seg)}` : ''}`
          : `/p/${encodeURIComponent(key)}/#section=${source.kind === 'git' || source.kind === 'scan' ? 'content' : 'sources'}`;
    return { status: 302, text: '', location: target };
  }
  const repo = fs.realpathSync(repositoryRoot(cache.context.project?.repo || cache.context.project?.root || root));
  const resolved = path.resolve(repo, source.file);
  const lexicalRelative = path.relative(repo, resolved);
  if (!lexicalRelative || lexicalRelative.startsWith('..') || path.isAbsolute(lexicalRelative)) {
    return { status: 400, text: '来源路径越界\n' };
  }
  let full;
  try { full = fs.realpathSync(resolved); } catch { return { status: 409, text: '来源文档不可读；刷新项目上下文后重试\n' }; }
  const relative = path.relative(repo, full);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return { status: 400, text: '来源路径越界\n' };
  const doc = document(repo, source.file);
  if (!doc || doc.hash !== source.hash) return { status: 409, text: '来源文档已变化；刷新项目上下文后重试\n' };
  const section = doc.sections.find((s) => s.heading === source.heading);
  if (!section) return { status: 409, text: '来源章节已变化；刷新项目上下文后重试\n' };
  return { status: 200, text: `${'#'.repeat(section.level)} ${section.heading}\n${section.lines.join('\n')}\n` };
}

export const projectContextCacheFile = (root, key) => path.join(stateDir(root, key), 'project-context.json');

export function writeProjectContextCache(root, key, context, { cachedAt = new Date().toISOString() } = {}) {
  const file = projectContextCacheFile(root, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now().toString(36)}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, JSON.stringify({ schema: 'convledger-project-context-cache/1', key, storeRoot: cacheIdentity(root), cachedAt, context }, null, 1) + '\n');
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  return file;
}

export function readProjectContextCache(root, key) {
  const file = projectContextCacheFile(root, key);
  let cache;
  try { cache = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  if (cache?.schema !== 'convledger-project-context-cache/1' || cache.key !== key || cache.storeRoot !== cacheIdentity(root) || !cache.context) return null;
  const check = cache.context.full ? validateProjectContext(cache.context, { root }) : null;
  let revisionCurrent = true;
  try { revisionCurrent = readState(root, key).state.revision === cache.context.revision; } catch { revisionCurrent = false; }
  return { ...cache, stale: !revisionCurrent || check?.ok === false, valid: !!cache.context.error || check?.ok === true };
}

export function validateProjectContext(context, { root }) {
  if (!context?.project || !context.full) return { ok: false, errors: ['没有可校验的完整上下文'] };
  const stale = [];
  for (const source of context.sources ?? []) {
    if (source.kind !== 'doc') continue;
    const doc = document(repositoryRoot(context.project.repo || context.project.root), source.file);
    const currentHash = doc?.hash ?? null;
    if (currentHash !== source.hash) stale.push({ id: source.id, anchor: source.anchor, currentHash });
  }
  const dependencies = contextDependencies({
    root, key: context.project.key,
    project: { ...context.project, members: context.dependencies?.memberIds?.map((id) => ({ id })) ?? [] },
    repo: repositoryRoot(context.project.repo || context.project.root),
  });
  if (dependencies.signature !== context.dependencies?.signature) {
    stale.push({ id: 'dependencies', anchor: `project:${context.project.key}:dependencies`, currentHash: dependencies.signature });
  }
  return { ok: stale.length === 0 && context.validation?.ok !== false, stale, realTokenizer: '未测' };
}
