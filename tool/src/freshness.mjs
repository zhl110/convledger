import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const FRESHNESS_STATES = ['fresh', 'refreshing', 'stale', 'failed', 'source-unreadable', 'worker-failed'];

export function freshness({ state = 'fresh', generatedAt = new Date().toISOString(), lastSuccessAt = null, error = null } = {}) {
  return { state, generatedAt, lastSuccessAt, error };
}

export function freshnessError(error, code = 'read-failed') {
  if (!error) return null;
  return { code: error.code || code, message: String(error.message ?? error).split('\n')[0] };
}

export function failureFreshnessState(error, { worker = false } = {}) {
  const code = String(error?.code || '');
  if (['ENOENT', 'EACCES', 'EPERM', 'source-unreadable'].includes(code)) return 'source-unreadable';
  if (worker) return 'worker-failed';
  return 'failed';
}

export function cacheIdentity(root, scope = '') {
  let key = path.resolve(root);
  try { key = fs.realpathSync(key); } catch { /* 目录尚未创建时仍用规范化路径 */ }
  return `${key}\0${scope}`.replace(/\\/g, '/');
}

export function contentSignature(files) {
  const parts = files.map((file) => {
    const full = path.resolve(file);
    try {
      const raw = fs.readFileSync(full);
      return `${full}:${crypto.createHash('sha256').update(raw).digest('hex')}`;
    } catch (error) {
      return `${full}:missing:${error.code || 'unreadable'}`;
    }
  });
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}
