import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const HOST_STATES = ['off', 'partial', 'installed', 'failed', 'outdated', 'running-old'];
export const HOST_STATE_LABELS = {
  off: '未连接',
  partial: '部分接入',
  installed: '已连接',
  failed: '连接失败',
  outdated: '版本过期',
  'running-old': '运行旧版',
};

export const integrationReceiptsFile = (root) => path.join(path.resolve(root, '..'), 'state', 'integration-receipts.json');

export function sanitizeIntegrationOutput(value, limit = 4000) {
  let text = String(value ?? '');
  text = text.replace(/\u001b\[[0-9;]*m/g, '');
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[已脱敏]');
  text = text.replace(/([?&](?:token|key|api_key|secret|auth)=)[^&\s]*/gi, '$1[已脱敏]');
  text = text.replace(/(\b(?:api[_-]?key|token|secret|password|authorization)\b\s*[:=]\s*)[^\s,;]+/gi, '$1[已脱敏]');
  text = text.replace(/(https?:\/\/)[^/\s:@]+:[^/\s@]+@/gi, '$1[已脱敏]@');
  const truncated = text.length > limit;
  return { text: truncated ? text.slice(-limit) : text, truncated };
}

function readReceipts(root) {
  try {
    const doc = JSON.parse(fs.readFileSync(integrationReceiptsFile(root), 'utf8'));
    if (doc?.schema === 1 && doc.hosts && typeof doc.hosts === 'object') return doc;
  } catch { /* 没有回执或文件损坏都不阻断状态读取 */ }
  return { schema: 1, hosts: {} };
}

export function latestIntegrationReceipt(root, client) {
  return readReceipts(root).hosts[String(client || '')] || null;
}

export function recordIntegrationReceipt(root, receipt) {
  const doc = readReceipts(root);
  const next = {
    ...receipt,
    schema: 1,
    operationId: receipt.operationId || crypto.randomUUID(),
    startedAt: receipt.startedAt || new Date().toISOString(),
    finishedAt: receipt.finishedAt || new Date().toISOString(),
    steps: (receipt.steps || []).map((step) => {
      const output = sanitizeIntegrationOutput(step.output ?? step.out ?? '');
      const error = sanitizeIntegrationOutput(step.error ?? '');
      return {
        ...step,
        name: step.name || step.layer || step.script || '步骤',
        ok: !!step.ok,
        exitCode: Number.isInteger(step.exitCode) ? step.exitCode : (step.code ?? null),
        output: output.text,
        outputTruncated: output.truncated,
        error: error.text,
        errorTruncated: error.truncated,
      };
    }),
  };
  doc.hosts[String(receipt.host || receipt.client || '')] = next;
  const file = integrationReceiptsFile(root);
  const tmp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, file);
  } finally {
    try { fs.rmSync(tmp, { force: true }); } catch { /* 已 rename */ }
  }
  return next;
}

export function deriveHostState({ layers = {}, required = [], receipt = null, version = null, ignoreReceipt = false } = {}) {
  if (!ignoreReceipt && receipt?.state === 'failed') {
    const failed = (receipt.steps || []).find((s) => !s.ok);
    return { state: 'failed', detail: failed ? `${failed.name} 失败（退出码 ${failed.exitCode ?? '未知'}）` : '最近一次连接操作失败' };
  }
  if (version?.state === 'running-old') return { state: 'running-old', detail: version.detail || 'Hub 启动早于最新源码' };
  if (version?.state === 'outdated') return { state: 'outdated', detail: version.detail || '部署或 Skill 水位过期' };
  const keys = required.length ? required : Object.keys(layers);
  const installed = keys.filter((k) => layers[k]?.installed).length;
  if (!installed) return { state: 'off', detail: '没有检测到 Hook / MCP / Skill 安装证据' };
  if (installed < keys.length) return { state: 'partial', detail: `已接入 ${installed}/${keys.length} 层：${keys.filter((k) => !layers[k]?.installed).join(' / ')} 未接入` };
  if (!ignoreReceipt && receipt?.state !== 'success') return { state: 'partial', detail: '安装证据齐全，但还没有成功的接入回执' };
  return { state: 'installed', detail: 'Hook / MCP / Skill 均已接入' };
}
