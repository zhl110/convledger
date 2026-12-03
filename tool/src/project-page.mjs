// 项目工作台：连续缩放（滑杆 / Ctrl+滚轮）叠在四档表达层之上；依赖用 SVG 箭头画。
// 只读、无框架。数据只有一份：progress-state.json → projectView。
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 项目页的“空状态”：任务状态还没生成（或这个键在本机没有会话）。
 *  这里不返回纯文本 404——从画布点过来的人需要知道为什么空、下一步做什么、怎么回去。 */
export function projectEmptyHtml({ key = '', name = '', cwd = '', sessions = [], known = true, error = '', cli = '' } = {}) {
  const newest = sessions[0] ?? null;
  const tool = cli ? `node "${String(cli).replace(/\\/g, '/')}"` : 'convledger';
  const cmd = `${tool} sync --prepare --project ${key}${newest ? ` --session ${newest.sid8}` : ' --session <会话前8位>'}`;
  const rows = sessions.slice(0, 6).map((s) => `<li><a href="/s/${encodeURIComponent(s.id)}/">${esc(s.title || s.sid8 || s.id)}</a>`
    + `<span class="meta">${esc(s.runner || '')} · ${esc(String(s.sid8 || '').slice(0, 8))}${s.live ? ' · <b class="live">在写</b>' : ''}</span></li>`).join('');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name || key)} · 还没有任务状态</title>
<style>
:root{--line:#e3e7ee;--muted:#5b6775;--accent:#1f5fa8;--bg:#f6f7f9}
body{margin:0;background:var(--bg);color:#1c2430;font:15px/1.6 "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif}
a{color:var(--accent)}
.bar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:10px 22px;background:#fff;border-bottom:1px solid var(--line);flex-wrap:wrap}
.brandmark{display:inline-block;width:20px;height:20px;background:currentColor;-webkit-mask:url('/icon-small.svg') center/contain no-repeat;mask:url('/icon-small.svg') center/contain no-repeat}
.bar a{color:var(--accent);text-decoration:none}.bar a:hover{text-decoration:underline}
.bar a.back-session{border:1px solid var(--line);border-radius:7px;padding:3px 10px;font-weight:600}
.bar b{font-size:16px}.rev{color:var(--muted);font-size:12px}
main{max-width:860px;margin:0 auto;padding:22px 22px 44px}
.card{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px 22px;margin-bottom:14px}
h1{font-size:20px;margin:0 0 6px}
.lead{color:#3a4552;margin:0 0 12px}
.kv{display:grid;grid-template-columns:88px 1fr;gap:4px 12px;color:#3a4552;font-size:14px;margin:10px 0 4px}
.kv dt{color:var(--muted)}.kv dd{margin:0;word-break:break-all}
ol{margin:10px 0 0;padding-left:20px}ol li{margin:4px 0}
pre{background:#f3f5f8;border:1px solid var(--line);border-radius:8px;padding:10px 12px;overflow:auto;font-size:13px;margin:8px 0}
button{border:1px solid var(--line);background:#fff;border-radius:7px;padding:3px 10px;cursor:pointer;font-size:13px;color:#3a4552}
button:hover{border-color:var(--accent);color:var(--accent)}
.acts{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
.acts a,.acts button{display:inline-block;border:1px solid var(--line);background:#fff;border-radius:8px;padding:6px 14px;text-decoration:none;font-weight:600;color:var(--accent)}
.acts a.primary{background:var(--accent);border-color:var(--accent);color:#fff}
ul.sess{margin:6px 0 0;padding-left:18px}ul.sess li{margin:4px 0}
.meta{color:var(--muted);font-size:12px;margin-left:8px}.live{color:#1f7a4d}
.err{color:#8a5a0e;background:#fdf3e3;border:1px solid #edd0a4;border-radius:8px;padding:8px 12px;font-size:13px}
body.embed .bar{display:none}
</style></head><body>
<script>if(new URLSearchParams(location.search).get('embed')==='1')document.body.classList.add('embed');</script>
<div class="bar"><span class="brandmark" aria-hidden="true"></span><b>项目工作台</b><span class="rev">${esc(key)}</span>
<a class="back-session" id="back" hidden>← 返回会话</a><a href="/" style="margin-left:auto">会话库</a></div>
<main>
<div class="card">
<h1>${known ? '这个项目还没有任务状态' : '没有这个项目'}</h1>
<p class="lead">${known
    ? '会话画布和账本已经有了，但项目任务表要跑一次收尾同步才会生成——它不是按会话自动建的。'
    : `项目按工作目录归组。这个键（${esc(key)}）在本机没有对应会话：换一个入口，或先打开会话库。`}</p>
${error ? `<p class="err">状态文件读不了：${esc(error)}</p>` : ''}
<dl class="kv">
  <dt>项目</dt><dd>${esc(name || key)}</dd>
  ${cwd ? `<dt>工作目录</dt><dd>${esc(cwd)}</dd>` : ''}
  <dt>会话</dt><dd>${sessions.length ? `${sessions.length} 段` : '没有'}</dd>
</dl>
${known ? `<ol>
<li>在对应会话里让 agent 跑下面这条（它会冻结素材并给出回执）：</li>
</ol>
<pre id="cmd">${esc(cmd)} <button id="copy" type="button">复制</button></pre>
<ol start="2">
<li>按素材更新任务（结果 / 欠项 / 验收）与处置，再 <code>sync --put</code>。</li>
<li>刷新本页，任务表与经验就会出现。</li>
</ol>` : ''}
${rows ? `<p style="margin:14px 0 0"><b>这个项目里的会话</b></p><ul class="sess">${rows}</ul>` : ''}
<div class="acts">
<a class="primary" id="back2" href="${newest ? `/s/${encodeURIComponent(newest.id)}/` : '/'}"${newest ? '' : ' hidden'}>← 返回会话</a>
<a href="/">打开会话库</a>
</div>
</div>
</main>
<script>
(function () {
  function safe(p) { return typeof p === 'string' && /^\\/s\\/[^\\/]+\\//.test(p) ? p : ''; }
  var from = safe(new URLSearchParams(location.search).get('from'));
  var back = document.getElementById('back'), back2 = document.getElementById('back2');
  if (from) {
    var cut = from.indexOf('#'), hash = cut >= 0 ? from.slice(cut) : '';
    var path = cut >= 0 ? from.slice(0, cut) : from;
    back.hidden = false; back.href = path + hash;
    back2.href = path + hash;
  }
  var btn = document.getElementById('copy');
  if (btn) btn.addEventListener('click', function () {
    var t = document.getElementById('cmd').textContent.replace('复制', '').trim();
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () {
      btn.textContent = '已复制'; setTimeout(function () { btn.textContent = '复制'; }, 1600);
    }, function () { btn.textContent = '手动选上面那条'; });
  });
})();
</script>
</body></html>`;
}

export function projectPageHtml(view, { name = '', key = '', at = new Date(), live = null, insights = null, context = null, contextCache = null, portrait = null } = {}) {
  const data = JSON.stringify({ view: { ...view, insights }, name, key, at: at.toISOString(), live, context, contextCache, portrait }).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name || key)} · 工作台</title>
<style>
:root{--line:#e3e7ee;--muted:#5b6775;--accent:#1f5fa8;--bg:#f6f7f9;--panel:#fff;--text:#1c2430;--soft:#f7f9fc}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif}
a{color:var(--accent)}
.bar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:12px;padding:10px 22px;background:var(--panel);border-bottom:1px solid var(--line);flex-wrap:wrap}
.project-nav{display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:thin}
.project-nav button{flex:none;border:1px solid transparent;background:transparent;border-radius:7px;padding:4px 10px;cursor:pointer;font:inherit;font-size:13px;color:var(--muted)}
.project-nav button:hover{color:var(--accent);background:var(--soft)}
.project-nav button[aria-current="page"]{border-color:var(--line);background:var(--soft);color:var(--accent);font-weight:600}
.context-state{flex:1 1 180px;color:var(--muted);font-size:12px;min-width:0;overflow-wrap:anywhere}
.context-state.bad{color:#a33}
.context-state button{margin-left:8px;padding:1px 8px;color:inherit;border-color:currentColor;flex:none}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:16px 18px;margin-bottom:14px;min-width:0}
.panel[hidden]{display:none}
.panel>h2{font-size:15px;margin:0 0 10px}
.ctxbanner{border:1px solid #c58a1a;background:#fdf3e3;color:#8a5a0e;border-radius:8px;padding:8px 12px;margin:0 0 12px;font-size:13px}
.ctxbanner.bad{border-color:#a33;background:#fbeaea;color:#a33}
.ctxsection{margin:12px 0 0}.ctxsection:first-child{margin-top:0}
.ctxsection h3{font-size:13px;color:var(--muted);margin:0 0 5px;font-weight:600}
.ctxline{font-size:14px;margin:4px 0;overflow-wrap:anywhere}
.source-ref{border:0;background:transparent;color:var(--accent);padding:0 3px;cursor:pointer;font:inherit;font-size:11px;vertical-align:baseline}
.ctxempty{color:var(--muted);font-size:13px;margin:5px 0}
.ctxcmd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0 12px}
.ctxcmd code{background:var(--soft);border:1px solid var(--line);border-radius:7px;padding:5px 8px;overflow-wrap:anywhere}
.ctxcmd button{border:1px solid var(--line);background:var(--panel);border-radius:7px;padding:4px 10px;cursor:pointer;color:var(--accent)}
.ctxgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ctxcard{border:1px solid var(--line);border-radius:8px;padding:10px 12px;min-width:0;overflow-wrap:anywhere}
.ctxcard b{display:block;font-size:13px}.ctxcard span{color:var(--muted);font-size:12px}
.source-item{border-top:1px solid var(--line);padding:9px 0;overflow-wrap:anywhere}
.source-item:first-of-type{border-top:0}
.source-head{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.source-id{font-weight:700;color:var(--accent)}
.source-kind,.source-basis{color:var(--muted);font-size:12px}
.source-anchor{display:block;font-family:Consolas,monospace;font-size:12px;margin-top:3px;color:var(--text);overflow-wrap:anywhere}
.source-stale{color:#a33;font-size:12px}
.field-missing,.field-unknown{font-style:normal}.field-missing{color:#8a5a0e}.field-unknown{color:#7a8494}
.state-failed{color:#a33}.state-ready{color:#16734a}.state-partial{color:#8a5a0e}.state-missing{color:#8a5a0e}.state-conflicting{color:#a33}.state-stale{color:#8a5a0e}.state-unknown{color:#7a8494}
.evidence-link{overflow-wrap:anywhere}.acceptance-item{overflow-wrap:anywhere}
.coverage-row{display:flex;gap:8px;align-items:baseline;font-size:13px;margin:3px 0;flex-wrap:wrap}
.coverage-row b{min-width:110px}
/* 结构化项目画像：顶部覆盖条 + 左章大纲 + 右正文，块化排版不堆说明文字 */
.pf-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;border:1px solid var(--line);border-radius:9px;padding:8px 12px;margin-bottom:12px;background:var(--soft)}
.pf-top .pf-rev{font-variant-numeric:tabular-nums;color:var(--muted);font-size:12px;margin-left:auto}
.pf-top .pf-kind{font-size:12px;color:var(--accent);border:1px solid var(--line);border-radius:999px;padding:1px 9px}
.pf-num{font-weight:600;font-variant-numeric:tabular-nums}
.pf-layout{display:grid;grid-template-columns:168px minmax(0,1fr);gap:14px;align-items:start}
.pf-nav{position:sticky;top:8px;border:1px solid var(--line);border-radius:9px;padding:6px;background:var(--panel);max-height:70vh;overflow:auto}
.pf-nav button{display:flex;align-items:center;gap:7px;width:100%;text-align:left;border:0;background:transparent;border-radius:6px;padding:6px 8px;cursor:pointer;font:inherit;font-size:12.5px;color:var(--muted)}
.pf-nav button:hover{background:var(--soft)}
.pf-nav button[aria-current="true"]{background:var(--soft);color:var(--accent);font-weight:600}
.pf-nav .pf-dot{width:7px;height:7px;border-radius:50%;flex:none;background:#9aa6b5}
.pf-nav .pf-dot.ready{background:#1f7a4d}.pf-nav .pf-dot.partial,.pf-nav .pf-dot.stale{background:#b8860b}.pf-nav .pf-dot.missing,.pf-nav .pf-dot.conflicting{background:#a33}.pf-nav .pf-dot.not-applicable{background:#b6bdc7}
.pf-nav .pf-n{margin-left:auto;font-variant-numeric:tabular-nums;color:#8a94a3;font-size:11px}
.pf-body{min-width:0;display:flex;flex-direction:column;gap:12px}
.pf-ch{border:1px solid var(--line);border-radius:9px;padding:12px 14px;background:var(--panel);min-width:0;scroll-margin-top:10px}
.pf-ch>h3{margin:0 0 8px;font-size:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pf-ch .pf-q{color:var(--muted);font-size:12px;font-weight:400}
.pf-ch .pf-badge{margin-left:auto;font-size:11px;padding:1px 8px;border-radius:999px;border:1px solid var(--line);background:var(--soft);color:var(--muted);white-space:nowrap}
.pf-ch .pf-badge.ready{color:#1f7a4d;border-color:#1f7a4d}.pf-ch .pf-badge.partial,.pf-ch .pf-badge.stale{color:#8a5a0e;border-color:#c58a1a}.pf-ch .pf-badge.missing,.pf-ch .pf-badge.conflicting{color:#a33;border-color:#a33}.pf-ch .pf-badge.not-applicable{color:#707a88;border-color:#b6bdc7}
.pf-block{margin:8px 0 0;min-width:0}
.pf-facts{margin:0;padding:0;list-style:none}
.pf-facts li{font-size:13px;line-height:1.55;margin:4px 0;padding-left:12px;position:relative;overflow-wrap:anywhere}
.pf-facts li:before{content:"";position:absolute;left:1px;top:9px;width:4px;height:4px;border-radius:50%;background:#9aa6b5}
.pf-table{width:100%;border-collapse:collapse;font-size:12.5px;table-layout:fixed}
.pf-table th,.pf-table td{border:1px solid var(--line);padding:5px 7px;text-align:left;overflow-wrap:anywhere;vertical-align:top}
.pf-table th{background:var(--soft);color:var(--muted);font-weight:600}
.pf-flow{display:flex;flex-wrap:wrap;align-items:center;gap:5px 4px;font-size:12.5px}
.pf-flow .pf-node{border:1px solid var(--line);border-radius:7px;padding:4px 8px;background:var(--soft);overflow-wrap:anywhere;max-width:100%}
.pf-flow .pf-arrow{color:var(--muted);flex:none}
.pf-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.pf-stat{border:1px solid var(--line);border-radius:8px;padding:7px 10px;min-width:0;background:var(--soft)}
.pf-stat b{display:block;font-size:17px;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.pf-stat span{font-size:11.5px;color:var(--muted)}
.pf-stat.state-ready b{color:#1f7a4d}.pf-stat.state-active b{color:var(--accent)}.pf-stat.state-stale b{color:#8a5a0e}.pf-stat.state-missing b,.pf-stat.state-conflicting b{color:#a33}
.pf-refs{display:flex;gap:7px;flex-wrap:wrap}
.pf-refs code{background:var(--soft);border:1px solid var(--line);border-radius:7px;padding:5px 8px;font-size:12px;overflow-wrap:anywhere}
.pf-gaps{margin:8px 0 0;padding:7px 10px;border-left:3px solid #b8860b;background:var(--soft);border-radius:0 7px 7px 0;font-size:12.5px;color:#8a5a0e}
.pf-gaps div{margin:2px 0;overflow-wrap:anywhere}
@media(max-width:640px){
  .pf-layout{grid-template-columns:1fr}
  .pf-nav{position:static;max-height:none;display:flex;flex-wrap:wrap;gap:3px}
  .pf-nav button{width:auto;flex:1 1 44%}
  .pf-nav .pf-n{display:none}
  .pf-table{font-size:12px}
}
.brandmark{display:inline-block;width:20px;height:20px;background:currentColor;-webkit-mask:url('/icon-small.svg') center/contain no-repeat;mask:url('/icon-small.svg') center/contain no-repeat}
.bar a{color:var(--accent);text-decoration:none}.bar a:hover{text-decoration:underline}
.bar a.back-session{border:1px solid var(--line);border-radius:7px;padding:3px 10px;font-weight:600}
.bar b{font-size:16px}.rev{color:var(--muted);font-size:12px}
.zoom{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-left:auto;min-width:0;max-width:100%}
.zoom input[type=range]{width:150px;min-width:0;max-width:100%}
.zoom button{padding:3px 10px;border:1px solid var(--line);background:var(--panel);border-radius:999px;cursor:pointer;font-size:13px;color:var(--text)}
.zoom button[aria-pressed="true"]{border-color:var(--accent);color:var(--accent);font-weight:600}
.zpct{color:var(--muted);font-size:12px;width:38px;text-align:right}
main{max-width:1080px;margin:0 auto;padding:18px 22px 44px}
.counts{display:flex;gap:16px;flex-wrap:wrap;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:14px}
.counts b{font-size:17px}.counts span{color:var(--muted)}
.graph{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 14px 4px;margin-bottom:14px;overflow-x:auto}
.graph h2{font-size:13px;margin:0 0 4px;color:var(--muted);font-weight:600}
.graph .edge{stroke:#9aa6b5;fill:none;stroke-width:1.4}
.graph .edge.dim{opacity:.28}
.graph .node rect{fill:#f7f9fc;stroke:#cfd6df;border-radius:4px}
.graph .node.sel rect{stroke:var(--accent);stroke-width:2}
.graph .node text{font-size:11px;fill:#26303d;user-select:none}
.graph .node{cursor:pointer}
.graph .empty{color:var(--muted);font-size:12px;padding:4px 0 8px}
.ms{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px 18px;margin-bottom:14px;min-width:0}
.ms h2{font-size:15px;margin:0}.mcount{color:var(--muted);margin:2px 0 10px;font-size:13px}
.task{border-top:1px solid #eef1f5;padding:8px 4px;cursor:pointer;border-radius:6px;transition:background .15s;min-width:0;overflow-wrap:anywhere}
.task:first-of-type{border-top:0}.task:hover{background:#f8fafc}.task.sel{background:#eef4fc;box-shadow:inset 3px 0 0 var(--accent)}
.row{display:flex;align-items:baseline;gap:10px}.id{color:#8a94a3;font-size:12px;margin-left:auto}
.short{font-weight:600;min-width:0;overflow-wrap:anywhere}.title{margin:4px 0 0;font-weight:600}
.f{margin:2px 0 0}.k{color:var(--muted)}.meta{margin:4px 0 0;color:#7a8494;font-size:12px}
.deps{color:#7a8494;font-size:12px}.deps a{text-decoration:none;border-bottom:1px dotted}
.pill{flex:none;font-size:12px;padding:1px 9px;border-radius:999px;border:1px solid #cfd6df;background:#f2f4f7;color:#3a4552}
.pill.done{border-radius:4px;border-color:#1f7a4d;background:#e8f5ee;color:#1f7a4d}
.pill.active{border-color:#1f5fa8;background:#e9f1fb;color:#1f5fa8;font-weight:600}
.pill.planned{border-style:dashed}.pill.awaiting-verification{border-color:#a06a12;background:#fdf3e3;color:#8a5a0e}
.pill.blocked{border-color:#a33;background:#fbeaea;color:#a33}.pill.cancelled{text-decoration:line-through;color:#7a8494}
ul.ev{margin:6px 0 0;padding-left:18px;color:#4a5563;font-size:13px;overflow-wrap:anywhere}
.next{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:14px}
.next h2{font-size:14px;margin:0 0 6px}.next li{margin:2px 0}
.empty{color:var(--muted);padding:24px 4px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.graph .node:focus-visible rect{stroke:var(--accent);stroke-width:2.5}
.task:focus-visible{background:#eef4fc}
.hint{position:fixed;bottom:0;left:0;right:0;background:var(--panel);border-top:1px solid var(--line);color:var(--muted);font-size:12px;padding:6px 22px}
.livebox{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:14px}
.mline{background:#fff;border:1px solid var(--line);border-left:3px solid #c93b3b;border-radius:10px;padding:9px 14px;margin-bottom:14px;font-size:12px;color:#7f1d1d;cursor:pointer}
.mline[hidden]{display:none}
/* 项目错题画像：统计卡 + 错题清单 + 守卫 + 本项目入口，全部按项目过滤 */
.pm-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;border:1px solid var(--line);border-radius:9px;padding:8px 12px;margin-bottom:12px;background:var(--soft)}
.pm-top .pm-hint{color:var(--muted);font-size:12px}
.pm-top .pm-open{margin-left:auto;border:1px solid var(--accent);color:var(--accent);background:transparent;border-radius:999px;padding:3px 11px;font-size:12px;cursor:pointer;white-space:nowrap}
.pm-top .pm-open:hover{background:var(--soft)}
.pm-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin-bottom:12px}
.pm-stat{border:1px solid var(--line);border-radius:8px;padding:8px 11px;background:var(--panel);min-width:0}
.pm-stat b{display:block;font-size:18px;font-weight:600;font-variant-numeric:tabular-nums}
.pm-stat span{font-size:11.5px;color:var(--muted)}
.pm-stat.st-unsolved b{color:#a33}.pm-stat.st-solved b{color:#1f7a4d}.pm-stat.st-guard b{color:#8a5a0e}.pm-stat.st-total b{color:var(--accent)}
.pm-sec{border:1px solid var(--line);border-radius:9px;padding:11px 14px;margin-bottom:12px;background:var(--panel);min-width:0}
.pm-sec h3{font-size:13px;margin:0 0 8px;color:var(--muted);font-weight:600;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pm-sec h3 .pm-n{font-variant-numeric:tabular-nums;color:var(--accent)}
.pm-filter{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}
.pm-filter button{border:1px solid var(--line);background:var(--soft);color:var(--muted);border-radius:999px;padding:2px 10px;font-size:12px;cursor:pointer}
.pm-filter button[aria-pressed="true"]{border-color:var(--accent);color:var(--accent);font-weight:600}
.pm-row{border-top:1px solid var(--line);padding:8px 2px;min-width:0;overflow-wrap:anywhere}
.pm-row:first-of-type{border-top:0}
.pm-row .pm-r1{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.pm-row .pm-id{font-size:11px;color:var(--muted);font-family:Consolas,monospace;flex:none}
.pm-row .pm-head{font-size:13px;font-weight:600;min-width:0;overflow-wrap:anywhere}
.pm-pill{font-size:11px;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);white-space:nowrap;flex:none}
.pm-pill.st-raw{border-color:#a33;color:#a33}.pm-pill.st-resolved{border-color:#1f7a4d;color:#1f7a4d}.pm-pill.st-guarded{border-color:#8a5a0e;color:#8a5a0e}.pm-pill.st-ignored{color:#7a8494}
.pm-pill.sc-solvable{border-color:#1f7a4d;color:#1f7a4d}
.pm-row .pm-excerpt{font-size:12px;color:var(--muted);margin:4px 0 0;line-height:1.5}
.pm-row .pm-fix{font-size:12px;margin:5px 0 0;padding-left:9px;border-left:2px solid #1f7a4d;color:var(--text);overflow-wrap:anywhere}
.pm-row .pm-fix b{color:#1f7a4d;font-weight:600}
.pm-empty{color:var(--muted);font-size:13px;margin:4px 0}
.pm-guard{border:1px solid var(--line);border-radius:8px;padding:8px 11px;margin-bottom:7px;background:var(--soft);min-width:0;overflow-wrap:anywhere}
.pm-guard .pm-gh{font-size:13px;font-weight:600}
.pm-guard .pm-gf{font-size:12px;color:var(--muted);margin-top:3px;line-height:1.5}
@media(max-width:640px){
  .pm-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .pm-top .pm-open{margin-left:0}
}
.livebox h2{font-size:14px;margin:0 0 6px;display:flex;align-items:center;gap:8px}
.livebox .lvdot{width:8px;height:8px;border-radius:50%;background:#9aa6b5;flex:none}
.livebox .lvdot.live{background:#1f7a4d;box-shadow:0 0 0 3px rgba(31,122,77,.14)}
.livebox .lvwhen{margin-left:auto;font-size:11px;color:var(--muted);font-weight:400}
.livebox .lvmain{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.livebox .lvtitle{font-weight:600;font-size:15px;text-decoration:none}
.livebox .lvstep{color:var(--muted);font-size:13px}
.livebox .lvblock{margin:4px 0 0;color:#3a4552;font-size:13.5px}
.livebox .lvfoot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px;color:var(--muted);font-size:12px}
.livebox .badge{border-radius:999px;padding:1px 9px;border:1px solid #cfd6df;background:#f2f4f7;color:#3a4552;font-size:12px}
.livebox .badge.warn{border-color:#c58a1a;background:#fdf3e3;color:#8a5a0e}
.livebox .badge.ok{border-color:#1f7a4d;background:#e8f5ee;color:#1f7a4d}
.livebox .lvlink{margin-left:auto;text-decoration:none;font-weight:600}
.zone{margin:0 0 16px;min-width:0}
.zone .zhead{display:flex;align-items:baseline;gap:10px;margin:0 0 10px}
.zone .zhead h2{font-size:15px;margin:0;color:#26303d}
.insights{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:14px}
.icard{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 16px;flex:1 1 320px;min-width:0}
.icard.wide{flex:2 1 480px}
.icard h2{font-size:14px;margin:0 0 2px}
.icard .isub{color:var(--muted);font-size:12px;margin:0 0 8px}
.igrp{border-top:1px solid #eef1f5;padding-top:7px;margin-top:7px}
.igrp:first-of-type{border-top:0;padding-top:0;margin-top:0}
.igh{font-size:12.5px;color:#3a4552;margin-bottom:3px;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.igh a{text-decoration:none;border-bottom:1px dotted}
.igh .icount{color:#8a94a3;font-size:11.5px}
.ilit{margin:2px 0;font-size:13px;color:#26303d}
.ilit .inum{color:#8a94a3;font-size:11.5px;margin-right:6px}
.ilit .ineed{color:#7a8494;font-size:12px;margin-left:6px}
.imem{margin:3px 0;font-size:13px;color:#26303d}
.imem .icl{font-size:11px;color:#7a8494;margin-right:6px}
.imem .isrc{display:block;margin-top:2px;font-size:10.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.iempty{color:#8a94a3;font-size:13px;margin:4px 0}
body.embed .bar{padding:6px 14px;gap:8px}
body.embed .bar .brandmark,body.embed .bar #pname,body.embed .bar #prev,body.embed .bar a{display:none}
body.embed .bar .zoom{margin-left:0}
body:not([data-section="execution"]) .zoom{display:none}
@media(max-width:640px){
  main{padding:12px 12px 32px}.bar{padding:8px 12px;gap:7px}.project-nav{order:5;flex-basis:100%;min-width:0;max-width:100%;gap:2px}.project-nav button{padding:4px 6px;font-size:12px}.context-state{order:4;flex-basis:100%}
  .panel{padding:13px 14px}.ctxgrid{grid-template-columns:1fr}.counts{gap:10px}.zoom{margin-left:0}
}
@media(prefers-color-scheme:dark){
  :root{--line:#2b3542;--muted:#9aa7b8;--accent:#78b7ff;--bg:#11151b;--panel:#181e27;--text:#e6edf5;--soft:#202834}
  body{background:var(--bg);color:var(--text)}
  .bar,.counts,.graph,.ms,.task:hover,.next,.livebox,.icard,.panel,.ctxcmd code{background:var(--panel);border-color:var(--line)}
  .graph .node rect{fill:var(--soft);stroke:#435064}.graph .node text{fill:var(--text)}
  .context-state.bad{color:#f1a3a8}
  .task{border-color:var(--line)}.task:hover,.task.sel{background:var(--soft)}
  .pill{background:var(--soft);border-color:var(--line);color:var(--text)}
  .ctxbanner{background:#332818;border-color:#75531f;color:#e7bd7c}.ctxbanner.bad{background:#351d20;border-color:#7a3438;color:#f1a3a8}
  .source-anchor{color:var(--text)}.source-stale{color:#f1a3a8}
}
</style><link rel="icon" type="image/svg+xml" href="/favicon.svg"></head><body>
<script>if(new URLSearchParams(location.search).get('embed')==='1')document.body.classList.add('embed');</script>
<div class="bar"><i class="brandmark" aria-hidden="true"></i><b id="pname"></b><span class="rev" id="prev"></span>
  <nav class="project-nav" aria-label="项目上下文">
    <button type="button" data-section="overview">总览</button>
    <button type="button" data-section="content">内容与架构</button>
    <button type="button" data-section="rules">规则与经验</button>
    <button type="button" data-section="errors">错误</button>
    <button type="button" data-section="execution">执行</button>
    <button type="button" data-section="sources">来源</button>
  </nav>
  <span class="context-state" id="contextstate"></span>
  <div class="zoom" role="group" aria-label="缩放">
    <button data-lv="overview" data-z="10">总览</button><button data-lv="far" data-z="35">远景</button><button data-lv="mid" data-z="60">中景</button><button data-lv="near" data-z="85">近景</button>
    <input id="zr" type="range" min="0" max="100" step="1" aria-label="连续缩放">
    <span class="zpct" id="zpct"></span>
  </div>
  <a href="/">会话库</a>
</div>
<div class="zone project" id="projectzone">
  <div class="zhead"><h2 id="zproject">项目</h2></div>
  <section class="panel" id="panel-overview" data-panel="overview">
    <h2>总览</h2><div id="contextbanner"></div>
    <section class="livebox" id="livebox"></section>
    <div class="counts" id="counts"></div>
    <div id="overviewbody"></div>
  </section>
  <section class="panel" id="panel-content" data-panel="content" hidden>
    <h2>内容与架构</h2><div id="contentbody"></div>
  </section>
  <section class="panel" id="panel-rules" data-panel="rules" hidden>
    <h2>规则与经验</h2><div id="rulesbody"></div><section class="insights" id="insights"></section>
  </section>
  <section class="panel" id="panel-errors" data-panel="errors" hidden>
    <h2>错误</h2><div id="errorsbody"></div><section class="mline" id="mistakeline" hidden></section>
  </section>
  <section class="panel" id="panel-execution" data-panel="execution" hidden>
    <h2>执行</h2>
    <section class="graph" id="graph" hidden><h2>依赖（箭头：前者 ← 后者「依赖」；点节点选中）<span id="gcap"></span></h2><svg id="gv" width="100%" height="10" role="img" aria-label="任务依赖图"></svg><p class="empty" id="gempty" hidden>没有声明依赖的任务</p></section>
    <main id="stage"></main>
    <footer class="hint">滑杆或 Ctrl/⌘+滚轮连续缩放 · 1–4 跳档 · 点任务选中 · Enter 展开到近景</footer>
  </section>
  <section class="panel" id="panel-sources" data-panel="sources" hidden>
    <h2>来源</h2><div id="sourcesbody"></div>
  </section>
</div>
<script id="data" type="application/json">${data}</script>
<script>
(function () {
  var D = JSON.parse(document.getElementById('data').textContent);
  var v = D.view;
  var context = D.context || null;
  var contextCache = D.contextCache || null;
  var portrait = D.portrait || null;
  D.portrait = portrait;
  if (D.live) v.live = D.live;
  var LABEL = { done: '已完成', active: '进行中', planned: '未开始', blocked: '受阻', 'awaiting-verification': '待验证', unknown: '待核实', cancelled: '已取消' };
  var stage = document.getElementById('stage');
  var counts = document.getElementById('counts');
  var zr = document.getElementById('zr');
  var zpct = document.getElementById('zpct');
  var NS = 'http://www.w3.org/2000/svg';
  var parsed = (location.hash || '').replace(/^#/, '').split('&').reduce(function (a, kv) { var p = kv.split('='); if (p[0]) a[p[0]] = decodeURIComponent(p[1] || ''); return a; }, {});
  var selected = /^PT[0-9]{3,}$/.test(parsed.task || '') ? parsed.task : null;
  var zoom = parsed.zoom != null && parsed.zoom !== '' && !isNaN(+parsed.zoom) ? Math.max(0, Math.min(100, +parsed.zoom)) : 35;
  var level = parsed.lv || 'far';
  var SECTIONS = ['overview', 'content', 'rules', 'errors', 'execution', 'sources'];
  var active = SECTIONS.indexOf(parsed.section || '') >= 0 ? parsed.section : (selected ? 'execution' : 'overview');
  var pendingSource = null;
  var pollError = null;
  var dataAt = D.at;

  /* 从会话画布点「项目页」过来时带 ?from=/s/<id>/#…：给一条回程，
     回到刚才那段对话的画布（保留档位与选中），并让画布继续显示「← 返回项目」。 */
  (function () {
    var from = new URLSearchParams(location.search).get('from');
    if (!from) return;
    // 不用正则：这段 JS 住在模板字符串里，反斜杠会被模板先吃掉（实测导致整段脚本语法错误）。
    var cut = String(from).indexOf('#');
    var hash = cut >= 0 ? String(from).slice(cut) : '';
    var path = cut >= 0 ? String(from).slice(0, cut) : String(from);
    while (path.slice(-1) === '/') path = path.slice(0, -1);
    if (path.indexOf('/s/') !== 0) return;
    var sid = path.slice(3);
    if (sid.length < 8) return;
    for (var i = 0; i < sid.length; i++) {
      var c = sid.charAt(i).toLowerCase();
      if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || c === '-')) return;
    }
    var here = location.pathname + location.hash;
    var a = document.createElement('a');
    a.className = 'back-session';
    a.href = '/s/' + sid + '/?from=' + encodeURIComponent(here) + hash;
    a.textContent = '← 返回会话';
    a.title = '回到刚才那段对话的画布（保留档位与选中）';
    var bar = document.querySelector('.bar');
    var lib = bar && bar.querySelector('a[href="/"]');
    if (bar) bar.insertBefore(a, lib || null);
  })();

  function levelOf(z, prev) {
    // 滞回：在阈值附近不来回跳
    var h = 3;
    if (prev === 'overview') return z > 25 + h ? (z > 50 + h ? (z > 75 + h ? 'near' : 'mid') : 'far') : 'overview';
    if (prev === 'far') return z < 25 - h ? 'overview' : z > 50 + h ? (z > 75 + h ? 'near' : 'mid') : 'far';
    if (prev === 'mid') return z < 50 - h ? (z < 25 - h ? 'overview' : 'far') : z > 75 + h ? 'near' : 'mid';
    return z < 75 - h ? (z < 50 - h ? (z < 25 - h ? 'overview' : 'far') : 'mid') : 'near';
  }
  function hash() { location.hash = 'section=' + active + '&zoom=' + Math.round(zoom) + '&lv=' + level + (selected ? '&task=' + selected : ''); }
  function setZoom(z, persist) { zoom = Math.max(0, Math.min(100, z)); level = levelOf(zoom, level); if (persist !== false) hash(); render(); }
  var pendingFocus = null;
  function focusPending() { if (!pendingFocus) return; var n = document.getElementById(pendingFocus); pendingFocus = null; if (n) n.focus(); }
  function select(id) { selected = id; active = 'execution'; pendingFocus = id; hash(); render(); }
  function open(id) { selected = id; active = 'execution'; zoom = 85; level = 'near'; pendingFocus = id; hash(); render(); }
  function setSection(name) { if (SECTIONS.indexOf(name) < 0) return; active = name; pendingSource = null; hash(); render(); }
  function showSource(id) { active = 'sources'; pendingSource = id; hash(); render(); }

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = String(text); return n; }
  function fieldValue(obj, key) {
    var state = obj && obj.fieldStates && obj.fieldStates[key] || (obj && obj[key] == null ? 'unknown' : 'known');
    var value = obj && obj[key];
    return { state: state, text: state === 'missing' ? '缺失' : state === 'unknown' || value == null ? '未知' : Array.isArray(value) && !value.length ? '无' : value };
  }
  function fieldLine(parent, obj, key, label) {
    var value = fieldValue(obj, key), p = el('p', 'f'); p.dataset.field = key;
    p.appendChild(el('span', 'k', label + '：')); p.appendChild(el('span', 'field-' + value.state, value.text)); parent.appendChild(p); return p;
  }
  function evidenceLink(e) {
    if (e && e.session && Number.isInteger(e.line)) {
      var a = el('a', 'evidence-link', 'L' + e.line + ' · ' + String(e.session).slice(0, 8));
      a.href = '/s/' + encodeURIComponent(e.session) + '/?line=' + e.line + '&from=' + encodeURIComponent(location.pathname + location.hash);
      a.target = '_blank'; a.rel = 'noopener'; return a;
    }
    var ref = e && (e.ref || e.anchor);
    if (typeof ref === 'string' && /^\\/(?:s|p|app)(?:\\/|\\?|$)/.test(ref)) {
      var internal = el('a', 'evidence-link', ref); internal.href = ref; internal.target = '_blank'; internal.rel = 'noopener'; return internal;
    }
    return el('span', 'evidence-link', ref || (e && e.note) || '来源缺失');
  }
  function tail(t) {
    var focus = t.focus || (t.status === 'done' ? { field: 'result', label: '结果' } : t.status === 'blocked' ? { field: 'blocker', label: '阻塞' } : { field: 'nextAction', label: '下一步' });
    var value = fieldValue(t, focus.field);
    return focus.label + (value.state === 'known' ? '：' + value.text : value.state === 'missing' ? '缺失' : '未知');
  }
  function pill(t) { return el('span', 'pill ' + t.status, LABEL[t.status] || t.status); }
  function byId(id) { return v.tasks.find(function (t) { return t.id === id; }); }
  function tasksOf(ms) { return v.tasks.filter(function (t) { return t.milestoneId === ms; }); }

  function shortBytes(n) {
    if (n == null) return '';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }
  function ago(min) {
    if (min == null) return '时间未知';
    if (min < 1) return '刚刚';
    if (min < 60) return min + ' 分钟前';
    if (min < 1440) return Math.round(min / 60) + ' 小时前';
    return Math.round(min / 1440) + ' 天前';
  }
  var livebox = document.getElementById('livebox');

  /* 会话实时：账本每 20 秒重建，任务模型要收尾才更新；这一块回答「现在做到哪」，
     并明确写出还有多少字节没收尾，避免把「任务都完成了」误读成「已经没活了」。 */
  function renderLive() {
    var l = v.live;
    livebox.textContent = '';
    var h = el('h2');
    h.appendChild(el('i', 'lvdot' + (l && l.session && l.session.live ? ' live' : '')));
    h.appendChild(document.createTextNode('会话实时'));
    var now = new Date(dataAt || D.at);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    h.appendChild(el('span', 'lvwhen', '每 5 秒 · 更新于 ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds())));
    livebox.appendChild(h);
    if (!l || !l.session) {
      var failure = v.insights && v.insights.failures && v.insights.failures.live;
      livebox.appendChild(el('p', failure ? 'state-failed' : 'meta', failure ? '会话实时读取失败 · ' + failure : '这个项目还没有可读的会话账本。'));
      return;
    }
    var s = l.session;
    var main = el('div', 'lvmain');
    var a = el('a', 'lvtitle', s.title || s.sid8 || '未命名会话');
    a.href = '/s/' + encodeURIComponent(s.id) + '/?from=' + encodeURIComponent(location.pathname + location.hash);
    a.title = '进入这段会话的画布';
    main.appendChild(a);
    if (l.step) main.appendChild(el('span', 'lvstep', '第 ' + (l.step.n == null ? '—' : l.step.n) + ' 步' + (l.step.block == null ? '' : ' · 块 ' + l.step.block)));
    livebox.appendChild(main);
    if (l.step) livebox.appendChild(el('p', 'lvblock', l.step.title ? '这一块：' + l.step.title : '这一块的题名还没写' + (l.step.block == null ? '' : '（块 ' + l.step.block + '）')));
    var foot = el('div', 'lvfoot');
    if (l.pendingBytes > 0) foot.appendChild(el('span', 'badge warn', '有未收尾素材 · ' + shortBytes(l.pendingBytes)));
    else if (l.pendingBytes === 0) foot.appendChild(el('span', 'badge ok', '素材已收尾'));
    else foot.appendChild(el('span', 'badge', '素材范围未知'));
    foot.appendChild(el('span', null, (s.live ? '正在写' : '没在写') + ' · 最后写入 ' + ago(s.idleMin)));
    if (l.members > 1) foot.appendChild(el('span', null, '本项目 ' + l.members + ' 段会话' + (l.liveCount ? ' · ' + l.liveCount + ' 段在写' : '')));
    var go = el('a', 'lvlink', '进入画布 →');
    go.href = '/s/' + encodeURIComponent(s.id) + '/?from=' + encodeURIComponent(location.pathname + location.hash);
    foot.appendChild(go);
    livebox.appendChild(foot);
    livebox.appendChild(el('p', 'meta', '这一段来自会话账本，不等任务收尾；执行组的任务/验收只在 sync --put 后更新。'));
  }

  function depsLine(t) {
    if (!t.dependsOn || !t.dependsOn.length) return null;
    var p = el('p', 'deps', '依赖：');
    t.dependsOn.forEach(function (d, i) {
      if (i) p.appendChild(document.createTextNode('、'));
      var a = el('a', null, d); a.href = '#' + d;
      a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(d); });
      p.appendChild(a);
    });
    return p;
  }

  function taskNode(t, mode) {
    var n = el('div', 'task' + (selected === t.id ? ' sel' : ''));
    n.id = t.id; n.tabIndex = 0; n.dataset.scope = t.scope || 'unknown';
    var row = el('div', 'row'); row.appendChild(pill(t)); row.appendChild(el('b', 'short', t.short)); row.appendChild(el('span', 'id', t.id));
    n.appendChild(row);
    if (mode === 'far') { var tl = tail(t); if (tl) n.appendChild(el('p', 'f', tl)); }
    if (mode === 'mid' || mode === 'near') {
      n.appendChild(el('p', 'title', fieldValue(t, 'title').text));
      fieldLine(n, t, 'goal', '目标');
      [['result', '结果'], ['remaining', '欠项'], ['nextAction', '下一步'], ['blocker', '阻塞']].forEach(function (kv) { fieldLine(n, t, kv[0], kv[1]); });
      var acc = t.acceptance.length ? t.acceptance.map(function (a) { return a.id + ' ' + a.result + (a.stale ? '（失效）' : ''); }).join(' · ') : '无验收项';
      n.appendChild(el('p', 'meta', '验收 ' + acc + ' · 证据 ' + t.evidence.length + ' 条'));
    }
    if (mode === 'near') {
      fieldLine(n, t, 'actor', '执行者');
      var scope = fieldValue(t, 'scopeBasis');
      var scopeNames = { 'in-scope': '承诺范围内', suggested: '范围外建议', cancelled: '已取消', unknown: '范围未知' };
      var scopeText = scopeNames[t.scope] || scopeNames.unknown;
      if (t.scope === 'in-scope' && scope.state === 'known') scopeText = ({ 'user-request': '用户要求', 'approved-plan': '已批准计划' }[t.scopeBasis.kind] || scopeText);
      var scopeLine = el('p', 'f'); scopeLine.dataset.field = 'scope'; scopeLine.appendChild(el('span', 'k', '范围：')); scopeLine.appendChild(el('span', 'field-' + scope.state, scopeText + (t.scopeBasis && t.scopeBasis.ref ? ' · ' + t.scopeBasis.ref : ''))); n.appendChild(scopeLine);
      if (t.statusReason) { var reason = el('p', 'f'); reason.dataset.field = 'statusReason'; reason.appendChild(el('span', 'k', '状态依据：')); reason.appendChild(document.createTextNode(t.statusReason)); n.appendChild(reason); }
      fieldLine(n, t, 'occurredAt', '发生时间'); fieldLine(n, t, 'recordedAt', '记录时间');
      if (t.cancelledBy != null || t.fieldStates.cancelledBy !== 'missing') fieldLine(n, t, 'cancelledBy', '取消依据');
      if (t.acceptance.length) {
        var ul = el('ul', 'ev');
        t.acceptance.forEach(function (a) {
          var li = el('li', 'acceptance-item'); li.dataset.acceptance = a.id;
          li.appendChild(document.createTextNode(a.id + ' · ' + fieldValue(a, 'condition').text + ' · ' + a.result + (a.required === false ? ' · 非必做' : '') + (a.stale ? ' · 证据失效' : '')));
          fieldLine(li, a, 'verifier', '核验'); fieldLine(li, a, 'targetVersion', '目标版本');
          if (a.result === 'waived' || fieldValue(a, 'waiver').state !== 'missing') {
            var waiver = a.waiver || {}, wp = el('p', 'f'); wp.dataset.field = 'waiver';
            wp.appendChild(el('span', 'k', '豁免：')); wp.appendChild(document.createTextNode(waiver.evidence || fieldValue(a, 'waiver').text + (waiver.by ? ' · ' + waiver.by : ''))); li.appendChild(wp);
          }
          (a.evidence || []).forEach(function (e) {
            var ep = el('p', 'f'); ep.dataset.field = 'evidence'; ep.appendChild(el('span', 'k', '来源：')); ep.appendChild(evidenceLink(e));
            if (e && e.note) ep.appendChild(document.createTextNode(' · ' + e.note)); li.appendChild(ep);
          });
          if (!(a.evidence || []).length) fieldLine(li, a, 'evidence', '来源');
          ul.appendChild(li);
        });
        n.appendChild(ul);
      }
      (t.evidence || []).forEach(function (e) {
        var ep = el('p', 'f'); ep.dataset.field = 'evidence'; ep.appendChild(el('span', 'k', '任务来源：')); ep.appendChild(evidenceLink(e));
        if (e && e.note) ep.appendChild(document.createTextNode(' · ' + e.note)); n.appendChild(ep);
      });
      if (!(t.evidence || []).length) fieldLine(n, t, 'evidence', '任务来源');
      var evs = (v.events || []).filter(function (e) { return e.taskId === t.id; });
      if (evs.length) {
        var u2 = el('ul', 'ev');
        evs.forEach(function (e) { u2.appendChild(el('li', null, e.type + ' · ' + String(e.at || '').slice(0, 19) + (e.note ? ' · ' + e.note : ''))); });
        n.appendChild(u2);
      }
      var ses = (t.sourceSessions || []);
      if (ses.length) {
        var p2 = el('p', 'meta', '来源会话 ');
        ses.forEach(function (s, i) {
          var a = el('a', null, String(s).slice(0, 8)); a.href = '/s/' + encodeURIComponent(s) + '/?from=' + encodeURIComponent('/p/' + D.key + '/#zoom=' + Math.round(zoom) + '&lv=' + level + (selected ? '&task=' + selected : ''));
          if (i) p2.appendChild(document.createTextNode('、'));
          p2.appendChild(a);
        });
        n.appendChild(p2);
      }
    }
    var dl = depsLine(t); if (dl) n.appendChild(dl);
    n.addEventListener('click', function () { select(t.id); });
    n.addEventListener('dblclick', function () { open(t.id); });
    n.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); open(t.id); } });
    return n;
  }

  /** 依赖图：只画有依赖关系的任务；层=最长前驱路径；边走正交折线并带箭头。 */
  /* 图上只有 4 个节点、任务却有 48 个：不写「其余没声明依赖」，读者会以为图丢了内容。 */
  function gcap(shown) {
    var el = document.getElementById('gcap');
    if (!el) return;
    el.textContent = !shown || shown >= v.tasks.length
      ? ''
      : '　只画声明了依赖的 ' + shown + ' / ' + v.tasks.length + ' 个任务，其余没有依赖关系';
  }

  function drawGraph() {
    var box = document.getElementById('graph');
    var svg = document.getElementById('gv');
    var empty = document.getElementById('gempty');
    var ids = {};
    v.tasks.forEach(function (t) { ids[t.id] = t; });
    var edges = [];
    v.tasks.forEach(function (t) { (t.dependsOn || []).forEach(function (d) { if (ids[d]) edges.push({ from: t.id, to: d }); }); });
    if (!edges.length) { box.hidden = false; svg.setAttribute('height', '10'); svg.textContent = ''; empty.hidden = false; gcap(0); return; }
    empty.hidden = true; box.hidden = false;
    var nodes = {};
    v.tasks.forEach(function (t) { if ((t.dependsOn || []).length) nodes[t.id] = 0; });
    edges.forEach(function (e) { nodes[e.to] = nodes[e.to] || 0; });
    gcap(Object.keys(nodes).length);
    var depth = {};
    function d(id, seen) {
      if (depth[id] != null) return depth[id];
      if (seen[id]) return 0;
      seen[id] = 1;
      var t = ids[id];
      var deps = (t && t.dependsOn || []).filter(function (x) { return ids[x]; });
      var best = 0;
      deps.forEach(function (x) { best = Math.max(best, d(x, seen) + 1); });
      depth[id] = best;
      return best;
    }
    Object.keys(nodes).forEach(function (id) { d(id, {}); });
    var layers = {};
    Object.keys(nodes).forEach(function (id) { (layers[depth[id]] = layers[depth[id]] || []).push(id); });
    var W = 132, H = 34, GX = 26, GY = 46, PAD = 8;
    var maxRow = 0;
    Object.keys(layers).forEach(function (k) { maxRow = Math.max(maxRow, layers[k].length); });
    var width = Math.max(320, maxRow * (W + GX) + PAD * 2);
    var rows = Object.keys(layers).length;
    var height = rows * (H + GY) + PAD * 2;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('height', String(height));
    svg.textContent = '';
    var defs = document.createElementNS(NS, 'defs');
    var marker = document.createElementNS(NS, 'marker');
    marker.setAttribute('id', 'arrow'); marker.setAttribute('markerWidth', '8'); marker.setAttribute('markerHeight', '8');
    marker.setAttribute('refX', '7'); marker.setAttribute('refY', '4'); marker.setAttribute('orient', 'auto');
    var mp = document.createElementNS(NS, 'path');
    mp.setAttribute('d', 'M0,0 L8,4 L0,8 z'); mp.setAttribute('fill', '#9aa6b5');
    marker.appendChild(mp); defs.appendChild(marker); svg.appendChild(defs);
    var pos = {};
    Object.keys(layers).forEach(function (k) {
      layers[k].forEach(function (id, i) {
        pos[id] = { x: PAD + i * (W + GX), y: PAD + (+k) * (H + GY) };
      });
    });
    edges.forEach(function (e) {
      var a = pos[e.from], b = pos[e.to];
      if (!a || !b) return;
      if (a.y <= b.y) return; // 依赖在前一层；同层或反向的不画线（数据层已拒绝成环）
      var x1 = a.x + W / 2, y1 = a.y, x2 = b.x + W / 2, y2 = b.y + H;
      var mid = (y1 + y2) / 2;
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('class', 'edge' + (selected && e.from !== selected && e.to !== selected ? ' dim' : ''));
      p.setAttribute('marker-end', 'url(#arrow)');
      p.setAttribute('d', 'M' + x1 + ',' + y1 + ' V' + mid + ' H' + x2 + ' V' + y2);
      svg.appendChild(p);
    });
    Object.keys(nodes).forEach(function (id) {
      var t = ids[id], q = pos[id];
      if (!q) return;
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'node' + (selected === id ? ' sel' : ''));
      g.setAttribute('tabindex', '0');
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', q.x); r.setAttribute('y', q.y); r.setAttribute('width', W); r.setAttribute('height', H); r.setAttribute('rx', 5);
      var tx = document.createElementNS(NS, 'text');
      tx.setAttribute('x', q.x + 8); tx.setAttribute('y', q.y + 15);
      tx.textContent = id + ' ' + String(t.short || '').slice(0, 8);
      var tx2 = document.createElementNS(NS, 'text');
      tx2.setAttribute('x', q.x + 8); tx2.setAttribute('y', q.y + 28); tx2.setAttribute('fill', '#7a8494');
      tx2.textContent = LABEL[t.status] || t.status;
      g.appendChild(r); g.appendChild(tx); g.appendChild(tx2);
      g.addEventListener('click', function () { select(id); });
      g.addEventListener('dblclick', function () { open(id); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); open(id); } });
      svg.appendChild(g);
    });
  }

  /* 项目经验：随 data.json 每 5 秒回来。经验按「会话 + 阶段」分组，来自块综述的 lesson；
     项目记忆的「经验/规则」单独成卡；用户画像已独立到 App 的「画像」页。 */
  function renderInsights() {
    var box = document.getElementById('insights');
    if (!box) return;
    box.textContent = '';
    var I = v.insights || {};
    var ex = I.experience || { groups: [], total: 0, sessions: 0 };
    var pf = I.profile || { project: {}, user: {} };

    var card = el('section', 'icard wide');
    card.appendChild(el('h2', null, '经验 · 按阶段'));
    card.appendChild(el('p', 'isub', '块综述里的 lesson，按会话与阶段收拢（共 ' + (ex.total || 0) + ' 条，读最近 ' + (ex.sessions || 0) + ' 本账）；点会话号回到那张画布'));
    if (!ex.groups || !ex.groups.length) {
      card.appendChild(el('p', 'iempty', '账本暂无归纳的可复用经验；上方「经验」一节可能已列出项目文档里的经验。'));
    } else {
      if (ex.totalGroups && ex.totalGroups > ex.groups.length) card.appendChild(el('p', 'iempty', '共 ' + ex.totalGroups + ' 组经验（' + ex.total + ' 条），这里列最近 ' + ex.groups.length + ' 组'));
      ex.groups.forEach(function (g) {
        var grp = el('div', 'igrp');
        var h = el('div', 'igh');
        var a = document.createElement('a');
        a.href = '/s/' + encodeURIComponent(g.sid) + '/';
        a.textContent = g.sid8;
        a.title = '回到这段会话的画布';
        h.appendChild(a);
        h.appendChild(document.createTextNode(g.label));
        h.appendChild(el('span', 'icount', g.items.length + ' 条'));
        grp.appendChild(h);
        (g.items || []).forEach(function (it) {
          var li = el('div', 'ilit');
          li.appendChild(el('span', 'inum', '第 ' + (it.step == null ? '—' : it.step) + ' 步 · 块 ' + it.block + ' · ' + (it.basis || 'model') + '/' + (it.validity || 'verified') + ' ·'));
          li.appendChild(document.createTextNode(it.lesson));
          if (it.need) li.appendChild(el('span', 'ineed', '当时的要求：' + it.need));
          grp.appendChild(li);
        });
        card.appendChild(grp);
      });
    }
    box.appendChild(card);

    var md = I.memory || null;
    var dims = ['目标', '边界', '规则', '偏好', '背景', '验收', '分工', '反馈', '性格'];

    // 项目级：项目经验与规则只在这个项目里生效，单独成卡。
    var pc2 = el('section', 'icard wide');
    pc2.appendChild(el('h2', null, '项目经验与规则'));
    if (md && md.project && md.project.due) {
      var pt = el('p', 'isub', '⚠ 该归纳了：自上次新增 ' + md.project.lessons + ' 条经验、' + md.project.sessions + ' 个会话');
      pt.style.color = '#8a5a00';
      pc2.appendChild(pt);
    }
    var excludedMemories = (pf.excluded && pf.excluded.project || []);
    if (excludedMemories.length) pc2.appendChild(el('p', 'isub', '失效或无证据 ' + excludedMemories.length + ' 条 · 不进入有效正文或注入'));
    var prows = [];
    (pf.project && pf.project['经验'] || []).forEach(function (e) { prows.push(['项目经验', e]); });
    (pf.project && pf.project['规则'] || []).forEach(function (e) { prows.push(['项目规则', e]); });
    if (!prows.length) pc2.appendChild(el('p', 'iempty', '账本暂无归纳的项目规则与经验；上方「规则与经验」两节可能已列出项目文档（AGENTS.md / RULES.md 等）里的内容。'));
    else {
      var pcover = dims.map(function (d) {
        var n = prows.filter(function (r) { return r[1].dimension === d; }).length;
        return d + (n ? ' ' + n : ' ·');
      }).join(' ');
      pc2.appendChild(el('p', 'isub', '维度覆盖：' + pcover));
      prows.slice(0, 30).forEach(function (r) {
        var d = el('div', 'imem');
        d.appendChild(el('span', 'icl', r[0] + (r[1].id ? ' ' + r[1].id : '') + (r[1].dimension ? ' · ' + r[1].dimension : '') + ' · ' + (r[1].basis || 'model') + '/' + (r[1].validity || 'verified')));
        d.appendChild(document.createTextNode(r[1].text));
        if (r[1].evidence && r[1].evidence.length) {
          var src = r[1].evidence.map(function (ev) {
            return (ev.project || '').replace(/^p-/, '').slice(0, 6) + ':' + (ev.sid || '') + ':' + (ev.seg || '');
          });
          d.appendChild(el('span', 'isrc', '来源 ' + src.join(' · ')));
        }
        pc2.appendChild(d);
      });
    }
    box.appendChild(pc2);
    var failures = I.failures || {};
    Object.keys(failures).forEach(function (key) {
      if (key === 'live') return;
      box.appendChild(el('p', 'state-failed', ({ experience: '经验', profile: '画像', memory: '记忆' }[key] || key) + '读取失败 · ' + failures[key]));
    });
  }

  function contextStatus() {
    if (!context) return { kind: 'unknown', label: '上下文生成中' };
    if (context.error) return { kind: 'failed', label: '上下文生成失败' };
    if (!context.full) return { kind: 'missing', label: '上下文缺失' };
    if (context.revision !== v.revision) return { kind: 'stale', label: '上下文版本过期' };
    if (context.validation && context.validation.ok !== true) return { kind: 'failed', label: '上下文校验失败' };
    if (contextCache && contextCache.stale) return { kind: 'stale', label: '上下文缓存失效' };
    if (contextCache && !contextCache.valid) return { kind: 'failed', label: '上下文缓存不可用' };
    return { kind: 'valid', label: '上下文有效' };
  }
  function contextUsable() { return contextStatus().kind === 'valid'; }
  function contextSections() {
    var out = {}, current = '';
    String(context && context.full || '').split(/\\r?\\n/).forEach(function (line) {
      if (line.indexOf('## ') === 0) { current = line.slice(3); if (/^错误(?:\\s|$)/.test(current)) current = '错误'; out[current] = []; }
      else if (current && line.trim()) out[current].push(line);
    });
    return out;
  }
  function contextBanner(box) {
    box.textContent = '';
    var message = '', bad = false;
    var status = contextStatus();
    if (!context) message = '项目上下文正在后台生成；本页仍显示当前任务与会话实时。';
    else if (context.error) { message = '上下文生成失败：' + context.error.message; bad = true; }
    else if (status.kind === 'failed') {
      var failedChecks = Object.keys((context.validation && context.validation.checks) || {}).filter(function (k) { return !context.validation.checks[k]; });
      message = '上下文校验失败' + (failedChecks.length ? '：' + failedChecks.join('、') : (contextCache && contextCache.valid === false ? '：缓存不可用' : '：未提供失败项'));
      bad = true;
    }
    else if (status.kind === 'missing') message = '上下文正文缺失。';
    else if (status.kind === 'stale') message = '上下文已过期，等待后台按最新文档与任务刷新。';
    if (!message) return;
    box.appendChild(el('p', 'ctxbanner' + (bad ? ' bad' : ''), message));
  }
  function sourceRef(id) {
    var b = el('button', 'source-ref', '[' + id + ']');
    b.type = 'button'; b.title = '查看来源 ' + id;
    b.addEventListener('click', function () { showSource(id); });
    return b;
  }
  function taskRef(id) {
    var b = el('button', 'source-ref', '[' + id + ']'), task = id.split('@')[0];
    b.type = 'button'; b.title = '查看执行任务 ' + task.slice(2);
    b.addEventListener('click', function () { if (task === 'P:progress') setSection('execution'); else open(task.slice(2)); });
    return b;
  }
  var planStateLabel = { ready: '可回答', partial: '不完整', missing: '缺失', conflicting: '冲突', stale: '已过期', unknown: '未知' };
  function planStatusKind(status) {
    if (contextCache && contextCache.stale) return 'stale';
    if (context && context.revision !== v.revision) return 'stale';
    return planStateLabel[status] ? status : 'unknown';
  }
  function planStateBadge(status) {
    var kind = planStatusKind(status);
    return el('span', 'state-' + kind, kind + ' · ' + (planStateLabel[kind] || '未知'));
  }
  function renderPlan(box) {
    var plan = context && context.plan;
    if (!plan) return false;
    var section = el('section', 'ctxsection'); section.dataset.plan = 'd12';
    section.appendChild(el('h3', null, '当前计划与下一步 · ' + planStatusKind(plan.status)));
    var row = function (name, label, value, status, sourceId, ref) {
      var line = el('div', 'coverage-row'); line.dataset.planRow = name;
      line.appendChild(el('b', null, label)); line.appendChild(planStateBadge(status));
      line.appendChild(el('span', null, value || '未写明'));
      if (ref) line.appendChild(taskRef(ref)); else if (sourceId) line.appendChild(sourceRef(sourceId));
      section.appendChild(line);
    };
    row('current', '当前阶段', plan.current && plan.current.text, plan.current && plan.current.status, plan.current && plan.current.sourceId);
    row('suggestion', '计划建议', plan.plannedNext && plan.plannedNext.text, plan.plannedNext && plan.plannedNext.status, plan.plannedNext && plan.plannedNext.sourceId);
    row('next', '当前唯一下一步', plan.next && plan.next.text, plan.next && plan.next.status, null, plan.next && plan.next.ref);
    row('progress', '最新进度', (plan.progress && plan.progress.date ? plan.progress.date + ' · ' : '') + (plan.progress && plan.progress.text || ''), plan.progress && plan.progress.status, plan.progress && plan.progress.sourceId);
    (plan.undecided || []).forEach(function (text) { section.appendChild(el('div', 'ctxline state-unknown', '未决：' + text)); });
    (plan.outOfScope || []).forEach(function (task) { section.appendChild(el('div', 'ctxline', '范围外建议（不参与单选）：' + task.id + ' ' + task.short)); });
    box.appendChild(section);
    return true;
  }
  function renderCtxSection(box, title) {
    var section = el('section', 'ctxsection');
    section.appendChild(el('h3', null, title));
    var lines = (contextSections()[title] || []);
    if (!contextUsable()) { section.appendChild(el('p', 'ctxempty', contextCache && contextCache.stale ? '旧缓存不作为当前正文。' : '暂无可读正文。')); box.appendChild(section); return; }
    if (!lines.length) { section.appendChild(el('p', 'ctxempty', '生成器未提供这一项。')); box.appendChild(section); return; }
    lines.forEach(function (line) {
      var text = line.trim();
      if (text.slice(0, 2) === '- ') text = text.slice(2);
      var open = text.lastIndexOf('['), close = text.lastIndexOf(']');
      var refs = open >= 0 && close === text.length - 1 ? text.slice(open + 1, close) : '';
      var row = el('div', 'ctxline');
      row.appendChild(document.createTextNode(refs ? text.slice(0, open).trimEnd() : text));
      if (refs) refs.split(',').forEach(function (raw) { var id = raw.trim(); if (id) row.appendChild(id.indexOf('P:') === 0 ? taskRef(id) : sourceRef(id)); });
      section.appendChild(row);
    });
    box.appendChild(section);
  }
  function renderContextCommand(box) {
    var row = el('div', 'ctxcmd');
    row.appendChild(el('code', null, 'convledger context --project ' + D.key));
    var copy = el('button', null, '复制'); copy.type = 'button';
    copy.addEventListener('click', function () {
      var cmd = 'convledger context --project ' + D.key;
      (navigator.clipboard ? navigator.clipboard.writeText(cmd) : Promise.reject()).then(function () { copy.textContent = '已复制'; }, function () { copy.textContent = '手动复制'; });
    });
    row.appendChild(copy); box.appendChild(row);
  }
  function renderOverview() {
    renderLive();
    contextBanner(document.getElementById('contextbanner'));
    var c = (v.counts && v.counts.project) || {};
    var sc = v.scopeCounts || (v.counts && v.counts.scopeCounts) || {};
    var countText = function (key) { return Number.isFinite(c[key]) ? c[key] : '—'; };
    counts.textContent = '';
    [['已完成', countText('done') + ' / 纳入范围 ' + countText('inScope')], ['进行中', countText('active')], ['未开始', countText('planned')], ['待验证', countText('awaiting')], ['受阻', countText('blocked')], ['未知', countText('unknown')],
      ['范围外建议', Number.isFinite(sc.suggested) ? sc.suggested : '—'], ['范围未知', Number.isFinite(sc.unknown) ? sc.unknown : '—'], ['完成率', (Number.isFinite(sc.completionRate) ? sc.completionRate : '—') + '%'], ['已取消', countText('cancelled')], ['待整理材料', Number.isFinite(v.counts && v.counts.unorganized) ? v.counts.unorganized : '—']].forEach(function (kv) {
      var s = el('span'); s.appendChild(document.createTextNode(kv[0] + ' ')); s.appendChild(el('b', null, kv[1])); counts.appendChild(s);
    });
    var box = document.getElementById('overviewbody'); box.textContent = '';
    renderContextCommand(box);
    renderCtxSection(box, '进度');
    if (!renderPlan(box)) renderCtxSection(box, '下一步');
    if (contextUsable() && context.recentCommits && context.recentCommits.length) {
      var recent = el('section', 'ctxsection'); recent.appendChild(el('h3', null, '近期成果 · 不归因 Agent'));
      context.recentCommits.forEach(function (item) { recent.appendChild(el('div', 'ctxline', item.text)); });
      box.appendChild(recent);
    }
    if (context && context.gaps) {
      var gaps = el('section', 'ctxsection'); gaps.appendChild(el('h3', null, '缺口'));
      gaps.appendChild(el('div', 'ctxline', '最近块成果标题 ' + context.gaps.recentSummaryCount + '/' + context.gaps.sessions + ' · git 不归因 Agent · 人工优先级未记录'));
      box.appendChild(gaps);
    }
  }
  function renderContent() {
    var box = document.getElementById('contentbody'); box.textContent = '';
    // 结构化画像优先；旧缓存没有 portrait 时回退到逐行铺字，不白屏
    if (D.portrait && D.portrait.sections && D.portrait.sections.length) { renderPortrait(box, D.portrait); return; }
    renderCtxSection(box, '项目与边界'); renderCtxSection(box, '架构'); renderCtxSection(box, '进度'); renderPlan(box);
    if (context && context.completedPlans && context.completedPlans.length) {
      var done = el('section', 'ctxsection'); done.appendChild(el('h3', null, '已完成计划'));
      context.completedPlans.forEach(function (item) {
        var row = el('div', 'ctxline'); row.appendChild(document.createTextNode(item.text));
        if (item.source && item.source.anchor) row.appendChild(sourceRef(item.source.id));
        done.appendChild(row);
      });
      box.appendChild(done);
    }
  }

  var PF_STATE_CN = { ready: '完整', partial: '部分', missing: '缺失', conflicting: '冲突', stale: '过期', 'not-applicable': '不适用' };
  function pfSourceBtn(id) { return id ? sourceRef(id) : null; }
  function pfBlock(block) {
    var wrap = el('div', 'pf-block');
    if (block.type === 'facts') {
      var ul = el('ul', 'pf-facts');
      (block.items || []).forEach(function (it) {
        var li = el('li'); li.appendChild(document.createTextNode(it.text));
        if (it.source || block.source) li.appendChild(pfSourceBtn(it.source || block.source));
        ul.appendChild(li);
      });
      wrap.appendChild(ul);
    } else if (block.type === 'table') {
      var rows = block.rows || [];
      if (!rows.length) return null;
      var tbl = el('table', 'pf-table');
      var thead = el('thead'), htr = el('tr');
      (block.head || []).forEach(function (h) { htr.appendChild(el('th', null, h)); });
      thead.appendChild(htr); tbl.appendChild(thead);
      var tbody = el('tbody');
      rows.forEach(function (r) {
        var tr = el('tr');
        r.forEach(function (c) { tr.appendChild(el('td', null, c)); });
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody); wrap.appendChild(tbl);
      if (block.source) wrap.appendChild(pfSourceBtn(block.source));
    } else if (block.type === 'flow') {
      var fl = el('div', 'pf-flow');
      (block.nodes || []).forEach(function (n, i) {
        if (i) fl.appendChild(el('span', 'pf-arrow', '→'));
        fl.appendChild(el('span', 'pf-node', n.label));
      });
      wrap.appendChild(fl);
      if (block.source) wrap.appendChild(pfSourceBtn(block.source));
    } else if (block.type === 'stats') {
      var grid = el('div', 'pf-stats');
      (block.items || []).forEach(function (it) {
        var c = el('div', 'pf-stat state-' + (it.state || 'ready'));
        c.appendChild(el('b', null, it.value)); c.appendChild(el('span', null, it.label));
        grid.appendChild(c);
      });
      wrap.appendChild(grid);
    } else if (block.type === 'refs') {
      var rl = el('div', 'pf-refs');
      (block.items || []).forEach(function (it) {
        var code = el('code', null, it.cmd); code.title = it.label; rl.appendChild(code);
      });
      wrap.appendChild(rl);
    }
    return wrap.children.length ? wrap : null;
  }
  function renderPortrait(box, portrait) {
    var cov = portrait.coverage || {};
    var top = el('div', 'pf-top');
    [['章节', cov.total], ['完整', cov.ready], ['部分', cov.partial], ['缺失', cov.missing], ['不适用', cov['not-applicable'] || 0], ['冲突', (cov.conflicting || 0) + (cov.stale || 0)]].forEach(function (kv) {
      var s = el('span'); s.appendChild(document.createTextNode(kv[0] + ' ')); s.appendChild(el('b', 'pf-num', kv[1] == null ? '—' : kv[1])); top.appendChild(s);
    });
    var pr = portrait.profile || {};
    if (pr.kindLabel) { var kind = el('span', 'pf-kind', pr.kindLabel); kind.title = (pr.signals || []).join(' · '); top.appendChild(kind); }
    top.appendChild(el('span', 'pf-rev', 'r' + (portrait.revision == null ? '?' : portrait.revision)));
    box.appendChild(top);
    var layout = el('div', 'pf-layout');
    var nav = el('nav', 'pf-nav'); nav.setAttribute('aria-label', '画像章节');
    var body = el('div', 'pf-body');
    var sections = (portrait.sections || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var first = sections[0];
    sections.forEach(function (sec, idx) {
      var id = 'pf-' + sec.id;
      var btn = el('button', null);
      btn.type = 'button'; btn.dataset.pf = sec.id;
      btn.appendChild(el('i', 'pf-dot ' + (sec.status || 'missing')));
      btn.appendChild(el('span', null, sec.order + '. ' + sec.title));
      btn.appendChild(el('span', 'pf-n', PF_STATE_CN[sec.status] || sec.status));
      btn.addEventListener('click', function () {
        var target = document.getElementById(id);
        if (target) target.scrollIntoView({ block: 'start', behavior: 'smooth' });
        Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b) { b.setAttribute('aria-current', b === btn ? 'true' : 'false'); });
      });
      if (idx === 0) btn.setAttribute('aria-current', 'true');
      nav.appendChild(btn);

      var ch = el('section', 'pf-ch'); ch.id = id;
      var h = el('h3'); h.appendChild(document.createTextNode(sec.order + '. ' + sec.title));
      h.appendChild(el('span', 'pf-q', sec.question || ''));
      h.appendChild(el('span', 'pf-badge ' + (sec.status || 'missing'), PF_STATE_CN[sec.status] || sec.status || '未知'));
      ch.appendChild(h);
      (sec.blocks || []).forEach(function (b) { var node = pfBlock(b); if (node) ch.appendChild(node); });
      if (sec.gaps && sec.gaps.length) {
        var g = el('div', 'pf-gaps');
        sec.gaps.forEach(function (x) { g.appendChild(el('div', null, x)); });
        ch.appendChild(g);
      }
      body.appendChild(ch);
    });
    layout.appendChild(nav); layout.appendChild(body); box.appendChild(layout);
  }
  function renderRules() {
    var box = document.getElementById('rulesbody'); box.textContent = '';
    renderCtxSection(box, '规则'); renderCtxSection(box, '经验');
    renderInsights();
  }
  var PM_CAT_CN = { tool_error: '工具错误', command_failure: '命令失败', incomplete: '执行中断', security_blocked: '安全拦截', correction: '用户纠正', other: '其他' };
  var PM_STATUS_CN = { raw: '待补修法', candidate: '候选', guarded: '已守卫', ignored: '已忽略', resolved: '已解决' };
  function pmPill(cls, text) { var s = el('span', 'pm-pill ' + cls, text); return s; }
  function renderMistakeStat(stats) {
    var grid = el('div', 'pm-stats');
    [['错题总数', stats.total, 'st-total'], ['待补修法', stats.pending, 'st-unsolved'],
      ['已有修法', stats.solvable, 'st-solved'], ['项目守卫', stats.guards, 'st-guard']].forEach(function (kv) {
      var c = el('div', 'pm-stat ' + kv[2]);
      c.appendChild(el('b', null, kv[1] == null ? '—' : kv[1]));
      c.appendChild(el('span', null, kv[0]));
      grid.appendChild(c);
    });
    return grid;
  }
  function renderMistakeRow(e) {
    var row = el('div', 'pm-row');
    var r1 = el('div', 'pm-r1');
    r1.appendChild(el('span', 'pm-id', e.id || ''));
    r1.appendChild(el('span', 'pm-head', e.headline || e.category || '未命名错题'));
    r1.appendChild(pmPill('st-' + (e.status || 'raw'), PM_STATUS_CN[e.status] || e.status || '待补'));
    if (e.solveClass === 'solvable') r1.appendChild(pmPill('sc-solvable', '有修法'));
    row.appendChild(r1);
    if (e.category) row.appendChild(el('p', 'pm-excerpt', '分类：' + (PM_CAT_CN[e.category] || e.category)));
    if (e.excerpt) row.appendChild(el('p', 'pm-excerpt', String(e.excerpt).slice(0, 240)));
    var fix = e.fixedBy && (e.fixedBy.command || e.fixedBy.note) || e.workaround && (e.workaround.command || e.workaround.note) || e.hint;
    if (fix) {
      var fp = el('p', 'pm-fix');
      fp.appendChild(el('b', null, '修法：'));
      fp.appendChild(document.createTextNode(typeof fix === 'string' ? fix.slice(0, 240) : (fix.command || fix.note || '')));
      row.appendChild(fp);
    }
    return row;
  }
  function renderErrors() {
    var box = document.getElementById('errorsbody'); box.textContent = '';
    var top = el('div', 'pm-top');
    top.appendChild(el('span', null, '项目错题画像 · 只统计本项目'));
    top.appendChild(el('span', 'pm-hint', '数据源：本机错题本（按项目过滤），与全机错题本页分工：这里是本项目速览'));
    var open = el('button', 'pm-open', '打开全机错题本 →'); open.type = 'button';
    open.addEventListener('click', function () { window.parent.location.href = '/app?view=mistakes&project=' + encodeURIComponent(D.key); });
    top.appendChild(open);
    box.appendChild(top);
    var loading = el('p', 'pm-empty', '正在读取本项目错题…'); box.appendChild(loading);
    fetch('/mistakes.json?all=1&project=' + encodeURIComponent(D.key), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        loading.textContent = '';
        if (!d) { box.appendChild(el('p', 'pm-empty', '错题数据读取失败，请稍后重试。')); return; }
        var entries = (d.entries || []).filter(function (e) { return e.project === D.key; });
        var pending = entries.filter(function (e) { return e.status === 'raw' || e.status === 'candidate'; });
        var solvable = entries.filter(function (e) { return e.solveClass === 'solvable'; });
        var guardLines = (d.guardRows || []).filter(function (g) { return g.project === D.key; });
        var guardN = (d.guards && d.guards.byProject && d.guards.byProject[D.key]) || 0;
        box.appendChild(renderMistakeStat({ total: entries.length, pending: pending.length, solvable: solvable.length, guards: guardN }));
        var list = el('section', 'pm-sec');
        var h = el('h3', null, '错题清单'); h.appendChild(el('span', 'pm-n', entries.length)); list.appendChild(h);
        var filterBar = el('div', 'pm-filter');
        var rowsHost = el('div');
        var modes = [
          { key: 'all', label: '全部 ' + entries.length, pick: function () { return entries; } },
          { key: 'pending', label: '待补 ' + pending.length, pick: function () { return pending; } },
          { key: 'solvable', label: '有修法 ' + solvable.length, pick: function () { return solvable; } },
        ];
        var drawRows = function (mode) {
          rowsHost.textContent = '';
          var picked = modes.filter(function (m) { return m.key === mode; })[0].pick();
          if (!picked.length) rowsHost.appendChild(el('p', 'pm-empty', '这一档暂无错题。'));
          else picked.slice(0, 40).forEach(function (e) { rowsHost.appendChild(renderMistakeRow(e)); });
          if (picked.length > 40) rowsHost.appendChild(el('p', 'pm-empty', '仅显示最近 40 条，完整清单请打开全机错题本。'));
        };
        modes.forEach(function (m) {
          var b = el('button', null, m.label); b.type = 'button';
          b.setAttribute('aria-pressed', m.key === 'all' ? 'true' : 'false');
          b.addEventListener('click', function () {
            Array.prototype.forEach.call(filterBar.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
            b.setAttribute('aria-pressed', 'true'); drawRows(m.key);
          });
          filterBar.appendChild(b);
        });
        list.appendChild(filterBar); list.appendChild(rowsHost);
        if (!entries.length) rowsHost.appendChild(el('p', 'pm-empty', '本项目暂无错题记录。'));
        else drawRows('all');
        box.appendChild(list);
        var gs = el('section', 'pm-sec');
        var gh = el('h3', null, '项目守卫'); gh.appendChild(el('span', 'pm-n', guardN)); gs.appendChild(gh);
        if (!guardLines.length) gs.appendChild(el('p', 'pm-empty', guardN ? '守卫 ' + guardN + ' 条（规则详情见全机错题本）。' : '本项目暂无守卫。'));
        else guardLines.forEach(function (g) {
          var c = el('div', 'pm-guard');
          c.appendChild(el('div', 'pm-gh', g.title || g.category || '守卫'));
          c.appendChild(el('div', 'pm-gf', g.fix || g.useInstead || g.note || ''));
          gs.appendChild(c);
        });
        box.appendChild(gs);
        // 注入短包里的错误段作为补充，默认折叠，避免与统计重复；需要原文口径时展开。
        var extra = el('details', 'pm-sec');
        var sum = el('summary', null, '上下文错误段（给 Agent 的注入口径）'); sum.style.cursor = 'pointer'; extra.appendChild(sum);
        renderCtxSection(extra, '错误');
        box.appendChild(extra);
        if (context && context.memory && context.memory.staleCount) box.appendChild(el('p', 'ctxempty', '已过滤 ' + context.memory.staleCount + ' 条失效记忆。'));
      })
      .catch(function () { loading.textContent = '错题数据读取失败，请稍后重试。'; });
  }
  function renderSources() {
    var box = document.getElementById('sourcesbody'); box.textContent = '';
    var status = contextStatus(), state = el('p', 'ctxempty state-' + status.kind);
    state.dataset.contextState = status.kind;
    state.textContent = status.label + (status.kind === 'valid' ? ' · 启发式预算通过 · 真实计费未测' : '');
    box.appendChild(state);
    if (contextCache && contextCache.cachedAt) box.appendChild(el('p', 'ctxempty', '缓存于 ' + String(contextCache.cachedAt).slice(0, 19).replace('T', ' ')));
    if (!context) return;
    var val = context.validation || {}, measure = val.measurement || {};
    if (measure.pointer || measure.full) {
      var grid = el('div', 'ctxgrid');
      [['pointer', measure.pointer], ['full', measure.full]].forEach(function (kv) {
        var m = kv[1]; if (!m) return;
        var card = el('div', 'ctxcard'); card.appendChild(el('b', null, kv[0]));
        card.appendChild(el('span', null, m.tokens + ' / ' + m.conservativeTokens + ' tok · 预算 ' + m.budget));
        grid.appendChild(card);
      });
      box.appendChild(grid);
    }
    if (val.checks) {
      var checks = el('section', 'ctxsection'); checks.appendChild(el('h3', null, '校验'));
      Object.keys(val.checks).forEach(function (k) { checks.appendChild(el('div', 'coverage-row', k + '：' + (val.checks[k] ? '通过' : '未过'))); });
      box.appendChild(checks);
    }
    if (context.coverage && context.coverage.length) {
      var cov = el('section', 'ctxsection'); cov.appendChild(el('h3', null, '覆盖'));
      context.coverage.forEach(function (row) {
        var kind = planStatusKind(row.status);
        var line = el('div', 'coverage-row'); line.dataset.coverage = row.id; line.dataset.status = kind;
        line.appendChild(el('b', null, row.question)); line.appendChild(el('span', 'state-' + kind, kind + ' · ' + (planStateLabel[kind] || '未知') + (row.reason ? ' · ' + row.reason : '')));
        (row.sources || []).forEach(function (id) { line.appendChild(id.indexOf('P:') === 0 ? taskRef(id) : sourceRef(id)); });
        cov.appendChild(line);
      });
      box.appendChild(cov);
    }
    var stale = {};
    (val.staleDocs || []).forEach(function (row) { stale[row.id] = true; });
    var list = el('section', 'ctxsection'); list.appendChild(el('h3', null, '正文来源'));
    (context.sources || []).forEach(function (s) {
      var row = el('div', 'source-item'); row.id = 'source-' + s.id;
      var head = el('div', 'source-head'); head.appendChild(el('span', 'source-id', s.id)); head.appendChild(el('span', 'source-kind', s.kind));
      if (s.basis) head.appendChild(el('span', 'source-basis', 'basis=' + s.basis));
      if (stale[s.id]) head.appendChild(el('span', 'source-stale', '已失效'));
      row.appendChild(head);
      var sourceUrl = '/p/' + encodeURIComponent(D.key) + '/source/' + encodeURIComponent(s.id);
      var anchor = el('a', 'source-anchor', s.anchor || '无锚点'); anchor.href = sourceUrl; anchor.target = '_blank'; anchor.rel = 'noopener'; anchor.title = '打开来源 ' + s.id; row.appendChild(anchor);
      if (s.hash) row.appendChild(el('span', 'source-basis', 'hash ' + s.hash));
      list.appendChild(row);
    });
    if (!(context.sources || []).length) list.appendChild(el('p', 'ctxempty', '没有来源。'));
    box.appendChild(list);
    if (pendingSource) { var hit = document.getElementById('source-' + pendingSource); pendingSource = null; if (hit) hit.scrollIntoView({ block: 'center' }); }
  }
  function renderExecution() {
    zr.value = String(Math.round(zoom)); zpct.textContent = Math.round(zoom) + '%';
    Array.prototype.forEach.call(document.querySelectorAll('.zoom button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-lv') === level ? 'true' : 'false');
    });
    stage.textContent = '';
    if (!v.tasks.length) { stage.appendChild(el('p', 'empty', '这个项目还没有整理成任务。会话证据仍在会话库里。')); drawGraph(); return; }
    v.counts.milestones.forEach(function (m) {
      var meta = v.milestones.find(function (x) { return x.id === m.id; }) || {};
      var box = el('section', 'ms');
      box.appendChild(el('h2', null, m.id + ' ' + (meta.short || '')));
      box.appendChild(el('p', 'mcount', '完成 ' + (Number.isFinite(m.done) ? m.done : '—') + ' / 纳入范围 ' + (Number.isFinite(m.inScope) ? m.inScope : '—')));
      tasksOf(m.id).forEach(function (t) { box.appendChild(taskNode(t, level)); });
      stage.appendChild(box);
    });
    var assigned = {};
    v.counts.milestones.forEach(function (m) { assigned[m.id] = true; });
    var loose = v.tasks.filter(function (t) { return !assigned[t.milestoneId]; });
    if (loose.length) {
      var unassigned = el('section', 'ms');
      unassigned.appendChild(el('h2', null, '未归里程碑'));
      unassigned.appendChild(el('p', 'mcount', loose.length + ' 个任务 · 仍保留原状态与验收'));
      loose.forEach(function (t) { unassigned.appendChild(taskNode(t, level)); });
      stage.appendChild(unassigned);
    }
    drawGraph();
    if (selected && level === 'near') { var hit = document.getElementById(selected); if (hit) hit.scrollIntoView({ block: 'center' }); }
    focusPending();
  }
  function pollClock(s) {
    var d = new Date(String(s || ''));
    if (isNaN(d.getTime())) return '';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function renderContextState() {
    var node = document.getElementById('contextstate'), status = contextStatus();
    if (!node) return;
    node.textContent = '';
    var f = v && v.freshness || {};
    var failed = pollError || f.error || ['failed', 'source-unreadable', 'worker-failed'].indexOf(f.state) >= 0;
    node.className = 'context-state' + (failed || status.kind !== 'valid' ? ' bad' : '');
    if (failed) {
      var error = (pollError && pollError.error) || f.error || { message: '读取失败' };
      var last = (pollError && pollError.lastSuccessAt) || f.lastSuccessAt;
      node.appendChild(document.createTextNode('读取失败 · ' + (error.message || error.code || '请重试')
        + (pollClock((pollError && pollError.generatedAt) || f.generatedAt) ? ' · 失败于 ' + pollClock((pollError && pollError.generatedAt) || f.generatedAt) : '')
        + (pollClock(last) ? ' · 上次成功 ' + pollClock(last) : '')));
      var retry = el('button', null, '重试'); retry.type = 'button';
      retry.addEventListener('click', function () { pollProject(true); });
      node.appendChild(retry);
      node.title = '已保留上一次成功数据；重试成功后自动恢复';
      return;
    }
    node.appendChild(document.createTextNode(status.label + (status.kind === 'valid' ? ' · 真实计费未测' : '')));
  }
  function render() {
    document.body.dataset.section = active;
    SECTIONS.forEach(function (name) {
      var panel = document.getElementById('panel-' + name); if (panel) panel.hidden = name !== active;
      var nav = document.querySelector('.project-nav button[data-section="' + name + '"]');
      if (nav) { if (name === active) nav.setAttribute('aria-current', 'page'); else nav.removeAttribute('aria-current'); }
    });
    renderContextState();
    if (active === 'overview') renderOverview();
    else if (active === 'content') renderContent();
    else if (active === 'rules') renderRules();
    else if (active === 'errors') renderErrors();
    else if (active === 'execution') renderExecution();
    else renderSources();
  }

  Array.prototype.forEach.call(document.querySelectorAll('.project-nav button'), function (b) {
    b.addEventListener('click', function () { setSection(b.getAttribute('data-section')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.zoom button'), function (b) {
    b.addEventListener('click', function () { zoom = +b.getAttribute('data-z'); level = b.getAttribute('data-lv'); hash(); render(); });
  });
  zr.addEventListener('input', function () { setZoom(+zr.value); });
  document.addEventListener('wheel', function (e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 4 : -4));
  }, { passive: false });
  document.addEventListener('keydown', function (e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var map = { '1': [10, 'overview'], '2': [35, 'far'], '3': [60, 'mid'], '4': [85, 'near'] };
    if (map[e.key]) { zoom = map[e.key][0]; level = map[e.key][1]; hash(); render(); }
  });
  document.getElementById('pname').textContent = D.name || D.key;
  var zp = document.getElementById('zproject');
  if (zp) zp.textContent = '项目 · ' + (D.name || D.key);
  var prevEl = document.getElementById('prev');
  prevEl.textContent = '任务模型 r' + v.revision + ' · 收尾后更新';
  prevEl.title = '任务/验收只在 sync --put 后更新；上面的会话实时每 5 秒更新';
  render();

  // 本项目错题：只读摘要，不扫账本；点一下回 App 的错题本。
  function loadMistakeLine() {
    fetch('/mistakes.json?all=1&project=' + encodeURIComponent(D.key), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var line = document.getElementById('mistakeline');
        if (!line) return;
        var t = (d && d.summary && d.summary.totals) || {};
        var g = (d && d.guards) || {};
        var n = (d && d.entries && d.entries.length) || 0;
        if (!n && !t.pending) { line.hidden = true; return; }
        line.hidden = false;
        var bits = ['本项目错题 ' + Math.max(0, n - (t.ignored || 0))];
        if (t.pending) bits.push('待补修法 ' + t.pending);
        if (t.resolved) bits.push('已解决 ' + t.resolved);
        line.textContent = bits.join(' · ');
        line.title = '总共 ' + n + ' 条 · 永久 ' + (g.permanent || 0);
        line.onclick = function () { window.parent.location.href = '/app?view=mistakes'; };
      })
      .catch(function () { /* 离线就等下一轮 */ });
  }
  loadMistakeLine();
  setInterval(loadMistakeLine, 30000);

  /* 项目页不是快照：每 5 秒读一次 data.json；revision 或会话实时位变了才重画
     （档位与选中都保留）。任务模型要 sync 后才会变，但账本步数不用等收尾。 */
  function liveSig(x) {
    var l = x && x.live;
    var i = x && x.insights;
    var ins = i ? [i.experience && i.experience.sig, i.profile && i.profile.sig, JSON.stringify(i.failures || {})].join('/') : '';
    if (!l || !l.session) return ins;
    return [l.session.id, l.session.live ? 1 : 0, l.session.idleMin, l.step && l.step.n, l.step && l.step.block, l.pendingBytes, ins].join(':');
  }
  function contextSig(x) {
    var c = x && x.context, m = x && x.contextCache, p = x && x.portrait;
    return [c && c.generatedAt, c && c.revision, c && c.error && c.error.message, m && m.cachedAt, m && m.stale, c && c.full,
      p && p.revision, p && p.generatedAt, p && p.coverage && p.coverage.ready, p && p.error && p.error.message,
      x && x.freshness && x.freshness.state, x && x.freshness && x.freshness.lastSuccessAt].join('|');
  }
  var pollBusy = false;
  function pollProject(force) {
    if (pollBusy) return;
    pollBusy = true;
    fetch('/p/' + encodeURIComponent(D.key) + '/data.json' + (force ? '?force=1' : ''), { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) return r.json().then(function (d) {
          var error = new Error((d && d.freshness && d.freshness.error && d.freshness.error.message) || ('HTTP ' + r.status));
          error.freshness = d && d.freshness;
          throw error;
        });
        return r.json();
      })
      .then(function (next) {
        var f = next && next.freshness || {};
        if (f.error || ['failed', 'source-unreadable', 'worker-failed'].indexOf(f.state) >= 0) {
          pollError = { state: f.state, error: f.error || { message: '后台读取失败' }, generatedAt: f.generatedAt, lastSuccessAt: f.lastSuccessAt };
          renderContextState();
          return;
        }
        pollError = null;
        if (!next || (next.revision === v.revision && liveSig(next) === liveSig(v) && contextSig(next) === contextSig(v))) { renderContextState(); return; }
        dataAt = next.at || dataAt;
        v = next; D.view = next;
        context = next.context || null;
        contextCache = next.contextCache || null;
        portrait = next.portrait || null;
        D.portrait = portrait;
        document.getElementById('prev').textContent = '任务模型 r' + v.revision + ' · 收尾后更新';
        render();
      })
      .catch(function (e) {
        var f = e.freshness || {};
        pollError = { state: f.state || null, error: { code: f.error && f.error.code, message: e.message || '服务暂时不可达' }, generatedAt: f.generatedAt || null, lastSuccessAt: f.lastSuccessAt || null };
        renderContextState();
      })
      .then(function () { pollBusy = false; });
  }
  setInterval(function () { pollProject(false); }, 5000);
})();
</script></body></html>`;
}
