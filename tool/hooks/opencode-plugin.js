// convledger · OpenCode 插件（V2 形状；由 tool/hooks/install.mjs 安装到 ~/.config/opencode/plugins/）
//
// OpenCode 2.x 只认 V2 插件：default export 一个 Plugin.define({ id, setup(ctx) })，
// 旧的「命名导出返回 hook 字典」形状在 2.x 里**不会被激活**（真机探针实测：只有 module-eval，没有 setup）。
// 本插件只做转发，判据/去重/闸门全在 hooks/opencode.mjs：
//   ctx.session.hook('compaction')  → brief 推进压缩请求的系统提示（拿不到账本就一个字不注）
//   定时器（setup 里）             → 主动把前台补账队列的 brief 取走，注入**常驻补账会话**；
//                                     不用用户先发一条消息把 brief 带进来（2026-12-03 用户定）
//   session.execution.succeeded     → 队列偶有漏网则补注入；队列空则收口（落 idle + B1 复查）；
//                                     再查后台模型策略派自身 closeout
// 注意：session.idle 是 TUI 事件，插件订阅的是服务端公共事件流，收不到它。
import { Plugin } from '@opencode/plugin';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CLI = (globalThis.process && globalThis.process.env && globalThis.process.env.CONVLEDGER_HOOK_CLI)
  || '__CONVLEDGER_CLI__';
const MAIN = (globalThis.process && globalThis.process.env && globalThis.process.env.CONVLEDGER_CLI)
  || '__CONVLEDGER_MAIN__';
const NODE = (globalThis.process && globalThis.process.env && globalThis.process.env.CONVLEDGER_NODE) || 'node';
const TOOL_ROOT = path.posix.dirname(path.posix.dirname(MAIN.replace(/\\/g, '/')));
const CLAIM_DIR = `${TOOL_ROOT}/out/state/opencode-dispatch`;
const DISPATCH_GAP_MS = 10 * 60 * 1000;
// 常驻补账轮询：每 15 秒看一次队列。取单是 rename 原子的，多个插件实例同时抢也只有一份注入。
const BK_POLL_MS = Math.max(2000, Number(process.env.CONVLEDGER_BK_POLL_MS) || 15000);

function call(args, entry = CLI) {
  return new Promise((resolve) => {
    try {
      execFile(NODE, [entry, ...args], { timeout: 90000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        resolve(err ? '' : String(stdout || '').trim());
      });
    } catch { resolve(''); }
  });
}
const trace = (row) => {
  try {
    const file = process.env.CONVLEDGER_HOOK_LOG || '__CONVLEDGER_LOG__';
    fs.appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), origin: 'opencode', ...row }) + '\n');
  } catch { /* 留痕失败不拖垮宿主 */ }
};

/** 跨插件实例的派活闸门。后台 service 与每个 TUI/CLI 会各加载一份插件，进程内 Map
 *  挡不住「同一个 execution.succeeded 被两个实例各派一次」（真机留痕成对出现）。
 *  10 分钟分桶 + wx 原子建文件：抢到文件的那一份才有权派，跨进程天然互斥。 */
function claimDispatch(sid) {
  try {
    fs.mkdirSync(CLAIM_DIR, { recursive: true });
    const bucket = Math.floor(Date.now() / DISPATCH_GAP_MS);
    const safe = String(sid).replace(/[^\w.-]/g, '_');
    const fd = fs.openSync(`${CLAIM_DIR}/${safe}.${bucket}`, 'wx');
    fs.writeSync(fd, new Date().toISOString());
    fs.closeSync(fd);
    for (const f of fs.readdirSync(CLAIM_DIR)) {   // 清掉过期分桶，别让状态目录涨
      const m = /\.(\d+)$/.exec(f);
      if (m && Number(m[1]) < bucket - 1) { try { fs.rmSync(`${CLAIM_DIR}/${f}`, { force: true }); } catch { /* 下次再清 */ } }
    }
    return true;
  } catch (e) {
    if (e && e.code === 'EEXIST') return false;
    return true;   // 状态目录写不了就别拦正常派活
  }
}

/** 常驻补账会话：只在第一次（还没登记时）建一段，多实例抢一个落盘锁，
 *  抢到的创建并 pin，其余实例下一轮 get 到同一个 id 直接用。 */
function claimResident() {
  try {
    fs.mkdirSync(CLAIM_DIR, { recursive: true });
    const f = `${CLAIM_DIR}/bk-resident.lock`;
    const fd = fs.openSync(f, 'wx');
    fs.writeSync(fd, new Date().toISOString());
    fs.closeSync(fd);
    return true;
  } catch (e) {
    if (e && e.code === 'EEXIST') return false;
    return true;   // 锁写不了就让它试，失败再清
  }
}

/** 后台只走 ConvLedger 自己的免费/低价模型，不复制源会话的昂贵模型。 */
function startBackend(sid) {
  try {
    const child = spawn(NODE, [MAIN, 'closeout', '--session', sid, '--host', 'opencode'],
      { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', (e) => trace({ event: 'opencode.closeout', session: sid, action: 'spawn-failed', error: String(e?.message ?? e) }));
    child.unref();
    trace({ event: 'opencode.closeout', session: sid, action: 'dispatch-backend' });
  } catch (e) {
    trace({ event: 'opencode.closeout', session: sid, action: 'spawn-failed', error: String(e?.message ?? e) });
  }
}

const definition = {
  id: 'convledger',
  async setup(ctx) {
    // 1) 压缩边界：把「第一跳」推进压缩摘要的系统提示；CLI 输出为空就什么都不加。
    try {
      await ctx.session.hook('compaction', async (event) => {
        const sid = event && event.sessionID;
        if (!sid) return;
        const text = await call(['brief', '--session', sid]);
        if (text && Array.isArray(event.system)) event.system.push({ type: 'text', text });
      });
    } catch (e) {
      trace({ event: 'opencode.setup', action: 'compaction-register-failed', error: String(e?.message ?? e).split('\n')[0] });
    }

    // 2) 一轮结束：有合格后台模型时，派 ConvLedger 自身循环写账，不占用当前对话。
    try {
      await ctx.tool.hook('execute.after', async (event) => {
        const meta = event?.result?.metadata || {};
        const exit = Number(meta.exit);
        const failed = event?.status === 'error' || (Number.isFinite(exit) && exit !== 0);
        if (!failed) return;
        const tool = String(event?.tool || 'tool');
        const input = event?.input || {};
        const command = String(input.command || input.cmd || '').slice(0, 300);
        const text = String(event?.error?.message
          || (event?.result?.output && typeof event.result.output === 'object' ? JSON.stringify(event.result.output) : event?.result?.output)
          || event?.result?.content || `exit ${Number.isFinite(exit) ? exit : '?'}`).slice(0, 512);
        const entry = {
          session: event?.sessionID || null,
          host: 'opencode',
          tool, command,
          category: 'tool_error',
          headline: `opencode · ${tool}${command ? ' · ' + command : ''}：exit ${Number.isFinite(exit) ? exit : '?'}`,
          excerpt: text,
        };
        await new Promise((resolve) => {
          try {
            const cwd = ctx.location?.directory || process.cwd();
            const child = spawn(NODE, [MAIN, 'mistake', '--record', '-', '--json'], { cwd, windowsHide: true });
            let out = '', err = '';
            child.stdout.on('data', (d) => { out += d; });
            child.stderr.on('data', (d) => { err += d; });
            child.on('close', (code) => { trace({ event: 'opencode.tool', action: 'capture', tool, exit, cwd, code }); resolve(); });
            child.on('error', (e) => { trace({ event: 'opencode.tool', action: 'capture-error', tool, exit, cwd, error: String(e?.message ?? e) }); resolve(); });
            child.stdin.end(JSON.stringify({ entries: [entry] }));
          } catch (e) { trace({ event: 'opencode.tool', action: 'spawn-failed', error: String(e?.message ?? e) }); resolve(); }
        });
      });
    } catch (e) {
      trace({ event: 'opencode.setup', action: 'tool-hook-register-failed', error: String(e?.message ?? e).split('\n')[0] });
    }
    const inFlight = new Set();   // 同一实例内防并发；跨实例去重交给 claimDispatch 的落盘分桶
    const controller = new AbortController();

    // 常驻补账：不靠用户先发消息触发 execution.succeeded，插件自己定时把队列里的 brief
    // 注入常驻会话。取单走 pump（rename 原子），多实例/事件路径撞上也不会注入两次。
    // 会话是 OpenCode 自己的，用 OpenCode 自己的登录态和 Zen 额度——不是 headless 代跑。
    const pollBookkeeper = async () => {
      if (controller.signal.aborted) return;
      let worker = await call(['bookkeeper-worker', 'get']);
      if (!worker) {
        // 还没有常驻会话：建一段专用的，pin 住，之后一直复用
        if (!claimResident()) return;
        try {
          let s;
          try { s = await ctx.session.create({ title: 'ConvLedger · 前台补账', location: { directory: ctx.location.directory } }); }
          catch { s = await ctx.session.create({ title: 'ConvLedger · 前台补账' }); }
          worker = s && (s.id || s.sessionID);
          if (worker) {
            await call(['bookkeeper-worker', 'pin', '--session', worker]);
            trace({ event: 'opencode.bookkeeper', session: worker, action: 'resident-create' });
          }
        } catch (e) {
          trace({ event: 'opencode.bookkeeper', action: 'resident-create-failed', error: String(e?.message ?? e).split('\n')[0] });
          return;
        }
        if (!worker) return;
      }
      // 会话被用户删了：清掉登记，下轮重建，别一直对着不存在的 id 注入
      try { await ctx.session.get({ sessionID: worker }); }
      catch {
        await call(['bookkeeper-worker', 'clear']);
        trace({ event: 'opencode.bookkeeper', session: worker, action: 'resident-gone' });
        return;
      }
      const bk = await call(['pump', '--session', worker]);
      if (!bk) return;
      try {
        await ctx.session.prompt({ sessionID: worker, text: bk, delivery: 'queue' });
        trace({ event: 'opencode.bookkeeper', session: worker, action: 'resident-inject', chars: bk.length });
      } catch (e) {
        trace({ event: 'opencode.bookkeeper', session: worker, action: 'resident-inject-failed', error: String(e?.message ?? e).split('\n')[0] });
        await call(['bookkeeper-abort', '--session', worker]);
      }
    };
    const bkTimer = setInterval(() => { void pollBookkeeper().catch((e) => {
      trace({ event: 'opencode.bookkeeper', action: 'poll-failed', error: String(e?.message ?? e).split('\n')[0] });
    }); }, BK_POLL_MS);
    void pollBookkeeper();   // 启动即轮询一次，不等 15 秒

    void (async () => {
      try {
        const types = ['session.execution.succeeded', 'session.execution.interrupted'];
        for await (const event of ctx.event.subscribe({ types, signal: controller.signal })) {
          const sid = event && event.data && event.data.sessionID;
          if (!sid || inFlight.has(sid)) continue;
          inFlight.add(sid);
          try {
            // 前台补账：把源会话投进队列的 brief 注入**当前这段可见会话**，用 OpenCode Zen
            // 自己的登录态/额度执行。绝不 opencode run 代跑——那是中转代理，会触发风控。
            const bk = await call(['bookkeeper', '--session', sid]);
            if (bk) {
              try {
                await ctx.session.prompt({ sessionID: sid, text: bk, delivery: 'queue' });
                trace({ event: 'opencode.bookkeeper', session: sid, action: 'front-inject', chars: bk.length });
              } catch (e) {
                trace({ event: 'opencode.bookkeeper', session: sid, action: 'inject-failed', error: String(e?.message ?? e).split('\n')[0] });
              }
            } else {
              // 队列已空：这段会话若正是接单的补账工，收口（idle + B1 复查）。
              // 没有这一步，补账做完了状态还挂在 running，面板假「正在补」、新欠项被挡。
              await call(['bookkeeper-finish', '--session', sid]);
            }
            const raw = await call(['model-policy', '--json'], MAIN);
            let policy = null;
            try { policy = JSON.parse(raw || 'null'); } catch { /* 读不到就按不可用处理 */ }
            if (!policy || !policy.canRun) {
              trace({ event: 'opencode.closeout', session: sid, action: 'skip-no-cheap-model', reason: policy?.reason || '模型策略不可读' });
              continue;
            }
            if (!claimDispatch(sid)) {
              trace({ event: 'opencode.closeout', session: sid, action: 'throttled' });
              continue;
            }
            startBackend(sid);

          } catch (e) {
            trace({ event: 'opencode.closeout', session: sid, action: 'dispatch-failed', error: String(e?.message ?? e).split('\n')[0] });
          } finally {
            inFlight.delete(sid);
          }
        }
      } catch (e) {
        if (!controller.signal.aborted) trace({ event: 'opencode.setup', action: 'subscribe-failed', error: String(e?.message ?? e).split('\n')[0] });
      }
    })();

    trace({ event: 'opencode.plugin', action: 'ready' });
    return () => { clearInterval(bkTimer); controller.abort(); };
  },
};

export default Plugin.define(definition);
