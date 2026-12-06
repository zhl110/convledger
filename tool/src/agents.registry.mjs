// agent 登记表：发现与接入的**单一数据源**（数据不是 if）。
//
// 每条回答三件事：①怎么认出它（match）②怎么接进去（access）③有没有真实现（adapted）。
// 纪律（HOSTS.md 记过两次的坑）：access.kind 只写**有出处**的通道；ready=false 表示
// 通道定了但实现没落地——卡片给禁用按钮 + 写清缺什么，绝不猜形状去写配置。
//
//   kind: hooks → 写钩子（hooks/install.mjs 已有实现）
//         skill → 往它的 skill 目录装一个 skill 包
//         read  → 只读它的会话数据建账本，不写它任何配置
//         none  → 没有可用接入点
//
// 新增一家 = 加一条记录；能不能接入看 access.ready，selftest 会钉住「adapted 的家必须真有实现」。

/** 已适配 6 家的 id 顺序即注册顺序，`ADAPTED` 由本表派生。 */
export const REGISTRY = [
  // ---- 已适配：接入通道 = hooks，实现已落地（hooks/install.mjs / skill/install.mjs / project.mjs ADAPTERS）----
  { id: 'qoder', label: 'Qoder', note: '阿里 Qoder', adapted: true, surface: 'desktop', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.qoder'], confEnv: 'QODER_CONFIG_DIR', exe: ['qoder'], shortcuts: ['Qoder'], registryPatterns: ['Qoder'], registryExclude: ['CN'] },
  { id: 'qoder-cn', label: 'Qoder CN', note: '阿里 Qoder 国内版', adapted: true, surface: 'desktop', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.qoder-cn'], confEnv: 'QODER_CN_CONFIG_DIR', shortcuts: ['Qoder CN'], registryPatterns: ['Qoder CN'] },
  { id: 'claude-code', label: 'Claude Code', note: 'Anthropic 的编码 agent', adapted: true, surface: 'cli', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.claude', '~/.claude.json'], confEnv: 'CLAUDE_CONFIG_DIR', exe: ['claude'] },
  { id: 'workbuddy', label: 'WorkBuddy', note: '百度 WorkBuddy', adapted: true, surface: 'desktop', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.workbuddy'], confEnv: 'WORKBUDDY_CONFIG_DIR' },
  { id: 'opencode', label: 'OpenCode', note: '开源的终端 agent', adapted: true, surface: 'cli', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.config/opencode'], confEnv: 'OPENCODE_CONFIG_DIR', exe: ['opencode'] },
  { id: 'codex', label: 'Codex', note: 'OpenAI 的编码 agent', adapted: true, surface: 'cli', access: { kind: 'hooks', ready: true, source: 'hooks/install.mjs' }, dirs: ['~/.codex'], confEnv: 'CODEX_HOME', exe: ['codex'] },

  // ---- 只发现：登记了判据，接入通道已定档、实现待落地 ----
  { id: 'trae-cn', label: 'Trae CN', note: '字节的 AI IDE（国内版）', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处（MCP 已可直接注册）' }, mcp: { auto: true, file: '%APPDATA%/Trae CN/User/mcp.json' }, dirs: ['~/.trae-cn', '~/AppData/Roaming/Trae CN'], confEnv: 'TRAE_CONFIG_DIR', exe: ['trae'], shortcuts: ['Trae CN', 'Trae'], registryPatterns: ['Trae CN'] },
  { id: 'codebuddy', label: 'CodeBuddy', note: '腾讯的 AI 编程助手（CLI 在 WorkBuddy 内）', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处（MCP 已可直接注册）' }, mcp: { auto: true, file: '~/.codebuddy.json' }, dirs: ['~/.codebuddy', '~/AppData/Roaming/CodeBuddy'], exe: ['codebuddy'], registryPatterns: ['CodeBuddy'] },
  { id: 'copilot', label: 'GitHub Copilot', note: 'GitHub 的编码助手（CLI / 扩展）', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '本机未找到安装与配置（疑似发现残留），无法取证' }, dirs: ['~/.copilot', '~/.config/github-copilot'], exe: ['copilot'], registryPatterns: ['GitHub Copilot'] },
  { id: 'kimi', label: 'Kimi', note: '月之暗面的 CLI / 工作台', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处（MCP 走插件市场/OAuth，未见本地 mcpServers 文件）' }, mcp: { auto: false, why: '插件市场/OAuth 托管，没有本地 mcpServers 文件' }, dirs: ['~/.kimi'], exe: ['kimi'] },
  // ~/.kukuai 只有 skills/ 时由 bodyEvidence 排除（实测是 skill 落点，非客户端本体），有配置/会话才算装。
  { id: 'kukuai', label: '库库AI', note: '百度库库AI 客户端', adapted: false, surface: 'desktop', access: { kind: 'skill', ready: false, need: 'skill 形状出处；未发现宿主侧 MCP 配置（aipic skill 只是调用外部 MCP 的客户端）' }, dirs: ['~/.kukuai', '~/AppData/Roaming/Baidu/KukuAI'], exe: [], shortcuts: ['库库AI', 'KukuAI'] },
  { id: 'lingxi', label: '灵犀', note: 'WPS 灵犀（桌面客户端）', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处（MCP 需应用内导入）' }, mcp: { auto: false, why: '连接器存在应用内加密存储，外部写不进去' }, dirs: ['~/AppData/Roaming/WPS 灵犀', '~/Documents/lingxi'], exe: [] },
  { id: 'cursor', label: 'Cursor', note: 'Anysphere 的 AI IDE', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.cursor', '~/AppData/Roaming/Cursor'], exe: ['cursor'], registryPatterns: ['Cursor'] },
  { id: 'windsurf', label: 'Windsurf', note: 'Codeium 的 AI IDE', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.windsurf', '~/.codeium/windsurf'], exe: ['windsurf'], registryPatterns: ['Windsurf'] },
  { id: 'gemini', label: 'Gemini CLI', note: 'Google 的命令行 agent', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.gemini'], exe: ['gemini'] },
  { id: 'aider', label: 'Aider', note: '命令行的结对编程 agent', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.aider.conf.yml', '~/.aider'], exe: ['aider'] },
  { id: 'continue', label: 'Continue', note: 'IDE 里的开源 agent 扩展', adapted: false, surface: 'extension', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.continue'], exe: [] },
  { id: 'cline', label: 'Cline', note: 'VSCode 里的 agent 扩展', adapted: false, surface: 'extension', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.cline', '~/Documents/Cline'], exe: [] },
  { id: 'zed', label: 'Zed', note: 'Zed 编辑器（带 agent 面板）', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.zed', '~/AppData/Roaming/Zed'], exe: ['zed'] },
  { id: 'amp', label: 'Amp', note: 'Sourcegraph 的编码 agent', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.amp'], exe: ['amp'] },
  { id: 'goose', label: 'Goose', note: 'Block 的开源 agent', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.config/goose'], exe: ['goose'] },
  { id: 'crush', label: 'Crush', note: 'Charm 的终端 agent', adapted: false, surface: 'cli', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/.config/crush'], exe: ['crush'] },

  // ---- 2026-11-26 真机补登：本机装着但登记表漏掉、泛扫也兜不住的桌面 Agent ----
  // 判据来自开始菜单快捷方式 + AppData 配置目录（实测；都只发现、不写任何配置）。
  { id: 'codearts', label: 'CodeArts', note: '华为 CodeArts 桌面客户端', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/AppData/Roaming/CodeArts'], shortcuts: ['CodeArts'], registryPatterns: ['CodeArts'] },
  { id: 'deepseek-harness', label: 'DeepSeek Harness', note: 'DeepSeek 桌面 Agent（Electron 壳 + 插件）', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, shortcuts: ['DeepSeek Harness'], registryPatterns: ['DeepSeek Harness'] },
  { id: 'zcode', label: 'ZCode', note: 'ZCode 桌面客户端', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, dirs: ['~/AppData/Roaming/ZCode'], shortcuts: ['ZCode'], registryPatterns: ['ZCode'] },
  { id: 'doubao', label: '豆包', note: '字节豆包桌面客户端（对话 Agent）', adapted: false, surface: 'desktop', access: { kind: 'read', ready: false, need: '会话格式出处' }, shortcuts: ['豆包', 'Doubao'], registryPatterns: ['豆包', 'Doubao'] },
  // AgentHub 不是桌面 Agent（它是本机 Agent 能力注册表的入口），不进发现列表。
];

/** 已适配的家（id 列表），由登记表派生，供 hooks / skill / map 白名单共用。 */
export const ADAPTED = REGISTRY.filter((r) => r.adapted).map((r) => r.id);

/** 只发现、不接入的家，由登记表派生。 */
export const CANDIDATES = REGISTRY.filter((r) => !r.adapted);
/** 能直接写 MCP 配置的未适配家（卡片给「接 MCP/摘 MCP」，不涉及 hooks）。 */
export const MCP_AUTO = CANDIDATES.filter((c) => c.mcp && c.mcp.auto).map((c) => c.id);

/** 按 id 取一条。 */
export function entry(id) {
  return REGISTRY.find((r) => r.id === id) || null;
}
