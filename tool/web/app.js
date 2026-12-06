(function () {
  var ICONS = {
    qoder: '/agent-icons/qoder.png',
    'qoder-cn': '/agent-icons/qoder.png',
    'claude-code': '/agent-icons/claude-code.png',
    workbuddy: '/agent-icons/workbuddy.png',
    opencode: '/agent-icons/opencode.png',
    codex: '/agent-icons/codex.png',
    'trae-cn': '/agent-icons/trae-cn.png',
    kimi: '/agent-icons/kimi.png',
    copilot: '/agent-icons/copilot.png',
    codebuddy: '/agent-icons/codebuddy.png',
    kukuai: '/agent-icons/kukuai.png',
    lingxi: '/agent-icons/lingxi.png'
  };
  var EL = {
    totals: document.getElementById('totals'),
    agents: document.getElementById('agents'),
    lessons: document.getElementById('lessons'),
    mems: document.getElementById('mems'),
    events: document.getElementById('events'),
    features: document.getElementById('features'),
    featuremeta: document.getElementById('featuremeta'),
    profilecount: document.getElementById('profilecount'),
    profilegroups: document.getElementById('profilegroups'),
    mistakecount: document.getElementById('mistakecount'),
    mistakegroups: document.getElementById('mistakegroups'),
    mistakefilter: document.getElementById('mistakefilter'),
    alertbar: document.getElementById('alertbar'),
    alertcount: document.getElementById('alertcount'),
    alerttext: document.getElementById('alerttext'),
    llmbar: document.getElementById('llmbar'),
    llmcount: document.getElementById('llmcount'),
    llmtext: document.getElementById('llmtext'),
    llmbarx: document.getElementById('llmbarx'),
    gtoast: document.getElementById('gtoast'),
    mistakebadge: document.getElementById('mistakebadge'),
    prefGuards: document.getElementById('prefGuards'),
    sub: document.getElementById('sub'),
    live: document.getElementById('live'),
    updating: document.getElementById('updating'),
    updatingText: document.getElementById('updatingText'),
    toast: document.getElementById('toast'),
    hdot: document.getElementById('hdot'),
    hstate: document.getElementById('hstate'),
    views: document.querySelectorAll('.view'),
    nav: document.querySelectorAll('.rail nav a[data-view]'),
    viewtitle: document.getElementById('viewtitle'),
    sessiongroups: document.getElementById('sessiongroups'),
    sessionq: document.getElementById('sessionq'),
    sessioncount: document.getElementById('sessioncount'),
    canvasframe: document.getElementById('canvasframe'),
    workframe: document.getElementById('workframe'),
    workproj: document.getElementById('workproj'),
    railnow: document.getElementById('railnow'),
    railnowname: document.getElementById('railnowname'),
    railnowmeta: document.getElementById('railnowmeta'),
    covpct: document.getElementById('covpct'),
    covfill: document.getElementById('covfill'),
    covnote: document.getElementById('covnote'),
    covled: document.getElementById('covled'),
    usagetotals: document.getElementById('usagetotals'),
    usagescan: document.getElementById('usagescan'),
    usagesources: document.getElementById('usagesources'),
    usagesessions: document.getElementById('usagesessions'),
    usageq: document.getElementById('usageq'),
    usagecount: document.getElementById('usagecount'),
    usageinjections: document.getElementById('usageinjections'),
    usageinjmeta: document.getElementById('usageinjmeta'),
    usagereadback: document.getElementById('usagereadback'),
    usagerbmeta: document.getElementById('usagerbmeta'),
    llmstate: document.getElementById('llmstate'),
    llmstatus: document.getElementById('llmstatus'),
    llmovmain: document.getElementById('llmovmain'),
    llmauto: document.getElementById('llmauto'),
    llmkey: document.getElementById('llmkey'),
    llmbase: document.getElementById('llmbase'),
    llmmodel: document.getElementById('llmmodel'),
    llmmsg: document.getElementById('llmmsg'),
    llmkeys: document.getElementById('llmkeys'),
    llmkeystate: document.getElementById('llmkeystate'),
    llmlive: document.getElementById('llmlive'),
    llmsave: document.getElementById('llmsave'),
    llmbridge: document.getElementById('llmbridge'),
    llmrefresh: document.getElementById('llmrefresh'),
    llmmagpie: document.getElementById('llmmagpie'),
    llmtest: document.getElementById('llmtest'),
    llmclear: document.getElementById('llmclear'),
    prefProfile: document.getElementById('prefProfile'),
    prefAutoBuild: document.getElementById('prefAutoBuild')
  };
  var timer = null;
  var sidMap = {};
  var ALL = { groups: [], sessions: [], count: 0, list: [] };
  var MISTAKES = {};
  var LAST_ALERT = null;
  var BY_ID = {};
  var EXPANDED = {};
  var LAST = { st: null, sess: null };
  // 功能表与画像只在拿到合法载荷时替换；失败保留上次成功数据并单独显示原因。
  var LAST_FEATURES = null;
  var FEATURES_ERROR = null;
  var LAST_PROFILE = null;
  var PROFILE_ERROR = null;
  var PROFILE_OK_AT = null;
  var LAST_MISTAKES = null;
  var MISTAKES_ERROR = null;
  var PREFS = null;
  // 连接状态只认服务端快照；操作结果用持久回执展示，不先改本地布尔值。
  var LIVE = null;
  var DISABLED = [];   // 用户手动弃用的模型（后台挑模型时先剔掉）
  var ALLOWED = [];    // 用户显式恢复的模型（可例外使用昂贵模型）
  var modelPolicySaving = false;
  var liveTimer = null;
  var currentView = 'board';
  var currentSession = null;
  var currentProject = null;
  var PROJECTS = [];
  var projectsLoaded = false;
  var projectsAt = 0;
  var VIEW_TITLE = { board: '本机看板', sessions: '会话', canvas: '会话地图', work: '项目工作台', profile: '用户画像', mistakes: '错题本', usage: '用量', settings: '模型配置', guide: '使用说明' };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var CHEV = {
    right: 'M6 3.5 10.5 8 6 12.5',
    down: 'M3.5 6 8 10.5 12.5 6',
    up: 'M3.5 10 8 5.5 12.5 10'
  };
  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', CHEV[name]);
    svg.appendChild(p);
    return svg;
  }
  function ago(iso) {
    var t = Date.parse(iso || '');
    if (!t) return '—';
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return s + ' 秒前';
    if (s < 3600) return Math.round(s / 60) + ' 分钟前';
    if (s < 86400) return Math.round(s / 3600) + ' 小时前';
    return Math.round(s / 86400) + ' 天前';
  }
  function chip(text, tone, title) {
    var c = el('span', 'chip' + (tone ? ' ' + tone : ''), text);
    if (title) c.title = title;
    return c;
  }
  // 启动三段只跟真实事件走：开窗 → status.json 返回 → render 完成。不做假倒计时。
  function setBootStage(n, text) {
    var boot = document.getElementById('boot');
    if (!boot) return;
    boot.dataset.stage = String(n);
    if (text) {
      var msg = document.getElementById('bootmsg');
      if (msg) msg.textContent = text;
    }
    for (var i = 1; i <= 3; i++) {
      var s = boot.querySelector('[data-step="' + i + '"]');
      if (s) s.className = i < n ? 'done' : (i === n ? 'on' : '');
    }
  }
  function stat(n, k, hot, title) {
    var c = el('div', 'ro' + (hot ? ' hot' : ''));
    c.appendChild(el('div', 'n', String(n)));
    var kk = el('div', 'k', k);
    if (title) kk.title = title;
    c.appendChild(kk);
    return c;
  }

  function renderCoverage(t) {
    t = t || {};
    var blocks = Number(t.blocks) || 0;
    var sums = Number(t.sums) || 0;
    var pct = blocks > 0 ? Math.round(sums / blocks * 100) : 0;
    if (EL.covpct) EL.covpct.textContent = pct + '%';
    if (EL.covfill) EL.covfill.style.width = pct + '%';
    if (EL.covnote) {
      EL.covnote.textContent = sums + ' / ' + blocks + ' 块';
      EL.covnote.title = sums + ' / ' + blocks + ' 块已写综述';
    }
    if (EL.covled) EL.covled.className = 'led' + ((Number(t.live) || 0) > 0 ? '' : ' idle');
  }

  function renderTotals(t) {
    t = t || {};
    renderCoverage(t);
    var mem = t.memory || { project: 0, user: 0 };
    EL.totals.textContent = '';
    [
      [t.sessions, '会话'],
      [t.segments, '段'],
      [t.blocks, '块'],
      [t.sums, '块综述'],
      [t.phases, '阶段'],
      [t.chapters, '章'],
      [t.lessons, '经验'],
      [(mem.project || 0) + (mem.user || 0), '记忆'],
      [t.live, '实时会话', true]
    ].forEach(function (it) {
      EL.totals.appendChild(stat(it[0] == null ? '—' : it[0], it[1], it[2]));
    });
  }

  function hostState(h) {
    if (!h.hostFound) return { cls: 'off', text: '未安装' };
    var labels = { off: '未连接', partial: '部分接入', installed: '已连接', failed: '连接失败', outdated: '版本过期', 'running-old': '运行旧版' };
    var classes = { off: 'off', partial: 'part', installed: 'ok', failed: 'failed', outdated: 'outdated', 'running-old': 'running-old' };
    if (h.state) return { cls: classes[h.state] || 'off', text: labels[h.state] || h.state };
    var on = [h.hooks && h.hooks.installed, h.mcp && h.mcp.installed, h.skill && h.skill.installed].filter(Boolean).length;
    return on === 3 ? { cls: 'ok', text: '已连接' } : on ? { cls: 'part', text: '部分接入' } : { cls: 'off', text: '未连接' };
  }

  function operationReceipt(card, receipt) {
    if (!card || !receipt) return;
    var old = card.querySelector('.operation-receipt');
    if (old) old.remove();
    var box = el('div', 'operation-receipt' + (receipt.state === 'failed' ? ' failed' : ''));
    var details = el('details');
    details.open = receipt.state === 'failed';
    var summary = el('summary', '', (receipt.state === 'failed' ? '最近操作失败' : '最近操作成功') + ' · ' + (receipt.action || '未知操作'));
    if (receipt.finishedAt) summary.title = new Date(receipt.finishedAt).toLocaleString();
    details.appendChild(summary);
    (receipt.steps || []).forEach(function (step) {
      var row = el('div', 'receipt-step' + (step.ok ? '' : ' bad'));
      var head = el('div', 'receipt-head');
      head.appendChild(el('b', '', step.name || step.layer || '步骤'));
      head.appendChild(el('span', '', step.ok ? '成功' : ('失败 · 退出码 ' + (step.exitCode == null ? '未知' : step.exitCode))));
      row.appendChild(head);
      var text = step.error || step.output;
      if (text) row.appendChild(el('pre', '', text));
      details.appendChild(row);
    });
    if (receipt.persistenceError) details.appendChild(el('div', 'receipt-error', '回执写入失败：' + receipt.persistenceError));
    box.appendChild(details);
    if (receipt.state === 'failed' && receipt.action) {
      var retry = el('button', 'receipt-retry', '重试此操作');
      retry.type = 'button';
      retry.dataset.client = receipt.host || receipt.client;
      retry.dataset.action = receipt.action;
      retry.dataset.retry = '1';
      box.appendChild(retry);
    }
    card.appendChild(box);
  }

  function renderAgents(hosts, discovered) {
    EL.agents.textContent = '';
    (hosts || []).forEach(function (h) {
      var capNow = Object.assign({}, h.caps || {}, {
        hook: !!(h.hooks && h.hooks.installed),
        mcp: !!(h.mcp && h.mcp.installed),
        skill: !!(h.skill && h.skill.installed),
      });
      var st = hostState(h);
      var card = el('article', 'agent' + (h.hostFound ? '' : ' off'));

      var top = el('div', 'atop');
      var img = document.createElement('img');
      img.src = ICONS[h.id] || '/icon-small.svg';
      img.alt = '';
      img.onerror = function () { img.style.visibility = 'hidden'; };
      top.appendChild(img);
      var nameBox = el('div');
      nameBox.appendChild(el('div', 'aname', h.label));
      var srcFull = h.sourceFound
        ? (h.sessions + ' 个会话' + (typeof h.built === 'number' && h.built < h.sessions ? ' · ' + h.built + ' 已建账' : ''))
        : (h.cached ? '投影缓存 ' + h.cached : '没有本机来源');
      var src = h.sourceFound ? (h.sessions + ' 会话') : srcFull;
      var srcEl = el('div', 'asrc', src);
      srcEl.title = srcFull;
      nameBox.appendChild(srcEl);
      top.appendChild(nameBox);
      var stEl = el('span', 'state ' + st.cls, st.text);
      var tips = [
        (h.hooks && h.hooks.installed) ? '钩子已注册' : '钩子未注册',
        (h.skill && h.skill.installed) ? 'Skill 已装' : 'Skill 未装',
        (h.mcp && h.mcp.installed) ? 'MCP 已连接' : 'MCP 未连接',
      ];
      if (h.id === 'codex' && h.hooks && h.hooks.installed) tips.push('Codex 钩子需项目级信任');
      if (h.id === 'codex' && h.sourceFound && !h.sessions) tips.push('来源未接入');
      stEl.title = [h.stateDetail].concat(tips).filter(Boolean).join(' · ');
      top.appendChild(stEl);
      card.appendChild(top);

      // 补账工角标：这家设为「前台补账」且正在补/暂停时，卡片上直接说明在帮谁。
      if (BK_STATE && BK_STATE.host === h.id && BK_STATE.enabled) {
        var bkChip = el('div', 'bkchip ' + (BK_STATE.state === 'running' ? 'run' : BK_STATE.state === 'queued' ? 'queued' : BK_STATE.state === 'paused' ? 'paused' : BK_STATE.state === 'failed' ? 'failed' : ''));
        bkChip.title = BK_STATE.title || BK_STATE.line || '前台补账';
        bkChip.appendChild(el('i', 'bkcdot'));
        bkChip.appendChild(el('span', '', BK_STATE.short || BK_STATE.line || '前台补账'));
        card.appendChild(bkChip);
      }

      // 在线／使用中：与上面的「已连接」（装没装）分开说清。
      var alive = el('div', 'alive');
      var dot = el('span', 'adot');
      var aliveTips = [];
      if (h.online === true) {
        alive.className += ' on';
        alive.appendChild(dot);
        alive.appendChild(el('span', '', '在线'));
        if (h.onlineBy === 'activity') aliveTips.push('按活动判定');
        if (h.inUse) alive.appendChild(el('b', '', ' · 使用中'));
        else alive.appendChild(el('em', '', ' · 空闲'));
      } else if (h.service) {
        alive.className += ' service';
        alive.appendChild(dot);
        alive.appendChild(el('span', '', '后台服务'));
        aliveTips.push('界面已退，服务仍在跑');
      } else if (h.online === false) {
        alive.appendChild(dot);
        alive.appendChild(el('span', '', '未运行'));
      } else {
        alive.appendChild(dot);
        alive.appendChild(el('span', '', '进程状态读不到'));
      }
      if (h.lastWriteAt) {
        var wrote = el('em', 'at', ago(h.lastWriteAt));
        wrote.title = '最近写入 ' + ago(h.lastWriteAt);
        alive.appendChild(wrote);
      }
      if (h.last) {
        aliveTips.push('最近事件 ' + (h.last.event || '未记事件名') + ' · ' + (h.last.action || '') + ' · ' + ago(h.last.ts));
        alive.title = aliveTips.join(' · ');
        var staleMs = (Date.parse(h.lastWriteAt || '') || 0) - (Date.parse(h.last.ts || '') || 0);
        if (staleMs > 6 * 3600 * 1000) {
          alive.title += ' · 钩子可能没加载';
          var warn = el('em', 'awarn', '⚠');
          warn.title = '宿主事件停在 ' + ago(h.last.ts) + '，但账本还在写；重启宿主或点「修钩子」';
          alive.appendChild(warn);
        }
      }
      if (aliveTips.length && !alive.title) alive.title = aliveTips.join(' · ');
      card.appendChild(alive);
      card.appendChild(capsRow(capNow));

      var prefs = PREFS || { closeoutCadence: 'each', summaryCadence: 'every5', foreground: 'off', hosts: {} };
      var hp = (prefs.hosts && prefs.hosts[h.id]) || {};
      var cad = el('div', 'acadence');
      cad.appendChild(cadenceRow('收尾', h.id, 'closeoutCadence', CLOSEOUT_CN, hp.closeoutCadence, prefs.closeoutCadence));
      cad.appendChild(cadenceRow('补账', h.id, 'summaryCadence', CADENCE_CN, hp.summaryCadence, prefs.summaryCadence));
      cad.appendChild(cadenceRow('前台', h.id, 'foreground', FOREGROUND_CN, hp.foreground, prefs.foreground));
      card.appendChild(cad);

      var ops = el('div', 'aops');
      var mk = function (text, action, primary, cls) {
        var b = el('button', (primary ? 'primary' : '') + (cls ? ' ' + cls : ''), text);
        b.type = 'button';
        b.dataset.client = h.id;
        b.dataset.action = action;
        b.disabled = !h.hostFound;
        return b;
      };
      var hookOn = !!(h.hooks && h.hooks.installed);
      var skillOn = !!(h.skill && h.skill.installed);
      var mcpOn = !!(h.mcp && h.mcp.installed);
      var allOn = hookOn && skillOn && mcpOn && (!h.state || h.state === 'installed');
      // 钩子始终保留「修」入口：注册过也可能被别家工具覆盖，事件停滞后要靠它重装。
      ops.appendChild(mk('修钩子', 'hooks', false));
      if (!skillOn) ops.appendChild(mk('装 Skill', 'skill', false));
      var mcpBtn = mk(mcpOn ? '摘 MCP' : '接 MCP', mcpOn ? 'mcp-remove' : 'mcp', false);
      if (!h.mcp || !h.mcp.supported) mcpBtn.disabled = true;
      ops.appendChild(mcpBtn);
      // 连接的反向：同一张卡上给出退出，不让「装上就拆不掉」成为设计。
      var off = mk('断开', 'disconnect', false, 'danger');
      if (!hookOn && !skillOn && !mcpOn) { off.disabled = true; off.title = '这家还没连接，没有要断的'; }
      ops.appendChild(off);
      // 连接按钮固定放右下角（2 列网格的第 2 列），不再占一整条。
      var connect = mk(allOn ? '已连接' : '一键连接', 'connect', true);
      if (allOn) connect.disabled = true;
      ops.appendChild(connect);
      card.appendChild(ops);
      operationReceipt(card, h.lastOperation);

      EL.agents.appendChild(card);
    });
    renderDiscovered(discovered);
  }

  // 发现：本机扫到、但还没适配器的 agent。骨架与其他卡一致（图标／状态／判据／档位／按钮），
  // 控制项一律禁用：不知道它的 hook 形状就写配置，等于给模型发空指令（见 tool/HOSTS.md 的踩坑复盘）。
  var NOT_ADAPTED = {
    label: '暂不支持接入',
    why: '还没有会话来源与 hook 形状的适配，先只发现'
  };
  var KIND_CN = { '目录': '配置目录', '可执行': '在 PATH 上' };
  function renderDiscovered(disc) {
    ((disc && disc.candidates) || []).forEach(function (c) {
      var mc0 = c.mcp || { supported: false, auto: false };
      var sk0 = c.skill || { supported: false, installed: false };
      var canConnect = !!mc0.auto || !!sk0.supported;
      if (!canConnect) {
        // 无法连接的：一条小卡，只报“已发现本机”；后续适配后这里会自动落到正常卡片。
        var mini = el('article', 'agent mini');
        var mtop = el('div', 'atop');
        if (ICONS[c.id]) {
          var mimg = document.createElement('img');
          mimg.src = ICONS[c.id];
          mimg.alt = '';
          mimg.onerror = function () { mimg.style.visibility = 'hidden'; };
          mtop.appendChild(mimg);
        }
        var mname = el('div');
        mname.appendChild(el('div', 'aname', c.label));
        mtop.appendChild(mname);
        mtop.appendChild(el('span', 'state' + (mc0.supported ? ' part' : ''), mc0.supported ? '已发现' : '未适配'));
        mini.appendChild(mtop);
        mini.appendChild(el('div', 'mini-note', mc0.supported ? 'MCP 需应用内导入' : '已发现本机'));
        mini.title = (c.hits || []).map(function (x) { return (x.kind ? x.kind + ' · ' : '') + x.path; }).join('\n');
        EL.agents.appendChild(mini);
        return;
      }

      var card = el('article', 'agent');   // 已识别就正常显示，不做灰卡

      var top = el('div', 'atop');
      if (ICONS[c.id]) {
        var img = document.createElement('img');
        img.src = ICONS[c.id];
        img.alt = '';
        img.onerror = function () { img.style.visibility = 'hidden'; };
        top.appendChild(img);
      }
      var nameBox = el('div');
      nameBox.appendChild(el('div', 'aname', c.label));
      nameBox.appendChild(el('div', 'asrc', c.note || '本机发现'));
      top.appendChild(nameBox);
      var mc = c.mcp || { supported: false, auto: false };
      var sk = c.skill || { supported: false, installed: false };
      var canSkill = !!sk.supported;
      var skillOn = !!sk.installed;
      var canMcp = !!mc.auto;
      var mcpOn = !!mc.installed;
      var allOn = (canSkill || canMcp) && (!canSkill || skillOn) && (!canMcp || mcpOn) && (!c.state || c.state === 'installed');
      var candidateState = hostState({ hostFound: true, state: c.state, hooks: { installed: false }, mcp: mc, skill: sk });
      var stateText = c.state ? candidateState.text : (allOn ? '已连接' : ((canSkill || canMcp) ? '待接入' : '已发现'));
      var stateCls = c.state ? candidateState.cls : (allOn ? 'ok' : ((canSkill || canMcp) ? 'part' : ''));
      top.appendChild(el('span', 'state' + (stateCls ? ' ' + stateCls : ''), stateText));
      card.appendChild(top);

      if (c.mtime) {
        var alive = el('div', 'alive');
        alive.appendChild(el('span', 'adot'));
        var wroteAt = el('span', '', ago(c.mtime));
        wroteAt.title = '最近写入 ' + ago(c.mtime);
        alive.appendChild(wroteAt);
        card.appendChild(alive);
      }

      // 能力点已经表达 Skill/MCP 状态，不再排文字条；判据路径放悬停。
      card.title = (c.hits || []).map(function (x) { return (x.kind ? x.kind + ' · ' : '') + x.path; }).join('\n');
      card.appendChild(capsRow(Object.assign({}, c.caps || {}, { mcp: mcpOn, skill: skillOn, hook: false })));

      // 没有 Hook 的家不显示收尾/补账/前台档位——那几档对它们是空指令。
      var ops = el('div', 'aops');
      var mkc = function (text, action, primary, cls) {
        var b = el('button', (primary ? 'primary' : '') + (cls ? ' ' + cls : ''), text);
        b.type = 'button';
        b.dataset.client = c.id;
        b.dataset.action = action;
        return b;
      };
      if (canSkill && !skillOn) ops.appendChild(mkc('装 Skill', 'skill', false));
      if (canMcp) ops.appendChild(mkc(mcpOn ? '摘 MCP' : '接 MCP', mcpOn ? 'mcp-remove' : 'mcp', false));
      var off = mkc('断开', 'disconnect', false, 'danger');
      if (!skillOn && !mcpOn) { off.disabled = true; off.title = '这家还没连接，没有要断的'; }
      ops.appendChild(off);
      // 连接按钮固定右下角（2 列网格的第 2 列）。
      var connect = mkc(allOn ? '已连接' : '一键连接', 'connect', true);
      if (allOn) connect.disabled = true;
      ops.appendChild(connect);
      card.appendChild(ops);
      operationReceipt(card, c.lastOperation);

      EL.agents.appendChild(card);
    });
  }

  function segText(s) { return s.built === false ? '未建账' : ((s.segments || 0) + ' 段'); }
  function levelInfo(s) {
    var lv = s.organize && s.organize.level;
    return {
      text: lv === 'organized' ? '已整理' : lv === 'part' ? '欠 ' + (s.organize.gaps || 0) + ' 项' : '未整理',
      cls: lv === 'organized' ? ' ok' : lv === 'part' ? ' part' : ''
    };
  }
  function sessionMatches(s, q) {
    if (!q) return true;
    return [s.title, s.workspace, s.cwd, s.sid8].some(function (v) {
      return String(v || '').toLowerCase().indexOf(q) >= 0;
    });
  }
  function renderGroups() {
    if (!EL.sessiongroups) return;
    var q = String(EL.sessionq && EL.sessionq.value || '').trim().toLowerCase();
    EL.sessiongroups.textContent = '';
    var shown = 0;
    (ALL.groups || []).forEach(function (g) {
      var rows = (g.sessions || []).filter(function (s) { return sessionMatches(s, q); });
      if (!rows.length) return;
      rows.sort(function (a, b) { return Date.parse(b.lastWriteAt || 0) - Date.parse(a.lastWriteAt || 0); });
      shown += rows.length;
      var sec = el('section', 'sgroup');
      var head = el('div', 'sghead');
      var img = document.createElement('img');
      img.src = ICONS[g.runner] || '/icon-small.svg';
      img.alt = '';
      img.onerror = function () { img.style.visibility = 'hidden'; };
      head.appendChild(img);
      head.appendChild(el('b', '', g.label || g.runner));
      var expanded = !!EXPANDED[g.runner];
      var limited = !q && !expanded && rows.length > 4;
      head.appendChild(el('span', '', limited ? ('显示 4 / ' + rows.length) : (rows.length + ' 个会话')));
      if (!q && rows.length > 4) {
        var more = el('button', 'more');
        more.type = 'button';
        more.dataset.more = g.runner;
        more.appendChild(document.createTextNode(expanded ? '收起' : ('展开全部 ' + rows.length + ' 条')));
        more.appendChild(icon(expanded ? 'up' : 'down'));
        head.appendChild(more);
      }
      sec.appendChild(head);
      var cards = el('div', 'sgcards');
      (limited ? rows.slice(0, 4) : rows).forEach(function (s) {
        var lv = levelInfo(s);
        var a = el('a', 'scard');
        a.href = '/s/' + s.id + '/';
        a.title = s.cwd || '';
        a.dataset.session = s.id;
        a.dataset.sessionTitle = s.title || s.workspace || s.sid8;
        var line = el('div', 'sline');
        line.appendChild(el('i', 'dot' + (s.live ? ' live' : '')));
        var mm = MISTAKES && MISTAKES.bySession && MISTAKES.bySession[s.sid8];
        if (mm && (Number(mm.pending || 0) + Number(mm.guarded || 0) + Number(mm.errors24h || 0) > 0)) {
          var md = el('i', 'mdot' + (Number(mm.pending || 0) > 0 ? ' hot' : ''));
          md.title = '错题 ' + (Number(mm.pending || 0) + Number(mm.guarded || 0));
          line.appendChild(md);
        }
        line.appendChild(el('span', 'stitle', s.title || s.workspace || s.sid8));
        line.appendChild(el('span', 'slv' + lv.cls, lv.text));
        var arrow = el('span', 'sarrow');
        arrow.appendChild(icon('right'));
        line.appendChild(arrow);
        a.appendChild(line);
        a.appendChild(el('div', 'smeta', (s.workspace || '—') + ' · ' + segText(s) + ' · ' + (s.live ? '正在写' : ago(s.lastWriteAt))));
        cards.appendChild(a);
      });
      sec.appendChild(cards);
      EL.sessiongroups.appendChild(sec);
    });
    if (EL.sessioncount) {
      EL.sessioncount.textContent = q ? ('匹配 ' + shown + ' 个会话') : (ALL.count + ' 个会话 · ' + (ALL.groups || []).length + ' 家 agent');
    }
    if (!shown) EL.sessiongroups.appendChild(el('p', 'sempty', q ? '没有匹配的会话。' : '还没有账本会话。'));
  }

  function renderSessions(data) {
    var all = [];
    ALL.groups = (data && data.groups) || [];
    ALL.count = (data && data.counts && data.counts.sessions) || 0;
    ALL.groups.forEach(function (g) {
      (g.sessions || []).forEach(function (s) { all.push(s); BY_ID[s.id] = s; });
      (g.sessions || []).forEach(function (s) { sidMap[s.sid8] = s.id; });
    });
    if (!ALL.count) ALL.count = all.length;
    all.sort(function (a, b) { return Date.parse(b.lastWriteAt || 0) - Date.parse(a.lastWriteAt || 0); });
    ALL.list = all;
    renderGroups();
  }

  function renderLessons(rows) {
    EL.lessons.textContent = '';
    if (!rows || !rows.length) { EL.lessons.appendChild(el('li', 'empty', '还没有可复用经验。')); return; }
    rows.slice(0, 6).forEach(function (r) {
      var li = el('li', 'lesson');
      li.appendChild(el('span', 't', (r.title ? r.title + '：' : '') + r.lesson));
      var meta = el('span', 'm', r.session + ' · 块 ' + r.block);
      if (sidMap[r.session]) {
        var a = el('a', '', r.session + ' · 块 ' + r.block);
        a.href = '/s/' + sidMap[r.session] + '/';
        a.dataset.session = sidMap[r.session];
        a.dataset.sessionTitle = r.session;
        meta.textContent = '';
        meta.appendChild(a);
      }
      li.appendChild(meta);
      EL.lessons.appendChild(li);
    });
  }

  function renderMemories(rows) {
    EL.mems.textContent = '';
    if (!rows || !rows.length) { EL.mems.appendChild(el('li', 'empty', '还没有记忆条目。')); return; }
    rows.slice(0, 6).forEach(function (r) {
      var li = el('li', 'mem');
      var meta = el('span', 'm', r.scope + (r.dim ? ' · ' + r.dim : (r.cls ? ' · ' + r.cls : '')));
      li.appendChild(el('span', 't', r.text));
      li.appendChild(meta);
      EL.mems.appendChild(li);
    });
  }

  function renderEvents(rows) {
    EL.events.textContent = '';
    if (!rows || !rows.length) { EL.events.appendChild(el('li', 'empty', '还没有钩子事件；装好后跑一轮宿主就会出现。')); return; }
    rows.forEach(function (e) {
      var li = el('li');
      li.appendChild(el('time', '', ago(e.ts)));
      li.appendChild(el('span', 'ev', e.event));
      li.appendChild(el('span', 'ac', e.action || ''));
      li.appendChild(el('span', 'who', (e.runner || '?') + ' · ' + (e.sid8 || '')));
      EL.events.appendChild(li);
    });
  }

  // 功能表：只按注册表渲染，增删功能改 features.mjs 即可；状态点表达开/关/故障。
  // 拉取失败不渲染成「不可用」空成功：保留上次成功列表，顶部给出原因与重试。
  function renderFeatures(d) {
    if (!EL.features) return;
    var failed = !!(d && d.readError);
    if (d && Array.isArray(d.features)) { LAST_FEATURES = d; FEATURES_ERROR = null; }
    else if (failed) FEATURES_ERROR = d.readError;
    var rows = (LAST_FEATURES && LAST_FEATURES.features) || [];
    EL.features.textContent = '';
    if (EL.featuremeta) EL.featuremeta.textContent = FEATURES_ERROR ? '读取失败' : (rows.length ? rows.length + ' 项' : '');
    if (FEATURES_ERROR) {
      var fail = el('div', 'fempty failed');
      fail.appendChild(el('span', '', '功能表读取失败 · ' + (FEATURES_ERROR.message || '请重试')));
      var retry = el('button', 'uact', '重试');
      retry.type = 'button';
      retry.addEventListener('click', function () { load(true, true); });
      fail.appendChild(retry);
      EL.features.appendChild(fail);
    }
    if (!rows.length) {
      if (!FEATURES_ERROR) EL.features.appendChild(el('div', 'fempty', '不可用'));
      return;
    }
    var order = [], groups = {};
    rows.forEach(function (f) {
      var g = f.group || '其它';
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push(f);
    });
    order.forEach(function (g) {
      var box = el('div', 'fgroup');
      box.appendChild(el('div', 'fgname', g));
      var ul = el('ul', 'flist');
      groups[g].forEach(function (f) {
        var li = el('li', 'frow ' + (f.status || 'off'));
        li.appendChild(el('i', 'fdot'));
        var a = el('a', 'ft', f.title || f.id);
        a.href = f.entry || '/app?view=board';
        if (f.doc) a.title = f.doc;
        li.appendChild(a);
        if (f.detail) {
          var fm = el('span', 'fm', f.detail);
          fm.title = f.detail;
          li.appendChild(fm);
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
      EL.features.appendChild(box);
    });
  }

  // 画像页：全局用户表的所有条目，按九类维度分组。
  // 读取失败不渲染「0 条」：有上次成功数据就保留并提示失败，首次失败给失败面板 + 重试。
  function renderProfile(d) {
    if (!EL.profilegroups) return;
    d = d || {};
    var failed = PROFILE_ERROR;
    var rows = Array.isArray(d.entries) ? d.entries : [];
    var guards = Array.isArray(d.guards) ? d.guards : [];
    var warnings = Array.isArray(d.warnings) ? d.warnings : [];
    if (!d.refreshing && !failed && Array.isArray(d.entries)) {
      markChange('profile', SEEN.profile, rows.length + ':' + rows.map(function (r) { return r.id || r.text || ''; }).join('|').slice(0, 400), '画像有新增');
    }
    var dims = ['目标', '边界', '规则', '偏好', '背景', '验收', '分工', '反馈', '性格'];
    var groups = {};
    rows.forEach(function (r) {
      var k = dims.indexOf(r.dimension) >= 0 ? r.dimension : '未分类';
      (groups[k] = groups[k] || []).push(r);
    });
    var used = dims.filter(function (k) { return groups[k]; }).length;
    if (EL.profilecount) {
      EL.profilecount.textContent = failed
        ? '读取失败'
        : rows.length + ' 条 · ' + used + ' 类' + (groups['未分类'] ? ' · 未分类 ' + groups['未分类'].length : '') + (guards.length ? ' · 永久错题 ' + guards.length : '');
    }
    EL.profilegroups.textContent = '';
    if (failed) {
      var fail = el('section', 'panel profile-fail');
      fail.appendChild(el('p', 'pfailtext', '画像读取失败 · ' + (failed.message || '请重试')
        + (PROFILE_OK_AT ? ' · 上次成功 ' + whenText(PROFILE_OK_AT) : '')));
      var retry = el('button', 'uact', '重试');
      retry.type = 'button';
      retry.addEventListener('click', function () { loadProfile(true); });
      fail.appendChild(retry);
      EL.profilegroups.appendChild(fail);
      if (!rows.length && !guards.length) return;
    }
    warnings.forEach(function (t) {
      var warn = el('section', 'panel profile-warn');
      warn.appendChild(el('p', 'pwarn', t));
      EL.profilegroups.appendChild(warn);
    });
    if (!rows.length && !guards.length) {
      if (failed) return;
      var empty = el('section', 'panel');
      empty.appendChild(el('p', 'sempty', '0 条 · memory --put --scope user'));
      EL.profilegroups.appendChild(empty);
      return;
    }
    dims.concat(['未分类']).forEach(function (k) {
      var list = groups[k];
      if (!list || !list.length) return;
      var panel = el('section', 'panel profilecard');
      var head = el('div', 'head');
      head.appendChild(el('h2', '', k));
      head.appendChild(el('span', '', list.length + ' 条'));
      panel.appendChild(head);
      var ul = el('ul', 'list');
      list.forEach(function (r) {
        var li = el('li');
        li.appendChild(el('span', 't', r.text));
        var meta = [r.id || '', r.class || ''].filter(Boolean).join(' · ');
        if (r.evidence && r.evidence.length) {
          var src = r.evidence.map(function (ev) {
            return (ev.project || '').replace(/^p-/, '').slice(0, 6) + ':' + String(ev.sid || '').slice(0, 8) + ':' + (ev.seg || '');
          });
          meta += ' · 来源 ' + src.join(' · ');
        }
        if (meta) li.appendChild(el('span', 'm', meta));
        ul.appendChild(li);
      });
      panel.appendChild(ul);
      EL.profilegroups.appendChild(panel);
    });
    if (guards.length) {
      var gp = el('section', 'panel profilecard');
      var gh = el('div', 'head');
      gh.appendChild(el('h2', '', '永久错题'));
      gh.appendChild(el('span', '', guards.length + ' 条'));
      gp.appendChild(gh);
      var gul = el('ul', 'list');
      guards.forEach(function (e) {
        var li = el('li');
        li.appendChild(el('span', 't', e.title || e.id));
        li.appendChild(el('span', 'm', e.id + ' · ' + (e.fix || '')));
        gul.appendChild(li);
      });
      gp.appendChild(gul);
      EL.profilegroups.appendChild(gp);
    }
  }

  var MISTAKE_CAT = {
    tool_error: '执行报错', read_encoding: '编码', wrong_method: '读法', capability_missing: '能力缺失',
    tool_unused: '没用工具', missed_file: '漏读', user_correction: '用户纠正',
    test_fail: '测试失败', self_check: '自检', env_transient: '瞬态', security_blocked: '安全拦截',
  };
  function renderMistakeAlert(ms) {
    ms = ms || {};
    var pending = Number(ms.pending || 0), hits = Number(ms.hits24h || 0);
    var total = pending + hits;
    if (EL.mistakebadge) {
      EL.mistakebadge.hidden = total <= 0;
      EL.mistakebadge.textContent = total > 99 ? '99+' : String(total);
    }
    if (!EL.alertbar) return;
    if (total <= 0) { EL.alertbar.hidden = true; EL.alertbar.classList.remove('flash'); return; }
    var latest = (ms.recent && ms.recent[0] && ms.recent[0].at) || '';
    var fresh = !!(LAST_ALERT && latest && latest !== LAST_ALERT);
    LAST_ALERT = latest || LAST_ALERT;
    EL.alertbar.hidden = false;
    if (EL.alertcount) EL.alertcount.textContent = String(total);
    var parts = [];
    if (pending) parts.push('待补修法');
    if (hits) parts.push('今日命中 ' + hits);
    if (EL.alerttext) EL.alerttext.textContent = parts.join(' · ');
    if (fresh) {
      EL.alertbar.classList.remove('flash');
      void EL.alertbar.offsetWidth;
      EL.alertbar.classList.add('flash');
      setTimeout(function () { EL.alertbar.classList.remove('flash'); }, 800);
    }
  }

  // 模型全断供：所有接口与模型的真实调用都失败才出现，任意一次真实调用成功就自动收掉。
  // 关闭只认这一次断供（since），下一轮新断供仍会提示。
  var LLM_DISMISS_KEY = 'convledger.llmOutageDismissed';
  function dismissedOutage() {
    try { return localStorage.getItem(LLM_DISMISS_KEY) || ''; } catch (_) { return ''; }
  }
  function renderLlmOutage(o) {
    if (!EL.llmbar) return;
    var since = o && o.since ? String(o.since) : '';
    if (!since || dismissedOutage() === since) { EL.llmbar.hidden = true; return; }
    var models = Number(o.models || 0), eps = (o.endpoints || []).length;
    EL.llmbar.hidden = false;
    if (EL.llmcount) EL.llmcount.textContent = models ? String(models) : '!';
    if (EL.llmtext) {
      EL.llmtext.textContent = '模型全部不可用 · 已试 ' + models + ' 个模型 / ' + eps + ' 个接口 · ' + hhmm(o.at);
    }
    EL.llmbar.title = (o.text || '模型全部调用不通') + (o.error ? '\n' + o.error : '');
  }

  function mistakeButton(text, action, row) {
    var b = el('button', 'mact', text);
    b.type = 'button';
    b.dataset.mistakeAction = action;
    b.dataset.id = row.id || '';
    if (row.project) b.dataset.project = row.project;
    if (row.guardId) b.dataset.guard = row.guardId;
    return b;
  }

  function mistakeStatus(r) {
    if (r.status === 'resolved') return (r.fix && r.fix.type === 'workaround') ? '已绕过' : '已解决';
    if (r.status === 'guarded') return '已固化';
    if (r.status === 'ignored') return '已忽略';
    return '待补修法';
  }

  var MISTAKE_OPEN = {};
  var MISTAKE_FOLD_OPEN = false;

  function copyCommand(text) {
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return ok ? Promise.resolve() : Promise.reject(new Error('copy failed'));
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(fallback);
    }
    return fallback();
  }

  function mistakeDetail(r) {
    var box = el('div', 'mdetail');
    box.hidden = true;
    if (r.excerpt) box.appendChild(el('pre', 'mex', r.excerpt));
    var facts = el('div', 'mfacts');
    facts.appendChild(el('span', '', '工具 ' + (r.tool || '—')));
    facts.appendChild(el('span', '', '出现 ' + (r.occurrences || 1) + ' 次'));
    if (r.at) facts.appendChild(el('span', '', '首次 ' + String(r.at).slice(0, 16).replace('T', ' ')));
    if (r.lastAt) facts.appendChild(el('span', '', '最近 ' + ago(r.lastAt)));
    if (r.injected) facts.appendChild(el('span', 'mst guard', '已召回 ' + r.injected + ' 次'));
    if (r.avoided) facts.appendChild(el('span', 'mst ok', '已避开 ' + r.avoided + ' 次'));
    box.appendChild(facts);
    var fixText = r.fix && (r.fix.command || r.fix.note) ? (r.fix.command || r.fix.note) : '';
    if (r.status !== 'ignored' && fixText) {
      box.appendChild(el('div', 'mfix', (r.fix.type === 'workaround' ? '绕行：' : '修法：') + fixText));
    } else if (r.status !== 'ignored' && r.hint) {
      box.appendChild(el('div', 'mhint', '建议：' + r.hint));
    }
    // 安全拦截：这类不是代码错误、也没有命令修法，用人话讲清情况与处理方式。
    if (r.category === 'security_blocked') {
      box.appendChild(el('div', 'mexplain', r.explanation || '这条命令被本机安全策略拦下：这是安全护栏在起作用，不是代码错误。改用只读手段或请用户显式放行即可，无需修法。'));
    }
    if (r.command) box.appendChild(el('pre', 'mcmd', r.command));
    var evs = (r.evidence || []).filter(function (e) { return e && e.session; });
    if (evs.length) {
      var anchors = el('div', 'manchors');
      evs.forEach(function (e) {
        var a = el('a', 'mlink', e.session.slice(0, 8) + (e.seg ? ':' + e.seg : ''));
        a.href = '/s/' + e.session + '/' + (e.seg ? '#' + e.seg : '');
        anchors.appendChild(a);
      });
      box.appendChild(anchors);
    }
    return box;
  }

  function renderMistakeRow(r) {
    var st = mistakeStatus(r);
    var cls = r.status === 'resolved' ? 'ok' : (r.status === 'guarded' ? 'guard' : (r.status === 'ignored' ? 'mute' : 'warn'));
    var row = el('div', 'mrow mclick ' + r.status);
    if ((r.status === 'raw' || r.status === 'candidate') && Date.now() - Date.parse(r.lastAt || r.at || 0) < 24 * 3600 * 1000) row.classList.add('hot');
    var top = el('div', 'mtop');
    top.appendChild(el('span', 'mchip', MISTAKE_CAT[r.category] || r.category || '执行报错'));
    var title = el('span', 'mtitle', r.headline || r.id);
    title.title = r.headline || r.id;
    top.appendChild(title);
    top.appendChild(el('span', 'mcaret', '›'));
    row.appendChild(top);
    var meta = el('div', 'mmeta');
    meta.appendChild(el('span', 'mst ' + cls, st));
    meta.appendChild(document.createTextNode((r.projectName || r.project || '') + ' · 出现 ' + (r.occurrences || 1)
      + ' · ' + (r.lastAt ? ago(r.lastAt) : '—')));
    if (r.guardId) meta.appendChild(el('span', 'mguard', '规则 ' + r.guardId));
    if (r.injected) meta.appendChild(el('span', 'mst guard', '已召回 ' + r.injected + ' 次'));
    if (r.avoided) meta.appendChild(el('span', 'mst ok', '已避开 ' + r.avoided + ' 次'));
    row.appendChild(meta);
    var fixText = r.fix && (r.fix.command || r.fix.note) ? (r.fix.command || r.fix.note) : '';
    if (fixText.length > 110) fixText = fixText.slice(0, 110) + '…';
    if (r.status !== 'ignored' && r.fix && r.fix.type === 'workaround') row.appendChild(el('div', 'mfix', '已绕过 · 后续改用 ' + fixText));
    else if (r.status !== 'ignored' && r.fix && r.fix.type === 'retry') row.appendChild(el('div', 'mfix', '重试成功（瞬态）'));
    else if (r.status !== 'ignored' && fixText) row.appendChild(el('div', 'mfix', '已解决 · ' + fixText));
    else if (r.status !== 'ignored' && r.resolvedBy) row.appendChild(el('div', 'mfix', '已标记已解决'));
    else if (r.status !== 'ignored' && r.hint) row.appendChild(el('div', 'mhint', '建议：' + r.hint));
    if (r.category === 'security_blocked') {
      row.appendChild(el('div', 'mexplain', r.explanation || '命令被本机安全策略拦下：这是安全护栏，不是代码错误，无需修法。'));
    }
    // 安全拦截没有可复制的修法命令，不给「复制即根治」入口。
    if (r.status !== 'ignored' && r.hint && r.category !== 'security_blocked') {
      var root = el('div', 'mroot');
      root.appendChild(el('code', 'mrootcmd', r.hint));
      var cp = el('button', 'mact mcopy', '复制');
      cp.type = 'button';
      cp.addEventListener('click', function (e) {
        e.stopPropagation();
        copyCommand(r.hint).then(function () {
          cp.textContent = '已复制';
          toast('已复制根治命令', 'ok');
          setTimeout(function () { cp.textContent = '复制'; }, 1200);
        }).catch(function () { toast('复制失败，请手动选中', 'bad'); });
      });
      root.appendChild(cp);
      root.appendChild(el('span', 'mroottip', '将此段命令复制给你的 Agent 执行，即可根治该错误'));
      row.appendChild(root);
    }
    var ops = el('div', 'mops');
    var ev = (r.evidence && r.evidence[0]) || null;
    if (ev && ev.session && ev.seg) {
      var a = el('a', 'mlink', '原文');
      a.href = '/s/' + ev.session + '/#' + ev.seg;
      ops.appendChild(a);
    }
    if (r.status === 'resolved' && r.fix && r.fix.type === 'workaround') {
      ops.appendChild(mistakeButton('已根治', 'root-fix', r));
    } else if (r.status !== 'resolved' && r.status !== 'ignored') {
      var wb = mistakeButton('已绕过', 'workaround', r);
      wb.dataset.hint = String(r.hint || r.fixedBy?.command || '').slice(0, 200);
      ops.appendChild(wb);
    }
    if (ops.childNodes.length) row.appendChild(ops);
    var detail = mistakeDetail(r);
    row.appendChild(detail);
    detail.addEventListener('click', function (e) { e.stopPropagation(); });
    var openNow = !!MISTAKE_OPEN[r.id];
    row.classList.toggle('open', openNow);
    detail.hidden = !openNow;
    row.tabIndex = 0;
    row.setAttribute('aria-expanded', openNow ? 'true' : 'false');
    row.addEventListener('click', function (e) {
      if (e.target.closest('a,button')) return;
      var open = !row.classList.contains('open');
      MISTAKE_OPEN[r.id] = open;
      row.classList.toggle('open', open);
      row.setAttribute('aria-expanded', open ? 'true' : 'false');
      detail.hidden = !open;
    });
    row.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
    });
    return row;
  }

  function renderMistakes(d) {
    if (!EL.mistakegroups) return;
    d = d || {};
    var failed = MISTAKES_ERROR;
    var rows = Array.isArray(d.entries) ? d.entries : [];
    var t = (d && d.summary && d.summary.totals) || {};
    var permanents = (d && d.permanents) || [];
    var exceptions = (d && d.guardRows) || [];
    // 两类标签：后端带 solveClass，旧缓存没有就在前端补算（和 mistakes.mjs 的 solveClassOf 同口径）。
    rows.forEach(function (r) {
      if (r.solveClass) return;
      var hasFix = !!(r.fix && (r.fix.command || r.fix.note || r.fix.type))
        || !!(r.fixedBy && (r.fixedBy.command || r.fixedBy.note))
        || !!(r.workaround && (r.workaround.command || r.workaround.note))
        || !!(r.retriedBy && r.retriedBy.command)
        || !!(r.hint && r.category !== 'security_blocked');
      r.solveClass = (hasFix || r.status === 'resolved' || r.status === 'guarded') ? 'solvable' : 'unsolved';
    });
    var solveFilter = 'all';
    try { solveFilter = localStorage.getItem('convledger.solveFilter') || 'all'; } catch (e) { /* 隐私模式忽略 */ }
    if (EL.mistakefilter) {
      Array.prototype.forEach.call(EL.mistakefilter.querySelectorAll('button'), function (b) {
        b.classList.toggle('on', b.dataset.solve === solveFilter);
      });
    }
    if (solveFilter !== 'all') rows = rows.filter(function (r) { return r.solveClass === solveFilter; });
    var active = rows.filter(function (r) { return r.status !== 'ignored'; });
    var ignored = rows.filter(function (r) { return r.status === 'ignored'; });
    var pending = active.filter(function (r) { return r.status === 'raw' || r.status === 'candidate'; });
    var resolved = active.filter(function (r) { return r.status === 'resolved'; });
    if (EL.mistakecount) {
      var bits = [];
      if (active.length) bits.push('错题 ' + active.length);
      if (pending.length) bits.push('待补修法 ' + pending.length);
      if (resolved.length) bits.push('已解决 ' + resolved.length);
      if (permanents.length) bits.push('永久 ' + permanents.length);
      if (ignored.length) bits.push('已忽略 ' + ignored.length);
      if (t.hits24h) bits.push('今日命中 ' + t.hits24h);
      EL.mistakecount.textContent = failed ? '读取失败' : (bits.length ? bits.join(' · ') : '暂无错题');
    }
    EL.mistakegroups.textContent = '';
    if (failed) {
      var fail = el('section', 'panel profile-fail');
      fail.appendChild(el('p', 'pfailtext', '错题读取失败 · ' + (failed.message || '请重试')));
      var retry = el('button', 'uact', '重试');
      retry.type = 'button';
      retry.addEventListener('click', function () { loadMistakes(true); });
      fail.appendChild(retry);
      EL.mistakegroups.appendChild(fail);
      if (!active.length && !permanents.length && !exceptions.length && !ignored.length) return;
    }
    if (!active.length && !permanents.length && !exceptions.length && !ignored.length) {
      if (failed) return;
      var empty = el('section', 'panel');
      empty.appendChild(el('p', 'sempty', '暂无错题'));
      EL.mistakegroups.appendChild(empty);
      return;
    }

    var promotable = pending.filter(function (r) {
      return (r.occurrences || 1) >= 3 && (r.fix || r.fixedBy || r.hint);
    }).slice(0, 3);
    if (promotable.length) {
      var promo = el('section', 'panel mpromo');
      var ph = el('div', 'head');
      ph.appendChild(el('h2', '', '出现多次 · 可升永久'));
      ph.appendChild(el('span', '', promotable.length + ' 条'));
      promo.appendChild(ph);
      var plist = el('div', 'mlist');
      promotable.forEach(function (r) {
        var pr = el('div', 'mrow hot');
        var pt = el('div', 'mtop');
        pt.appendChild(el('span', 'mchip', '升永久'));
        pt.appendChild(el('span', 'mtitle', r.headline || r.id));
        pr.appendChild(pt);
        pr.appendChild(el('div', 'mmeta', (r.projectName || r.project || '') + ' · 已出现 ' + (r.occurrences || 1) + ' 次'));
        var po = el('div', 'mops');
        po.appendChild(mistakeButton('升永久', 'promote', r));
        pr.appendChild(po);
        plist.appendChild(pr);
      });
      promo.appendChild(plist);
      EL.mistakegroups.appendChild(promo);
    }

    if (active.length) {
      var panel = el('section', 'panel');
      var head = el('div', 'head');
      head.appendChild(el('h2', '', '错题'));
      head.appendChild(el('span', '', active.length + ' 条'));
      panel.appendChild(head);
      var box = el('div', 'mlist');
      active.forEach(function (r) { box.appendChild(renderMistakeRow(r)); });
      panel.appendChild(box);
      EL.mistakegroups.appendChild(panel);
    }

    if (exceptions.length) {
      var ep = el('section', 'panel');
      var eh = el('div', 'head');
      eh.appendChild(el('h2', '', '例外 / 待裁决'));
      eh.appendChild(el('span', '', exceptions.length + ' 条'));
      ep.appendChild(eh);
      var ebox = el('div', 'mlist');
      exceptions.forEach(function (g) {
        var er = el('div', 'mrow' + (g.needsReview ? ' hot' : ''));
        var et = el('div', 'mtop');
        et.appendChild(el('span', 'mchip', g.needsReview ? '待裁决' : '例外'));
        et.appendChild(el('span', 'mtitle', g.title || g.id));
        er.appendChild(et);
        var em = el('div', 'mmeta');
        var reason = (g.exceptions && g.exceptions[0] && g.exceptions[0].reason) || '';
        em.appendChild(el('span', 'mst ' + (g.needsReview ? 'warn' : 'mute'), g.needsReview ? '待裁决' : '例外'));
        em.appendChild(document.createTextNode((g.projectName || '全局') + ' · ' + g.id
          + (g.permanent ? ' · 永久' : '') + (reason ? ' · ' + reason : '')));
        er.appendChild(em);
        var eo = el('div', 'mops');
        if (!g.permanent && g.project) eo.appendChild(mistakeButton('升永久', 'permanent', { id: '', project: g.project, guardId: g.id }));
        eo.appendChild(mistakeButton('退役', 'retire', { id: '', project: g.project, guardId: g.id }));
        er.appendChild(eo);
        ebox.appendChild(er);
      });
      ep.appendChild(ebox);
      EL.mistakegroups.appendChild(ep);
    }

    if (permanents.length) {
      var pp = el('section', 'panel');
      var ph2 = el('div', 'head');
      ph2.appendChild(el('h2', '', '永久规则'));
      ph2.appendChild(el('span', '', permanents.length + ' 条'));
      pp.appendChild(ph2);
      var pbox = el('div', 'mlist');
      permanents.forEach(function (p) {
        var pr2 = el('div', 'mrow guarded');
        var pt2 = el('div', 'mtop');
        pt2.appendChild(el('span', 'mchip', '永久'));
        pt2.appendChild(el('span', 'mtitle', p.title || p.id));
        pr2.appendChild(pt2);
        var pm2 = el('div', 'mmeta');
        pm2.appendChild(el('span', 'mst ok', '全项目生效'));
        pm2.appendChild(document.createTextNode(' · ' + p.id + (p.hits ? ' · 命中 ' + p.hits : '')));
        pr2.appendChild(pm2);
        if (p.fix) pr2.appendChild(el('div', 'mfix', '修法：' + p.fix));
        pbox.appendChild(pr2);
      });
      pp.appendChild(pbox);
      EL.mistakegroups.appendChild(pp);
    }

    if (ignored.length) {
      var fold = el('details', 'panel mfold');
      var fh = el('summary', 'head');
      fh.appendChild(el('h2', '', '已忽略'));
      fh.appendChild(el('span', '', ignored.length + ' 条'));
      fold.open = MISTAKE_FOLD_OPEN;
      fold.addEventListener('toggle', function () { MISTAKE_FOLD_OPEN = fold.open; });
      fold.appendChild(fh);
      var ibox = el('div', 'mlist');
      ignored.forEach(function (r) { ibox.appendChild(renderMistakeRow(r)); });
      fold.appendChild(ibox);
      EL.mistakegroups.appendChild(fold);
    }
  }

  function loadMistakes(force) {
    fetch('/mistakes.json?all=1' + (force ? '&force=1' : ''), { cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error((d && (d.error || (d.errors && d.errors[0]))) || ('HTTP ' + r.status));
          if (!d || !Array.isArray(d.entries)) throw new Error('返回格式不对');
          return d;
        });
      })
      .then(function (d) { LAST_MISTAKES = d; MISTAKES_ERROR = null; renderMistakes(d); })
      .catch(function (e) { MISTAKES_ERROR = e; renderMistakes(LAST_MISTAKES); });
  }

  function mistakeAction(b) {
    var action = b.dataset.mistakeAction;
    var body = {
      action: action, id: b.dataset.id, project: b.dataset.project, guardId: b.dataset.guard || null,
    };
    if (action === 'workaround') {
      var suggestion = b.dataset.hint || '';
      var cmd = window.prompt('这次是靠什么办法绕过去的？（下次同类错误会直接提示这个办法）', suggestion);
      if (cmd === null) return;               // 用户取消
      body.command = cmd.trim();
      if (!body.command) { toast('没填绕法，取消标记', 'bad'); return; }
    }
    b.disabled = true;
    fetch('/mistakes/action', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }).then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .then(function (d) {
        if (!d.ok) {
          b.disabled = false;
          if (EL.mistakecount) EL.mistakecount.textContent = '操作失败：' + ((d.errors || [d.error]) || []).join('；');
          toast('操作失败：' + ((d.errors || [d.error]) || []).join('；'), 'bad');
          return;
        }
        toast(b.dataset.mistakeAction === 'root-fix' ? '已根治并移出' : '已更新', 'ok');
        loadMistakes(true);
        if (LAST.st) load(true);
      })
      .catch(function () { b.disabled = false; });
  }

  function loadProfile(force) {
    fetch('/profile.json' + (force ? '?force=1' : ''), { cache: 'no-store' })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error((d && d.error) || ('HTTP ' + r.status));
          if (!d || !Array.isArray(d.entries)) throw new Error('返回格式不对');
          return d;
        });
      })
      .then(function (d) {
        LAST_PROFILE = d;
        PROFILE_ERROR = null;
        PROFILE_OK_AT = d.at || new Date().toISOString();
        renderProfile(d);
      })
      .catch(function (e) {
        PROFILE_ERROR = e;
        renderProfile(LAST_PROFILE);
      });
  }

  // ---- 用量视图（/app?view=usage）：宿主上报的 token/credits + 本工具自己的注入/回读 ----
  var usageData = null;
  var usageAt = 0;
  var usageLoading = false;
  var usageTimer = null;
  var usageError = null;
  var usageRefreshing = false;
  var UG = { expanded: {}, imore: false };
  var USAGE_SOURCES = ['qoder', 'qoder-cn', 'claude-code', 'workbuddy', 'opencode', 'codex'];
  var EVENT_UNIT = { qoder: '次请求', 'qoder-cn': '次请求', 'claude-code': '次回复', workbuddy: '步', opencode: '条消息', codex: '' };

  function fmtTok(n) {
    if (n == null || !isFinite(n)) return '—';
    n = Number(n);
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  }
  function fmtFull(n) {
    if (n == null || !isFinite(n)) return '—';
    return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtCredits(n) {
    if (!n) return '—';
    return n >= 100 ? fmtFull(n) : String(Math.round(Number(n) * 10) / 10);
  }
  function ustat(value, key, title, cls) {
    var c = el('div', 'ro' + (cls ? ' ' + cls : ''));
    var n = el('div', 'n', value);
    if (title) n.title = title;
    c.appendChild(n);
    var k = el('div', 'k', key);
    if (title) k.title = title;
    c.appendChild(k);
    return c;
  }
  function usageTokTitle(t) {
    if (!t) return '这个来源没有 token 数据';
    return '真实 = 未缓存输入 ' + fmtFull(t.input) + ' + 缓存写 ' + fmtFull(t.cacheWrite) + ' + 输出 ' + fmtFull(t.output)
      + '；缓存命中 ' + fmtFull(t.cacheRead) + '（不计）';
  }
  function usageLabel(s) {
    return s.title || s.sid8 || String(s.id || '').slice(0, 8) || s.project || s.workspace || '—';
  }

  function usageEmpty(text) {
    if (!EL.usagesources) return;
    EL.usagesources.textContent = '';
    EL.usagesessions.textContent = '';
    EL.usagesessions.appendChild(el('p', 'sempty', text));
    if (EL.usageinjections) EL.usageinjections.textContent = '';
    if (EL.usagereadback) EL.usagereadback.textContent = '';
  }

  function usageSkeleton() {
    if (!EL.usagetotals) return;
    EL.usagetotals.textContent = '';
    [['工具用量', 'primary'], ['后台', 'part'], ['回填', 'part'], ['工具回合', 'part'], ['其余对话', 'muted'], ['credits', 'credits']].forEach(function (x) {
      EL.usagetotals.appendChild(ustat('—', x[0], '', x[1]));
    });
    if (EL.usagescan) EL.usagescan.textContent = '统计中';
  }

  function renderUsage(d) {
    if (!EL.usagetotals) return;
    usageData = d;
    usageError = null;
    usageRefreshing = !!d.refreshing;
    clearUsageFailure();
    usageAt = Date.now();
    if (!d.refreshing) {
      var toolNow = (d.totals && d.totals.tool) || {};
      markChange('usage', SEEN.usage, String(toolNow.totalReal || 0) + ':' + String(toolNow.totalCredits || 0) + ':' + (d.sources || []).length, '用量有更新');
    }
    var t = d.totals || {};
    var tk = t.tokens || {};
    var tool = t.tool || {};
    var inj = d.injections || {};
    EL.usagetotals.textContent = '';
    EL.usagetotals.appendChild(ustat(fmtTok(tool.totalReal), '工具用量', '后台 + 回填 + 工具回合', 'primary'));
    EL.usagetotals.appendChild(ustat(fmtTok(tool.background && tool.background.real), '后台收尾', '后台工作会话整段；Qoder 后台只有 credits ' + fmtCredits(tool.background && tool.background.credits), 'part'));
    EL.usagetotals.appendChild(ustat(fmtTok(tool.injection && tool.injection.real), '回填上下文', '注入后第一个模型调用，同一调用只算一次', 'part'));
    EL.usagetotals.appendChild(ustat(fmtTok(tool.turns && tool.turns.real), '工具回合', '含 convledger 调用的真人回合', 'part'));
    EL.usagetotals.appendChild(ustat(fmtTok(tool.ordinary && tool.ordinary.real), '其余对话', '不计入工具用量', 'muted'));
    EL.usagetotals.appendChild(ustat(fmtCredits(tool.totalCredits), 'credits', 'Qoder：后台 + 回填 + 工具回合', 'credits'));

    var scan = d.scanned || {};
    if (EL.usagescan) EL.usagescan.textContent = (scan.hostFiles || 0) + ' 文件';
    renderUsageSources(d);
    renderUsageSessions(d);
    renderUsageInjection(d);
    renderUsageReadback(d);
  }

  function renderUsageSources(d) {
    if (!EL.usagesources) return;
    EL.usagesources.textContent = '';
    var head = el('thead');
    var hr = el('tr');
    ['agent', '会话', '工具', '后台', '回填', '回合', '宿主总量', 'credits', '状态'].forEach(function (h, i) {
      var th = el('th', 'c-' + ['agent', 'sessions', 'tool', 'bg', 'inj', 'turn', 'host', 'credits', 'status'][i], h);
      if (h !== 'agent') th.style.textAlign = h === '状态' ? 'left' : 'right';
      hr.appendChild(th);
    });
    head.appendChild(hr);
    EL.usagesources.appendChild(head);
    var body = el('tbody');
    (d.sources || []).forEach(function (s) {
      var tr = el('tr');
      var name = el('td', 'uname c-agent');
      var img = document.createElement('img');
      img.src = ICONS[s.id] || '/icon-small.svg';
      img.alt = '';
      img.onerror = function () { img.style.visibility = 'hidden'; };
      name.appendChild(img);
      name.appendChild(el('b', '', s.label));
      tr.appendChild(name);
      tr.appendChild(el('td', 'c-sessions', (s.sessions || 0) + ' 个'));
      var toolCell = el('td', 'utotal c-tool', s.toolReal ? fmtTok(s.toolReal) : '—');
      toolCell.title = fmtFull(s.toolReal) + ' token';
      tr.appendChild(toolCell);
      [['bg', s.backgroundReal], ['inj', s.injectionReal], ['turn', s.turnReal]].forEach(function (x) {
        tr.appendChild(el('td', 'ucache c-' + x[0], x[1] ? fmtTok(x[1]) : '—'));
      });
      var host = el('td', 'ucache c-host', s.tokens ? fmtTok(s.total) : '—');
      if (s.tokens) host.title = fmtFull(s.total) + ' token';
      tr.appendChild(host);
      tr.appendChild(el('td', 'upay c-credits', s.toolCredits ? fmtCredits(s.toolCredits) : '—'));
      var st = el('td', 'unote c-status');
      var label = s.id === 'opencode' ? '会话级' : (s.tokens ? 'token' : (s.toolCredits ? 'credits' : '无用量'));
      if (!s.tokens || s.id === 'opencode') {
        var chip = el('span', 'chip', label);
        chip.title = [s.reason, s.toolNote, s.contextPeak ? '上下文峰值 ' + Math.round(s.contextPeak * 100) + '%' : ''].filter(Boolean).join(' · ');
        st.appendChild(chip);
      }
      tr.appendChild(st);
      body.appendChild(tr);
    });
    EL.usagesources.appendChild(body);
  }

  function usageMatches(s, q) {
    if (!q) return true;
    return [s.title, s.project, s.workspace, s.id, s.sid8].some(function (v) {
      return String(v || '').toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderUsageSessions(d) {
    if (!EL.usagesessions) return;
    var q = String(EL.usageq && EL.usageq.value || '').trim().toLowerCase();
    EL.usagesessions.textContent = '';
    var shown = 0;
    USAGE_SOURCES.forEach(function (id) {
      var all = (d.sessions || []).filter(function (s) { return s.source === id && (s.toolReal || s.toolCredits); });
      var rows = all.filter(function (s) { return usageMatches(s, q); });
      if (!rows.length) return;
      shown += rows.length;
      var src = (d.sources || []).filter(function (x) { return x.id === id; })[0] || {};
      var groupReal = all.reduce(function (a, s) { return a + (s.toolReal || 0); }, 0);
      var groupCredits = all.reduce(function (a, s) { return a + (s.toolCredits || 0); }, 0);
      var sec = el('section', 'ugroup');
      var head = el('div', 'sghead');
      var img = document.createElement('img');
      img.src = ICONS[id] || '/icon-small.svg';
      img.alt = '';
      img.onerror = function () { img.style.visibility = 'hidden'; };
      head.appendChild(img);
      head.appendChild(el('b', '', src.label || id));
      head.appendChild(el('span', '', rows.length + ' 个会话 · ' + (groupReal ? fmtTok(groupReal) : fmtCredits(groupCredits) + ' credits')));
      var expanded = !!UG.expanded[id];
      var limited = !q && !expanded && rows.length > 4;
      if (!q && rows.length > 4) {
        var more = el('button', 'more', expanded ? '收起' : '展开全部 ' + rows.length + ' 条');
        more.type = 'button';
        more.dataset.umore = id;
        more.appendChild(icon(expanded ? 'up' : 'down'));
        head.appendChild(more);
      }
      sec.appendChild(head);
      var list = el('div', 'urows');
      (limited ? rows.slice(0, 4) : rows).forEach(function (s) {
        var a = el('a', 'urow');
        a.href = '/s/' + s.id + '/';
        a.dataset.session = s.id;
        a.dataset.sessionTitle = usageLabel(s);
        a.title = s.workspace || '';
        var title = el('span', 'utitle', usageLabel(s));
        a.appendChild(title);
        a.appendChild(el('span', 'uproj', s.project || s.sid8 || '—'));
        var num = el('span', 'unum');
        if (s.toolReal) {
          num.textContent = fmtTok(s.toolReal);
          num.title = '工具相关真实 ' + fmtFull(s.toolReal) + ' token · 宿主真实 ' + fmtFull(s.total) + ' token';
        } else {
          num.textContent = fmtCredits(s.toolCredits) + ' credits';
          num.title = '工具相关 credits（Qoder 不报 token）';
        }
        a.appendChild(num);
        var meta = [];
        if (s.toolTurns) meta.push(fmtFull(s.toolTurns) + ' 回合');
        if (s.toolCalls) meta.push(fmtFull(s.toolCalls) + ' 次');
        if (s.total && s.toolReal) meta.push('总 ' + fmtTok(s.total));
        meta.push(s.lastWriteAt ? ago(s.lastWriteAt) : '—');
        a.appendChild(el('span', 'umeta', meta.join(' · ')));
        list.appendChild(a);
      });
      sec.appendChild(list);
      EL.usagesessions.appendChild(sec);
    });
    if (EL.usagecount) EL.usagecount.textContent = q ? ('匹配 ' + shown + ' 个') : (shown + ' 个会话');
    if (!shown) EL.usagesessions.appendChild(el('p', 'sempty', '没有数据'));
  }

  function renderUsageInjection(d) {
    if (!EL.usageinjections) return;
    var inj = d.injections || {};
    if (EL.usageinjmeta) {
      EL.usageinjmeta.textContent = inj.count
        ? (fmtFull(inj.count) + ' 次 · ' + fmtTok(inj.real) + (inj.unmatched ? ' · ' + inj.unmatched + ' 未匹配' : ''))
        : '没有数据';
    }
    EL.usageinjections.textContent = '';
    if (!inj.count) {
      EL.usageinjections.appendChild(el('li', 'empty', '没有数据'));
      return;
    }
    var rows = (inj.recent || []).slice(0, UG.imore ? (inj.recent || []).length : 12);
    rows.forEach(function (r) {
      var li = el('li', 'uinjrow');
      var time = el('time', '', ago(r.ts));
      time.title = r.ts || '';
      li.appendChild(time);
      li.appendChild(el('span', 'ev', r.event || '?'));
      if (r.session) {
        var a = el('a', 'uwho', usageLabel(r));
        a.href = '/s/' + r.session + '/';
        a.dataset.session = r.session;
        a.dataset.sessionTitle = usageLabel(r);
        li.appendChild(a);
      } else li.appendChild(el('span', 'uwho', '—'));
      var actual = el('b', 'utok');
      if (r.background) {
        actual.textContent = '后台';
        actual.title = '后台会话整段已计入后台';
      } else if (!r.matched) {
        actual.textContent = '未匹配';
        actual.title = '注入后没有找到模型调用';
      } else if (r.real) {
        actual.textContent = fmtTok(r.real);
        actual.title = fmtFull(r.real) + ' token';
      } else if (r.credits) {
        actual.textContent = fmtCredits(r.credits) + ' cr';
        actual.title = 'Qoder credits';
      } else {
        actual.textContent = '—';
        actual.title = '没有上报 token';
      }
      if (r.truncated || r.source) actual.title += ' · ' + [r.truncated ? '截断' : '', r.source || ''].filter(Boolean).join(' ');
      li.appendChild(actual);
      EL.usageinjections.appendChild(li);
    });
    if ((inj.recent || []).length > 12) {
      var li = el('li', 'umoreli');
      var b = el('button', 'more', UG.imore ? '收起' : '全部 ' + inj.recent.length + ' 条');
      b.type = 'button';
      b.dataset.imore = '1';
      li.appendChild(b);
      EL.usageinjections.appendChild(li);
    }
  }

  function renderUsageReadback(d) {
    if (!EL.usagereadback) return;
    var rb = d.readback || {};
    if (EL.usagerbmeta) EL.usagerbmeta.textContent = rb.count ? (fmtFull(rb.count) + ' 次 · ' + fmtTok(rb.tokens)) : '没有数据';
    EL.usagereadback.textContent = '';
    if (!rb.count) {
      EL.usagereadback.appendChild(el('p', 'sempty', '没有数据'));
      return;
    }
    var head = el('div', 'uhead usesshead');
    head.appendChild(el('span', '', '会话'));
    head.appendChild(el('span', 'r', '体积'));
    head.appendChild(el('span', 'r', '次数'));
    EL.usagereadback.appendChild(head);
    var list = el('div', 'ulist');
    (rb.bySession || []).slice(0, 12).forEach(function (s) {
      var row = el('a', 'urow compact');
      row.href = '/s/' + s.session + '/';
      row.dataset.session = s.session;
      row.dataset.sessionTitle = usageLabel(s);
      row.appendChild(el('span', 'utitle', usageLabel(s)));
      row.appendChild(el('span', 'unum', fmtTok(s.tokens)));
      row.appendChild(el('span', 'umeta', fmtFull(s.count) + ' 次'));
      list.appendChild(row);
    });
    EL.usagereadback.appendChild(list);
  }

  function paintUsageFailure(f) {
    usageError = f;
    if (!EL.usagescan) return;
    EL.usagescan.textContent = '统计失败 · 点此重试';
    EL.usagescan.title = (f.error && f.error.message || '读取失败')
      + (f.generatedAt ? ' · ' + whenText(f.generatedAt) : '')
      + (f.lastSuccessAt ? ' · 上次成功 ' + whenText(f.lastSuccessAt) : '');
    EL.usagescan.setAttribute('role', 'button');
    EL.usagescan.setAttribute('tabindex', '0');
  }
  function clearUsageFailure() {
    usageError = null;
    if (!EL.usagescan) return;
    EL.usagescan.textContent = '统计中';
    EL.usagescan.removeAttribute('title');
    EL.usagescan.removeAttribute('role');
    EL.usagescan.removeAttribute('tabindex');
  }
  function loadUsage(force) {
    if (usageLoading) return;
    usageLoading = true;
    if (usageError) { usageError = null; clearUsageFailure(); }
    var first = !usageData;
    if (first) usageSkeleton();
    fetch('/usage.json' + (force ? '?force=1' : ''), { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) return r.json().then(function (d) {
          var error = new Error((d && d.freshness && d.freshness.error && d.freshness.error.message) || ('HTTP ' + r.status));
          error.freshness = d && d.freshness || null;
          throw error;
        });
        return r.json();
      })
      .then(function (d) {
        var f = d.freshness || {};
        if (f.error || ['failed', 'source-unreadable', 'worker-failed'].indexOf(f.state) >= 0) {
          var error = new Error((f.error && f.error.message) || '统计失败');
          error.freshness = f;
          throw error;
        }
        if (!d.ok) {
          if (d.refreshing) { usageRefreshing = true; return; }
          throw new Error(d.error || '统计失败');
        }
        renderUsage(d);
      })
      .catch(function (e) {
        usageRefreshing = false;
        var prior = usageData && usageData.freshness || {};
        paintUsageFailure(e.freshness || { error: { message: e.message }, generatedAt: null, lastSuccessAt: prior.lastSuccessAt || null });
        if (first) usageEmpty('没有数据');
      })
      .then(function () {
        usageLoading = false;
        clearTimeout(usageTimer);
        if (currentView === 'usage') usageTimer = setTimeout(function () { loadUsage(false); }, usageRefreshing ? 2000 : 30000);
      });
  }
  if (EL.usagescan) {
    EL.usagescan.addEventListener('click', function () { if (usageError) loadUsage(true); });
    EL.usagescan.addEventListener('keydown', function (e) { if (usageError && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); loadUsage(true); } });
  }

  // ---- 设置：接模型后端 / 补账档位（key 只在页面里过一道，回执全是脱敏的） ----
  function say(node, text, tone) {
    if (!node) return;
    node.textContent = text || '';
    node.className = 'llmmsg' + (tone ? ' ' + tone : '');
    node.hidden = !text;
  }

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body || {}),
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d || {} }; },
        function () { return { ok: false, d: { errors: ['HTTP ' + r.status] } }; });
    });
  }

  // 状态总览 hero 左半：后台能不能跑是全页权重最高的状态（补账依赖它）。
  // 主徽章 + 当前模型大字 + 策略标签；解释靠结构与标签，不靠一段 hint（design/03-ui-design 规则 10）。
  function renderLlmStatus(d) {
    if (!EL.llmstatus) return;
    var main = EL.llmovmain;
    if (!main) return;
    main.textContent = '';
    var mp = d.policy || {};
    var gone = !!d.modelGone;
    var canRun = !!mp.canRun;
    var badge, modelText, badgeTip;
    if (!d.configured) {
      badge = ['ovbadge bad', '还没接模型'];
      modelText = '';
      badgeTip = '在下方「接入新的 Key」贴一个，后台补账就能自己跑，不用借当前对话的 Agent。';
    } else if (!canRun || gone) {
      badge = ['ovbadge bad', '后台已停止'];
      modelText = mp.backgroundModel || d.model || '';
      badgeTip = '没有可用免费或低价模型就停止，不自动降级到昂贵模型；显式恢复后自动恢复。';
    } else {
      badge = ['ovbadge ok', '后台模型已接入'];
      modelText = mp.backgroundModel || d.model || '';
      badgeTip = '后台补账 / 画像默认排除 Pro / Ultra / Max / K3 等旗舰；用户显式恢复的除外。你弃用的模型先剔掉；没有合格模型就停止，不自动降级。';
    }
    var b = el('span', badge[0], badge[1]);
    b.title = badgeTip;
    main.appendChild(b);
    if (modelText) main.appendChild(el('span', 'ovmodel', modelText));
    var sub = el('div', 'ovsub');
    if (d.configured && canRun && !gone) {
      var explicit = (mp.allowedModels || []).indexOf(mp.backgroundModel) >= 0;
      sub.appendChild(el('span', 'ovtag' + (explicit ? ' ok' : ''), explicit ? '已显式恢复' : '免费或低价'));
      if (d.model && d.model !== mp.backgroundModel) sub.appendChild(el('span', 'ovtag', '已选 ' + d.model));
    } else if (d.configured) {
      sub.appendChild(el('span', 'ovtag bad', mp.reason || '没有可用免费或低价模型'));
    }
    if (d.provider) sub.appendChild(el('span', 'ovtag', d.provider));
    sub.appendChild(el('span', 'ovtag' + (d.autoOn ? ' ok' : ''), d.autoOn ? '自动补账开' : '自动补账关'));
    main.appendChild(sub);
  }

  function renderAutoToggle(cfg) {
    if (!EL.llmauto) return;
    var on = !!cfg.autoOn;
    EL.llmauto.textContent = '自动补账：' + (on ? '开' : '关');
    EL.llmauto.classList.toggle('on', on);
    EL.llmauto.title = on
      ? '后台自动补账正在生效。点一下关掉：LLM 与当前对话都不再补综述，欠项留着（前台档位默认零前台），key 保留'
      : '后台自动补账已关。点一下打开：接了模型就由后台静默补综述';
  }

  function shortHost(url) {
    try { return new URL(url).host; } catch (e) { return url || ''; }
  }

  var EFFORT_LABEL = { none: '关', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最大' };
  function effortChoices(k) {
    var info = (k.modelInfo && k.modelInfo[k.model]) || {};
    var tiers = Array.isArray(info.effortTiers) ? info.effortTiers.slice() : [];
    if (!tiers.length && info.reasoning) tiers = ['low', 'medium', 'high'];
    return tiers;
  }

  function fmtMs(ms) {
    var n = Number(ms) || 0;
    return n >= 1000 ? (n / 1000).toFixed(1) + 's' : n + 'ms';
  }
  function hhmm(iso) {
    try {
      var d = new Date(iso);
      return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    } catch (e) { return ''; }
  }

  // 这条 Key 的当前模型到底能不能用：只认真实调用结果，没调用过就写未测。
  function keyLiveChip(k, live) {
    var m = live && live.models ? live.models[k.model] : null;
    var s = el('span', 'klive' + (m ? (m.ok ? ' ok' : ' bad') : ''), '');
    if (!m) {
      s.textContent = '模型未测';
      s.title = '端点自报的模型清单；点「测」或等后台补账真的调用过，才算验证';
      return s;
    }
    s.textContent = (m.ok ? '模型可用' : m.withdrawn ? '模型已撤回' : '模型调用失败') + ' · ' + hhmm(m.at) + ' · ' + fmtMs(m.ms);
    s.title = (m.ok ? '最近一次真实调用成功' : m.withdrawn ? '端点已不提供此模型' : '最近一次调用失败：' + (m.error || '未知原因'))
      + (m.purpose ? '（' + m.purpose + '）' : '');
    return s;
  }

  // 设置页 hero 右半：三格指标（最近调用 / 后台补账 / 累计调用）+「调用记录」折叠。
  // 断供、失败尝试、测试通过但后台不用、上次补账失败——有异常才展开红点，没事不占视觉。
  function renderLive(view) {
    if (!EL.llmlive) return;
    // 收的是 /llm.json 整份：live 是其中一节，目录刷新/策略字段在顶层。
    view = view || {};
    var live = view.live || view;
    EL.llmlive.textContent = '';
    var last = live.last;
    var lc = live.lastCloseout;
    var grid = el('div', 'ovgrid');
    function tile(label, cls, value, note, tip) {
      var t = el('div', 'ovtile' + (cls ? ' ' + cls : ''));
      t.appendChild(el('span', 'olabel', label));
      t.appendChild(el('span', 'ovalue', value));
      if (note) t.appendChild(el('span', 'onote', note));
      if (tip) t.title = tip;
      grid.appendChild(t);
    }
    tile('最近调用', last ? (last.ok ? 'ok' : 'bad') : '',
      last ? (last.ok ? '成功' : '失败') : '未测',
      last ? (hhmm(last.at) + ' · ' + fmtMs(last.ms) + (last.model ? ' · ' + last.model : '')) : '点「测」发一条最短请求',
      last ? (last.endpoint || '') : '');
    var idleText = '收尾档位按真人回合起；接了模型后由后台循环分批补';
    if (typeof PREFS === 'object' && PREFS && PREFS.closeoutCadence) {
      var cc = { each: '每轮', every5: '每 5 轮', compact: '压缩时' }[PREFS.closeoutCadence] || PREFS.closeoutCadence;
      idleText = '收尾=' + cc + ' · 每个真人回合结束检查欠项，接了模型就起后台循环';
    }
    var run = (live.running || [])[0];
    tile('后台补账', run ? 'busy' : '',
      run ? '正在跑' : '空闲',
      run ? ('会话 ' + run.session + ' · ' + run.ageSec + 's 前有进展')
        : (lc && lc.at ? ('上次 ' + hhmm(lc.at) + ' · 写入 ' + (lc.written || 0) + ' 项' + (lc.done ? ' · 已追平' : '')) : idleText),
      '收尾档位管「什么时候起后台循环」；补账档位（缺 5 块）只在没接模型时管 Agent 老路。'
        + '接了模型后由 closeout --auto 自己分批（最近 4 块 / 积压 1 块），与缺 5 块设置无关。');
    tile('累计调用', live.calls && live.calls.fail ? 'bad' : '',
      live.calls ? String(live.calls.total) : '0',
      live.calls ? ('成功 ' + live.calls.ok + ' · 失败 ' + live.calls.fail) : '还没有记录');
    EL.llmlive.appendChild(grid);

    // 异常细节收进折叠：有异常才渲染，summary 亮红；没事不占视觉。
    var issues = [];
    if (last && last.purpose === '测试' && last.ok && last.eligible === false) {
      issues.push({ text: '测试通过的是 ' + last.model + '，后台不会用它；后台只用免费/低价模型。',
        title: '显式测试可以探昂贵模型，但后台不会自动降级调用它们。想让它跑，先在模型策略里显式恢复该模型。' });
    }
    if (live.outage) {
      issues.push({ text: '断供中：' + (live.outage.text || '所有接口与模型都调用不通') + ' · 起始 ' + hhmm(live.outage.since) + ' · 最近 ' + hhmm(live.outage.at),
        title: live.outage.error || '' });
    }
    if (lc && (lc.error || (lc.failures || []).length)) {
      issues.push({ text: '上次补账失败：' + (lc.error || lc.failures.join('；')), title: lc.error || lc.failures.join('；') });
    }
    var switched = ((last && last.attempts) || []).filter(function (a) { return !a.ok; });
    if (issues.length || switched.length) {
      var fold = el('details', 'ovfold warn');
      var sum = el('summary', '', '调用记录 · ' + (issues.length + switched.length) + ' 条异常');
      sum.title = '展开看断供 / 失败尝试的细节';
      fold.appendChild(sum);
      var body = el('div', 'ovfoldbody');
      issues.forEach(function (it) {
        var row = el('div', 'lvrow');
        row.appendChild(el('span', 'lvdot bad', ''));
        var txt = el('span', 'lvtxt', it.text);
        if (it.title) txt.title = it.title;
        row.appendChild(txt);
        body.appendChild(row);
      });
      if (switched.length) {
        var attempts = el('div', 'lvattempts');
        switched.slice(0, 30).forEach(function (a) {
          var ar = el('div', 'lvrow lvattempt' + (a.withdrawn ? ' withdrawn' : ''));
          ar.appendChild(el('span', 'lvdot bad', ''));
          ar.appendChild(el('span', 'lvtxt', (a.withdrawn ? '已撤回 · ' : '失败 · ') + (a.endpoint || '未知接口') + ' · ' + a.model + ' · ' + (a.error || '未知原因')));
          ar.title = a.error || '';
          attempts.appendChild(ar);
        });
        body.appendChild(attempts);
      }
      fold.appendChild(body);
      EL.llmlive.appendChild(fold);
    }
    EL.llmlive.hidden = false;
  }

  function stopLiveRefresh() {
    if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
  }
  function startLiveRefresh() {
    stopLiveRefresh();
    liveTimer = setInterval(function () {
      if (currentView !== 'settings') { stopLiveRefresh(); return; }
      fetch('/llm.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) { renderLive(d); })
        .catch(function () { /* 轮询失败保持上一次 */ });
    }, 6000);
  }

  // 每条 Key 一张卡片：归属、当前模型、思考深度、自己的模型清单都在这一块里。
  // OmniRoute 这类自动路由只展示 auto 通道，具体提供方模型收进「其它模型」。
  function renderLlmKeys(list, live, disabled, allowed) {
    if (!EL.llmkeys) return;
    LIVE = live || null;
    DISABLED = Array.isArray(disabled) ? disabled.slice() : [];
    ALLOWED = Array.isArray(allowed) ? allowed.slice() : [];
    EL.llmkeys.textContent = '';
    if (EL.llmkeystate) {
      var active = (list || []).filter(function (k) { return k.inUse; })[0];
      EL.llmkeystate.textContent = !list || !list.length
        ? '还没有存过 key'
        : '已存 ' + list.length + ' 条 · 当前：' + (active ? ((active.label || active.provider || '自定义端点') + ' · ' + (active.model || '未选模型')) : '未接');
    }
    if (!list || !list.length) {
      // 空态给一条可点的出路（design/03-ui-design 规则 11：空态是完成品的一部分），不放解释长文。
      var empty = el('li', 'kempty');
      empty.appendChild(el('b', '', '还没有存过 Key'));
      empty.appendChild(el('span', '', '在下方贴一个，或直接读本机网关'));
      var go = el('button', 'kbtn', '去接入');
      go.type = 'button';
      go.title = '焦点跳到下方的 API Key 输入框';
      go.addEventListener('click', function () { if (EL.llmkey) EL.llmkey.focus(); });
      empty.appendChild(go);
      EL.llmkeys.appendChild(empty);
      return;
    }
    list.forEach(function (k) {
      var card = el('li', 'llmkey' + (k.inUse ? ' active' : ''));
      var head = el('div', 'khead');
      var idpart = el('div', 'kid');
      idpart.appendChild(el('span', 'who', k.label || k.provider || '自定义端点'));
      idpart.appendChild(el('span', 'kprov', shortHost(k.baseURL) + ' · ' + k.keyMasked));
      head.appendChild(idpart);
      if (k.inUse) head.appendChild(el('span', 'kbadge', '使用中'));
      if (k.autoRoute) head.appendChild(el('span', 'kbadge auto', '自动路由'));
      head.appendChild(el('span', 'grow', ''));
      var ops = el('span', 'kops');
      if (!k.inUse) {
        var use = el('button', 'kbtn', '使用这个');
        use.type = 'button';
        use.title = '切到这条 Key，用它的当前模型';
        use.addEventListener('click', function () { keyAction('use', k.id, k, {}, null); });
        ops.appendChild(use);
      }
      var tst = el('button', 'kbtn', '测');
      tst.type = 'button';
      tst.title = '用这条 Key 发一条最短请求（不切换当前 Key）';
      ops.appendChild(tst);
      var del = el('button', 'kbtn danger', '删');
      del.type = 'button';
      del.title = k.inUse ? '正在使用，先切到别的再删' : '从钥匙串删掉这条';
      del.disabled = !!k.inUse;
      del.addEventListener('click', function () { keyAction('remove', k.id, k, {}, null); });
      ops.appendChild(del);
      head.appendChild(ops);
      card.appendChild(head);

      var meta = el('div', 'kmeta');
      var modelLine = el('span', '', '当前模型 ');
      modelLine.appendChild(el('b', k.policy && !k.policy.currentEligible ? 'kbadmodel' : '', k.model || '（未选）'));
      if (k.model && k.policy && !k.policy.currentEligible) modelLine.appendChild(el('span', 'kprov', '（后台不用）'));
      meta.appendChild(modelLine);
      var status = el('span', 'kstatus', '');
      tst.addEventListener('click', function () { keyAction('test', k.id, k, {}, status); });

      if (!k.autoRoute) {
        var choices = effortChoices(k);
        if (choices.length) {
          var lab = el('label', 'keffort', '思考深度 ');
          var sel = el('select', 'apselect', '');
          var autoOpt = el('option', '', '自动（模型默认）');
          autoOpt.value = '';
          sel.appendChild(autoOpt);
          choices.forEach(function (tier) {
            var opt = el('option', '', EFFORT_LABEL[tier] || tier);
            opt.value = tier;
            sel.appendChild(opt);
          });
          sel.value = k.reasoningEffort || '';
          sel.addEventListener('change', function () { keyAction('update', k.id, k, { reasoningEffort: sel.value }, status); });
          lab.appendChild(sel);
          meta.appendChild(lab);
        }
      }
      meta.appendChild(status);
      meta.appendChild(keyLiveChip(k, live));
      card.appendChild(meta);

      var groups = el('div', 'kgroups');
      var policy = k.policy || { groups: { current: [], available: [], excluded: [] }, backgroundModel: null };
      var pg = policy.groups || { current: [], available: [], excluded: [] };
      if (k.autoRoute) {
        var route = el('div', 'autonote', '自动路由 · auto/cheap');
        route.title = '普通 auto 与具体旗舰模型不用于后台';
        groups.appendChild(route);
      }
      function addGroup(title, note, items, excluded) {
        // 「当前使用」默认展开（开页第一眼）；可用 / 当前不用折叠为计数行，展开才铺 chips
        //——默认视图每张卡只占三五行，扫描快，需要时再展开（design/03-ui-design 规则 9/10）。
        var primary = title === '当前使用' || title === '当前选择';
        var chips = el('div', 'kmodels');
        if (!items.length) {
          chips.appendChild(el('span', 'knone', '无'));
        } else {
          var shown = items.slice(0, 8);
          shown.forEach(function (item) {
            chips.appendChild(modelChip(k, excluded ? item.model : item, status, excluded ? item : null));
          });
          var rest = items.slice(8);
          if (rest.length) chips.appendChild(moreButton(k, rest, status, '显示其余 ' + rest.length + ' 个', excluded));
        }
        if (primary) {
          var section = el('section', 'kgroup');
          var head = el('div', 'kghead');
          head.appendChild(el('b', '', title));
          head.appendChild(el('span', '', items.length ? items.length + ' 个' : '无'));
          section.appendChild(head);
          if (note) section.appendChild(el('p', 'kgnote', note));
          section.appendChild(chips);
          groups.appendChild(section);
        } else {
          var fold = el('details', 'kgfold');
          var sum = el('summary');
          sum.appendChild(el('b', '', title));
          sum.appendChild(el('span', 'kgcount', items.length ? items.length + ' 个' : '无'));
          sum.appendChild(el('span', 'kgarrow', '›'));
          if (note) sum.title = note;
          fold.appendChild(sum);
          fold.appendChild(chips);
          groups.appendChild(fold);
        }
      }
      addGroup(k.inUse ? '当前使用' : '当前选择', policy.backgroundModel
        ? '后台优先 ' + policy.backgroundModel + (k.model && k.model !== policy.backgroundModel ? ' · 已选 ' + k.model : '')
        : '没有可用后台模型，后台会停止', pg.current || [], false);
      addGroup('可用', '免费 / 低价与已恢复模型可点选；手动弃用优先', pg.available || [], false);
      addGroup('当前不用', '自动排除或手动弃用；点「恢复」可放行', pg.excluded || [], true);
      card.appendChild(groups);
      EL.llmkeys.appendChild(card);
    });
  }

  function changeModelPolicy(m, restore, button) {
    if (modelPolicySaving) return;
    var disabled = DISABLED.filter(function (id) { return id !== m; });
    var allowed = ALLOWED.filter(function (id) { return id !== m; });
    if (restore) allowed.push(m); else disabled.push(m);
    modelPolicySaving = true;
    if (button) { button.disabled = true; button.textContent = '保存中'; }
    postJson('/llm', { disabledModels: disabled, allowedModels: allowed })
      .then(function (r) {
        if (!r.ok) { say(EL.toast, (restore ? '没恢复' : '没弃用') + '：' + ((r.d.errors || []).join('；') || '未知原因'), 'err'); return; }
        DISABLED = Array.isArray(r.d.disabledModels) ? r.d.disabledModels : disabled;
        ALLOWED = Array.isArray(r.d.allowedModels) ? r.d.allowedModels : allowed;
        say(EL.toast, restore ? '已恢复 ' + m : '已弃用 ' + m, 'ok');
        loadLlm();
      })
      .catch(function () { say(EL.toast, (restore ? '没恢复' : '没弃用') + '：网络错误', 'err'); })
      .finally(function () {
        modelPolicySaving = false;
        if (button) { button.disabled = false; button.textContent = restore ? '恢复' : '弃'; }
      });
  }
  function toggleDisabledModel(m, button) { changeModelPolicy(m, false, button); }
  function restoreModel(m, button) { changeModelPolicy(m, true, button); }
  function modelChip(k, m, status, decision) {
    var lv = LIVE && LIVE.models ? LIVE.models[m] : null;
    var off = DISABLED.indexOf(m) >= 0;
    var excluded = !!decision || off;
    var reason = decision ? decision.reason : (off ? '用户已弃用' : '');
    var manual = !!(decision && decision.manual) || (off && !decision);
    var b = el('span', 'mchip' + (excluded ? ' excluded' : '') + (!excluded && k.model === m ? ' on' : '')
      + (manual ? ' moff' : '') + (lv && !excluded ? (lv.ok ? ' mok' : ' mfail') : ''));
    b.appendChild(el('span', 'mname', m));
    if (excluded) {
      b.appendChild(el('span', 'mwhy', manual ? '已弃用' : '自动排除'));
      var restore = el('button', 'moffbtn mrestore', '恢复');
      restore.type = 'button';
      restore.title = '恢复这个模型：允许用于后台，可能产生费用';
      restore.addEventListener('click', function (e) { e.stopPropagation(); restoreModel(m, restore); });
      b.appendChild(restore);
    } else {
      var x = el('button', 'moffbtn mdisable', '弃');
      x.type = 'button';
      x.title = '手动弃用：后台补账 / 画像不再用它';
      x.addEventListener('click', function (e) { e.stopPropagation(); toggleDisabledModel(m, x); });
      b.appendChild(x);
    }
    var info = (k.modelInfo && k.modelInfo[m]) || {};
    b.title = m + (excluded ? ' · ' + reason + '（后台不用）' : ALLOWED.indexOf(m) >= 0 ? ' · 已显式恢复' : '')
      + (info.context ? ' · 上下文 ' + Math.round(info.context / 1000) + 'k' : '')
      + (info.reasoning ? ' · 支持思考' : '')
      + (!excluded && lv ? ' · 最近' + (lv.ok ? '成功' : '失败') + ' ' + hhmm(lv.at) + (lv.ok ? '' : '：' + (lv.error || '')) : '');
    if (!excluded) b.addEventListener('click', function () { keyAction('use', k.id, k, { model: m }, status); });
    return b;
  }

  function moreButton(k, rest, status, label, excluded) {
    var btn = el('button', 'kmore', label);
    btn.type = 'button';
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      rest.forEach(function (item) {
        btn.parentNode.insertBefore(modelChip(k, excluded ? item.model : item, status, excluded ? item : null), btn);
      });
      btn.remove();
    });
    return btn;
  }

  function keyAction(action, id, k, extra, status) {
    if (action === 'remove' && !window.confirm('把 ' + (k.label || k.id) + '（' + k.keyMasked + '）从钥匙串里删掉？之后要用得重贴。')) return;
    var body = { action: action, id: id };
    Object.keys(extra || {}).forEach(function (key) { body[key] = extra[key]; });
    if (status) { status.className = 'kstatus'; status.textContent = action === 'test' ? '测试中…' : '保存中…'; }
    postJson('/llm/keys', body).then(function (r) {
      if (!r.ok) {
        if (status) { status.className = 'kstatus err'; status.textContent = '没成功'; }
        return say(EL.llmmsg, (r.d.errors || ['没成功']).join('；'), 'err');
      }
      if (action === 'test') {
        if (status) {
          status.className = 'kstatus ok';
          status.textContent = '通了 · ' + r.d.ms + 'ms · ' + (r.d.reply || '（空回复）')
            + (r.d.eligible === false ? ' · 不在后台免费/低价范围' : '');
        }
        return;
      }
      loadLlm();
      if (action === 'remove') say(EL.llmmsg, '已从钥匙串删掉 ' + (k.keyMasked || id) + '。', 'ok');
      else say(EL.llmmsg, r.d.note || '已更新。', 'ok');
    }).catch(function (e) {
      if (status) { status.className = 'kstatus err'; status.textContent = '请求失败'; }
      say(EL.llmmsg, '请求失败：' + e.message, 'err');
    });
  }

  // 刷新模型目录：从当前端点重探 /models，清掉网关已删的模型。
  // 不静默改用户选中的模型；只更新快照与状态显示。
  var catalogRefreshing = false;
  function refreshModelList(quiet) {
    if (!EL.llmrefresh) return;
    if (EL.llmrefresh.disabled || catalogRefreshing) return;
    catalogRefreshing = true;
    EL.llmrefresh.disabled = true;
    postJson('/llm', { refreshCatalog: true })
      .then(function (r) {
        if (!r.ok) { if (!quiet) say(EL.llmmsg, '刷新失败：' + ((r.d && r.d.reason) || '未知原因'), 'err'); return; }
        if (!quiet) say(EL.llmmsg, '模型目录已刷新：' + r.d.total + ' 个 · 清掉 ' + r.d.removed.length + ' 个已下线'
          + (r.d.currentGone ? ' · 你选的 ' + r.d.currentModel + ' 已下线（未自动改）' : ''), 'ok');
        loadLlm();
      })
      .catch(function () { if (!quiet) say(EL.llmmsg, '刷新失败：网络错误', 'err'); })
      .finally(function () { catalogRefreshing = false; if (EL.llmrefresh) EL.llmrefresh.disabled = false; });
  }

  function loadLlm() {
    fetch('/llm.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        // 各处独立守卫：版面改版删掉某个元素时不能整段中断（2026-11-14 事故：
        // 早退让「已存的 Key」永远停在「正在读取…」）。
        if (EL.llmstate) {
          EL.llmstate.textContent = d.configured ? ('已接 · ' + (d.model || '未选模型')) : '还没接';
          if (d.configured) EL.llmstate.title = d.baseURL || '';
        }
        if (d.configured) {
          if (EL.llmbase) EL.llmbase.placeholder = d.baseURL || '';
          if (EL.llmmodel) EL.llmmodel.placeholder = d.model || '';
          say(EL.llmmsg, '端点 ' + d.baseURL + '\nkey ' + (d.keyMasked || '（未设置）')
            + ' · 来源 ' + (d.source === 'env' ? '环境变量' : '本机配置'), 'ok');
        } else {
          say(EL.llmmsg, '填一个 API key 就能接上；也可以点「读本机 OW Bridge」直接拿它的。', '');
        }
        renderLlmKeys(d.savedKeys || [], d.live, d.disabledModels, d.allowedModels);
        renderLive(d);
        renderLlmStatus(d);
        renderAutoToggle(d);
        // 模型目录超过 10 分钟没刷过就自动静默重探一次（网关改了模型不会自己通知我们）。
        // quiet 模式成功后再 loadLlm 一次读回新快照，有 catalogRefreshing 守卫不会递归。
        if (d.configured && !catalogRefreshing) {
          var age = d.catalogRefreshedAt ? Date.now() - Date.parse(d.catalogRefreshedAt) : Infinity;
          if (!isFinite(age) || age > 600000) refreshModelList(true);
        }
      })
      .catch(function () {
        if (EL.llmstate) EL.llmstate.textContent = '读不到配置';
        if (EL.llmkeystate) EL.llmkeystate.textContent = '读不到配置';
        // hero 也要给出错误态：不能停在「正在读取」的骨架上冒充还在加载。
        if (EL.llmovmain) {
          EL.llmovmain.textContent = '';
          EL.llmovmain.appendChild(el('span', 'ovbadge bad', '读不到配置'));
        }
      });
  }

  function saveLlm(useBridge, useMagpie) {
    var key = EL.llmkey ? EL.llmkey.value.trim() : '';
    var base = EL.llmbase ? EL.llmbase.value.trim() : '';
    var model = EL.llmmodel ? EL.llmmodel.value.trim() : '';
    var modelOnly = !useBridge && !useMagpie && !key && !base && !!model;
    var body = useBridge ? { bridge: true } : useMagpie ? { magpie: true, model: model } : {
      apiKey: key,
      baseURL: base,
      model: model,
    };
    if (!useBridge && !useMagpie && !key && !base && !model) return say(EL.llmmsg, '先填一个 API key；本机网关可点「接本机 Magpie」，或填回环端点（如 http://127.0.0.1:11434/v1）免 key 接上', 'err');
    say(EL.llmmsg, useBridge ? '正在读本机 OW Bridge…' : useMagpie ? '正在探本机 Magpie 网关（3425）…' : (modelOnly ? '正在切换模型…' : '正在试哪个端点认这个 key…'), 'busy');
    postJson('/llm', body).then(function (r) {
      if (!r.ok) {
        var lines = (r.d.errors || ['没接上']).slice();
        if (r.d.tried) lines = lines.concat(r.d.tried.map(function (t) { return '· ' + t.label + '：' + t.reason; }));
        return say(EL.llmmsg, lines.join('\n'), 'err');
      }
      if (EL.llmkey) EL.llmkey.value = '';
      loadLlm();
      say(EL.llmmsg, (r.d.note || ('已接上：' + r.d.config.model + '（' + r.d.config.baseURL + '）'))
        + (useBridge || useMagpie || !key ? '' : '\nkey 留在钥匙串里，换模型不用重贴。'), 'ok');
    }).catch(function (e) { say(EL.llmmsg, '请求失败：' + e.message, 'err'); });
  }

  function testLlmNow() {
    say(EL.llmmsg, '正在发一条最短请求…', 'busy');
    postJson('/llm/test', {}).then(function (r) {
      if (!r.ok) return say(EL.llmmsg, (r.d.errors || ['没通']).join('；'), 'err');
      say(EL.llmmsg, '通了（' + r.d.ms + 'ms）：' + (r.d.reply || '（空回复）')
        + (r.d.eligible === false ? '\n⚠ 该模型不在后台免费/低价范围：显式测试能通，但后台不会用它（有其它合格模型时另选）。' : '')
        + (r.d.usage ? '\ntoken 输入 ' + r.d.usage.prompt_tokens + ' / 输出 ' + r.d.usage.completion_tokens : ''), 'ok');
    }).catch(function (e) { say(EL.llmmsg, '请求失败：' + e.message, 'err'); });
  }

  function clearLlmCfg() {
    postJson('/llm', { clear: true }).then(function () {
      if (EL.llmkey) EL.llmkey.value = '';
      loadLlm();
      say(EL.llmmsg, '已断开；贴过的 key 留在钥匙串里，点「用」随时换回来。', 'ok');
    });
  }

  var CADENCE_CN = { each: '每轮', every5: '缺 5 块', compact: '压缩时' };
  var CLOSEOUT_CN = { each: '每轮', every5: '每 5 轮', compact: '压缩时' };
  var FOREGROUND_CN = { off: '零前台', on: '自己补账', bookkeeper: '前台补账' };
function makeCadenceSelect(runner, key, labels, current, fallback) {
    var s = document.createElement('select');
    s.className = 'apselect';
    var def = document.createElement('option');
    def.value = '';
    def.textContent = labels[fallback] || fallback || '—';
    def.title = '默认（' + (labels[fallback] || fallback || '—') + '）';
    s.appendChild(def);
    // 选项从档位表本身派生：收尾/补账是 each|every5|compact，前台是 off|on|bookkeeper。
    // 不写死一套值，否则前台下拉的三个选项会渲染成空白。
    Object.keys(labels).forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = labels[v];
      s.appendChild(o);
    });
    s.value = current || '';
    s.addEventListener('change', function () { setHostPref(runner, key, s.value); });
    return s;
  }

  // 四层能力标注：Hook 自动采集/注入 · MCP 按需查写 · Skill 说明书 · CLI 手动全量。
  function capsRow(caps) {
    var row = el('div', 'capsrow');
    [['hook', 'Hook', '自动采集、自动注入、自动收尾'], ['mcp', 'MCP', '模型按需查/写账本'], ['skill', 'Skill', '使用说明与路由'], ['cli', 'CLI', '手动执行全部命令']].forEach(function (p) {
      var on = !!(caps && caps[p[0]]);
      var it = el('span', 'cap' + (on ? ' on' : ''), p[1]);
      it.title = (on ? '可用' : '不可用') + ' · ' + p[2];
      row.appendChild(it);
    });
    return row;
  }

  // 每一个档位单独一行，不把三组标签/下拉挤在一起。
  // 三档各管一件事，悬停说清，免得看成互相矛盾的两套「每轮 / 缺 5 块」。
  var CADENCE_TIP = {
    closeoutCadence: '收尾档位：每个真人回合结束检查欠项；接了模型就起后台 closeout --auto 循环（10 分钟内不重复起）。每 5 轮 = 每五个回合查一次，压缩时 = 只在压缩边界查。',
    summaryCadence: '补账档位：只在「没接模型」时管当前对话要不要提示 Agent 补综述（缺 5 块 = 欠够五块才提示）。接了模型后这条不生效，后台循环自己按最近 4 块 / 积压 1 块分批。',
    foreground: '前台档位：零前台 = 当前对话不接补账派活；自己补账 = 让当前 Agent 补自己的账；前台补账 = 这家单独起一段会话当补账 worker，用宿主自己的对话额度，帮其它正在跑的对话补账/收尾/画像。接了模型后一般设零前台，由后台循环接管。'
  };
  function cadenceRow(label, runner, key, labels, current, fallback) {
    var row = el('div', 'arow');
    row.appendChild(el('span', 'alabel', label));
    var sel = makeCadenceSelect(runner, key, labels, current, fallback);
    sel.title = CADENCE_TIP[key] || '';
    row.appendChild(sel);
    row.title = CADENCE_TIP[key] || '';
    return row;
  }

  function setHostPref(runner, key, value) {
    var one = {};
    one[key] = value || null;
    var hosts = {};
    hosts[runner] = one;
    postJson('/prefs', { host: hosts }).then(function (r) {
      if (!r.ok) return say(EL.toast, '没改成：' + ((r.d.errors || []).join('；') || '未知原因'), 'err');
      loadPrefs();
      var dem = r.d.demoted || [];
      say(EL.toast, dem.length ? ('已保存 · 已把 ' + dem.join('、') + ' 切回零前台（全机只留一个补账工）') : '已保存', 'ok');
    }).catch(function (e) { say(EL.toast, '请求失败：' + e.message, 'err'); });
  }

  function setGlobalPref(key, value, label) {
    var body = {};
    body[key] = value;
    postJson('/prefs', body).then(function (r) {
      if (!r.ok) return say(EL.toast, '没改成：' + ((r.d.errors || []).join('；') || '未知原因'), 'err');
      loadPrefs();
      say(EL.toast, '已保存', 'ok');
    }).catch(function (e) { say(EL.toast, '请求失败：' + e.message, 'err'); });
  }

  function loadPrefs() {
    fetch('/prefs.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        PREFS = d;
        if (EL.prefProfile) EL.prefProfile.value = d.profileCadence || 'auto';
        if (EL.prefAutoBuild) EL.prefAutoBuild.value = d.autoBuild || 'off';
        if (EL.prefGuards) EL.prefGuards.value = d.guards || 'auto';
        if (LAST.st) renderAgents(LAST.st.hosts, LAST.st.discovered);
      })
      .catch(function () { /* 读不到就留空，下一次刷新再读 */ });
  }

  function toggleAuto() {
    if (!EL.llmauto) return;
    var now = EL.llmauto.classList.contains('on');
    postJson('/llm', { enabled: !now }).then(function (r) {
      if (!r.ok) return say(EL.llmmsg, (r.d.errors || []).join('；'), 'err');
      loadLlm();
      say(EL.llmmsg, !now
        ? '后台自动补账已开——接了模型就由后台静默补综述，当前对话不再被要求补'
        : '补账总闸已关——后台模型和当前 Agent 都不再补综述（欠项留着，画布回落原话截断）；正在跑的循环本轮收手，key 保留', 'ok');
    }).catch(function (e) { say(EL.llmmsg, '请求失败：' + e.message, 'err'); });
  }

  function bindSettings() {
    if (EL.llmauto) EL.llmauto.addEventListener('click', toggleAuto);
    if (EL.llmsave) EL.llmsave.addEventListener('click', function () { saveLlm(false); });
    if (EL.llmbridge) EL.llmbridge.addEventListener('click', function () { saveLlm(true, false); });
    if (EL.llmrefresh) EL.llmrefresh.addEventListener('click', function () { refreshModelList(false); });
    if (EL.llmmagpie) EL.llmmagpie.addEventListener('click', function () { saveLlm(false, true); });
    if (EL.llmtest) EL.llmtest.addEventListener('click', testLlmNow);
    if (EL.llmclear) EL.llmclear.addEventListener('click', clearLlmCfg);
    if (EL.prefProfile) EL.prefProfile.addEventListener('change', function () { setGlobalPref('profileCadence', EL.prefProfile.value); });
    if (EL.prefAutoBuild) EL.prefAutoBuild.addEventListener('change', function () { setGlobalPref('autoBuild', EL.prefAutoBuild.value); });
    if (EL.prefGuards) EL.prefGuards.addEventListener('change', function () { setGlobalPref('guards', EL.prefGuards.value); });
    if (EL.alertbar) EL.alertbar.addEventListener('click', function () { showView('mistakes', true); });
    if (EL.llmbar) {
      EL.llmbar.addEventListener('click', function (e) {
        if (e.target === EL.llmbarx) return;
        showView('settings', true);
      });
    }
    if (EL.llmbarx) {
      EL.llmbarx.addEventListener('click', function (e) {
        e.stopPropagation();
        var o = LAST.st && LAST.st.llmOutage;
        try { if (o && o.since) localStorage.setItem(LLM_DISMISS_KEY, String(o.since)); } catch (err) { /* 隐私模式忽略 */ }
        EL.llmbar.hidden = true;
      });
    }
    if (EL.mistakefilter) EL.mistakefilter.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-solve]');
      if (!b) return;
      try { localStorage.setItem('convledger.solveFilter', b.dataset.solve); } catch (err) { /* 隐私模式忽略 */ }
      loadMistakes(true);
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-mistake-action]');
      if (!b) return;
      e.preventDefault();
      mistakeAction(b);
    });
    if (EL.llmkey) EL.llmkey.addEventListener('keydown', function (e) { if (e.key === 'Enter') saveLlm(false); });
  }

  // 顶部旋转圈的细文案：看板自己在算什么 + 各宿主在补什么，多条轮播（每条 3 秒）。
  var updateTimer = null;
  var updateLines = [];
  var JOB_LABEL = {
    status: '正在更新面板', usage: '正在统计用量', projects: '正在更新项目任务',
    project: '正在更新项目页', sweep: '正在自动建账', build: '正在建账', view: '正在更新会话视图',
  };
  function hostLabel(st, id) {
    var h = ((st && st.hosts) || []).find(function (x) { return x.id === id; });
    if (h && h.label) return h.label;
    return ({ qoder: 'Qoder', 'qoder-cn': 'Qoder CN', 'claude-code': 'Claude Code', workbuddy: 'WorkBuddy', opencode: 'OpenCode', codex: 'Codex' })[id] || id || '本机';
  }
  function updateLinesOf(st, sess) {
    var lines = [];
    for (var i = 0; i < ((st && st.workerJobs) || []).length; i++) {
      var j = st.workerJobs[i];
      lines.push(JOB_LABEL[j.kind] || '正在更新' + (j.kind || '信息'));
    }
    for (var k = 0; k < ((st && st.activities) || []).length; k++) {
      var a = st.activities[k];
      var who = a.kind === 'closeout' ? hostLabel(st, a.host) : (a.host ? hostLabel(st, a.host) : '本机');
      var verb = a.kind === 'hook' ? '正在处理' : '正在补';
      lines.push(who + verb + (a.detail || '账本'));
    }
    if (!lines.length && ((st && st.refreshing) || (sess && sess.refreshing))) lines.push('正在更新最新信息');
    return lines.slice(0, 12);
  }
  function paintUpdating(st, sess) {
    clearTimeout(updateTimer);
    updateTimer = null;
    var show = !!((st && st.refreshing) || (sess && sess.refreshing) || ((st && st.workerJobs) || []).length || ((st && st.activities) || []).length);
    var node = EL.updating;
    if (!node) return;
    node.classList.remove('failed');
    node.title = '';
    var retry = node.querySelector('[data-read-retry]');
    if (retry) retry.remove();
    var refresh = document.getElementById('refresh');
    if (refresh) { refresh.textContent = projectsError && currentView === 'work' ? '重试' : '刷新'; refresh.title = projectsError && currentView === 'work' ? '重试读取项目任务表' : '立即重读（R）'; }
    node.hidden = !show;
    if (!show) return;
    updateLines = updateLinesOf(st, sess);
    var text = EL.updatingText || node.querySelector('#updatingText');
    if (!text) { node.appendChild(document.createTextNode(updateLines[0] || '正在更新最新信息')); return; }
    var i = 0;
    text.textContent = updateLines[i] || '正在更新最新信息';
    if (updateLines.length > 1) {
      updateTimer = setInterval(function () {
        i = (i + 1) % updateLines.length;
        if (text) text.textContent = updateLines[i];
      }, 3000);
    }
  }

  // 秒开路径的更新提示：快照已经铺好，只换文案，不重建骨架。
  function showUpdating(text) {
    if (!EL.updating) return;
    EL.updating.classList.remove('failed');
    EL.updating.title = '';
    var retry = EL.updating.querySelector('[data-read-retry]');
    if (retry) retry.remove();
    EL.updating.hidden = false;
    if (EL.updatingText) EL.updatingText.textContent = text;
  }
  function hideUpdating() {
    if (!EL.updating) return;
    EL.updating.hidden = true;
    if (updateTimer) { clearTimeout(updateTimer); updateTimer = null; }
  }

  function render(st, sess) {
    LAST.sess = sess;
    var boot = document.getElementById('boot');
    if (boot) boot.parentNode.removeChild(boot);
    MISTAKES = st.mistakes || {};
    renderMistakeAlert(MISTAKES);
    renderLlmOutage(st.llmOutage);
    renderTotals(st.totals);
    renderAgents(st.hosts, st.discovered);
    renderSessions(sess);
    if (currentView === 'canvas' && !EL.canvasframe.getAttribute('src') && newestSession()) {
      currentSession = newestSession();
      EL.canvasframe.removeAttribute('srcdoc');
      setCanvasLoading(true);
      EL.canvasframe.src = '/s/' + currentSession + '/?embed=1';
    }
    if (currentView === 'canvas' || currentView === 'work') {
      var name = currentView === 'canvas' ? canvasName() : workName();
      EL.viewtitle.textContent = name;
    }
    updateRailNow();
    renderLessons(st.lessons);
    renderMemories(st.memories);
    renderEvents(st.recent);
    var live = (st.totals && st.totals.live) || 0;
    EL.live.textContent = '';
    EL.live.appendChild(el('b', '', live > 0 ? '实时 ' + live : '实时 0'));
    EL.live.appendChild(document.createTextNode(' · ' + new Date(st.at).toLocaleTimeString()));
    LAST.st = st;
    updateNavSignals(st);
    setMeta();
    EL.hdot.className = 'on';
    EL.hstate.textContent = '在线';
    // 后台正在重算快照就转小圈；前台照常可点（PRD-refresh）。
    paintUpdating(st, sess);
    paintReadFailure(st, sess);
  }

  function fail(err) {
    var bm = document.getElementById('bootmsg');
    if (bm) bm.textContent = '读不到本机账本：' + (err && err.message ? err.message : err);
    EL.sub.textContent = '读不到本机账本：' + (err && err.message ? err.message : err);
    EL.hdot.className = '';
    EL.hstate.textContent = '离线';
    if (EL.updating) paintReadFailure({ freshness: { error: { message: String(err && err.message ? err.message : err) }, generatedAt: null, lastSuccessAt: null } }, null);
    if (updateTimer) { clearTimeout(updateTimer); updateTimer = null; }
    if (EL.covpct) EL.covpct.textContent = '—';
    if (EL.covfill) EL.covfill.style.width = '0%';
    if (EL.covnote) EL.covnote.textContent = '服务不可达';
    if (EL.covled) EL.covled.className = 'led idle';
    EL.totals.textContent = '';
    EL.totals.appendChild(stat('—', '服务不可达'));
    EL.agents.textContent = '';
    var tip = el('article', 'agent');
    tip.appendChild(el('div', 'aname', '服务没有应答'));
    tip.appendChild(el('div', 'aevent', '检查 127.0.0.1:8765 是否在跑，或重新双击应用图标。'));
    EL.agents.appendChild(tip);
  }

  function viewFromUrl() {
    var p = new URLSearchParams(location.search);
    var v = p.get('view');
    if (v === 'canvas') currentSession = p.get('session') || currentSession;
    if (v === 'work') currentProject = p.get('project') || currentProject;
    return VIEW_TITLE[v] ? v : 'board';
  }

  function canvasName() {
    var s = currentSession && BY_ID[currentSession];
    return s ? (s.title || s.workspace || s.sid8) : '会话地图';
  }
  function workName() {
    var p = currentProject && PROJECTS.filter(function (x) { return x.key === currentProject; })[0];
    return p ? p.name : '项目工作台';
  }
  function newestSession() {
    return ALL.list && ALL.list.length ? ALL.list[0].id : null;
  }
  function updateRailNow() {
    if (!EL.railnow) return;
    var s = currentSession && BY_ID[currentSession];
    if (!s) { EL.railnow.hidden = true; return; }
    EL.railnow.hidden = false;
    EL.railnowname.textContent = s.title || s.workspace || s.sid8;
    EL.railnowmeta.textContent = (s.workspace || '—') + ' · ' + segText(s);
  }
  // 工作台只列「有任务状态」的项目（/projects.json 同一把尺）；没有就如实给空状态。
  // 冷缓存时接口先回空壳 + refreshing（后台 worker 正在扫全库），空壳不能被当成结论：
  // 失败/重算都不算“加载完”，页面按 1.5s 轮询直到拿到真列表或超时，避免工作台一直空白。
  var projectsRefreshing = false;
  var projectsFreshness = null;
  var projectsError = null;
  var projectsRetry = null;
  function loadProjects(force) {
    var fresh = projectsLoaded && !force && !projectsError && (Date.now() - projectsAt < 30000);
    if (fresh) return Promise.resolve(PROJECTS);
    return fetch('/projects.json' + (force ? '?force=1' : ''), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) return readFreshnessError(r); return r.json(); })
      .then(function (d) {
        PROJECTS = (d && d.projects) || [];
        projectsFreshness = d && d.freshness || null;
        projectsError = freshnessFailed(projectsFreshness) ? projectsFreshness.error : null;
        projectsRefreshing = !projectsError && !!(d && d.refreshing);
        projectsLoaded = !projectsRefreshing && !projectsError;
        projectsAt = Date.now();
        if (!projectsRefreshing && !projectsError) {
          markChange('work', SEEN.work, PROJECTS.length + ':' + JSON.stringify(PROJECTS).slice(0, 400), '工作台有更新');
        }
        populateWorkSelect();
        return PROJECTS;
      })
      .catch(function (e) {
        // hub 刚重启/网络抖动：保留旧项目，失败不再是“正在读取”，下一轮继续拉。
        projectsError = e;
        projectsRefreshing = false;
        projectsLoaded = false;
        projectsAt = Date.now();
        populateWorkSelect();
        return PROJECTS;
      });
  }
  function populateWorkSelect() {
    if (!EL.workproj) return;
    EL.workproj.textContent = '';
    if (!PROJECTS.length) {
      var label = projectsError ? '项目读取失败 · 请重试' : (projectsRefreshing ? '正在读取项目任务表…' : '还没有项目任务表');
      var o0 = el('option', '', label);
      o0.value = '';
      EL.workproj.appendChild(o0);
      EL.workproj.disabled = true;
      var refresh = document.getElementById('refresh');
      if (refresh && projectsError) { refresh.textContent = '重试'; refresh.title = projectsError.message; }
      setSig('work', '', projectsError ? projectsError.message : '', !!projectsError);
      return;
    }
    if (!projectsError) clearSig('work');
    else setSig('work', '', projectsError.message, true);
    EL.workproj.disabled = false;
    PROJECTS.forEach(function (p) {
      var o = el('option', '', p.name + '（' + p.tasks + ' 任务）');
      o.value = p.key;
      EL.workproj.appendChild(o);
    });
    if (currentProject) EL.workproj.value = currentProject;
  }
  function defaultProject() {
    if (currentProject && PROJECTS.some(function (p) { return p.key === currentProject; })) return currentProject;
    return PROJECTS.length ? PROJECTS[0].key : null;
  }
  function emptyScreen(frame, title, body) {
    var escape = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
    frame.removeAttribute('src');
    frame.srcdoc = "<!doctype html><meta charset='utf-8'><body style='margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#f2f5f9;color:#66788f;font:14px/1.7 system-ui,sans-serif'><div style='max-width:440px;text-align:center;padding:24px'><b style='display:block;color:#141b26;font-size:15px;margin-bottom:6px'>" + escape(title) + "</b>" + escape(body) + "</div></body>";
  }

  // 左栏真实信号：只读写自己的 seen 键，绝不删除任何既有 localStorage 数据。
  var SEEN = { usage: 'cl:seen:usage:v1', profile: 'cl:seen:profile:v1', work: 'cl:seen:work:v1' };
  function sigNode(view) {
    return document.querySelector('.rail nav a[data-view="' + view + '"] .navsig');
  }
  function setSig(view, cls, title, on) {
    var n = sigNode(view);
    if (!n) return;
    n.hidden = !on;
    n.className = 'navsig' + (cls ? ' ' + cls : '');
    if (title) n.title = title;
  }
  function clearSig(view) { setSig(view, '', '', false); }
  function seenGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function seenPut(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* 配额满就算了 */ } }
  function markChange(view, key, digest, title) {
    var old = seenGet(key);
    seenPut(key, digest);
    if (currentView === view) { clearSig(view); return; }
    if (old !== null && old !== digest) setSig(view, '', title, true);
  }
  function updateNavSignals(st) {
    var live = (st && st.totals && Number(st.totals.live)) || 0;
    setSig('sessions', 'live', live ? live + ' 个会话正在运行' : '', live > 0);
  }
  function setCanvasLoading(on) { setSig('canvas', 'spin', on ? '地图正在加载' : '', on); }

  function setMeta() {
    // 各视图标题已自解释，不再常驻说明小字；看板保留一行状态数据（宿主数/段数/更新时间）。
    if (currentView === 'board') {
      var failed = freshnessFailed(LAST.st && LAST.st.freshness) ? LAST.st.freshness : (freshnessFailed(LAST.sess && LAST.sess.freshness) ? LAST.sess.freshness : null);
      var readError = (LAST.st && LAST.st.readError) || (LAST.sess && LAST.sess.readError);
      if (!failed && readError) failed = readError.freshness || { error: { message: readError.message }, generatedAt: null, lastSuccessAt: (LAST.st && LAST.st.freshness && LAST.st.freshness.lastSuccessAt) || (LAST.sess && LAST.sess.freshness && LAST.sess.freshness.lastSuccessAt) };
      EL.sub.title = failed && failed.error ? failed.error.message : '';
      EL.sub.textContent = failed
        ? '读取失败 · ' + (whenText(failed.generatedAt) || '服务不可达') + (whenText(failed.lastSuccessAt) ? ' · 上次成功 ' + whenText(failed.lastSuccessAt) : '')
        : LAST.st
          ? ((LAST.st.hosts || []).length + ' 家已检测 · ') + (LAST.st.totals ? LAST.st.totals.sessions : 0) + ' 个会话 · 更新于 ' + whenText((LAST.st.freshness && LAST.st.freshness.lastSuccessAt) || LAST.st.at)
          : '正在读取本机账本…';
    } else {
      EL.sub.textContent = '';
      EL.sub.title = '';
    }
  }

  function renderWork(push) {
    currentProject = defaultProject();
    if (EL.workproj) EL.workproj.value = currentProject || '';
    if (currentProject) {
      var wantp = '/p/' + encodeURIComponent(currentProject) + '/?embed=1';
      EL.workframe.removeAttribute('srcdoc');
      if (EL.workframe.getAttribute('src') !== wantp) EL.workframe.src = wantp;
    } else if (projectsError) {
      emptyScreen(EL.workframe, '项目任务表读取失败', (projectsError.message || '服务暂时不可达') + '。已保留上一次成功数据；点右上角「重试」。');
    } else if (projectsRefreshing) {
      emptyScreen(EL.workframe, '正在读取项目任务表…', '后台正在扫本机账本汇总项目与任务，完成后会自动出现；也可以点右上角「刷新」。');
    } else {
      emptyScreen(EL.workframe, '还没有项目任务表', '在会话里跑一次收尾同步（sync --prepare → sync --put）就会生成。');
    }
    var wn = workName();
    EL.viewtitle.textContent = projectsError ? '工作台 · 读取失败' : wn;
    if (push) history.replaceState({ view: 'work', session: currentSession, project: currentProject }, '', '/app?view=work&project=' + encodeURIComponent(currentProject || ''));
  }

  // 冷缓存/重算时按 1.5s 轮询，最多约 45s；拿到真列表或明确为空就停。
  function scheduleProjectsRetry() {
    if (projectsRetry) return;
    var n = 0;
    projectsRetry = setInterval(function () {
      n++;
      if (currentView !== 'work' || n > 30) {
        clearInterval(projectsRetry); projectsRetry = null;
        return;
      }
      loadProjects(false).then(function () {
        if (currentView !== 'work') { clearInterval(projectsRetry); projectsRetry = null; return; }
        renderWork(false);
        if (projectsError || PROJECTS.length) { clearInterval(projectsRetry); projectsRetry = null; }
      });
    }, 1500);
  }

  function mountWork(push, force) {
    return loadProjects(force).then(function () {
      if (currentView !== 'work') return;
      renderWork(push);
      if (!PROJECTS.length && projectsRefreshing) scheduleProjectsRetry();
    });
  }

  // ---- 常驻版本区：自动检查远端，升级结果以落盘任务为准，不把“没有新版”当成功 ----
  var updatePoll = null;
  var updateChecking = false;
  var updateLastCheck = 0;
  var updateLast = null;
  var updatePendingSince = 0;
  function renderUpdate(d) {
    if (!d || !d.current) return;
    updateLast = d;
    var versions = [document.getElementById('rail-version'), document.getElementById('vh-version'), document.getElementById('gf-version')];
    versions.forEach(function (node) { if (node) node.textContent = 'v' + d.current; });
    var job = d.job;
    var running = job && job.state === 'running';
    var failed = job && job.state === 'failed';
    var done = job && job.state === 'done' && Date.now() - Date.parse(job.finishedAt) < 10 * 60 * 1000;
    var spots = [document.getElementById('rail-update'), document.getElementById('vh-update'), document.getElementById('gf-update')];
    spots.forEach(function (node) {
      if (!node) return;
      node.hidden = true;
      node.className = 'ubar' + (node.id === 'rail-update' ? ' railupdate' : '');
      node.textContent = '';
      node.title = '';
      if (running) {
        node.hidden = false;
        node.className = 'ubar' + (node.id === 'rail-update' ? ' railupdate' : '') + ' has';
        node.textContent = job.reason ? '正在确认升级…' : '正在升级…';
        node.title = job.reason || '';
        return;
      }
      if (failed) {
        node.hidden = false;
        node.className = 'ubar' + (node.id === 'rail-update' ? ' railupdate' : '') + ' has';
        node.textContent = node.id === 'rail-update' ? '升级失败' : '升级失败：' + (job.reason || '请查看 update.log');
        node.title = job.reason || '';
        if (d.hasUpdate && d.canUpdate) {
          var retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'uact';
          retry.textContent = '重试';
          retry.addEventListener('click', function () { doUpdate(retry, node); });
          node.appendChild(retry);
        }
        return;
      }
      if (done) {
        node.hidden = false;
        node.className = 'ubar' + (node.id === 'rail-update' ? ' railupdate' : '') + ' has';
        node.textContent = '升级完成';
        var reload = document.createElement('button');
        reload.type = 'button';
        reload.className = 'uact';
        reload.textContent = '刷新生效';
        reload.addEventListener('click', function () { location.reload(); });
        node.appendChild(reload);
        return;
      }
      if (!d.hasUpdate) return;
      node.hidden = false;
      node.className = 'ubar' + (node.id === 'rail-update' ? ' railupdate' : '') + ' has';
      var label = document.createElement('span');
      label.textContent = '有新版本 ' + d.latest;
      node.appendChild(label);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'uact';
      btn.textContent = d.canUpdate ? '立即升级' : '暂不可升';
      btn.disabled = !d.canUpdate;
      btn.title = d.reason || '';
      btn.addEventListener('click', function () { doUpdate(btn, node); });
      node.appendChild(btn);
    });
    if (running) {
      if (!updatePoll) updatePoll = setInterval(function () { loadUpdate(false); }, 3000);
    } else if (updatePoll) {
      clearInterval(updatePoll);
      updatePoll = null;
    }
  }
  function loadUpdate(refresh) {
    if (refresh && updateChecking) return Promise.resolve();
    if (refresh) updateChecking = true;
    return fetch('/update.json' + (refresh ? '?refresh=1' : ''), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) { updateLastCheck = Date.now(); renderUpdate(d); })
      .catch(function () { /* 离线或 hub 重启瞬间保持现状，下一轮再试 */ })
      .finally(function () { if (refresh) updateChecking = false; });
  }
  function confirmLostUpdate() {
    var started = updatePendingSince;
    var retry = function () { if (updatePendingSince === started) setTimeout(confirmLostUpdate, 1000); };
    var unsettled = function () {
      if (updatePendingSince !== started) return;
      if (Date.now() - started >= 20000) {
        updatePendingSince = 0;
        renderUpdate({ ...(updateLast || {}), job: { state: 'failed', reason: '未确认到服务端升级任务，请刷新后查看状态' } });
      } else retry();
    };
    fetch('/update.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var job = d && d.job;
        if (job && Date.parse(job.startedAt) >= started - 1000) {
          updatePendingSince = 0;
          renderUpdate(d);
          return;
        }
        unsettled();
      })
      .catch(unsettled);
  }
  function doUpdate(btn, node) {
    if (!window.confirm('升级会拉取远端代码并自动同步所有宿主配置；本地有未提交改动时会拒绝。继续？')) return;
    btn.disabled = true;
    btn.textContent = '升级中…';
    updatePendingSince = Date.now();
    var controller = new AbortController();
    var postTimer = setTimeout(function () { controller.abort(); }, 30000);
    fetch('/update', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: controller.signal })
      .finally(function () { clearTimeout(postTimer); })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) {
          updatePendingSince = 0;
          renderUpdate({ ...(updateLast || {}), job: { state: 'failed', reason: d.reason || '未知原因' } });
          return;
        }
        updatePendingSince = 0;
        loadUpdate(false);
      })
      .catch(function () {
        renderUpdate({ ...(updateLast || {}), job: { state: 'running', reason: '请求响应丢失，正在确认服务端任务' } });
        confirmLostUpdate();
      });
  }

  function showView(v, push) {
    if (!VIEW_TITLE[v]) v = 'board';
    currentView = v;
    if (v === 'usage') clearSig('usage');
    if (v === 'profile') clearSig('profile');
    if (v === 'work') clearSig('work');
    for (var i = 0; i < EL.views.length; i++) {
      EL.views[i].hidden = EL.views[i].id !== 'view-' + v;
    }
    for (var j = 0; j < EL.nav.length; j++) {
      EL.nav[j].classList.toggle('on', EL.nav[j].dataset.view === v);
    }
    var name = v === 'canvas' ? canvasName() : (v === 'work' ? workName() : VIEW_TITLE[v]);
    EL.viewtitle.textContent = name;
    if (v === 'guide') {
      var main = document.querySelector('main');
      if (main) main.scrollTop = 0;
      loadUpdate();
    }
    if (v === 'settings') { loadLlm(); startLiveRefresh(); }
    else { stopLiveRefresh(); }
    if (v === 'canvas') {
      if (!currentSession) currentSession = newestSession();
      if (currentSession) {
        var want = '/s/' + currentSession + '/?embed=1';
        EL.canvasframe.removeAttribute('srcdoc');
        if (EL.canvasframe.getAttribute('src') !== want) {
          setCanvasLoading(true);
          EL.canvasframe.src = want;
        }
      } else {
        emptyScreen(EL.canvasframe, '还没有会话地图', '在「会话」里点一张卡，或等本机账本建好第一段会话。');
      }
      updateRailNow();
    }
    if (v === 'work') mountWork(push);
    if (v === 'sessions') renderGroups();
    if (v === 'usage') loadUsage(false);
    if (v === 'profile') loadProfile(false);
    if (v === 'mistakes') loadMistakes(false);
    setMeta();
    if (push) {
      var url = v === 'board' ? '/app' : (v === 'canvas'
        ? '/app?view=canvas&session=' + encodeURIComponent(currentSession || '')
        : (v === 'work'
          ? '/app?view=work&project=' + encodeURIComponent(currentProject || '')
          : '/app?view=' + v));
      history.pushState({ view: v, session: currentSession, project: currentProject }, '', url);
    }
  }

  function openCanvas(id, title) {
    currentSession = id;
    if (title && BY_ID[id] && !BY_ID[id].title) BY_ID[id].title = title;
    showView('canvas', true);
  }

  // 二次打开秒开：v1 → v2 只读迁移，绝不删任何 localStorage 键。
  var SNAP_KEY = 'cl:snap:v2';
  var OLD_SNAP_KEY = 'cl:snap:v1';
  var SNAP_RESTORED = false;
  var SNAP_VIEW = 'board';
  var COLD_SINCE = 0;
  // hub 冷开返回「结构完整的空壳 + refreshing」：三条件同时成立才算，避免误判真实空账本。
  function isColdShell(st) {
    if (!st || st.refreshing !== true) return false;
    var t = st.totals || {};
    var nums = [t.sessions, t.segments, t.blocks, t.sums, t.phases, t.chapters, t.lessons, t.live];
    var allZero = !nums.some(function (v) { return Number(v) > 0; });
    return allZero && !(st.hosts || []).length;
  }
  function saveSnap(st, sess) {
    // 冷空壳绝不写回：上一轮就是它把好快照覆盖成全 0 的。
    if (isColdShell(st) || st.readError || sess.readError || freshnessFailed(st.freshness) || freshnessFailed(sess.freshness)) return;
    try {
      var slim = {
        counts: (sess && sess.counts) || null,
        groups: ((sess && sess.groups) || []).slice(0, 3).map(function (g) {
          return { id: g.id, label: g.label, sessions: (g.sessions || []).slice(0, 30) };
        })
      };
      localStorage.setItem(SNAP_KEY, JSON.stringify({ at: Date.now(), schema: 2, view: currentView, st: st, sess: slim }));
    } catch (e) { /* 存不下（隐私模式/配额满）就不缓存 */ }
  }
  function readSnap() {
    try {
      var raw = localStorage.getItem(SNAP_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.st && s.sess) return s;
      }
      var old = localStorage.getItem(OLD_SNAP_KEY);
      if (!old) return null;
      var o = JSON.parse(old);
      if (!o || !o.st || !o.sess) return null;
      var migrated = { at: Number(o.at) || Date.now(), schema: 1, view: 'board', st: o.st, sess: o.sess };
      localStorage.setItem(SNAP_KEY, JSON.stringify(migrated));
      return migrated;
    } catch (e) { return null; }
  }
  function paintSnap() {
    if (LAST.st) return false;
    // 托盘硬重启带 fresh=1：这次必须是真新页，不能先拿 localStorage 旧快照冒充现场。
    if (/[?&]fresh=1(?=&|$)/.test(location.search)) return false;
    try {
      var snap = readSnap();
      if (!snap || (snap.schema !== 2 && snap.schema !== 1)) return false;
      if (Date.now() - Number(snap.at || 0) > 7 * 24 * 3600 * 1000) return false;
      // 守卫必须读 st.totals——render() 也是 renderTotals(st.totals)（上一轮写错层级，缓存从未生效）。
      var t = snap.st && snap.st.totals;
      if (!t) return false;
      var nums = [t.sessions, t.segments, t.blocks, t.sums, t.phases, t.chapters, t.lessons, t.live];
      if (!nums.some(function (v) { return Number(v) > 0; })) return false;
      SNAP_VIEW = VIEW_TITLE[snap.view] ? snap.view : 'board';
      // Agent 不读快照：卸载/新装必须按当前机器来，快照里的 hosts 可能已经过期。
      var snapCopy = Object.assign({}, snap.st, { hosts: [], discovered: null });
      render(snapCopy, snap.sess);  // render 内部已按快照刷新轮播
      var sub = document.getElementById('sub');
      if (sub) sub.textContent = '上次快照 · 正在校准…';
      return true;
    } catch (e) { return false; }
  }

  function readFreshnessError(r) {
    return r.json().then(function (d) {
      var e = new Error((d && d.freshness && d.freshness.error && d.freshness.error.message) || ('HTTP ' + r.status));
      e.freshness = d && d.freshness || null;
      throw e;
    }).catch(function (e) {
      if (e.freshness) throw e;
      var x = new Error('HTTP ' + r.status);
      throw x;
    });
  }
  function freshnessFailed(f) {
    return !!(f && (f.error || ['failed', 'source-unreadable', 'worker-failed'].indexOf(f.state) >= 0));
  }
  function whenText(s) {
    var d = new Date(String(s || ''));
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString();
  }
  function paintReadFailure(st, sess) {
    var node = EL.updating;
    if (!node) return;
    var old = node.querySelector('[data-read-retry]');
    if (old) old.remove();
    node.classList.remove('failed');
    var f = freshnessFailed(st && st.freshness) ? st.freshness : (freshnessFailed(sess && sess.freshness) ? sess.freshness : null);
    var readError = (st && st.readError) || (sess && sess.readError);
    if (!f && !readError) return;
    if (!f) f = readError.freshness || { error: { message: readError.message }, generatedAt: null, lastSuccessAt: (st && st.freshness && st.freshness.lastSuccessAt) || (sess && sess.freshness && sess.freshness.lastSuccessAt) };
    node.hidden = false;
    node.classList.add('failed');
    node.title = (f.error && f.error.message) || '读取失败';
    var text = node.querySelector('#updatingText') || node;
    text.textContent = '读取失败 · ' + (f.error && f.error.message || '请重试')
      + (whenText(f.generatedAt) ? ' · ' + whenText(f.generatedAt) : '')
      + (whenText(f.lastSuccessAt) ? ' · 上次成功 ' + whenText(f.lastSuccessAt) : '');
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'uact';
    retry.dataset.readRetry = '1';
    retry.textContent = '重试';
    retry.addEventListener('click', function () { load(true, true); });
    node.appendChild(retry);
    var refresh = document.getElementById('refresh');
    if (refresh) { refresh.textContent = '重试'; refresh.title = '重试读取失败的面板'; }
  }

  // 本机 Agent 实时通道：/agents.json 每次现查装机与连接证据，用它覆盖 status 的旧快照。
  // 会话数/建账数仍从 status 取，实时通道不返回这些重算字段，避免把数字冲成 0。
  function applyLiveAgents(st, live) {
    if (!live || !Array.isArray(live.hosts)) return st || {};
    // 校准中的空壳不算结论：后台重算没回来时保持上一份画面，不能画成「一家都没装」。
    // 重算完（refreshing=false）空 hosts 就是真实的「全卸载了」，照常清空。
    if (live.refreshing && !live.hosts.length) return st || {};
    // 实时通道是「本机有哪些 Agent」的唯一真相：不合并旧快照的 hosts，
    // 否则卸载后残留的那一家会因为旧字段被 Object.assign 带回来。
    // 会话/建账数只从 status 补到同名卡片上，不参与「有没有这家」的判定。
    var old = (st && Array.isArray(st.hosts)) ? st.hosts : [];
    var merged = live.hosts.map(function (l) {
      var prev = null;
      for (var i = 0; i < old.length; i++) { if (old[i].id === l.id) { prev = old[i]; break; } }
      var out = Object.assign({}, l);
      if (prev) { out.sessions = prev.sessions || 0; out.built = prev.built || 0; out.cached = prev.cached || 0; out.sourceFound = !!prev.sourceFound; }
      return out;
    });
    paintBookkeeper(live.bookkeeper);
    return Object.assign({}, st || {}, { hosts: merged, discovered: live.discovered || { candidates: [], suspected: [] },
      bookkeeper: live.bookkeeper || null });
  }
  // 顶部动态条：补账中 / 额度暂停 / 待命。没有补账工就隐藏。
  var BK_EL = { bar: document.getElementById('bkbar'), line: document.getElementById('bkline'), dot: document.getElementById('bkdot') };
  var BK_STATE = null;   // 供 renderAgents 在补账工卡片上画角标
  function paintBookkeeper(bk) {
    BK_STATE = bk || null;
    if (!BK_EL.bar) return;
    if (!bk || !bk.enabled || !bk.line) { BK_EL.bar.hidden = true; return; }
    BK_EL.bar.hidden = false;
    BK_EL.bar.className = 'bkbar' + (bk.state === 'running' ? ' running' : bk.state === 'queued' ? ' queued' : bk.state === 'paused' ? ' paused' : bk.state === 'failed' ? ' failed' : '');
    // 短状态上屏，完整原文放 title；长英文报错不再把顶部条和卡片撑成两行。
    // 条上已有「补账」标签，短句再带一次「补账」就重了；卡片角标没有标签，保留全称。
    var barText = bk.short ? bk.short.replace(/^补账/, '') : bk.line;
    if (BK_EL.line) BK_EL.line.textContent = barText;
    BK_EL.bar.title = '前台补账：' + (bk.title || bk.line || '');
  }
  // Agent 卡片单独重画：账本快照时间戳不变时，Agent 仍必须按实时通道更新。
  function repaintAgents(st) {
    if (!st) return;
    renderAgents(st.hosts, st.discovered);
    // 整页可能因 sameAt 不重画，这里仍把实时 hosts 同步给 LAST.st，
    // 免得导航信号和「上次快照」的数字继续用空列表。
    if (LAST.st && LAST.st !== st) { LAST.st.hosts = st.hosts; LAST.st.discovered = st.discovered; }
    else if (!LAST.st) LAST.st = st;
  }

  function load(force, silent) {
    clearTimeout(timer);
    if (document.hidden) { timer = setTimeout(function () { load(force, silent); }, 10000); return; }
    var q = force ? '?force=1' : '';
    if (!silent) {
      setBootStage(1, '连接本机服务…');
      if (!force) {
        if (paintSnap()) {
          SNAP_RESTORED = true;
          // URL 没显式指定 view 时，恢复上次看的那一页，而不是一律回看板。
          var explicit = new URLSearchParams(location.search).get('view');
          if (!explicit && SNAP_VIEW !== currentView) showView(SNAP_VIEW, false);
          // 不再无条件挂「正在更新面板」：更新条只看服务端 refreshing 真状态（paintUpdating）。
          // 冷开吃磁盘快照不强制校准（2026-12-05），打开＝现成画面，不该先吓一下。
        }
      }
    }
    var pollMs = 5000;
    Promise.all([
      fetch('/status.json' + q, { cache: 'no-store' }).then(function (r) {
        if (r.status === 403) throw new Error('看板钥匙不匹配（hub 重启过门禁）。关掉本窗口，从桌面图标重新打开一次就好');
        if (!r.ok) return readFreshnessError(r);
        return r.json();
      }).catch(function (e) {
        if (!LAST.st) throw e;
        return Object.assign({}, LAST.st, { readError: e });
      }).then(function (st) {
        if (!silent) setBootStage(2, '读取账本…');
        return st;
      }),
      fetch('/sessions.json' + q, { cache: 'default' }).then(function (r) {
        if (r.status === 304) {
          var sess = LAST.sess || { groups: [] };
          var state = null;
          try { state = JSON.parse(decodeURIComponent(r.headers.get('x-convledger-freshness') || 'null')); } catch (_) { /* 旧 hub 没有该头 */ }
          return Object.assign({}, sess, { refreshing: r.headers.get('x-convledger-refreshing') === '1', freshness: state || sess.freshness });
        }
        return r.ok ? r.json() : readFreshnessError(r);
      }).catch(function (e) {
        if (!LAST.sess) throw e;
        return Object.assign({}, LAST.sess, { readError: e });
      }),
      fetch('/features.json', { cache: 'no-store' }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok || !d || !Array.isArray(d.features)) throw new Error((d && d.error) || ('HTTP ' + r.status));
          return d;
        });
      }).catch(function (e) { return { readError: e }; }),
      fetch('/agents.json' + q, { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).catch(function () { return null; })
    ]).then(function (out) {
      out[0] = applyLiveAgents(out[0], out[3]);
      // hub 冷启动空壳：不画成最终页、不写快照，保留骨架或旧画面，1 秒后再拉。
      if (isColdShell(out[0])) {
        // 账本还在后台重建，但 Agent 已现查到：这里就画出来，不让冷空壳把它们吞掉。
        repaintAgents(out[0]);
        if (!COLD_SINCE) COLD_SINCE = Date.now();
        pollMs = 1000;
        if (!silent) setBootStage(2, '读取账本…');
        showUpdating('正在更新面板…');
        // 没有快照时给 30 秒耐心；超时才照实显示空状态，不无限转圈。
        if (!SNAP_RESTORED && Date.now() - COLD_SINCE > 30000) {
          COLD_SINCE = 0;
          render(out[0], out[1]);
          renderFeatures(out[2]);
          hideUpdating();
        }
        return;
      }
      COLD_SINCE = 0;
      if (!silent) setBootStage(3, '铺开面板…');
      // 快照与服务端同一时刻就不重画，避免刚恢复的页面被无意义地闪一下。
      var sameAt = SNAP_RESTORED && LAST.st && out[0] && LAST.st.at && out[0].at
        && String(LAST.st.at) === String(out[0].at);
      // Agent 每次都重画（卸载/新装要立刻反映），账本整页仍按 sameAt 避免无意义闪烁。
      repaintAgents(out[0]);
      if (!sameAt || out[0].readError || out[1].readError || freshnessFailed(out[0].freshness) || freshnessFailed(out[1].freshness)) render(out[0], out[1]);
      renderFeatures(out[2]);
      saveSnap(out[0], out[1]);
      // 工作台的空状态不是终点：任务可能刚被收尾同步写出来。在 work 视图里每轮按 30 秒缓存重拉一次。
      if (currentView === 'work') mountWork(false);
      if (currentView === 'profile') loadProfile(false);
      if (currentView === 'mistakes') loadMistakes(false);
      if (currentView === 'usage' && usageAt && Date.now() - usageAt > 30000) loadUsage(false);
    }).catch(function (e) {
      // 有快照就保留上次画面，只把提示改成失败；绝不 fail() 清屏成白板。
      if (SNAP_RESTORED) { showUpdating('后台更新失败 · 显示上次数据'); return; }
      fail(e);
    }).then(function () {
      timer = setTimeout(load, pollMs);
    });
  }

  function toast(text, tone) {
    var node = (currentView === 'board' && EL.toast) ? EL.toast : EL.gtoast;
    if (!node) return;
    node.hidden = false;
    node.className = 'toast' + (node === EL.gtoast ? ' global' : '') + (tone ? ' ' + tone : '');
    node.textContent = text;
    clearTimeout(node._hide);
    node._hide = setTimeout(function () { node.hidden = true; }, 3000);
  }

  EL.agents.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-action]');
    if (!b || b.disabled) return;
    var action = b.dataset.action;
    var client = b.dataset.client;
    if (action === 'connect' && !confirm('连接 ' + client + '：写入 Hook、MCP 与 Skill。只改本机接入配置，不删账本或历史。')) return;
    if (action === 'disconnect' && !confirm('断开 ' + client + '：摘掉本工具的 Hook、MCP 与 Skill。账本与历史保留。')) return;
    var card = b.closest('.agent');
    var buttons = card ? card.querySelectorAll('button') : [b];
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    toast('正在' + b.textContent + '：' + client + ' …');
    fetch('/status/action', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client: client, action: action })
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: '服务端返回了无法解析的结果' }; });
    }).then(function (res) {
      if (!res.ok && !(res.steps || []).length) {
        res = { ok: false, host: client, client: client, action: action, state: 'failed', steps: [{ name: '请求', ok: false, exitCode: null, error: res.error || '操作失败' }] };
      }
      operationReceipt(card, res);
      toast(res.ok ? (b.textContent + '完成，等待服务端状态确认') : '操作失败，详情已保留在宿主卡中', res.ok ? 'ok' : 'bad');
    }).catch(function (e) {
      operationReceipt(card, { ok: false, host: client, client: client, action: action, state: 'failed', steps: [{ name: '请求', ok: false, exitCode: null, error: e.message }] });
      toast('失败：' + e.message, 'bad');
    }).then(function () {
      load(true);
      setTimeout(function () {
        if (!card || !card.isConnected) return;
        for (var j = 0; j < buttons.length; j++) buttons[j].disabled = false;
      }, 10000);
    });
  });

  document.getElementById('refresh').addEventListener('click', function () {
    var b = this;
    if (b.disabled) return;
    b.disabled = true;
    b.classList.add('loading');
    load(true);
    if (currentView === 'usage') loadUsage(true);
    if (currentView === 'profile') loadProfile(true);
    if (currentView === 'work') mountWork(false, true);
    setTimeout(function () { b.disabled = false; b.classList.remove('loading'); }, 1200);
  });

  // 全局暂停：停掉常驻 hub、释放后台内存；双击桌面图标或 convledger map 恢复。
  var pauseBtn = document.getElementById('pause');
  if (pauseBtn) pauseBtn.addEventListener('click', function () {
    var b = this;
    if (b.disabled) return;
    if (!confirm('全局暂停：停掉常驻服务、释放后台内存。\n之后双击桌面「convledger 地图」或跑 convledger map 恢复。')) return;
    b.disabled = true;
    toast('正在全局暂停…');
    function showPaused() {
      clearTimeout(timer);
      document.body.classList.add('paused');
      var o = document.createElement('div');
      o.className = 'pausedoverlay';
      var pb = document.createElement('div');
      pb.className = 'pb';
      var bt = document.createElement('b');
      bt.textContent = '已全局暂停';
      var p1 = document.createElement('p');
      p1.textContent = '常驻服务已停，后台不再占内存。';
      var p2 = document.createElement('p');
      p2.textContent = '恢复：双击桌面「convledger 地图」，或跑 convledger map。';
      pb.appendChild(bt); pb.appendChild(p1); pb.appendChild(p2);
      o.appendChild(pb);
      document.body.appendChild(o);
    }
    fetch('/hub/pause', { method: 'POST', headers: { 'content-type': 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(showPaused)
      .catch(showPaused); // hub 可能已退出，按暂停成功处理
  });
  // 赞赏：顶栏按钮打开弹窗（两张收款码 + 提示语），× / 点遮罩 / Esc 关闭。
  (function () {
    var btn = document.getElementById('reward');
    var over = document.getElementById('rewardover');
    var closeBtn = document.getElementById('rewardx');
    if (!btn || !over) return;
    function openReward() { over.hidden = false; if (closeBtn) closeBtn.focus(); }
    function closeReward() { over.hidden = true; btn.focus(); }
    btn.addEventListener('click', openReward);
    if (closeBtn) closeBtn.addEventListener('click', closeReward);
    over.addEventListener('click', function (e) { if (e.target === over) closeReward(); });
    document.addEventListener('keydown', function (e) { if (!over.hidden && e.key === 'Escape') closeReward(); });
  })();
  if (EL.sessionq) EL.sessionq.addEventListener('input', renderGroups);
  if (EL.usageq) EL.usageq.addEventListener('input', function () { if (usageData) renderUsageSessions(usageData); });
  if (EL.workproj) EL.workproj.addEventListener('change', function () {
    currentProject = EL.workproj.value || null;
    showView('work', true);
  });
  document.addEventListener('click', function (e) {
    var um = e.target.closest('[data-umore]');
    if (um) {
      e.preventDefault();
      UG.expanded[um.dataset.umore] = !UG.expanded[um.dataset.umore];
      if (usageData) renderUsageSessions(usageData);
      return;
    }
    var im = e.target.closest('[data-imore]');
    if (im) {
      e.preventDefault();
      UG.imore = !UG.imore;
      if (usageData) renderUsageInjection(usageData);
      return;
    }
    var card = e.target.closest('[data-session]');
    if (card) {
      e.preventDefault();
      openCanvas(card.dataset.session, card.dataset.sessionTitle);
      return;
    }
    var more = e.target.closest('[data-more]');
    if (more) {
      e.preventDefault();
      EXPANDED[more.dataset.more] = !EXPANDED[more.dataset.more];
      renderGroups();
      return;
    }
    var go = e.target.closest('[data-goto]');
    if (go) {
      e.preventDefault();
      var sec = document.getElementById(go.dataset.goto);
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    var a = e.target.closest('[data-view]');
    if (!a) return;
    e.preventDefault();
    showView(a.dataset.view, true);
  });
  window.addEventListener('popstate', function () { showView(viewFromUrl(), false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      load();
      if (currentView === 'usage') loadUsage(true);
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    load();
    loadUpdate(false);
  });
  setInterval(function () { if (!document.hidden && Date.now() - updateLastCheck >= 60 * 60 * 1000) loadUpdate(true); }, 60000);
  // Press Squish（hxj-library / motion-css-press-squish-001）：按下/松手两态交给源码类。
  var pressedBtn = null;
  document.addEventListener('pointerdown', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button');
    if (!b || b.disabled) return;
    pressedBtn = b;
    b.classList.add('is-pressing');
    b.classList.remove('is-releasing');
  });
  function releasePress() {
    if (!pressedBtn) return;
    var b = pressedBtn;
    pressedBtn = null;
    b.classList.remove('is-pressing');
    b.classList.add('is-releasing');
    setTimeout(function () { b.classList.remove('is-releasing'); }, 360);
  }
  document.addEventListener('pointerup', releasePress);
  document.addEventListener('pointercancel', releasePress);
  if (EL.canvasframe) {
    EL.canvasframe.addEventListener('load', function () { setCanvasLoading(false); });
    EL.canvasframe.addEventListener('error', function () { setCanvasLoading(false); });
    setTimeout(function () { setCanvasLoading(false); }, 10000);
  }
  setBootStage(1, '连接本机服务…');
  bindSettings();
  loadPrefs();
  showView(viewFromUrl(), false);
  load();
  loadUpdate(true); // 启动 / 关窗重开 / 机器重启后再开，都在这里查一次；之后交给每小时 tick
})();
