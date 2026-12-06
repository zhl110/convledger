// hub 请求留痕的收敛版（2026-12-05）。
//
// 旧做法是每个请求同步 appendFileSync 一行、文件永不轮转：21 天写了 21 万行 / 16.9MB，
// 每一行都挂在主线程事件循环上（看板 5s 轮询 + 画布 4s 轮询全天跑）。
//
// 现在的口径：
//   - 全记：403（门禁）、非 GET（写操作）、非 200（故障）——排查门禁与启动问题的原始价值保住；
//   - 采样：正常 GET 按 1/sampleEvery 留一行，节奏信息还在，量不再随轮询线性涨；
//   - 有界：超过 maxBytes 轮转成 .1（覆盖旧 .1），文件永远不超过 maxBytes 的两倍。
// 留痕格式不变：只记路径与钥匙来源位，不记 token 本身。
import fs from 'node:fs';
import path from 'node:path';

export function createRequestLog(file, { maxBytes = 2 * 1024 * 1024, sampleEvery = 50 } = {}) {
  let seq = 0;
  return function requestLog(line, { status = 200, method = 'GET' } = {}) {
    try {
      const always = method !== 'GET' || status !== 200;
      if (!always && (seq % sampleEvery) !== 0) { seq++; return; }
      seq++;
      try {
        if (fs.statSync(file).size > maxBytes) fs.renameSync(file, `${file}.1`);
      } catch { /* 首次还没有文件，正好 */ }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, line.endsWith('\n') ? line : `${line}\n`);
    } catch { /* 留痕失败不影响服务 */ }
  };
}
