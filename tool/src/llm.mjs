// LLM 后端：让工具自己调模型，不借宿主的 Agent。
//
// 用户口径（2026-11-13）：**只给一个 API key，剩下的工具自己认。**
// 四种接入走同一份存储、同一套调用：
//   ① `--key sk-…`        拿这个 key 逐个探已知端点，谁认就用谁（sk-magpie- 先试 Magpie）
//   ② `--bridge`          读本机 OW Bridge 的 api-key + 探 127.0.0.1:41980/v1
//   ③ `--magpie`          接本机 Magpie 网关 127.0.0.1:3425/v1（回环免 key）
//   ④ `--base-url …`      任意 OpenAI 兼容网关（OpenRouter / 本地 Ollama 都走这条，回环可免 key）
//
// 配置落 `<store>/llm.json`（`tool/out/` 已在 .gitignore 里，key 不入库）。
// 环境变量压过文件：CONVLEDGER_LLM_BASE_URL / _API_KEY / _MODEL。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { recordLlmCall, readLlmStatus } from './llm-status.mjs';

export class LlmError extends Error {
  constructor(message, status = 0) { super(message); this.name = 'LlmError'; this.status = status; }
}

const FILE = 'llm.json';

/** 候选端点：本机优先，其次主流云。都能用 OpenAI 兼容的 /models 与 /chat/completions。 */
export const KNOWN_ENDPOINTS = Object.freeze([
  { id: 'ow-bridge', label: 'OW Bridge（本机转接）', baseURL: 'http://127.0.0.1:41980/v1' },
  { id: 'omni-route', label: 'OmniRoute（本机转接）', baseURL: 'http://127.0.0.1:20128/v1' },
  // Magpie 把各家的 key/订阅收在一个本机网关后面；回环地址不校验 key。
  { id: 'magpie', label: 'Magpie（本机网关）', baseURL: 'http://127.0.0.1:3425/v1' },
  { id: 'openai', label: 'OpenAI', baseURL: 'https://api.openai.com/v1' },
  { id: 'deepseek', label: 'DeepSeek', baseURL: 'https://api.deepseek.com/v1' },
  { id: 'moonshot', label: 'Moonshot', baseURL: 'https://api.moonshot.cn/v1' },
  { id: 'siliconflow', label: '硅基流动', baseURL: 'https://api.siliconflow.cn/v1' },
  { id: 'openrouter', label: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1' },
  { id: 'zhipu', label: '智谱', baseURL: 'https://open.bigmodel.cn/api/paas/v4' },
  { id: 'dashscope', label: '通义（兼容模式）', baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
]);

/** key 一律脱敏后再出现在任何回执里。 */
export function maskKey(k) {
  const s = String(k ?? '').trim();
  if (!s) return '（未设置）';
  if (s.length <= 10) return `${s.slice(0, 2)}…`;
  return `${s.slice(0, 3)}…${s.slice(-4)}`;
}

/** OmniRoute 的同一个端点有两种身份：自动发现时 provider=omni-route；
 *  手填 base-url 时 provider=custom。模型选择与超时看的是「谁在服务」，两处都认。 */
export function isOmniRoute(cfg = {}) {
  return cfg?.provider === 'omni-route'
    || cfg?.flavor === 'omni-route'
    || /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):20128(?:\/|$)/i.test(String(cfg?.baseURL ?? ''));
}

/** 本机回环端点：Magpie、Ollama 这类本地网关不校验 key，配置里允许没有 apiKey。 */
export function isLoopbackURL(url) {
  return /^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$)/i.test(String(url ?? ''));
}

/** Magpie 的本机网关：默认端口 3425，同一端口说 OpenAI/Responses/Anthropic 三种协议。
 *  它把多个供应商与订阅收在端点后面，失败会跨账号回退，超时要按慢后端给。 */
export function isMagpie(cfg = {}) {
  if (cfg?.provider === 'magpie' || cfg?.flavor === 'magpie') return true;
  return /^https?:\/\/[^/]*:3425(?:\/|$)/i.test(String(cfg?.baseURL ?? ''));
}

/** 超时按后端分档：OmniRoute 的 auto 路由要跨提供方回退，冷启动 20–40 秒是常态；
 *  Magpie 也会跨账号/供应商回退。原来的 30 秒探活会把「只是慢」误判成「不可用」。 */
export function timeoutFor(cfg = {}, kind = 'chat') {
  if (isOmniRoute(cfg)) return 120000;
  if (isMagpie(cfg)) return kind === 'test' ? 60000 : 120000;
  return kind === 'test' ? 30000 : 90000;
}

/** 端点返回的模型里只留能聊天的：OmniRoute 的目录混着图片/音频/嵌入模型，
 *  名字挑中一个画图模型，补账会一直 400。没有能力字段的老端点原样保留。
 *  同时留下 UI 要用的最小元数据：上下文、思考能力/档位、是否 auto 通道。 */
export function modelCatalog(payload) {
  const data = Array.isArray(payload?.data) ? payload.data : [];
  const models = [];
  const info = {};
  for (const m of data) {
    if (!m || typeof m.id !== 'string' || !m.id.trim()) continue;
    const type = String(m.type ?? '').toLowerCase();
    if (['image', 'audio', 'embedding', 'video'].includes(type)) continue;
    if (Array.isArray(m.output_modalities) && !m.output_modalities.includes('text')) continue;
    const id = m.id.trim();
    models.push(id);
    const caps = m.capabilities && typeof m.capabilities === 'object' ? m.capabilities : {};
    const tiers = Array.isArray(caps.effort_tiers) ? caps.effort_tiers
      : Array.isArray(m.effort_tiers) ? m.effort_tiers : [];
    const context = Number(m.context_length ?? m.max_input_tokens ?? 0);
    const maxOutput = Number(m.max_output_tokens ?? 0);
    const inputPrice = Number(m.pricing?.prompt ?? m.input_price ?? NaN) * 1e6;
    const outputPrice = Number(m.pricing?.completion ?? m.output_price ?? NaN) * 1e6;
    info[id] = {
      ...(m.owned_by ? { provider: String(m.owned_by) } : {}),
      ...(context > 0 ? { context } : {}),
      ...(maxOutput > 0 ? { maxOutput } : {}),
      ...(Number.isFinite(inputPrice) ? { inputPrice } : {}),
      ...(Number.isFinite(outputPrice) ? { outputPrice } : {}),
      ...(caps.reasoning || caps.thinking || m.thinking ? { reasoning: true } : {}),
      ...(tiers.length ? { effortTiers: tiers.filter((x) => typeof x === 'string').slice(0, 8) } : {}),
      ...(/^auto(?:\/|$)/.test(id) ? { auto: true } : {}),
    };
  }
  return { models, info };
}

export function chatModelIds(payload) {
  return modelCatalog(payload).models;
}

const MODEL_CAP = 2000;
/** 思考深度：空值 / auto 都表示「不指定，按模型默认」。 */
function cleanEffort(v) {
  const s = String(v ?? '').trim();
  return s && s !== 'auto' ? s : null;
}
/** 用户弃用模型列表：去空、去重、有上限；不校验名字是否在清单里（免得模型上下线就写不进去）。 */
function cleanDisabled(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const m of v) {
    const s = String(m ?? '').trim();
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= MODEL_CAP) break;
  }
  return out;
}
function cleanAllowed(v) { return cleanDisabled(v); }

/** OW Bridge 的本地数据目录（它把 api-key 写在这儿）。 */
export function bridgeDataDir({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const p = platform === 'win32' ? path.win32 : path.posix;
  if (platform === 'darwin') return p.join(home, 'Library', 'Application Support', 'Buddy Bridge');
  if (platform === 'win32') return p.join(env.APPDATA || p.join(home, 'AppData', 'Roaming'), 'Buddy Bridge');
  return p.join(env.XDG_CONFIG_HOME || p.join(home, '.config'), 'Buddy Bridge');
}

function llmFile(root) { return path.join(root, FILE); }

/** 读配置：文件打底，环境变量覆盖。configured 只认 baseURL + apiKey 都在。 */
export function readLlm(root) {
  let file = null;
  let corrupt = false;
  try {
    file = JSON.parse(fs.readFileSync(llmFile(root), 'utf8'));
  } catch (e) {
    // 文件在但读/解析不了：不能当成「没配置」——看板要如实报读失败。
    try { corrupt = fs.existsSync(llmFile(root)); } catch { corrupt = false; }
    file = null;
  }
  const env = {
    baseURL: process.env.CONVLEDGER_LLM_BASE_URL,
    apiKey: process.env.CONVLEDGER_LLM_API_KEY,
    model: process.env.CONVLEDGER_LLM_MODEL,
  };
  const merged = { ...(file ?? {}) };
  let source = file ? 'file' : 'none';
  for (const [k, v] of Object.entries(env)) {
    if (v) { merged[k] = String(v); source = 'env'; }
  }
  // enabled：后台自动补账的总开关（2026-11-13 用户要求）。默认开；文件里显式 false 才算关。
  // 环境变量压不过它——关掉开关是人的决定，不该被环境变量悄悄翻回来。
  const enabled = file ? file.enabled !== false : true;
  // 本机回环端点（Magpie / 本地模型）不校验 key：baseURL 在就算接上。
  const configured = !!(merged.baseURL && (merged.apiKey || isLoopbackURL(merged.baseURL)));
  return { ...merged, source, enabled, configured, corrupt };
}

/** 后台自动补账的总闸：接了 key 且开关是开。hook / 循环 / CLI 都认这一个判断。 */
export function llmOn(root) {
  const c = readLlm(root);
  return !!(c.configured && c.enabled);
}

export function writeLlm(root, cfg) {
  fs.mkdirSync(root, { recursive: true });
  const cur = readLlm(root);
  const has = (k) => Object.prototype.hasOwnProperty.call(cfg, k);
  const sameConn = String(cur.apiKey ?? '') === String(cfg.apiKey ?? '')
    && String(cur.baseURL ?? '').replace(/\/$/, '') === String(cfg.baseURL ?? '').replace(/\/$/, '');
  const out = {
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey,
    model: cfg.model ?? null,
    provider: cfg.provider ?? null,
    label: has('label') ? (cfg.label ?? null) : (sameConn ? cur.label ?? null : null),
    models: Array.isArray(cfg.models) ? cfg.models.slice(0, MODEL_CAP) : [],
    modelInfo: has('modelInfo') ? (cfg.modelInfo ?? {}) : (sameConn ? cur.modelInfo ?? {} : {}),
    reasoningEffort: has('reasoningEffort') ? cleanEffort(cfg.reasoningEffort) : (sameConn ? cleanEffort(cur.reasoningEffort) : null),
    // 用户手动弃用的模型是跨 Key 的总策略，不因换连接而清空。
    disabledModels: has('disabledModels') ? cleanDisabled(cfg.disabledModels) : cleanDisabled(cur.disabledModels),
    allowedModels: has('allowedModels') ? cleanAllowed(cfg.allowedModels) : cleanAllowed(cur.allowedModels),
    // 后台总闸也是用户状态；换 Key 或从钥匙串切回都不能悄悄恢复开启。
    enabled: has('enabled') ? cfg.enabled !== false : cur.enabled !== false,
    // 钥匙串跟着走：接上/换模型都只是改「当前用的」这条，贴过的 key 不丢
    savedKeys: Array.isArray(cur.savedKeys) ? cur.savedKeys : [],
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(llmFile(root), JSON.stringify(out, null, 1));
  // 写盘后立刻回读：别让「以为写进去了」当成事实。
  return { ...readLlm(root), previous: cur.configured ? maskKey(cur.apiKey) : null };
}

export function clearLlm(root) {
  // 断开只清「当前接的」这条；钥匙串留着，下次点一下就换回来，不用重贴。
  let file = null;
  try { file = JSON.parse(fs.readFileSync(llmFile(root), 'utf8')); } catch { file = null; }
  if (!file) return false;
  fs.writeFileSync(llmFile(root), JSON.stringify({
    savedKeys: Array.isArray(file.savedKeys) ? file.savedKeys : [],
    enabled: file.enabled !== false,
    updatedAt: new Date().toISOString(),
  }, null, 1));
  return true;
}

/** 只翻开关，不动 key / 端点 / 模型。 */
export function setEnabled(root, on) {
  const p = llmFile(root);
  let file = {};
  try { file = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { file = {}; }
  fs.writeFileSync(p, JSON.stringify({ ...file, enabled: !!on, updatedAt: new Date().toISOString() }, null, 1));
  return readLlm(root);
}

// ---- 钥匙串（savedKeys）：贴过的 key 记在本机，换端不重贴 ----
// 口径（2026-11-14 用户要求）：key 只在贴入那刻可见（输入框 password、接上即清空），
// 之后任何回执只给脱敏值；列表记住「哪条 key 属于哪家」，要用时点一下就切过去。
// 明文只躺在 tool/out/store/llm.json（gitignore 内），不进版本库、不进页面。

function keyId(apiKey) {
  return 'k-' + crypto.createHash('sha1').update(String(apiKey)).digest('hex').slice(0, 10);
}

/** 免 key 的本机端点没有「key」可当身份，用 baseURL 派生一个稳定 id。 */
function connId(apiKey, baseURL) {
  return apiKey ? keyId(apiKey) : 'k-local-' + crypto.createHash('sha1').update(String(baseURL)).digest('hex').slice(0, 8);
}

function sameConn(a = {}, b = {}) {
  return String(a.apiKey ?? '') === String(b.apiKey ?? '')
    && String(a.baseURL ?? '').replace(/\/$/, '') === String(b.baseURL ?? '').replace(/\/$/, '');
}

/** 一条钥匙串记录是不是当前接的这条。有 key 按 key 认（同一把钥匙换端点也算），
 *  免 key 的本机端点只能按端点认。 */
function matchesCfg(entry, cfg = {}) {
  if (!entry) return false;
  if (cfg.apiKey) return entry.apiKey === cfg.apiKey;
  return !entry.apiKey && sameConn(entry, cfg);
}

function readRing(root) {
  let file = null;
  try { file = JSON.parse(fs.readFileSync(llmFile(root), 'utf8')); } catch { file = null; }
  return { file, list: Array.isArray(file?.savedKeys) ? file.savedKeys.filter((e) => e && (e.apiKey || e.baseURL)) : [] };
}

/** 存一条 key（按 key 本身去重；同一条重贴只更新归属信息）。models 一并记下，切换时不用重探。 */
export function saveKeyEntry(root, { apiKey = '', baseURL, provider, label, model, models, modelInfo, reasoningEffort }) {
  if (!baseURL) throw new LlmError('存 key 要给 baseURL', 0);
  const key = String(apiKey ?? '');
  if (!key && !isLoopbackURL(baseURL)) throw new LlmError('非本机端点必须给 key', 0);
  const opts = arguments[1] ?? {};
  const has = (k) => Object.prototype.hasOwnProperty.call(opts, k);
  const { file, list } = readRing(root);
  const id = connId(key, baseURL);
  const now = new Date().toISOString();
  const hit = list.find((e) => e.id === id || sameConn(e, { apiKey: key, baseURL }));
  if (hit) {
    Object.assign(hit, {
      baseURL, provider: provider ?? hit.provider ?? null, label: label ?? hit.label ?? null,
      model: model ?? hit.model ?? null,
      models: Array.isArray(models) ? models.slice(0, MODEL_CAP) : hit.models ?? [],
      modelInfo: has('modelInfo') ? (modelInfo ?? {}) : hit.modelInfo ?? {},
      reasoningEffort: has('reasoningEffort') ? cleanEffort(reasoningEffort) : hit.reasoningEffort ?? null,
      updatedAt: now,
    });
  } else {
    list.unshift({
      id, apiKey: key, baseURL,
      provider: provider ?? null, label: label ?? null, model: model ?? null,
      models: Array.isArray(models) ? models.slice(0, MODEL_CAP) : [],
      modelInfo: modelInfo ?? {},
      reasoningEffort: cleanEffort(reasoningEffort),
      addedAt: now, lastUsedAt: null,
    });
  }
  // 上限 10 条：再多的挤掉最久没用的（没记录用过的按加入时间算）
  const kept = list
    .sort((a, b) => String(b.lastUsedAt ?? b.addedAt ?? '').localeCompare(String(a.lastUsedAt ?? a.addedAt ?? '')))
    .slice(0, 10);
  fs.writeFileSync(llmFile(root), JSON.stringify({ ...(file ?? {}), savedKeys: kept, updatedAt: now }, null, 1));
  return listSavedKeys(root);
}

/** 列出钥匙串：一律脱敏，并标出哪条正在使用。
 *  模型清单与能力元数据也一并回给页面——每条 key 底下要能直接看到自己的模型。 */
export function listSavedKeys(root) {
  const { list } = readRing(root);
  const cur = readLlm(root);
  return list.map((e) => {
    const { apiKey, ...rest } = e;
    const active = matchesCfg(e, cur);
    return {
      ...rest,
      keyMasked: apiKey ? maskKey(apiKey) : '本机免 key',
      keyless: !apiKey,
      models: Array.isArray(rest.models) ? rest.models : [],
      modelInfo: rest.modelInfo && typeof rest.modelInfo === 'object' ? rest.modelInfo : {},
      modelCount: Array.isArray(rest.models) ? rest.models.length : 0,
      autoRoute: isOmniRoute(rest),
      policy: modelPolicy({ ...rest, configured: true, disabledModels: cur.disabledModels, allowedModels: cur.allowedModels }),
      inUse: active,
    };
  });
}

/** 切到钥匙串里的某一条：把它变成「当前接的」，并记 lastUsedAt。 */
export function useSavedKey(root, id) {
  const { file, list } = readRing(root);
  const cur = readLlm(root);
  const hit = list.find((e) => e?.id === id);
  if (!hit) throw new LlmError(`钥匙串里没有 ${id} 这条（跑 convledger llm --keys 看列表）`, 0);
  hit.lastUsedAt = new Date().toISOString();
  fs.writeFileSync(llmFile(root), JSON.stringify({ ...(file ?? {}), savedKeys: list, updatedAt: hit.lastUsedAt }, null, 1));
  const picked = { baseURL: hit.baseURL, apiKey: hit.apiKey, model: hit.model, provider: hit.provider, label: hit.label,
    models: hit.models, modelInfo: hit.modelInfo ?? {}, reasoningEffort: hit.reasoningEffort ?? null,
    disabledModels: cur.disabledModels, allowedModels: cur.allowedModels };
  picked.model = classifyModel(hit.model, picked).eligible ? hit.model : pickCheapModel(picked.models, picked);
  writeLlm(root, picked);
  return readLlm(root);
}

/** 取一条已存 key 的完整调用配置（只给本机服务端用；apiKey 永远不会回页面）。 */
export function savedKeyConfig(root, id) {
  const { list } = readRing(root);
  const hit = list.find((e) => e?.id === id);
  if (!hit) throw new LlmError(`钥匙串里没有 ${id} 这条（跑 convledger llm --keys 看列表）`, 0);
  return {
    baseURL: hit.baseURL, apiKey: hit.apiKey, model: hit.model, provider: hit.provider, label: hit.label,
    models: hit.models ?? [], modelInfo: hit.modelInfo ?? {}, reasoningEffort: hit.reasoningEffort ?? null,
  };
}

/** 从钥匙串删一条。正在使用的那条不许删——删了会被 ensureActiveSaved 捞回来，白白制造错觉。 */
export function removeSavedKey(root, id) {
  const { file, list } = readRing(root);
  const cur = readLlm(root);
  const hit = list.find((e) => e?.id === id);
  if (!hit) return false;
  if (cur.apiKey && hit.apiKey === cur.apiKey) throw new LlmError('这条正在使用，先断开（或切到别的）再删', 0);
  const kept = list.filter((e) => e.id !== id);
  fs.writeFileSync(llmFile(root), JSON.stringify({ ...(file ?? {}), savedKeys: kept, updatedAt: new Date().toISOString() }, null, 1));
  return true;
}

/** 原子更新弃用表与显式允许表：不动 key / 端点 / 当前模型。 */
export function setModelPolicy(root, patch = {}) {
  const c = readLlm(root);
  const has = (k) => Object.prototype.hasOwnProperty.call(patch, k);
  const disabledModels = has('disabledModels') ? cleanDisabled(patch.disabledModels) : cleanDisabled(c.disabledModels);
  const allowedModels = has('allowedModels') ? cleanAllowed(patch.allowedModels) : cleanAllowed(c.allowedModels);
  const file = JSON.parse(fs.readFileSync(llmFile(root), 'utf8'));
  file.disabledModels = disabledModels;
  file.allowedModels = allowedModels;
  file.updatedAt = new Date().toISOString();
  fs.writeFileSync(llmFile(root), JSON.stringify(file, null, 1));
  return { disabledModels, allowedModels, config: readLlm(root) };
}

/** 只改用户弃用表；保留显式允许表。 */
export function setDisabledModels(root, list) {
  return setModelPolicy(root, { disabledModels: list });
}

/** 只换模型/思考深度，不动 key / 端点 / 开关。OmniRoute 有几百个模型，
 *  换模型不该逼用户把 key 再贴一遍；钥匙串里那条也同步。 */
export function setModel(root, model, { reasoningEffort } = {}) {
  const c = readLlm(root);
  if (!c.configured) throw new LlmError('还没接模型：先跑 convledger llm --key <你的 key>', 0);
  const m = String(model ?? c.model ?? '').trim();
  if (!m) throw new LlmError('要给一个模型名', 0);
  const decision = classifyModel(m, c);
  if (!decision.eligible) throw new LlmError(`模型 ${m} 已被免费或低价策略排除：${decision.reason}`, 0);
  const hasEffort = Object.prototype.hasOwnProperty.call(arguments[2] ?? {}, 'reasoningEffort');
  const effort = hasEffort ? cleanEffort(reasoningEffort) : cleanEffort(c.reasoningEffort);
  const { file, list } = readRing(root);
  const hit = list.find((e) => matchesCfg(e, c));
  if (hit) {
    hit.model = m;
    if (hasEffort) hit.reasoningEffort = effort;
  }
  const next = {
    ...(file ?? {}),
    baseURL: c.baseURL,
    apiKey: c.apiKey,
    model: m,
    provider: c.provider ?? null,
    models: Array.isArray(c.models) ? c.models : [],
    modelInfo: c.modelInfo ?? {},
    reasoningEffort: effort,
    ...(list.length ? { savedKeys: list } : {}),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(llmFile(root), JSON.stringify(next, null, 1));
  return readLlm(root);
}

/** 改一条已存 key 的模型/思考深度；如果它正在使用，当前配置同步。 */
export function updateKeyEntry(root, id, patch = {}) {
  const { file, list } = readRing(root);
  const hit = list.find((e) => e?.id === id);
  if (!hit) throw new LlmError(`钥匙串里没有 ${id} 这条（跑 convledger llm --keys 看列表）`, 0);
  const cur = readLlm(root);
  if (Object.prototype.hasOwnProperty.call(patch, 'model')) {
    const m = String(patch.model ?? '').trim();
    if (!m) throw new LlmError('模型名不能为空', 0);
    const decision = classifyModel(m, { ...hit, disabledModels: cur.disabledModels, allowedModels: cur.allowedModels });
    if (!decision.eligible) throw new LlmError(`模型 ${m} 已被免费或低价策略排除：${decision.reason}`, 0);
    hit.model = m;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'reasoningEffort')) {
    hit.reasoningEffort = cleanEffort(patch.reasoningEffort);
  }
  hit.updatedAt = new Date().toISOString();
  fs.writeFileSync(llmFile(root), JSON.stringify({ ...(file ?? {}), savedKeys: list, updatedAt: hit.updatedAt }, null, 1));
  if (matchesCfg(hit, cur)) {
    return setModel(root, hit.model, {
      ...(Object.prototype.hasOwnProperty.call(patch, 'reasoningEffort') ? { reasoningEffort: hit.reasoningEffort } : {}),
    });
  }
  return cur;
}

/**
 * 从当前接的端点重探 /models，把模型快照刷到最新（2026-11-28 用户口径）。
 * 模型清单是接 key 那一瞬探一次存进来的，网关改了模型后旧快照不会自己变——
 * 这里按当前 baseURL/key 通用重探，不写死 Magpie 或任何一家。
 * 同步顶层 models/modelInfo 与钥匙串里匹配的那些条目；不碰 apiKey/model/disabledModels/allowedModels/开关。
 * 返回 removed/added/currentGone，让前台能显示「哪些下线了、当前模型还在不在」。
 */
export async function refreshModelCatalog(root, { timeoutMs = 6000, endpoints = null } = {}) {
  const cfg = readLlm(root);
  if (!cfg.configured) return { ok: false, reason: '没接模型，没什么可刷新的' };
  const eps = endpoints ?? [{ id: 'current', label: '当前端点', baseURL: cfg.baseURL }];
  const { hit, tried } = await probeEndpoints(String(cfg.apiKey ?? ''), { endpoints: eps, timeoutMs });
  if (!hit) {
    const why = (tried.find((x) => x.reason) || {}).reason || '端点没返回模型清单';
    return { ok: false, reason: why, kept: (cfg.models ?? []).length };
  }
  const before = Array.isArray(cfg.models) ? cfg.models : [];
  const after = Array.isArray(hit.models) ? hit.models : [];
  const bSet = new Set(before);
  const aSet = new Set(after);
  const removed = before.filter((m) => !aSet.has(m));
  const added = after.filter((m) => !bSet.has(m));
  const currentGone = !!cfg.model && !aSet.has(cfg.model);

  // 写回：整份读出来只改 models/modelInfo/savedKeys里匹配条目，其余字段原样保留。
  const { file, list } = readRing(root);
  const now = new Date().toISOString();
  let synced = 0;
  for (const e of list) {
    if (!matchesCfg(e, cfg)) continue;
    e.models = after;
    e.modelInfo = hit.modelInfo ?? {};
    e.updatedAt = now;
    synced++;
  }
  const next = {
    ...(file ?? {}),
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey,
    model: cfg.model ?? null,
    provider: cfg.provider ?? null,
    models: after,
    modelInfo: hit.modelInfo ?? {},
    reasoningEffort: cleanEffort(cfg.reasoningEffort),
    disabledModels: cleanDisabled(cfg.disabledModels),
    allowedModels: cleanAllowed(cfg.allowedModels),
    savedKeys: list,
    updatedAt: now,
    catalogRefreshedAt: now,
  };
  fs.writeFileSync(llmFile(root), JSON.stringify(next, null, 1));
  return { ok: true, total: after.length, removed, added, currentGone, currentModel: cfg.model ?? null, synced, refreshedAt: now };
}

/** 已接上但钥匙串里还没有的 key（老配置 / 环境变量来的），自动收进串里，口径统一。 */
export function ensureActiveSaved(root) {
  const c = readLlm(root);
  if (!c.configured) return false;
  const { list } = readRing(root);
  if (list.some((e) => matchesCfg(e, c))) return false;
  const ep = KNOWN_ENDPOINTS.find((x) => x.id === c.provider);
  saveKeyEntry(root, {
    apiKey: c.apiKey, baseURL: c.baseURL, provider: c.provider,
    label: ep?.label ?? (c.provider === 'custom' ? '自定义端点' : c.provider ?? '自定义'),
    model: c.model, models: c.models, modelInfo: c.modelInfo ?? {}, reasoningEffort: c.reasoningEffort ?? null,
  });
  return true;
}

/** 挑默认模型：补账不需要旗舰，优先便宜快的。挑不到就取第一个。
 *  OmniRoute 例外：目录里混着大量 CLI/网页桥接模型，名字里带 flash/mini 不等于可用
 *  （dva/… 要 Devin 沙箱、zc/… 要 zcode CLI）。auto 是它自己的路由通道，
 *  会按当前已接通的提供方选路并在失败时回退，所以优先 auto。 */
export function pickModel(models = [], cfg = {}) {
  if (isOmniRoute(cfg)) {
    const preferred = ['auto', 'auto/cheap', 'auto/best-chat', 'auto/chat', 'auto/best-fast', 'auto/fast'];
    for (const id of preferred) if (models.includes(id)) return id;
    const auto = models.find((m) => /^auto(?:\/|$)/.test(String(m)));
    if (auto) return auto;
  }
  const prefer = [/flash/i, /mini/i, /lite/i, /turbo/i, /free/i, /small/i];
  for (const re of prefer) {
    const hit = models.find((m) => re.test(m));
    if (hit) return hit;
  }
  return models[0] ?? null;
}

export const CHEAP_PRICE_PER_MILLION = 0.5;
const EXPENSIVE_MODEL = /\bpro\b|ultra|\bmax\b|k3|opus|large|reasoning|\bplus\b/i;
const CHEAP_MODEL = /\bfree\b|flan|flash|mini|lite|small|\bnano\b|\bair\b|\bcheap\b/i;

/** 默认按免费/低价门禁；用户显式恢复的模型可例外，手动弃用始终优先。 */
export function classifyModel(model, cfg = {}) {
  const id = String(model ?? '').trim();
  if (!id) return { model: id, eligible: false, autoExcluded: false, reason: '未选择模型' };
  if (cleanDisabled(cfg?.disabledModels).includes(id)) return { model: id, eligible: false, autoExcluded: false, reason: '用户已弃用' };
  if (cleanAllowed(cfg?.allowedModels).includes(id)) {
    return { model: id, eligible: true, autoExcluded: false, reason: '用户已允许' };
  }
  if (EXPENSIVE_MODEL.test(id)) return { model: id, eligible: false, autoExcluded: true, reason: '旗舰模型自动排除' };
  const info = cfg?.modelInfo?.[id] ?? {};
  const provider = String(info.provider ?? '').toLowerCase();
  const prices = [Number(info.inputPrice), Number(info.outputPrice)].filter(Number.isFinite);
  const price = prices.length ? Math.max(...prices) : null;
  if (price !== null && price > CHEAP_PRICE_PER_MILLION) return { model: id, eligible: false, autoExcluded: true, reason: '价格高于低价策略' };
  const freeGroup = /^group\//i.test(id) && provider === 'our-free-model';
  const autoCheap = /^auto\/cheap(?:\/|$)/i.test(id);
  const eligible = CHEAP_MODEL.test(id) || freeGroup || provider === 'our-free-model' || autoCheap || price !== null;
  return { model: id, eligible, autoExcluded: !eligible, price,
    reason: eligible ? (freeGroup || provider === 'our-free-model' ? '免费组' : price !== null ? '低价' : '低价模型') : '未标记免费或低价' };
}

export function pickCheapModel(models = [], cfg = {}) {
  const cheap = (Array.isArray(models) ? models : [])
    .filter((m) => classifyModel(m, cfg).eligible);
  if (!cheap.length) return null;
  if (isOmniRoute(cfg)) {
    const auto = cheap.find((m) => /^auto\/cheap(?:\/|$)/i.test(m));
    if (auto) return auto;
  }
  for (const re of [/\bfree\b/i, /flan/i, /flash/i, /mini/i, /lite/i, /small/i, /nano/i, /^group\//i]) {
    const hit = cheap.find((m) => re.test(m));
    if (hit) return hit;
  }
  return cheap[0] ?? null;
}

/** 页面与后台共用的分组策略；自动排除是派生状态，不污染用户手动弃用表。 */
export function modelPolicy(cfg = {}) {
  const current = cfg.model ?? null;
  const models = [...new Set([...(Array.isArray(cfg.models) ? cfg.models : []), ...(current ? [current] : [])])];
  const rows = models.map((m) => classifyModel(m, cfg));
  const currentRow = current ? classifyModel(current, cfg) : null;
  const backgroundModel = pickCheapModel(models, cfg);
  const groups = {
    current: currentRow?.eligible ? [current] : [],
    available: rows.filter((r) => r.eligible && r.model !== current).map((r) => r.model),
    excluded: rows.filter((r) => !r.eligible).map((r) => ({ model: r.model, reason: r.reason, manual: !r.autoExcluded })),
  };
  return { configured: !!cfg.configured, current, currentEligible: !!currentRow?.eligible, backgroundModel,
    canRun: !!cfg.configured && !!backgroundModel,
    reason: !cfg.configured ? '还没接模型' : backgroundModel ? null : '没有可用免费或低价模型，后台已停止',
    groups, autoExcluded: rows.filter((r) => r.autoExcluded).map((r) => r.model),
    allowedModels: cleanAllowed(cfg.allowedModels) };
}

/** 把 fetch 那串 "fetch failed" 翻成人话：真原因藏在 cause 里，得从整条错误链上找。 */
export function describeNetError(e, timeoutMs) {
  if (e?.name === 'AbortError') return `超时（${timeoutMs}ms）`;
  const detail = [e?.cause?.code, e?.cause?.errno, e?.cause?.message, e?.code, e?.message]
    .filter(Boolean).join(' ');
  if (/ECONNREFUSED/i.test(detail)) return '端口没人听（服务没起？）';
  if (/ENOTFOUND|EAI_AGAIN/i.test(detail)) return '域名解析不了（拼写或断网？）';
  if (/CERT|certificate|self.signed|SSL|TLS/i.test(detail)) return 'TLS 握手失败（https/http 搞混了？）';
  if (/ETIMEDOUT/i.test(detail)) return `连接超时（${timeoutMs}ms）`;
  return detail ? detail.slice(0, 140) : '连不上';
}

async function tryEndpoint(ep, apiKey, timeoutMs) {
  let last = null;
  // OmniRoute 刚启动/正在热目录时，/models 偶发 503；隔半秒再试一次，
  // 别把一次抖动当成「key 不被接受」。只对 5xx 重试，401/403 立刻返回。
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(`${ep.baseURL.replace(/\/$/, '')}/models`, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: ctrl.signal,
      });
      if (r.status === 200) {
        const j = await r.json().catch(() => null);
        const catalog = modelCatalog(j);
        return {
          ...ep,
          ok: true,
          models: catalog.models,
          modelInfo: catalog.info,
          flavor: r.headers.get('x-omniroute-route-class') ? 'omni-route' : null,
        };
      }
      last = { ...ep, ok: false, status: r.status, reason: r.status === 401 || r.status === 403 ? 'key 不被这家接受' : `HTTP ${r.status}` };
      if (r.status >= 500 && attempt === 0) { await new Promise((x) => setTimeout(x, 400)); continue; }
      return last;
    } catch (e) {
      last = { ...ep, ok: false, reason: describeNetError(e, timeoutMs) };
      if (attempt === 0 && /ECONNRESET|EAI_AGAIN|ETIMEDOUT/i.test(String(e?.cause?.code ?? ''))) {
        await new Promise((x) => setTimeout(x, 400));
        continue;
      }
      return last;
    } finally {
      clearTimeout(timer);
    }
  }
  return last;
}

/**
 * 只凭一个 key 找它的端点。
 * @returns {Promise<{hit: object|null, tried: object[]}>}
 */
export async function probeEndpoints(apiKey, { endpoints = KNOWN_ENDPOINTS, timeoutMs = 6000 } = {}) {
  // Magpie 发给客户端的网关 key 自带 sk-magpie- 前缀，先试它，别让前面的本机转接器抢答。
  let list = endpoints;
  if (/^sk-magpie-/i.test(String(apiKey ?? '')) && list.some((x) => x.id === 'magpie')) {
    list = [...list].sort((a, b) => (a.id === 'magpie' ? -1 : b.id === 'magpie' ? 1 : 0));
  }
  const tried = [];
  for (const ep of list) {
    const r = await tryEndpoint(ep, apiKey, timeoutMs);
    tried.push(r);
    if (r.ok) return { hit: r, tried };
  }
  return { hit: null, tried };
}

/** 本机 OW Bridge：读它的 api-key，再看端点活没活。 */
export async function detectBridge({ dataDir, timeoutMs = 1500 } = {}) {
  const dir = dataDir ?? bridgeDataDir();
  const keyFile = path.join(dir, 'api-key');
  if (!fs.existsSync(keyFile)) return { ok: false, reason: `没找到 ${keyFile}（OW Bridge 没跑过或没装在这台机器）` };
  const apiKey = fs.readFileSync(keyFile, 'utf8').trim();
  if (!apiKey) return { ok: false, reason: 'api-key 是空的' };
  const ep = KNOWN_ENDPOINTS.find((x) => x.id === 'ow-bridge');
  const r = await tryEndpoint(ep, apiKey, timeoutMs);
  return r.ok ? { ok: true, apiKey, baseURL: r.baseURL, models: r.models, modelInfo: r.modelInfo ?? {}, provider: 'ow-bridge', label: r.label } : { ok: false, reason: r.reason };
}

/** OmniRoute/OpenAI 兼容端点的错误体：优先取 error.message + code，别把整坨 JSON 甩给人。 */
function errorBrief(body) {
  try {
    const j = JSON.parse(body);
    const e = j?.error ?? j;
    const msg = typeof e === 'string' ? e : e?.message;
    const code = typeof e === 'object' ? e?.code : null;
    if (msg) return `${msg}${code ? ` · ${code}` : ''}`.replace(/\s+/g, ' ').slice(0, 240);
  } catch { /* 不是 JSON，退回全文 */ }
  return String(body ?? '').replace(/\s+/g, ' ').slice(0, 240);
}

/**
 * 一次补全调用（补账只需要这个）。
 * @returns {Promise<{text: string, usage: object|null, ms: number}>}
 */
async function chatOnce(cfg, { system, user, maxTokens = 2048, temperature = 0.2, timeoutMs = timeoutFor(cfg, 'chat'), noCache = false, status = null, allowExpensive = false } = {}) {
  if (!cfg?.baseURL || (!cfg?.apiKey && !isLoopbackURL(cfg.baseURL))) throw new LlmError('还没接模型：先跑 convledger llm --key <你的 key>，或 llm --magpie 接本机网关', 0);
  if (!cfg?.model) throw new LlmError('没选模型：加 --model，或先跑 convledger llm --key <key> 让它自动挑', 0);
  if (!allowExpensive && !classifyModel(cfg.model, cfg).eligible) {
    throw new LlmError(`后台模型策略已排除 ${cfg.model}：${classifyModel(cfg.model, cfg).reason}`, 0);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const headers = { 'content-type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) };
    // 探活必须真的打到上游：OmniRoute 的语义缓存会把上次的「通了」原样返回，
    // 模型已经挂了也显示通过。补账不强行关缓存（那是用户的路由设置）。
    if (noCache && isOmniRoute(cfg)) headers['X-OmniRoute-No-Cache'] = 'true';
    const r = await fetch(`${String(cfg.baseURL).replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: user },
        ],
        max_tokens: maxTokens,
        temperature,
        ...(cfg.reasoningEffort && cfg.reasoningEffort !== 'auto' ? { reasoning_effort: cfg.reasoningEffort } : {}),
      }),
      signal: ctrl.signal,
    });
    const body = await r.text();
    if (!r.ok) {
      const brief = errorBrief(body);
      const why = r.status === 401 ? 'key 不对或已失效'
        : r.status === 403 ? '这个 key 没有该模型的权限'
          : r.status === 404 ? `模型 ${cfg.model} 不在这个端点上`
            : r.status === 429 ? '被限流了，稍后再试'
              : r.status === 400 ? '请求被端点拒绝（模型可能不支持这种请求形状）'
                : r.status >= 500 ? '上游服务不可用（模型所在的提供方没配置或暂时故障）'
                  : `HTTP ${r.status}`;
      const hint = isOmniRoute(cfg) && (r.status === 404 || r.status === 429 || r.status >= 500)
        ? '；OmniRoute 的模型目录混着 CLI/网页桥接项，换 auto 或 auto/cheap 试试'
        : '';
      throw new LlmError(`${why}：${brief}${hint}`, r.status);
    }
    let j;
    try { j = JSON.parse(body); } catch { throw new LlmError(`返回的不是 JSON：${body.slice(0, 200)}`, 0); }
    const content = j?.choices?.[0]?.message?.content;
    const text = typeof content === 'string'
      ? content
      : Array.isArray(content) ? content.map((p) => (typeof p === 'string' ? p : p?.text ?? '')).join('') : null;
    if (typeof text !== 'string') throw new LlmError(`返回里没有 choices[0].message.content：${body.slice(0, 200)}`, 0);
    const ms = Date.now() - t0;
    return { text, usage: j?.usage ?? null, ms };
  } catch (e) {
    if (e instanceof LlmError) throw e;
    // 连接级失败（超时/拒连/解析）：同一端点其余模型不必再逐个等超时。
    const err = new LlmError(`连不上 ${cfg.baseURL}：${describeNetError(e, timeoutMs)}`, 0);
    err.net = true;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function endpointLabel(cfg = {}) {
  if (cfg.label) return String(cfg.label).slice(0, 80);
  if (cfg.provider) return String(cfg.provider).slice(0, 80);
  try { return new URL(cfg.baseURL).host; } catch { return '未知接口'; }
}

function modelRank(model, cfg, health) {
  const seen = health?.[model];
  const score = seen?.ok ? 0 : seen ? 20 : 10;
  const cheap = pickCheapModel(cfg.models ?? [], cfg);
  return score + (model === cfg.model ? -2 : 0) + (model === cheap ? -1 : 0);
}

/** 当前接口优先，再按钥匙串顺序；每个接口内部最近成功模型优先。 */
export function connectionCandidates(cfg = {}, { allowExpensive = false, health = {} } = {}) {
  const ring = Array.isArray(cfg.savedKeys) ? cfg.savedKeys : [];
  const conns = [];
  const seenConn = new Set();
  for (const c of [cfg, ...ring]) {
    if (!c?.baseURL || (!c.apiKey && !isLoopbackURL(c.baseURL))) continue;
    const id = `${String(c.baseURL).replace(/\/$/, '')}\n${c.apiKey || ''}`;
    if (seenConn.has(id)) continue;
    seenConn.add(id);
    const policy = {
      ...c,
      label: c.label ?? ring.find((x) => sameConn(x, c))?.label,
      disabledModels: cfg.disabledModels,
      allowedModels: cfg.allowedModels,
    };
    const models = [...new Set([c.model, ...(Array.isArray(c.models) ? c.models : [])].filter(Boolean))];
    const eligible = models.filter((m) => allowExpensive ? !cleanDisabled(policy.disabledModels).includes(m) : classifyModel(m, policy).eligible);
    eligible.sort((a, b) => modelRank(a, policy, health) - modelRank(b, policy, health) || String(a).localeCompare(String(b)));
    if (eligible.length) conns.push({ cfg: { ...policy, model: eligible[0] }, models: eligible, endpoint: endpointLabel(policy) });
  }
  return conns;
}

function withdrawnModel(status, message) {
  return status === 404 || /model.{0,60}(not found|not exist|not served|removed|offline|disabled|switched off)|(?:not found|not exist|not served|removed|offline|disabled|switched off).{0,60}model/i.test(message);
}

/** 一次补全调用：故障自动跨模型、跨已保存接口切换；只记录最终结果与完整尝试摘要。 */
export async function chat(cfg, { system, user, maxTokens = 2048, temperature = 0.2, timeoutMs = timeoutFor(cfg, 'chat'), noCache = false, status = null, allowExpensive = false, record = true } = {}) {
  if (!cfg?.baseURL || (!cfg.apiKey && !isLoopbackURL(cfg.baseURL))) throw new LlmError('还没接模型：先跑 convledger llm --key <你的 key>，或 llm --magpie 接本机 Magpie 网关', 0);
  if (!cfg.model) throw new LlmError('没选模型：加 --model，或先跑 convledger llm --key <key> 让它自动挑', 0);
  const health = status?.root ? (readLlmStatus(status.root).models ?? {}) : {};
  const conns = connectionCandidates(cfg, { allowExpensive, health });
  if (!conns.length) {
    const decision = classifyModel(cfg.model, cfg);
    throw new LlmError(`后台模型策略已排除 ${cfg.model}：${decision.reason}`, 0);
  }
  const started = Date.now();
  const attempts = [];
  const pool = { endpoints: conns.length, models: conns.reduce((n, c) => n + c.models.length, 0) };
  const skipped = new Map();
  for (const conn of conns) {
    let endpointDown = false;
    let triedHere = 0;
    for (const model of conn.models) {
      triedHere++;
      const one = { ...conn.cfg, model };
      const t0 = Date.now();
      try {
        const r = await chatOnce(one, { system, user, maxTokens, temperature, timeoutMs, noCache, allowExpensive });
        attempts.push({ endpoint: conn.endpoint, model, ok: true, status: 200, ms: r.ms });
        if (record && status?.root) recordLlmCall(status.root, { ok: true, ms: Date.now() - started,
          model, endpoint: conn.endpoint, purpose: status.purpose || '补账', attempts });
        return { ...r, model, endpoint: conn.endpoint, attempts };
      } catch (e) {
        const message = String(e?.message ?? e);
        attempts.push({ endpoint: conn.endpoint, model, ok: false, status: Number(e?.status) || 0,
          ms: Date.now() - t0, withdrawn: withdrawnModel(e?.status, message), error: message.slice(0, 300) });
        if (e?.net) endpointDown = true;
      }
      // 端点本身连不上时换下一个接口，别把几十个模型逐个耗满超时。
      if (endpointDown) break;
    }
    if (endpointDown && triedHere < conn.models.length) skipped.set(conn.endpoint, conn.models.length - triedHere);
  }
  const failed = attempts.filter((a) => !a.ok);
  const withdrawn = [...new Set(failed.filter((a) => a.withdrawn).map((a) => a.model))];
  const summary = conns.map((c) => {
    const rows = failed.filter((a) => a.endpoint === c.endpoint);
    const skip = skipped.get(c.endpoint) || 0;
    const tail = skip ? `（接口连不上，其余 ${skip} 个模型未试）` : '';
    return `${c.endpoint}：${rows.map((a) => `${a.model}（${a.error}）`).join('；') || '没有合格模型'}${tail}`;
  }).join('｜');
  const message = `所有已接接口均不可用，已尝试 ${failed.length} 个模型${withdrawn.length ? `，${withdrawn.length} 个已撤回：${withdrawn.join('、')}` : ''}。${summary}`.slice(0, 1800);
  const error = new LlmError(message, 0);
  error.attempts = attempts;
  error.withdrawn = withdrawn;
  if (record && status?.root) recordLlmCall(status.root, { ok: false, ms: Date.now() - started,
    model: cfg.model, endpoint: endpointLabel(cfg), purpose: status.purpose || '补账', error: message, attempts, pool });
  throw error;
}

/** `llm --test` 的探活：一条极短的请求；显式测试可探昂贵模型，也可跨模型/接口。
 *  narrow=true 表示只测某一条已存 Key，失败不替全局宣布断供。 */
export async function testLlm(cfg, { timeoutMs = timeoutFor(cfg, 'test'), status = null, narrow = false } = {}) {
  const t0 = Date.now();
  try {
    const r = await chat(cfg, { user: '回复两个字：通了', maxTokens: 16, temperature: 0, timeoutMs, noCache: true, allowExpensive: true, status, record: false });
    const reply = String(r.text).trim().slice(0, 40);
    // 显式测试允许探昂贵模型，但要把「它不在后台策略内」如实带出去，
    // 否则页面会显示「通了」，后台却照样停。
    const eligible = classifyModel(r.model, cfg).eligible;
    if (status?.root) recordLlmCall(status.root, { ok: true, ms: Date.now() - t0, model: r.model,
      endpoint: r.endpoint, purpose: '测试', reply, attempts: r.attempts, eligible });
    return { ...r, reply, eligible };
  } catch (e) {
    if (status?.root) recordLlmCall(status.root, { ok: false, ms: Date.now() - t0,
      model: cfg.model, endpoint: endpointLabel(cfg), purpose: '测试', error: String(e?.message ?? e),
      attempts: Array.isArray(e.attempts) ? e.attempts : [], narrow });
    throw e;
  }
}
