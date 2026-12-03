// 工作台跨项目适配层：探测项目类型 + 按「角色」发现来源文件。
// 只读固定候选路径与浅层目录，不递归扫全库、不读会话正文、不调模型（由 worker 调用）。
// 设计原则：本项目专属文件（MECHANISM/PRD/PLAN/RULES）仍是高优先级候选，探测到就优先用；
// 其它项目按通用候选（README/AGENTS/CLAUDE/SKILL/package.json/数据文件等）发现，发现不到就标 not-applicable。
import fs from 'node:fs';
import path from 'node:path';
import { document, proseLines, sectionOf } from './project-context.mjs';

/** 项目类型：决定哪些画像章节适用。unknown 走最小保守集。 */
export const PROJECT_KINDS = ['code', 'app', 'skill', 'data', 'doc', 'unknown'];

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };

/** 角色 → 候选文件（按优先级）+ 章节标题正则。第一个命中的文件+章节胜出。 */
const ROLE_CANDIDATES = {
  identity: {
    files: ['tool/MECHANISM.md', 'README.md', 'README.MD', 'readme.md', 'AGENTS.md', 'CLAUDE.md', 'SKILL.md', 'docs/README.md'],
    headings: [/一句话定位/, /项目目标|产品目标/, /^简介|^关于|^overview|^introduction|^about|^what is|^purpose/i],
  },
  boundary: {
    files: ['.plan/PRD.md', 'PRD.md', 'docs/PRD.md', 'README.md', 'AGENTS.md', 'tool/MECHANISM.md'],
    headings: [/明确不做|非目标|不做|边界/, /^scope|^out of scope|^not in scope|^limitations/i],
  },
  status: {
    files: ['.plan/PLAN.md', 'PLAN.md', 'docs/PLAN.md', 'ROADMAP.md', '.plan/progress.md', 'CHANGELOG.md', 'README.md'],
    headings: [/当前阶段|当前进度|下一步|里程碑/, /^roadmap|^milestone|^status|^progress|^next/i],
  },
  architecture: {
    files: ['tool/MECHANISM.md', 'ARCHITECTURE.md', 'docs/ARCHITECTURE.md', 'README.md', 'AGENTS.md', 'CLAUDE.md'],
    headings: [/架构|链路|模块关系|一次会话/, /^architecture|^structure|^design|^overview/i],
  },
  data: {
    files: ['tool/MECHANISM.md', 'docs/DATA.md', 'DATA.md', 'schema.sql', 'SCHEMA.md', 'README.md'],
    headings: [/账本层级|数据模型|数据结构|实体|schema/i, /^data model|^schema|^entities/i],
  },
  interfaces: {
    files: ['tool/MECHANISM.md', 'README.md', 'docs/USAGE.md', 'USAGE.md', 'SKILL.md', 'AGENTS.md'],
    headings: [/常用命令地图|命令一览|命令地图/, /命令|用法|接口|CLI|API|入口/i, /^usage|^commands|^api|^cli|^getting started/i],
  },
  lifecycle: {
    files: ['tool/MECHANISM.md', 'README.md', 'docs/FLOW.md', 'FLOW.md', 'AGENTS.md'],
    headings: [/写入路径|生命周期|数据流|自动动作|流程|工作流/, /^lifecycle|^workflow|^data flow|^flow/i],
  },
  capabilities: {
    files: ['tool/MECHANISM.md', 'README.md', 'SKILL.md', 'AGENTS.md', 'docs/CAPABILITIES.md'],
    headings: [/宿主|接入|能力|集成|install|安装/i, /^capabilities|^integration|^hosts|^install/i],
  },
  engineering: {
    files: ['package.json', 'Makefile', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'README.md', 'tool/MECHANISM.md'],
    headings: [/运行|启动|测试|构建|开发|hub/i, /^build|^run|^test|^develop|^getting started/i],
  },
  rules: {
    files: ['RULES.md', 'AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', 'docs/RULES.md', 'README.md', 'SKILL.md'],
    headings: [/规则|纪律|约束|规范|原则/, /^rules|^conventions|^guidelines|^principles/i],
  },
};

/** 项目类型信号：只读浅层文件名与 package.json，不做内容推断。 */
function detectKind(repo) {
  const top = () => { try { return fs.readdirSync(repo); } catch { return []; } };
  const names = top();
  const has = (re) => names.some((n) => re.test(n));
  const pkgPath = path.join(repo, 'package.json');
  let pkg = {};
  if (isFile(pkgPath)) { try { pkg = JSON.parse(read(pkgPath)); } catch { /* 坏 JSON 忽略 */ } }
  const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const scripts = Object.keys(pkg.scripts ?? {});
  const signals = [];
  let kind = 'unknown';

  if (names.includes('SKILL.md') || has(/^skills?$/i)) {
    kind = 'skill'; signals.push('SKILL.md / skills 目录');
  } else if (names.some((n) => /\.(csv|tsv|parquet|jsonl|db|sqlite|xlsx?)$/i.test(n)) || has(/^data$|^dataset$|^datasets$/i)) {
    kind = 'data'; signals.push('数据文件或 data 目录');
  } else if (deps.react || deps.vue || deps.svelte || deps['react-native'] || deps.electron || has(/^src\/app$|^app$|^mobile$|^ios$|^android$/i) || has(/App\.(tsx|jsx|swift|java)$/i)) {
    kind = 'app'; signals.push('UI 框架依赖或 app 目录');
  } else if (['src', 'lib', 'tool', 'bin', 'cmd', 'internal'].some((d) => names.includes(d)) || scripts.length || has(/\.(ts|js|mjs|py|go|rs|java|rb)$/i)) {
    kind = 'code'; signals.push('源码目录或构建脚本');
  } else if (names.some((n) => /\.md$/i.test(n))) {
    kind = 'doc'; signals.push('只有文档文件');
  }
  return { kind, signals, name: names.includes('package.json') ? (pkg.name ?? null) : null, scripts, deps: Object.keys(deps).slice(0, 12) };
}

/** 按角色发现来源：命中文件 + 命中章节 + hash。doc() 复用 project-context 的缓存解析。 */
function discoverRoles(repo) {
  const found = {};
  for (const [role, spec] of Object.entries(ROLE_CANDIDATES)) {
    let hit = null;
    for (const file of spec.files) {
      const doc = document(repo, file);
      if (!doc) continue;
      let section = null;
      for (const re of spec.headings) {
        section = sectionOf(doc, re);
        if (section) break;
      }
      // 没有匹配章节时，退而取第一个有正文的章节（避免整章缺失）
      section = section || doc.sections.find((s) => proseLines(s).length) || null;
      const prose = proseLines(section).filter((l) => l.length > 5);
      if (!section || !prose.length) continue;
      hit = { role, file, heading: section.heading, hash: doc.hash, doc, lines: prose, source: {
        kind: 'doc', file, heading: section.heading, hash: doc.hash, currentHash: doc.hash,
        anchor: `doc:${file}${section.heading ? `#${section.heading}` : ''}@${doc.hash}`,
      } };
      break;
    }
    found[role] = hit;
  }
  return found;
}

/** 源码模块行：按项目类型选目录与扩展名，读 import 事实，不猜职责。 */
function discoverModules(repo, kind) {
  const plans = {
    code: [{ dir: 'tool/src', ext: /\.mjs$/ }, { dir: 'src', ext: /\.(ts|js|mjs|py|go|rs)$/ }, { dir: 'lib', ext: /\.(ts|js|py|go|rs)$/ }],
    app: [{ dir: 'src', ext: /\.(tsx?|jsx?|vue|svelte|swift|kt)$/ }, { dir: 'app', ext: /\.(tsx?|jsx?|swift|kt)$/ }, { dir: 'lib', ext: /\.(ts|js)$/ }],
    skill: [{ dir: 'skills', ext: /\.(md|ya?ml)$/ }, { dir: '.', ext: /^SKILL\.md$/ }],
    data: [{ dir: 'scripts', ext: /\.(py|sql|js|ts)$/ }, { dir: 'etl', ext: /\.(py|sql)$/ }],
    doc: [],
    unknown: [{ dir: 'src', ext: /\.(ts|js|py|go|rs)$/ }],
  }[kind] ?? [];
  const rows = [];
  for (const { dir, ext } of plans) {
    const full = path.join(repo, dir);
    let files = [];
    try { files = fs.readdirSync(full).filter((f) => ext.test(f)).sort(); } catch { continue; }
    for (const file of files) {
      const raw = read(path.join(full, file));
      const deps = [...raw.matchAll(/(?:import|export)[^\n]*?from\s+['"]\.?\.?\/([^'"]+)['"]|^\s*(?:from|import)\s+([\w.]+)/gim)]
        .map((m) => m[1] || m[2]).filter(Boolean);
      rows.push([dir === '.' ? file : `${dir}/${file}`, deps.length ? [...new Set(deps)].slice(0, 3).join(' ') : '—', String(raw.split('\n').length)]);
    }
    if (rows.length) break;
  }
  return { rows, dir: rows.length ? plans.find((p) => rows.some((r) => r[0].startsWith(p.dir === '.' ? '' : p.dir)))?.dir ?? null : null };
}

/** 命令发现：来自 package.json scripts / Makefile / 文档命令表，按类型给默认命令。 */
function discoverCommands(repo, kind, roles) {
  const commands = [];
  const pkgPath = path.join(repo, 'package.json');
  if (isFile(pkgPath)) {
    try {
      const pkg = JSON.parse(read(pkgPath));
      for (const [k, v] of Object.entries(pkg.scripts ?? {}).slice(0, 8)) commands.push({ label: `npm run ${k}`, cmd: String(v) });
    } catch { /* 忽略 */ }
  }
  const mk = path.join(repo, 'Makefile');
  if (isFile(mk)) {
    for (const line of read(mk).split('\n')) {
      const m = line.match(/^([a-zA-Z][\w-]*):\s*(.*)$/);
      if (m && m[1] !== 'PHONY') commands.push({ label: `make ${m[1]}`, cmd: m[2] || '—' });
    }
  }
  // 文档里的用法/命令行：既认 fenced code block，也认以命令符或常见 CLI 词开头的正文行
  const cmdLine = (raw) => {
    const t = clean(raw);
    if (t.length < 3 || t.length > 90) return null;
    if (/^(\/|npm |npx |yarn |pnpm |git |docker |make |python |node |uv |pip |cargo |go )/i.test(t)) return t;
    if (/^[a-z][\w-]*(\s|--|$)/i.test(t) && !/^\w+\s+(是|指|用于|用来)/.test(t) && /[\s\-]/.test(t)) return t;
    return null;
  };
  for (const role of ['interfaces', 'engineering']) {
    const r = roles[role];
    if (!r?.doc) continue;
    let fenced = false;
    for (const line of r.doc.raw.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
      if (fenced) { const c = cmdLine(line); if (c) commands.push({ label: '命令', cmd: c }); continue; }
      // 只在该角色命中的章节范围内取正文命令行
      if (r.heading && !/用法|命令|usage|command|install|install|getting started/i.test(r.heading)) continue;
      const c = cmdLine(line);
      if (c) commands.push({ label: '命令', cmd: c });
    }
  }
  return commands.slice(0, 10);
}

/**
 * 生成项目画像适配器。
 * @param {string} repo 仓库根
 */
export function buildProjectProfile(repo) {
  const kind = detectKind(repo);
  const roles = discoverRoles(repo);
  const modules = discoverModules(repo, kind.kind);
  const commands = discoverCommands(repo, kind.kind, roles);
  const roleInfo = Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, v ? { file: v.file, heading: v.heading, hash: v.hash } : null]));
  return {
    schema: 'convledger-project-profile/1',
    generatedAt: new Date().toISOString(),
    repo,
    kind: kind.kind,
    kindLabel: { code: '代码项目', app: '应用项目', skill: 'Skill 项目', data: '数据项目', doc: '文档项目', unknown: '未识别项目' }[kind.kind],
    signals: kind.signals,
    package: { name: kind.name, scripts: kind.scripts, deps: kind.deps },
    roles: roleInfo,
    roleDocs: roles,
    modules,
    commands,
  };
}

/** 章节适用性矩阵：通用核心章对所有类型适用；专属章仅在探测到对应来源时适用。 */
const CHAPTER_APPLICABILITY = {
  identity: ['code', 'app', 'skill', 'data', 'doc', 'unknown'],
  boundary: ['code', 'app', 'skill', 'data', 'doc', 'unknown'],
  status: ['code', 'app', 'skill', 'data', 'doc', 'unknown'],
  overview: ['code', 'app', 'skill', 'unknown'],
  modules: ['code', 'app', 'skill', 'data'],
  data: ['code', 'app', 'data', 'unknown'],
  interfaces: ['code', 'app', 'skill'],
  lifecycle: ['code', 'app', 'data', 'unknown'],
  capabilities: ['skill', 'code', 'app'],
  engineering: ['code', 'app', 'skill'],
  rules: ['code', 'app', 'skill', 'data', 'doc', 'unknown'],
  // identity/boundary/status/rules/gaps 是通用核心章，对所有类型适用（见下）。
  gaps: ['code', 'app', 'skill', 'data', 'doc', 'unknown'],
};

/** 章节是否适用：类型在矩阵内 + 有任一来源（或明确允许无来源的核心章）。 */
export function chapterApplicable(chapterId, kind, profile) {
  const allowed = CHAPTER_APPLICABILITY[chapterId] ?? ['code', 'app', 'skill', 'data', 'doc', 'unknown'];
  if (!allowed.includes(kind)) return false;
  const roleMap = { identity: 'identity', boundary: 'boundary', status: 'status', overview: 'architecture', modules: null, data: 'data', interfaces: 'interfaces', lifecycle: 'lifecycle', capabilities: 'capabilities', engineering: 'engineering', rules: 'rules', gaps: null };
  const role = roleMap[chapterId];
  if (role && profile?.roles && !profile.roles[role]) return false;
  if (chapterId === 'modules' && !(profile?.modules?.rows?.length)) return false;
  if (chapterId === 'engineering' && !(profile?.commands?.length)) return false;
  return true;
}

export { ROLE_CANDIDATES, CHAPTER_APPLICABILITY };
