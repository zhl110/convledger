---
name: convledger
description: 用 convledger 账本回答「之前做到哪了 / 上次那个是怎么做的」并维护会话地图：一个 hub 服务所有会话（固定 8765、画布按 /s/<ID>/ 寻址、两个 agent 可同时用）、压缩后第一跳 brief、块表 steps、按锚点回源读原文 body、已证增量 claim、块综述与阶段括号（summarise/phases --put）、章层与接手页（chapters --put、handoff）、跨会话记忆（memory 读取/--digest/--put/--promote/--unpromote/--forget，项目表＋用户画像）、项目工作台（/p/<键>/ 六组项目上下文＋执行明细）、token/credits 用量看板（usage）、代码更新后同步工具状态（upgrade）与收尾同步（progress、sync --prepare/--put）。绝对入口 node {{TOOL_ROOT}}/tool/bin/convledger.mjs。当用户问及本会话或本项目的进度、历史决策、某一步做了什么，要写或改块综述、任务题名、阶段说明、章、项目记忆/用户画像，或要看会话地图/路线图（atlas）、补账档位、前台补账、经验画像、架构页时使用；触发词：convledger、token 用量、usage、账本、brief、锚点回读、块综述、阶段括号、handoff、接手页、章、项目记忆、用户画像、晋升、memory、导出、项目进度、项目上下文、context、任务进度、收尾检查、补账、sync、项目工作台、会话地图、路线图、atlas、架构页、经验画像、工具版本、upgrade、工作台没更新。
---

# convledger 会话账本

## 入口：先认这一条

- 工具入口（绝对路径）：`{{TOOL_ROOT}}/tool/bin/convledger.mjs`
- 调用方式，在任何目录、任何宿主里都成立：

  ```
  node {{TOOL_ROOT}}/tool/bin/convledger.mjs <命令> [参数] [--session 会话前8位]
  ```

  下文把这一长串简写为 `convledger <命令>`，展开就是上面这行。
- 账本目录：`{{TOOL_ROOT}}/tool/out/store/<会话ID>/`，结构可随时重建；`source.jsonl` 逐字归档例外——宿主清掉源日志后它是唯一正文副本，删除/卸载前先备份（`setup --uninstall` 会点名）。
- 页面：`http://127.0.0.1:8765/`（一个 hub 服务所有会话：`/` 是会话库，每段会话的画布在 `/s/<ID>/`；**项目工作台在 `/p/<项目键>/`**，固定六组「总览｜内容与架构｜规则与经验｜错误｜执行｜来源」；上下文组只读，任务、依赖、验收与回源在执行组，正文来源可点。**应用看板在 `/app`**，是 `convledger app` 应用窗口的落点——左侧导航、六家 agent 卡片（源/Skill/hooks/最近事件、一键连接/修钩子/装 Skill）、最近会话、经验与记忆、钩子事件，5 秒刷新；功能表/画像/错题拉取失败时保留上次成功并显示原因、失败时间与重试，不渲染成 0 条或空表，坏档与缺模块按 `error`/`unavailable` 标出；左栏九入口「看板 / 会话 / 地图 / 工作台 / 画像 / 错题 / 用量 / 模型配置 / 说明」都在 App 壳内切换，不跳网页库（「说明」是完整使用说明书与当前版本）；用量页（`/app?view=usage`）按 agent、每个会话、每次注入列出宿主上报的 token/credits 与本工具回读开销，宿主没上报就写未上报；地图与工作台以 `?embed=1` 内嵌（各自隐藏品牌/视图 tab/左栏清单，只留一条功能控件），整屏只有一套导航，不再像「整页塞进一块板」；工作台顶栏有项目下拉（只列有任务状态的项目）；旧 `/status` 302 到 `/app`）。页面顶部「会话实时」读最近一段账本，显示第几步、哪一块、还有多少字节没收尾，每 5 秒更新，不等 `sync --put`。**还没跑过收尾的项目工作台不是裸 404**：有会话时给空状态页（说明任务状态要同步才生成、给可复制的 `sync --prepare` 命令、列出项目里的会话、留返回入口）；一个会话都没有才回 404，页面同样带导航。
- 会话库：标题优先读桌面端工作区里的会话名（Qoder 的 `chat_sessions.title`，只读库，不写宿主），读不到才回落到账本派生的任务/块/阶段标题；左栏 agent 分组可拖动排序（或 Alt+↑↓），顺序存在本机，会话库与画布共用。每一行都标整理过没有：绿「已整理 · 综述 234/236 · 阶段 29 · 题名 196/196」/ 黄「欠 N 项 · …」/ 灰「未整理 · 只有结构账」，判据与 `convledger outstanding` 同一条（锚点失效的旧综述不算）；顶栏「全部」按钮循环切「只看未整理 / 只看整理过」，总数行给「整理过 N / 总数」，画布左栏同一条会话上也有这个小标。**已建账会话不每次全量重算**：静态标题/整理度按文件签名写入 `out/state/library-cache.json`，只有新增或签名变化的会话重算；App 冷开先读 `out/state/app-snapshot.json` 直接用（2026-12-05 起不再强制全量校准：磁盘快照当作刚出炉的一轮，打开就是现成画面、不挂更新条；TTL 8 秒后照样有一轮后台校准，快照真实年龄仍在 savedAt 里）。`/sessions.json` 未变化返回 304，前端用条件缓存，不再每 5 秒重传整份清单；「几分钟前」的显示值变化不会打重 ETag，校准状态通过 `X-ConvLedger-Refreshing` 响应头随 304 返回，转圈能正常结束。看到转圈表示正在校准，不代表旧会话正在重新加载。**读取失败不伪装成功**：status/session/usage/项目清单/详情与地图统一返回服务端 `freshness={state,generatedAt,lastSuccessAt,error}`，六态为 `fresh/refreshing/stale/failed/source-unreadable/worker-failed`；缓存按规范化 store root 隔离，项目详情再拼项目键，单会话再拼 session id。**接入状态**统一为 `off/partial/installed/failed/outdated/running-old` 六态，最近失败回执优先；层证据齐全仍须有成功回执才称 `installed`。status 与 App 首屏快照还按实际 HOME、宿主配置环境和 `status:v2` 隔离。安装/摘除的逐步结果原子落在 `state/integration-receipts.json`，输出脱敏且限长；看板宿主卡常驻最近回执，失败可查看退出码并原操作重试，MCP 单装/摘除不改 Hooks。显式连接/修钩子/装 MCP 会创建缺失的宿主配置根并真实接入；批量检测仍跳过未安装宿主，不再把“跳过”当成功。断开时 Hook 配置缺失也会继续摘除独立 MCP；Skill 因共享链接保护而拒绝删除时返回失败，不写假成功回执。操作完成后以服务端快照为准，不拿本地布尔值冒充已连接。失败保留上次成功载荷并显示原因、失败时间、上次成功时间和专用重试，`?force=1` 立即重试；输入签名变化或源恢复自动重试，无签名快照的失败 15 秒退避。
- 项目工作台与导出：六组分别呈现项目全貌、有效规则/经验、错题/守卫、任务执行明细与来源状态；上下文组只读，stale/缺口可见。「内容与架构」是 12 章结构化画像（身份/边界/状态/总览/模块依赖/领域数据/接口/生命周期/能力宿主/工程/规则经验错误/缺口）：worker 从仓库文档与源码 import 确定性派生，用 facts/table/flow/stats/refs 排版，每章带 ready/partial/missing 状态与可点开的来源；不是把注入短包逐行铺字。画像跨项目适配：`project-profile.mjs` 探测项目类型（code/app/skill/data/doc）并按角色发现来源，本项目专属文档仍是高优先级候选；不适用章节标 not-applicable 不报缺失，工程/接口章用真实发现的命令。画像只给人看的工作台，不改 `context` 的 ≤800 tok 注入口径；旧缓存无画像时回退原文。「规则与经验」两条来源：账本记忆（class=规则/经验）优先，账本为空时从项目自己的 AGENTS.md / RULES.md / CLAUDE.md 等按语义标题（铁律/规则/规范/经验/踩坑）兜底，项目文档优先于仓库根候选（修 repo 上跳），每条带可回源 hash；无 git 的子项目也能读到自己的规则，不再显示「暂无有效规则/经验」。
- **「错误」tab** 是项目维度错题画像：复用 `/mistakes.json?all=1&project=<键>` 按项目过滤，前端自算项目级统计（总数/待补/有修法/守卫，不用全机汇总），结构化清单带三档筛选（全部/待补/有修法）+ 守卫卡 + 跳全机错题本（带项目过滤）；与全机错题本页分工：这里是项目速览，那里是跨项目管理。注入短包的错误段折叠为补充。任务字段区分 known（已知）/unknown（未知）/missing（缺失），空数组是 known 的「无」，读取失败单独显示，不补成 0；任务焦点按有效状态取结果、阻塞或下一步。证据链接带会话与源行，文档来源校验仓库边界、hash 与章节，非文档来源跳到实际详情。`convledger context --project <键|名字>` 按需取 ≤800 tok 完整包，`--mode pointer` 只取 ≤120 tok 自动注入短行。`convledger export` 把经验写进 `PROGRESS.md`，并生成 `out/exports/projects/<项目名>--<项目键>/sessions/<会话>-notes.md` 会话笔记。项目工作台每 5 秒按 revision 与上下文缓存状态自动刷新（面板与选中保留），新任务不用手动刷；窄屏缩放条换行、长任务与证据断行，不靠隐藏内容冒充适配。项目上下文依赖签名按内容 hash 覆盖文档、任务状态、项目/用户记忆与守卫、错题与汇总、Git HEAD 和成员账本/claims/facts/index/summaries/phases/chapters/topics/requests；重活与签名探针留在 worker。insights 签名覆盖实际输出与 stale 过滤，真实读表失败不返回空成功；部分项目失败不覆盖旧完整缓存。
- 架构页与页面往返：架构页在会话库顶栏（`/architecture`），画整个工具的模块架构图＋PM/PT 工作路线图（可点、可搜、可缩放；路线图进页面时实时读项目状态，不再是快照），不属于任何一段会话，别挂到画布顶栏。会话画布顶栏的「▤ 工作台」直接跳项目工作台（按会话 cwd 算项目键）；项目工作台顶栏随之出现「← 返回会话」，回到刚才那段对话的画布并保留档位与选中；从项目工作台点任务里的来源会话进画布时，画布也会显示「← 返回项目」。
- **代码更新后先跑** `convledger upgrade`（`convledger upgrade --check` 只报告不同步项）：同步八家已装 Skill 副本、刷新桌面与开始菜单快捷方式、安装 post-merge hook、重启常驻 hub、登记代码版本水位。Qoder CN 把 `QODER_CONFIG_DIR` 指向 `.qoder-cn` 时，标准 Qoder 的 `~/.qoder` 副本仍单独刷新，不能被别名吞掉。`git pull` 落地后由 `post-merge` hook 自动跑一次，页面/CLI 更新会把当前 hub 端口经 `CONVLEDGER_HUB_PORT` 传给它，非默认端口不会误升级 8765（`convledger on` 装、另一台电脑接入时也跑一次 `on`）；**手工改完源码、或开场 brief 出现「工具版本」提示**时仍要自己跑一次；hub 以新代码启动时会顺手把部署水位对齐到当前代码（登记簿滞后不再让每张 Agent 卡显示「版本过期」，但八家副本/正本是否到位仍以 `upgrade --check` 为准）；`--check` 的 `skills / skilldoc / hub / deploy` 四项全 ✓ 才到位，出现 ✗ 就说明工作台还在跑旧版。幂等，已是最新时不重启。若是在 Agent 的命令会话里拉的，新 hub 可能被会话清理带走，宿主下一个事件会就近补起。
- 这个文件不存在 = 本机没装这套工具。先确认仓库还在 `{{TOOL_ROOT}}`；新设备直接跑 `node {{TOOL_ROOT}}/tool/bin/convledger.mjs setup --no-open`（体检、找宿主、**按检测到的宿主装 Skill/hooks**——Qoder / Qoder CN / Claude Code / WorkBuddy 写 settings.json，Codex 写 `hooks.json`，OpenCode 装插件——**只建你此刻正在用的那一段的账，历史一段都不建**（打开哪段建哪段）、桌面入口、起 hub 一次做完，结尾四行「下一步」说明还缺什么；`--build N`/`--all` 才建历史，`--check` 只看计划，`--uninstall` 只撤自己写的条目；`--open` 会开系统浏览器，在 Agent 内不要加），再用内置浏览器打开 `/`。桌面入口：Windows 写快捷方式，Linux 写 `.desktop` 应用菜单项；macOS 尚未在真机实测。

## 它是什么

从六种宿主（Qoder `~/.qoder/projects`、Qoder CN `~/.qoder-cn/projects`、Claude Code `~/.claude/projects`、WorkBuddy `~/.workbuddy/projects`、OpenCode `~/.local/share/opencode/opencode.db`、Codex `~/.codex/sessions/**/rollout-*.jsonl`——后两种先投影成 `out/opencode/<会话>/<会话>.jsonl`、`out/codex/<会话>/<会话>.jsonl` 再走同一条管线）的 append-only JSONL 里派生出「段 → 块 → 步 → 阶段 → 章」五层结构和锚点（OpenCode 来源要 Node ≥22.5，低于它只是那一家跳过；Codex 的助手/工具/压缩映射按 rollout 格式写、本机暂无此类样本故标注未实测）。正文一个字都不搬进账本——除了画布服务过的会话会留一份逐字归档（见下节）。

同一个 store 收所有会话，`--session <前缀>` 不分宿主；`ledger.json` 的 `runner` 字段写明来源。store 里只有一个账本时可省略 `--session`，否则先 `convledger sessions`。

## 一个 hub 服务所有会话（最容易用错的一条）

1. **不用挑会话。** `convledger map` 自己认「跑这条命令时所在的会话」，优先级：`--session` > 环境变量 `CONVLEDGER_SESSION` > 同工作目录里源文件最新的那段 > 全机最新写入的那段。认出来的会话还没建账就先建。
2. **一个地址，会话在路径里。** hub 固定 `http://127.0.0.1:8765`，本会话画布是 `/s/<会话ID>/`；`/` 是会话库整页。
3. **两个 agent 同时用＝同一端口下两个路径。** 谁也不抢端口；左栏照样列全部会话，点一行进 `/s/<id>/`。
4. **端口 8765 被别的程序占用时自动顺延到下一个空位**（临时运行办法）：`map`/`setup`/`app`/`url` 先复用已有 hub（哪怕它上次顺延到了临时端口），没有则首选 8765、被占就顺延并打印临时地址；腾出 8765 后重跑 `convledger map` 回到 8765。也可 `--port N` 直接指定。详见 `tool/ANTI-PATTERNS.md`。
5. **hub 是常驻进程。** `map` 探 `GET /health`，是 hub 就直接用；不是就 detached 起一个（`map --serve`），命令立刻返回，不随调用它的 agent/终端退出。`map --stop` 停。
6. **画布是这段会话的复刻，且能兜底。** 段、块、步、原话都由它自己的 transcript 派生。画布首次被访问和每次重建前都把源日志逐字同步进 `out/store/<会话>/source.jsonl`；源日志被宿主清掉后，`body`、`anchors`、`find` 与画布一起回落到归档，输出第一行声明「读自归档……不是新的真相」。
7. **旧地址仍能开**：`/atlas` → 最近写入的那段会话画布；`/open?session=<前缀>` → 302 到 `/s/<全 ID>/`。

## 工作流 0：把会话画布拉起来

1. 探活（认 hub，不认端口通不通）：

   ```
   curl -s http://127.0.0.1:8765/health
   ```

   回 `{"ok":true,"hub":true,...}` 就是 hub 在跑；没有就跑下一步。

2. 一条命令拿到本会话地址（没起会自己起）：

   ```
   node {{TOOL_ROOT}}/tool/bin/convledger.mjs map
   ```

   横幅写明 `http://127.0.0.1:8765/s/<会话>/`、会话、runner、cwd、段数、归档大小。常用旗标：`--port N`（换整个 hub 的端口）、`--rebuild SEC`（重建间隔，默认 20；`0` = 只读不重建，归档仍同步）、`--session <前缀>`、`--open`（系统浏览器打开）、`--stop`（停 hub）。

3. 用户要看页面时，用 **Qoder 桌面端的内置浏览器**打开（`browser-use` 的 `navigate_page`），**不要**用系统浏览器 `cmd start`——内置面板只有 agent 在对话里能唤醒，脚本唤不起。面板已开着同一地址就刷新，别另开。agent 自己跑 `map`/`setup` 时**不要加 `--open`**（那只开系统浏览器）；拿到打印的地址后由你用内置浏览器打开。
4. 用户不需要记网址：`/` 是会话库，本会话画布地址由 `map` 横幅给出。**页面关掉不会停 hub**——回来时双击桌面或开始菜单「convledger 地图」（现在打开的是无地址栏的专属应用窗口，走 `convledger app`，落在 `/app` 本机看板），或跑 `convledger url --copy`（确保 hub 在跑并把地址放进剪贴板）。浏览器访问照旧：`http://127.0.0.1:8765/`。**地址常驻**：开始菜单搜 convledger 就有入口，用户问地址优先给 `http://127.0.0.1:8765/`。
5. Windows 桌面窗由隐藏守护等到启动壳就绪后再显示，重复启动只聚焦现有窗；守护以 5 ms 轮询藏住该 profile 所有可见 widget（含 0,0 辅助窗），启动不再闪白；守护被误判超时时先认领已长出的应用窗，不会再开第二扇浏览器或弹失败框，失败弹框按 UTF-8 读日志；`app-window.ps1` 保持纯 ASCII，避免 PowerShell 5.1 按 ANSI 解码中文注释而解析失败。后台宿主探测不再派生 PowerShell 控制台，Windows 可执行查找直接读 PATH、不派生 `where`。启动失败会给出脱敏日志位置，不能把“进程已创建”当作“窗口已就绪”。
6. 页面每 4 秒重读账本；点块＝选中＋推近＋右栏，点阶段括号牌＝六格说明，**点章括号牌＝九格接手页**（主线行上方现在是两条带：上面章、下面阶段；章牌写 `章 N · 第 a–b 步 · 章名`，面板里就是 `convledger handoff` 那几格，另有「定位到第 N 步」与「复制 handoff」——接手页文本只有一份，由 hub 的 `/handoff` 出），**左上角还常驻一张「章笔记」**：视口正中那一张块属于哪一章，卡就写那一章的目的／走到哪／怎么接手（按屏幕像素排，12% 的「适应」档也读得出；章牌里的字是世界像素，那一档只剩 4px），末尾一枚「打开九格」进同一份接手页，没写章或搜索清单出现时这张卡让位，搜索框找块与段，底部续做框写请求。**块间连线是流式的**：缺口沿行进方向朝箭头走（灰＝主线，橙虚线＝宿主步岔出插曲，绿虚线＝汇回主干），只改画法，不改线的走法、端点与箭头；系统开了「减少动态」就整层停住。**中景保持原块**（阶段信息由上方括号牌承担），近景是全明细；已写阶段之后的新内容在「尾段」（虚线占位带）里按真人提问一条一块，尾段说明待写时如实标出。右栏近景写「我的要求 / 经验 / 做成什么」，原话只在原文入口，不再复读「你说的/我回的」；任务行会写「这一步在做…」，主线任务没有模型题名时显示未命名，不拿原话顶替。右下角「已同步 · 落后 N 秒」里的 N（构建时间在悬停提示里）是源最后写入与账本构建之差，**0 才代表画到了最新**；块综述/阶段/任务题名是模型写的，不随重建自动变。

## 工作流 1：建账与更新

- **接手一个项目先读导出**：工具目录 `out/exports/projects/<项目名>--<项目键>/PROGRESS.md`（没有就跑一次 `convledger export`），再看同目录 `USER-PROFILE.md`；历史快照查 `INDEX.md`，跨项目先看 `convledger export --list`。**文件存在不等于新鲜**：`convledger export --check` 说新鲜再用，过期先 `convledger export`。
- 接手继续做之前，先 `convledger brief`（头行带待办请求条数、附最近的请求原文）和 `convledger requests --pending`：地图底部输入框只会把请求写进账本，不会把消息推进会话——不查就看不见。规则/画像自动注入只接收有证据且锚点新鲜的 verified 条目，stale 与无证据不注入；校验只读证据引用的账本，不扫描全库，越界会话路径拒绝读取。
- `convledger index <session.jsonl|目录>` 建单个账本；`convledger index --all [--project P] [--limit N]` 批量（只出统计）。
- `convledger sessions` 看哪些已建账、哪些还没有，并直接给出**每本整理过没有**（判据与 `outstanding` 同一条：hash 还有效的块综述/题名/阶段/已证增量，失效的不算）；默认只列最肥 8 本，`--all` 逐本列全，`--json` 才给源文件路径。要跨会话补链就 `sessions --all` 挑「未整理」的那几本。
- 重建是幂等的：段、块、步、阶段边界全从源 JSONL 现算，源变了重跑一次即可。
- 压缩边界自动推送：`node {{TOOL_ROOT}}/tool/hooks/install.mjs [--client qoder|qoder-cn|claude-code|workbuddy|codex|opencode|all] [--probe|--remove]` 把 `SessionStart`／`PreCompact`／`PostCompact`／`Stop` 挂进用户级配置（Qoder / Qoder CN 另注册 `PreToolUse` / `PostToolUse`）。**所有项目的会话都管**：每段会话按自己的 transcript 建账并注入自己的 brief，不按 cwd 划界（cwd 只在新会话还没有自己源文件时借读同项目的账本）。PreCompact 只重建账本，PostCompact／SessionStart 注 brief；去重按「来源＋事件＋会话」三键，跨事件不互相消音，压缩边界不吃同文去重。注册形状按宿主分：Qoder / Qoder CN 吃 `{command:'node', args}`（裸 `node` 走 PATH，不固化安装器临时运行时）；Claude Code 与 WorkBuddy 吃 `command` shell 串（settings.json）；Codex 是 `~/.codex/hooks.json` 里的 `{hooks:{事件:[{hooks:[{type:'command',command,commandWindows,timeout}]}]}}`（hooks 仍是 beta，装完可能要在 Codex 里确认信任）；OpenCode 走插件 `~/.config/opencode/plugins/convledger.js`——**2.x 只认 V2 形状**（`Plugin.define({id, setup(ctx)})` + `ctx.session.hook('compaction')` + `ctx.event.subscribe`），旧的命名导出返回 hook 字典在 2.x 里连 setup 都不会跑（真机探针实测）；收尾挂在服务端的 `session.execution.succeeded/interrupted`（`session.idle` 只在 TUI 层，插件收不到）。**实证边界**：Qoder / Claude Code / WorkBuddy / OpenCode 四家的投递与后台派活都已真机跑通（**不是只有 Qoder 和 WorkBuddy 能用**）；Qoder CN 0.5.21 于 2026-11-28 真机通过压缩边界、SessionStart、PreToolUse / PostToolUse 投递与 `qoder-cn` 归因，2026-11-29 又补齐 Stop 与模型后端 `closeout --auto` 真机执行，当前会话成功写入 29 项且 `failures:[]`；未接模型时的独立后台会话派活仍无证据，保持 `partial` / `none`；OpenCode 2026-11-28 改为自身 `closeout` + 默认免费/低价模型策略（用户可显式恢复昂贵模型），新插件已落盘，常驻 service 重启后的 `dispatch-backend` 留痕待补；Codex hooks 仍是 beta、未实测投递。答「哪家能用」前先跑 `convledger caps --json` 看 `status` / `gaps`，或读 `tool/HOSTS.md` 一页表；CHANGELOG / NOTES / 旧 PRD 里的「未实测」是当时结论，不许当现状转述。**改派活方式前先 `convledger caps` 核工具名与 evidence**：凭印象写工具名（给 Claude Code 写 `Task`、把 Qoder 的 `create_chat_session` 抄给别家）会给出一条模型执行不了的指令，工具会把它拦成「不派」。
- 收尾检查（Qoder / Qoder CN 已注册）：**已接模型后端（`convledger llm`）时这一跳不再派后台会话**——hook 静默起 `closeout --auto`，由它接管全部欠项：块综述、收尾任务（sync）、任务题名、阶段、项目记忆、用户画像，每段落盘仍走各自的 `--put` 闸门。以下派发流程只在**没接模型**时生效——**2026-11-25 起默认零前台：这一跳也不再派给当前对话，欠项留着（`convledger prefs --foreground on` 恢复）。**`bookkeeper` 档例外（前台补账，2026-12-02 定稿）**：某家 Agent 设成 `bookkeeper` 即成为**补账工**，它不需要自己先有对话——**任意**会话走到 Stop / 压缩边界时，hook 发现机器上有补账工，就把「当前这段活跃、有欠项、不是补账工自己」的会话派给它，任务写进 `out/store/bookkeeper-queue/<宿主>.json`，**补账工自己的前台会话** hook / 插件把 brief 注入那段可见对话，用宿主自己的登录态与额度（如 OpenCode Zen 每日免费额度）完成；不经 llm.json、不开子代理、不 detached 起宿主 CLI（RULES §19，中转代理会触发平台风控）。**不用用户先发一条消息把 brief 带进来**：补账工插件 setup 起定时器（OpenCode 默认 15 秒）自己从 `bookkeeper-queue/<host>.json` 原子取单（`pump`），再 `session.prompt` 注入常驻补账会话；第一次接单那段自动认领为常驻会话（`bookkeeper-worker.json`），之后一直复用，用户指定/pin 的会话不被顶掉，会话删了就清登记重建；多实例同时轮询靠 rename 原子取单保证只注入一份。注入失败走 `bookkeeper-abort` 收口重派，不卡 running。下发 brief 必须一次给全 CLI 绝对路径、五格字段名与字数、summarise/sync 的 JSON 形状和落盘路径，并写明硬边界（不读源码、不搜目录、不跑 outstanding、不追新增欠项、不做记忆/画像）——真机旧版简略指令让模型 51 次工具调用里 40+ 次花在翻源码找规则上，账只补了 4 块却耗了 27 分钟。补账工那段会话跑完必须收口：插件在队列为空时调 `bookkeeper-finish`，落 `idle` 并触发 B1 复查；只认接单时记下的 workerSid，别的会话结束不许误收。状态写 `out/store/bookkeeper-state.json`，看板顶部条与补账工卡片实时显示「已派前台待接单 / 正在补谁的账 / 额度不足已暂停」。**全机只允许一家补账工**：设第二家会自动把前一家退回零前台、并回执提示（CLI / 面板 toast），避免互派抢额度；机器级 `foreground` 不指定额度主体、不算补账工。同一批欠项按指纹 10 分钟内不重派，欠项清掉换下一批；运行失败单列 `failed` 状态并带可读原因，不再「待命 + 失败原因」自相矛盾；一轮跑完复查目标会话真实欠项，欠项变了自动派下一批，指纹没变不重复烧额度，连续 6 轮仍有欠项会暂停等检查；额度耗尽（402/429/quota/insufficient credits，以及 OpenCode 免费档 `Free usage limit reached`）自动暂停并提示，30 分钟冷却后自动试续，不必手动开关；免费档用尽时由宿主前台会话自己报错、补账转暂停；换模型 / 连接供应商由用户在宿主里操作，不从中间层代跑。补账工自己的会话不作为目标（防自循环）。没接时 `Stop` hook 只在「有未分析素材 + 本轮有真人消息」时提示一次，但**只发一句「后台收尾」派发信号**——不再把整段 sync 指令塞进当前对话让人在这里逐批磨。当前对话只做一件事：调一次宿主能力另起一段**独立后台会话**去做收尾。**Qoder 用 `create_chat_session`（`callbackMode=supervise`，它沿用当前对话的模型）**；其他宿主按 `convledger caps` 的能力表走：WorkBuddy / Claude Code 用 `Agent`（`run_in_background: true`）开后台子代理，OpenCode 由插件自己派（agent 不用管），Qoder CN / Codex 不派。别把 Qoder 的会话工具套到别家，也别凭印象改工具名（先 `convledger caps` 看 evidence；被拦成「不派」就照做，不换写法重试）；派完立即结束本轮，别在当前对话里逐批处理。**只能用宿主当前正在用的模型**，不许在工具里另接 claude/codex 之类外部模型。**项目还没有任务表时提示首次建表**（后台会话里 `sync --prepare` + `taskChanges` 用 `localKey` 建首批任务）；信号里附手动兜底命令；派发失败/无该能力时可手动跑兜底命令，仍不 block 当前对话。**派出的后台会话 prompt 必须以哨兵 `[convledger-internal]` 开头**——hook 见到源头带哨兵的会话一律不触发收尾，防止「总结工具再总结自己的后台会话」无限派生；否则它会自我增殖。**Qoder 独立后台会话别每次新开**：先 `convledger internal` 看 worker id，有就 `send_message_to_chat_session` 续派、没有才 `create_chat_session` 新建（prompt 以 `[convledger-internal]` 开头）并 `convledger internal --set <id>` 记住；这类内部会话已从会话库与画像统计里隐藏。OpenCode 由插件直接派 ConvLedger 自身 `closeout`，不套这段 worker 会话。WorkBuddy / Claude Code 这类后台子代理型每轮新开是正常的，别硬套 `internal --set`。`stop_hook_active` 放行，不循环。
- 收尾时先跑 `convledger outstanding` 看链路欠项（综述/题名/尾段阶段/候选/请求）；**已接模型时这些欠项由 `closeout --auto` 自动接管，不必手动补**——下面保留手动兜底（没接模型或循环失败时用）。写新综述前先 `convledger lessons` 看已有经验，避免重复；再顺带补**新块的综述**：`convledger summarise --missing` 看缺哪些 → `convledger digest --block <本轮几块>`（**分小批：一次只拿最近 3–4 块素材**，别全补）→ 按五格一次写成 `{"blocks":[…]}`，另两格 `need`（我理解的用户要求）与 `lesson`（可复用经验，如「文档要同步更新」「做事认真」）尽量写 → 一次 `summarise --put -` 落盘。**分小批、逐轮往前推**：本轮只补最近 3–4 块，更早的下一轮每轮往前 1 块（≤8 块则一次补完），补完即止别硬干；一次全补 63 块素材约 40KB、要几分钟，观感像死机。**踩过的坑、找到的根因、下次怎么避免，优先写进 lesson**，别只写在回复里。卡片标题优先用综述；没有综述时只按产物派生（`写 xx 等 n 件`），**不许把用户原话剪一段当标题**。画布顶栏有**三个档位**，都存 `out/prefs.json`（本机共用）（另有**前台档位** `convledger prefs --foreground off|on|bookkeeper`，默认 `off`＝零前台：当前对话不亲自补账/收尾/画像；`on`＝自己补账（让当前对话补自己的账）；`bookkeeper`＝**前台补账**：这家 Agent 成为补账工，任意会话对话时 hook 会把那段活跃欠项会话派给它、任务进它自己的前台会话，用宿主额度（如 OpenCode Zen 免费额度）做账，不 headless 代跑，不走 `llm.json`、不开子代理；额度不足自动暂停、恢复后自动续，运行失败单独显示 failed，补后复查欠项自动续派，看板实时显示补谁）：**「补账」**（每轮 / 每 5 轮 / 压缩时）决定 Stop hook 什么时候提示补综述；**「画像」**（自动 / 关）决定画像落后时要不要催；**「建账」**（活跃 / 全部 / 关）决定后台要不要自动建历史账，默认关＝打开哪段建哪段。收到 `[convledger · 后台补账]`／`[convledger · 后台画像]`：**别在当前对话里写**，另起一段后台会话（同 `create_chat_session`）去做——在其里 `digest --block <本轮那几块>`／`memory --digest --class 画像` 取材、一次写完 JSON、`summarise --put -`／`memory --put --scope user` 一次落盘，没有合格证据就如实不写；派完立即结束本轮。同一批只催一次，不会循环；关掉画像档位就完全不提。

## 工作流 2：恢复记忆（回答历史问题 / 压缩后接上）

0. **压缩后的第一跳**：新上下文里应有一段自动注入的 brief（首行标 `[convledger · 工具派生，不是模型记忆]`）。实测宿主动的是它缓存的最近一次 `SessionStart` 输出——压缩后第一个模型回合贴进上下文，`PostCompact` 那条当前不投递，别因为它没出现就判定通路断了。先看尾行「注入于」时刻：不是这次压缩的时刻，说明拿到的是旧账，用 `convledger brief` 补一次新鲜的。首行若写「不是你当前会话」，那是本项目上一段会话的账本，只当定位用。怀疑通路没活就 `convledger hooks` 查。
1. `convledger brief` —— 恢复第一跳：**会话写过章就出章模式**（每章一行＋目的，只展开最后一章），没章就出阶段摘要（做了/成了）＋尾段声明。`convledger brief --chapter N` 给该章九格，`convledger brief --phase N` 给该阶段六格与块表，`convledger handoff [N|all]` 只要接手页那几格（长会话从这里读，别从 brief 一路读下来）。
2. `convledger steps` —— 块表：第几步、主线还是插曲、句范围、这块解决了什么、每块自带回读命令；`--json` 拿结构化数据。
3. `convledger show` —— 所有段的一行索引；`convledger card S07` —— 单段路由卡。
4. `convledger body S07` 或 `convledger body S07-S11` —— 按锚点回源读正文。默认 `12000` tok 预算，满了会停在某段某行并给续读命令（`--after LINE` 续读）；`--text` 只读对话、`--full` 不裁剪、`--max N` 改预算（`0` = 不限）。
5. `convledger prove S07` —— 写认识增量前的素材：编号句子＋上游牌子＋结构事实＋判据。
6. 关键词定位只当兜底：`convledger find <文本>`。能用锚点就别用它。
7. 跨会话看项目：`convledger projects`（项目＝`cwd` 整串相等；默认列全部项目，`--all` 附未归组与每个项目的会话 id）。
8. `convledger memory` —— 跨会话记忆：第二段「现在到哪」由工具现算（最新会话/最后一步/阶段覆盖/待办/已证），后面才是已写记忆（项目四类＋用户表画像/晋升规则，画像每条带 `来源 <项目>:<sid>:Sxx`）；默认隐藏失效条目，`--all` 看原因。一条记忆都没写时它也答得出「到哪」。

顺序是「brief 知道自己在哪 → handoff 读最近一大块 → brief --phase 认出块 → body 读块内段」。**不要**一上来就把前面所有对话塞进上下文，也不要整份源文件扫读。

## 工作流 3：写外挂表（综述 / 阶段 / 增量 / 请求）

工具运行时零模型调用：**写的是你（读模型），工具只做机械校验。**

- 块综述：`convledger digest` 一次拿全部缺块素材（缺哪些：`convledger summarise --missing`；单块要全量用 `--block N`）→ 按素材一次写成 `{"blocks":[…]}`（五格必填；`need` / `lesson` 选填，右栏会显示成「我的要求 / 经验」）→ 一次 `convledger summarise --put -`。闸门全过才落盘并重建——批量提交只重建一次。**长度不是拒收线（2026-12-05）**：五格目标值是卡片首选尺寸，超出两倍以内照收（账本存全文、卡片折叠显示、落盘回执会列出），只有超过两倍才打回——内容写完整优先于压字数，别为了凑短丢事实；反截段、接地、锚点三道闸门不放松。
- 阶段说明：`convledger digest --phases` 拿全量步表＋文档标题清单 → 划连续步区间、写六格 → `convledger phases --put -`。边界/覆盖/锚点/引用全过才落盘。
- 章（会话太长时的接手页）：`convledger chapters --digest` 拿素材 → 写九格（一开始的目的 / 走到哪 / 核心规则与原则 / 主要任务 / 碰过的壁 / 注意事项 / 架构现状 / 怎么接手 / 章名）→ `convledger chapters --put -`。**章的边界必须落在阶段边界上**（`from`＝某阶段的 `from`、`to`＝某阶段的 `to`）、每章 ≥3 段阶段、从第 1 步起首尾相接；没成章的尾部如实留着，别硬凑。写完 `brief` 自动换成章模式，长会话的注入才不会超预算被截断。
- 只写已收口的步：当前步还在长，先别写它的块综述与阶段（写完立刻失效）。补阶段用 `{"append":true}`：只校验新区间，过期的尾段会被丢掉再接上。写章前阶段必须新鲜、成章后再别回头改；顺序固定为块综述 → 阶段 → 章。
- 认识增量：`convledger prove S07` → `convledger claim`（单条参数）或 `convledger claim --json -`（stdin 批量）。六条判据全过才是 verified。
- 话题与任务支：`convledger topics` 看已成支/暂挂的话题与覆盖段；`convledger label S04 T1`（或 `convledger label S04 --name 把手`）给段挂话题——话题名必须逐字出现在该段已证增量里，否则拒挂。`convledger branches [--state 已复核]` 看任务支。
- 人写标注：`convledger notes`；地图底部续做请求：`convledger requests [--pending] [--done R01]`。
- 规则清单：`convledger rules [--part N]` —— 已证 rule 增量汇成清单，新上下文读它就知道要注意什么。
- 项目记忆：`convledger memory --digest` 拿素材（默认最近 8 个会话，超预算整段丢最旧）→ 按末尾的 G4 口径写成 JSON → `convledger memory --put -`。写入口先重建再核锚点，一条不过整批不写；记忆恒为 `basis=model`，永不 verified，账本一变按锚点自动失效。
- 用户画像：`convledger memory --digest --class 画像` 跨全部项目取最近 8 个会话（每行带 `<项目>:<sid8>:Sxx`）→ `convledger memory --put - --scope user`。画像证据要跨 ≥2 个会话、每条带 `project`、只认真人原话（工具回执不算），用户表只收画像。**维度**（可选 `dimension` 字段）：目标 / 边界 / 规则 / 偏好 / 背景 / 验收 / 分工 / 反馈 / 性格——class 说是什么，dimension 说回答哪一类约束；缺哪个维度补哪个，没有证据的维度留空。画像收工作要求/偏好 **以及** 可复用的沟通、决策与性格特征；只写有跨会话原话支撑的倾向，**不做心理诊断、不贴贬义标签**。**自动档**只在「至少 2 段会话晚于上次画像」时把任务交给当前 agent（同一批按会话集合去重，只催一次）；工具不自己分析、不调外部模型，写不写仍由 agent 按 G4 判断。会话扫描有 5 秒进程内缓存，按 store 目录项签名失效（不靠父目录 mtime——Windows 上新建子目录多数不改它），刚建成的新会话立即可见。
- 晋升与撤销：`convledger memory --promote M03` 只有在这条规则能在 ≥2 个项目里找到等价条目时才写用户表副本（G8），失败不写任何文件；`--unpromote U01` 删副本并把来源条目的 `promoted_to` 回 null。**合并重复画像**：把两段证据合到一条（`--put` 带 `revises` 修订保留的那条），再 `convledger memory --forget U20` 删掉被并掉的那条——只动用户表，项目表没有删入口。
- 导出统一收在工具目录：`convledger export` 把项目进度与用户画像写进 `out/exports/projects/<项目名>--<项目键>/`（`PROGRESS.md`、`USER-PROFILE.md`、`INDEX.md`、`archive/`），不再往每个项目工作目录塞 `convledger-export/`；旧位置的会在下次导出时自动复制过来，`export --migrate-legacy` 可搬走并删旧目录。内容变了才存快照，**每项目合计**留 30 份；自动刷新只添不删，显式 `export` 才剪（先 `--dry-run` 看会删哪几个）；`--put`/`--promote`/`--unpromote` 成功后会**自动刷新**；交接前用 `export --check` 确认新鲜（不新鲜 exit 1）。
- Token 用量：`convledger usage [--json] [--refresh]` 只算 **Agent 使用本工具**的真实消耗，普通对话不计数。归因三类：后台收尾会话整段 + 每次注入后第一个模型调用 + 含 convledger 调用的真人回合；**缓存命中单列、不计入**，注入/回读只给文本体积估算（也不计入）。Claude Code / WorkBuddy / OpenCode 报 token，Qoder / Qoder CN 只报 credits，Codex 这版没有 `token_count` 就写未上报；同一回复按宿主稳定 id 去重。Qoder CN 从 `QODER_CN_CONFIG_DIR` 或 `~/.qoder-cn` 独立扫描（含子代理），credits 不并入 Qoder；自动补账的 `closeout-prompt.json` 只在 detached 启动成功后写，不能在派发前预写。App 壳「用量」页与命令同源，首次统计在后台 worker 跑，不阻塞 hub。
- 项目上下文（跨 Agent 接手）：`convledger context --project <键|名字>` 取带来源的目标、架构、进度、规则、经验、错误与近期成果；`--mode pointer` 只出自动注入短行，`--json` 取结构化来源与校验。完整包 ≤800 tok，**只在明确要接手、审阅或更新项目认知时按需取，不默认注入**；`plan` DTO 区分当前阶段、PLAN 建议、最新 progress、唯一下一步、范围外建议、范围计数和未决项，coverage 用 ready/partial/missing/conflicting/stale/unknown；缺 PLAN 不借旧计划，任务统一 `scope=in-scope/suggested/cancelled/unknown`，完成率只算 in-scope，planned 只受 in-scope 依赖约束。规则/经验统一 `basis=factual/model` 与 `validity=verified/unverified/stale` 两个独立维度；无证据不注入，失效条目保留原因与数量。正文来源变化会失效，模型来源不冒充事实，git 成果不归因具体 Agent。
- 项目任务（跨会话）：`convledger progress --project <键>` 看主阶段/欠项/下一行动；`--task PT016` 看目标、执行者、范围、验收与证据，字段缺失和未知分开，证据给 `convledger lines <起止> --session <会话>` 回源命令。CLI `progress --json`、`context --json` 的 `progress` 与页面共用 `projectView` 投影；模型建议不进范围计数，`done` 验收失效会退回 `unknown`。收尾时 `sync --prepare` → 按素材写 `{batchId, baseRevision, taskChanges[], events[], candidates[], dispositions[]}` → `sync --put`。每个材料单元都要有处置（绑定/无变化/待整理），不要空提交吞掉新要求；`--from-line N` 只用于受控起点，用了就在回执里写明。**更新已有任务必须 `{id, patch}`；`localKey` 只用于新建**（拿它更新会多出一条重复任务）。任务字段有目标（title≤18、result/remaining≤60），超两倍以内收下、超过才拒（综述同口径）。**一次收尾提示可能跨多批**：`sync --prepare` 只冻 6,000 tok 前缀，回执给 `omittedFrom` 就接着 prepare，直到覆盖完。**闸门只认素材里逐字出现过的字面**：英文词、文件名、数字不在 digest 素材里就换写成素材里有的词，别放宽判据。

- MCP：宿主支持 MCP 时用 `setup --mcp` 注册薄服务端（stdio，12 个工具：brief/context/find/body/steps/digest/outstanding/summarise/structure/claim/guard/sync），底层仍走本 CLI、闸门不变；`convledger mcp --check` 看工具面。工具默认跟 MCP 进程 cwd；宿主 cwd 不是项目时显式给 `cwd`（绝对路径）或 `session`。`ledger_context` 默认完整包，只有显式调用才返回；`mode=pointer` 只取短行。`ledger_context` 与 `ledger_sync` 的只读 `action=progress` / `action=status` 都复用 CLI 投影；文本仍限 4000 字符，成功时 `structuredContent` 保留完整 JSON（含 `plan` 与 coverage）。MCP 只解决「模型按需查/写」，自动采集与注入仍靠 hooks。**被用户纠正或自检发现「有工具没用/走错路」时先记账**：`ledger_guard record`（原始错题）或 `ledger_guard feedback`（命中后的回执）；不要只在回复里说「下次注意」。
- 错误守卫：遇到并修好一个**会复发**的错，写成 `{"entries":[{title,fix,when:{tools|pathGlobs|commandPatterns|keywords},symptom:{patterns},anchors:[…]}]}` → `convledger guard --put -`。`fix` 写可执行动作（不是「小心点」），触发要可判定（正则 / glob / 命令 / 症状），模型写的条目必须带锚点；同签名自动合并，单项目 ≤50 条。查与计数：`guard` / `guard --report` / `--hit G001`（真发过提示）/ `--avoided G001`（提示后真避开）；退役 `--retire`，同签名在 ≥2 个项目出现才 `--promote`。事后排查也可 `guard --match --tool Bash --command "…"`。`prefs --guards off` 只关提示，不删表。
- 错题本：**完整性第一——错误发生了就必须进本，快慢其次**。四道采集：①PreToolUse 记「准备做什么」到意图账本（`out/intent.jsonl`，宿主不给 tool_use_id，用 session+tool+command 哈希配对）；②PostToolUse 核销；③PostToolUseFailure 宿主说失败就无条件记，**不靠正则认措辞**；④Stop 扫 transcript 补捞 + 扫超过 10 分钟仍未核销的意图，记 `incomplete`（命令执行了但没返回结果：卡住/被中断/超时）。网络失败（git 502/echo 吞退出码/curl 28/wget DNS/npm network）归 `env_transient`；安全策略拦截归 `security_blocked`，写人话、**永不填修法**；只读探测命令（`command -v`/`where`/`ls`）不算修法。也可 `convledger mistake --record -` 手动补记。
- 错题分两类（看板错题页有「全部 / 可解 / 暂不可解」筛选）：**可解**＝已有绕法/修法/根治办法，下次同类错误会被召回；**暂不可解**＝安全拦截、网络瞬态、没找到办法。**绕过**（换路解决这一次、病根没除）记成 `fix.type=workaround`，进召回池：下次提示「已绕过：用 X；根治办法 Y」，没有根治办法时明说；根治命令沿用卡片上的「复制」按钮——复制发给 Agent 执行后点「已根治」移出错题本。`mistake` 列待确认，`--show M001` 看全文与锚点，`--ignore` / `--resolve` 改状态不删原文，`--stats` 看全局计数。它只记原始错误，**提炼成守卫才用 `guard`**。
- **桌面看板版本区**（左栏常驻，说明书 hero + 底部 footer 同步）：自动版本号 = `package.json` 基线 patch + 相对基线提交数（不写回文件避免循环）。启动（含关窗重开／机器重启后再开）force 查一次，之后每小时 force 查一次，页面恢复可见与升级中的轮询只读缓存不联网（不走 24h 节流）；`/update.json?refresh=1` 并发共用同一次单飞检查，15 秒超时、离线静默并保留旧缓存（旧值 5s 卡在 git ls-remote 实测 4.4–5.3s 的边界上，会误报「远端不可达」）；开场 brief 只读缓存、不联网，避免注入路径被 git 阻塞。有新版时点「立即升级」→ 二次确认 → `POST /update` 重新检查并重跑脏树/ff-only 闸门 → detached 跑 `convledger update --port <当前 hub 端口>`；并发 POST 在远端检查后再次互斥，任务回执按 job id 校验，启动异常立即落 failed；任务状态落 `out/state/update-job.json`，日志落 `update.log`，只有 running 结束后显示成功。页面与 CLI 共用跨进程升级锁，git post-merge 认出父 update 的锁后不重复升级；残留锁不自动删除，避免恢复竞态误删新锁，确认无升级进程后按提示清理。手工 pull 从 `hub.json` 读取实际端口，post-merge 失败向 Git 回非零退出码。失败、15 分钟超时会终止旧升级进程树（根进程与进程组都消失才算成功，杀不掉就禁止重试）、脏树拒绝都显示真实原因；仍可升级时给「重试」。终态用独立标记收口，成功不会被迟到失败覆盖；POST 本身 30 秒超时，响应丢失后显示「正在确认升级…」并限时持续确认服务端任务，不冒充失败；CLI 失败只设退出码，确保 finally 释放升级锁；390px 窄屏把版本/升级区放第二行，长提示不挤导航。**Convledger 是 git 仓库不是 exe 安装包，没有"下载安装包"这一步**——真实链路是 `git pull --ff-only` + `upgrade`（八家 Skill / 快捷方式 / hub / 水位），不 stash/reset/force。
- **远端新版本提示**（仿 ORCA/KuroCat 的「有新版本」，适配 git 仓库）：版本源用 `git ls-remote --heads origin main`，直接比 commit SHA；`convledger update --check` 只查，`convledger update` 执行同步并写持久任务终态。页面按钮与 CLI 共用同一升级链路，不再限于说明书页，也不再把「没有新版」误判成升级成功。
- **看板 UI**（2026-11-27 全面升级）：应用壳是本机 hub 带 token 的页面（`convledger app` 开窗，浏览器直接访问 403），非目标不含后端路由与功能数量。视觉走冷纸白/碳黑/信号红（hxj-library `color-palette-minimal-tech-001` + `ui-invoice-001` 规范）；agent 卡是等高网格，状态用胶囊/灯点表达，解释性细节放 `title`（RULES §10）。动效只用库内零依赖 CSS：启动扫光、按钮 Press Squish、卡片 Hover Lift、统一缓动；`app.css` 末尾有逐条来源署名。改 UI 不要顺手改 `data-feature`/`features.mjs`，它们是功能注册表。
- **顶栏赞赏入口**（2026-12-02）：应用看板顶栏「刷新」右侧有「赞赏」按钮，点开弹窗显示微信/支付宝两张收款码（`/reward/wechat.png`、`/reward/alipay.png`，随仓库走、走 hub token 门禁），附「如果你觉得这个工具很好用，请赞赏作者，这是作者不断更新的动力」；× / 点遮罩 / Esc 关闭。代码在 `app.html` / `app.css` / `app.js`，资源版本随改动递增；公众说明见 README 底部打赏区。
- **本机 Agent 实时检测**（2026-12-02）：看板 Agent 列表与连接态不读持久快照——`/agents.json` 每次现查装机证据、Hook/MCP/Skill 配置层与进程在线；持久化回执只作「最近操作」展示，不再压住今天的连接状态。`statusSnapshot` 的 `agentOnly` 轻量模式不扫账本、不写完整快照；看板每轮用 `applyLiveAgents` 覆盖 status 的旧 hosts，会话数仍从 status 取。hub 是 detached 常驻进程（关窗不停），页面冷开先画本地快照、后台校准；实时 Agent 通道让卡片在账本空壳期也能立刻显示。
  - **存在口径 v4（卸载即消失的关键）**：「装没装」只认当下本体证据——PATH 可执行、当前注册表安装项、**快捷方式指向的目标文件仍在**、进程在跑；表里写了 exe/快捷方式/注册表判据的家，光有配置目录/会话日志/Hook/MCP/Skill 痕迹一律算**卸载残留**，不进列表。只有目录判据的家（WorkBuddy、灵犀等）才用经 `pathBodyEvidence` 严格过滤的目录原生内容判本体。开始菜单快捷方式不再只看名字，lnk 目标被删即视同卸载。泛扫与注册表在实时通道用 4–5 秒短缓存，不再 5 分钟滞后；`/agents.json` 整体走 hub 后台缓存（15 秒 TTL、探测全异步 execFile、连接/断开操作主动失效），主线程零同步进程探测——旧版每请求同步 spawnSync 单次实测 2.4s×5s 轮询，把 hub 主线程堵掉一半，是看板卡顿病根（2026-12-05 修）。
  - **前端口径**：`applyLiveAgents` 不把实时 hosts 与旧快照逐字段合并（否则残留字段复活）；`repaintAgents` 每轮独立重画，账本 `sameAt` 短路与冷空壳都不吞 Agent；快照恢复时 Agent 区等实时通道填；通道在校准中回空壳时保留上一份画面，不冒充「一家都没装」（重算完的空 hosts 才是真卸载）。会话/建账数仍只从 status 补，不参与「有没有这家」的判定。
- **看板 UI 第二轮（2026-11-27）**：说明书是整页文档（220px sticky 目录 + 无卡片外壳），左栏是 208px 分组侧栏；启动先出整屏同构骨架 + hxj-library `green-goat-59` 三点缩放，三段状态只跟真实 `status.json` / `render` 走；`convledger app` 先开窗再后台预热，不再等 8 秒。细节见 `.plan/PLAN-ui-round2.md`。
- **二次打开秒开**（2026-11-27）：快照从 `cl:snap:v1` 只读迁移到 `cl:snap:v2`，保存 last view；有快照时先直接渲染上次画面、撤掉启动骨架，后台静默校准；更新条只在服务端真 `refreshing` 时出现，恢复快照不再无条件先挂「正在更新面板」（2026-12-05），后台失败保留旧画面并提示失败，不清屏。守卫读 `st.totals`，绝不删旧 localStorage 键。细节见 `.plan/PLAN-instant-restore.md`。
- **UI 字体硬规则**（2026-11-27 用户定）：任何 UI 界面不许把等线 / DengXian 放中文首选位，不许用 300/400 细字做正文。本项目正文 ≥500，标题/状态/按钮 600–700，数字与代码等宽 ≥600；拉丁/数字用素材库 Allo（`font-allo-001`，OFL，字体表 `/fonts.css`），中文由微软雅黑承接。改 UI 时先查这条，不要等用户指出。
- **冷启动空壳不准当数据**（2026-11-27）：hub 冷开返回「全 0 + refreshing」时，`isColdShell(st)` 三条件成立就不 render、不写快照；有快照保留上次画面，没快照保留启动骨架，顶部「正在更新面板…」，1 秒轮询到真数据才前台刷新；无快照 30 秒后照实显示空状态。绝不把空壳写回 localStorage 覆盖好快照。细节见 `.plan/PLAN-cold-shell.md`。
- **图标与左栏信号**（2026-11-27）：应用图标是「账本锚点」——碳黑底 / 纸白账本气泡 / 石墨折线 / 信号红锚点，无渐变；所有 PNG/ICO 由三个 SVG 生成，HTML/manifest 用 `?v=3` 破缓存。左栏五处真实信号：用量/画像/工作台变化出红点（`cl:seen:*` 只读写不删），地图 iframe 加载出转圈，运行中会话出绿色呼吸点；点/环/转圈表达，不加说明文字。细节见 `.plan/PLAN-icon-and-signals.md`。
- **顶部挖空与品牌融合**（2026-11-27）：应用窗不再有独立顶栏；`.top` 高度 0、无边框无底色，刷新/暂停/更新提示等工具以无边框形式浮在内容右上，红条出现时整体下移留出空白。左上图标旁是 `Convledger` 品牌名（Allo + 700 字重 + 一次性扫光），当前视图名与状态作为品牌下方小字；窗口标题固定 `Convledger`，不再带制作人。细节见 `.plan/PLAN-top-integration.md`。
- **地图卡片 v2**（2026-11-27）：三档卡片共用碳黑/纸白/信号红与柔和阴影，远景一行题、中景两行题 + 两枚状态 chip、近景三行标题 + 阶段/章归属 + 已证增量摘要 + 原文依据 + 操作入口 + 分段进度；卡宽 360px、近景高 360px，JS `CW`/`CH_T` 与 CSS 变量必须同步。按压倾斜用 `motion-ui-press-tilt-001`，阴影代替硬边框来自 `term-shadow-border-001`。细节见 `.plan/PLAN-atlas-card-v2.md`。
- **地图卡片 v2 可见性**（2026-11-27）：`atlas.html` 的 css/js 带 `?v=4` 破缓存；中景档也补待补短 chip（`mflag`）与分段进度条（`mprogress`），近景 v2 完整字段不变。正在运行的窗口不会热替换，需关掉旧窗重开。细节见 `.plan/PLAN-atlas-v2-visible.md`。
- **地图卡片目标图对齐**（2026-11-27）：三档卡片都加深色步号徽标（`stepbadge`）、meta（`cardmeta`）与绿色状态灯（`cardled`）；远景一行题+段支，中景两行题+chip/进度条+依据底脚，近景三行题+完整分节/操作/底脚。地图字在世界坐标，字号按档放大；`atlas.css/js` 升到 `?v=5`，旧窗需重开。细节见 `.plan/PLAN-atlas-preview-exact.md`。
- **图标清晰度**（2026-11-27）：桌面/任务栏用的 ICO 必须从 512px 母版生成 16/24/32/48/64/128/256 七帧，禁止拿 16×16 当底图再放大；快捷方式用 `convledger-v3.ico` 新文件名绕开 Windows 图标缓存，`app.html` 用 `favicon-v3.ico?v=4`，hub 提供对应静态路由。重建快捷方式前备份原 lnk，只调 `writeShortcuts()`，不跑全量 setup。细节见 `.plan/PLAN-icon-sharp.md`。
- **中景待补排版与图标 v4**（2026-11-27）：中景卡不再显示整句橙色待补文案，只留一枚短 chip 进状态行，完整解释进 `title`；页内 SVG/PNG/manifest 图标引用全部升到 `?v=4`。Windows 任务栏固定图标与通知区域由系统单独缓存，代码无法静默替换，需用户取消固定再固定。细节见 `.plan/PLAN-mid-pending-icons.md`。
- **后台只用便宜模型 + 用户弃用表**（2026-11-28 收口）：`classifyModel()` 是统一判据，`chat()` 与 `closeout --auto` 都执行后台闸门。排除 Pro/Ultra/Max/K3/opus/large/reasoning/plus 等昂贵特征，只选 Free/Flan/Flash/mini/lite/small/nano/air/cheap 或 `our-free-model` 免费组；普通 `auto` 不算低价，OmniRoute 只认 `auto/cheap`；有价格元数据时输入或输出高于 $0.5/百万 token 也排除。`disabledModels` 优先于自动分类；切换钥匙串或换 Key/新连接都保留弃用表和用户关闭的 `enabled:false` 总闸，不因换连接悄悄恢复后台调用；已存模型仍合格时保留原选择，否则才重选。**没有免费、低价或已恢复模型就停止并说明，绝不自动降级调用昂贵模型**；`testLlm()` 是显式探活豁免。OpenCode 插件不再复制宿主模型或另派宿主 Agent，改起 ConvLedger 自己的 `closeout`，先读 `model-policy --json`，不可运行就跳过。模型配置按「当前使用 / 可用 / 当前不用」三组展示，自动排除项默认不可点，手动弃用项可恢复。画像页按内容量双列 masonry，窄屏单列；顶部工具条独立成行，不遮挡左栏版本区。selftest 用合成数据测判据，不写死模型白名单。
- **模型显式恢复 + 红绿状态**（2026-11-28）：`llm.json.allowedModels` 保存用户显式放行的模型，自动排除与手动弃用都有「恢复」入口；恢复会移出弃用表并加入允许表，弃用会反向更新两张表，`disabledModels` 始终优先。允许表跨 Key、换连接和目录刷新保留，`classifyModel()` / `setModel()` / `modelPolicy()` / `chat()` / `closeout --auto` 同源生效，愿意承担费用的用户可显式使用昂贵模型。页面当前使用标绿、当前不用整框标红、弃用按钮危险色、恢复按钮绿色；资源 `?v=19`。
- **后台故障切换与失败可见**（2026-11-28）：hook 只派发，不预拿 `closeout-<sid8>.lock`；锁由 `closeout` 子进程用原子 `wx` 创建并带 Owner 令牌，避免父进程拿锁、子进程必然失败。`chat()` 按当前接口→其他已保存接口、最近成功→当前/低价模型顺序自动切换；同一端点/模型一次调用只试一次，昂贵模型仍不参与后台降级。404/模型不存在/已下线/未启用标「已撤回」，429/鉴权/超时/5xx 只记失败，不擅自弃用。接口显示名跟随钥匙串保留，不被 provider 代号覆盖。全部失败时错误列出各接口、模型、状态与原因，结果写 `closeout-result-<sid8>.json`；设置页显示实际成功模型/接口、失败尝试与撤回模型，下一 Stop 把该会话未报过的失败带回前台一次；后台补账正在跑（同会话锁新鲜）时，旧结果文件里的失败先不报，等这一轮写完再按新结果报。
- **断供通知三条通道**（2026-12-01）：端点级连接失败（拒连/超时/解析不了）后跳过同端点其余模型，直接试下一个已保存接口，不再让几十个模型逐个耗满超时。一次真实调用把所有接口与模型都试败时，`llm-status.json.outage` 记 `since/at`、试过的模型数与接口名、失败尝试明细，并带 `pool`（本次候选池大小）；正文写明「已试 N 个模型 / M 个接口（当前配置 X 个模型 / Y 个接口）」，端点拒连时还会写「其余 N 个模型未试」。任意一次真实成功（或合格模型的显式测试成功）自动清掉，昂贵模型测试通过不算恢复。前台三处同时可见：`/status.json.llmOutage` 驱动 App 全局砖红横幅（点开模型配置、可按本次 `since` 关闭、恢复自动收起），`/outage.json` 只给托盘轮询一次自绘卡片（白卡＋砖红左条，7 秒收起、不抢焦点、点卡片打开 App），设置页保留断供起始/最近时间与逐条失败明细。`/llm/keys` 单条 Key 测试走 `narrow`，失败不替全局立断供。显式测试仍可探昂贵模型，但 `testLlm()` 会返回 `eligible:false`，CLI/设置页明确提示「后台不会用它」。
- **后台闸门自纠**（2026-11-29）：首次 `--put` 被拒后，重试同时带给模型上一轮载荷、逐条错误与改写规则；相同载荷不得再次提交，首次加最多三次纠正后仍失败就如实停。首轮与纠错目标均留字数余量，同一组错误重复出现时要求被点名字段整句重写。综述 `short` 按显示格计，任一字段不许是素材原话连续 8 字以上截段。`sync --put` 只要 stdout 打出“已提交/同批重放”回执，不论退出码都算主提交成功（之后的发布/导出报错不能靠换载荷重提补救）——2026-12-01 两次实测都是批次已落盘、进程在回执后异常退出，修复载荷再提就撞“同批不能改写”被误报失败。同批冲突先核项目回执表：batchId 已在就直接收口、标“未重复改写”，不叫模型也不报失败；`sync --prepare` 拿到的批次若已有回执则整轮跳过。提交后的 outbox 记忆发布单次最多 3 项（新的优先、同一轮只重建一次账本），连续 3 次没过闸门就标 `stuck` 停放，只有显式 `convledger sync --retry` 才连停放条目一起重试——历史欠项不能把一次 `--put` 拖过 120 秒被杀。阶段覆盖按重建后新鲜连续前缀计算，失效尾段 append 重写、断层重写全表；记忆规则/经验/探索必须挂对应 `move` 的 claim 或 pending 请求，不合格就删条目；所有既有闸门保持不变。
- **全局生效 · 底层实现 · 前后一致**（RULES §17，2026-11-28 用户定）：换台电脑/换环境功能必须照样能用——运行逻辑不许绑死用户名/盘符/仓库路径/特定模型名，路径从 `os.homedir()` / `process.execPath` / `import.meta.url` / 环境变量 / `{{TOOL_ROOT}}` 派生；历史文档里的本机路径不算违规，运行代码里一行都不许有。功能落在数据层/逻辑层，不许靠前端过滤或写死文案装样子；后台做了什么，前台必须能读回（开关/策略/状态/结果）。selftest 的 §17 守卫钉住这三条。
- **模型目录实时刷新**（2026-11-28）：模型清单是接 key 那一瞬探一次存进 `llm.json` 的快照，网关改了模型不会自己更新（实测快照 62 个 vs 实时 44 个，18 个已删模型还留在目录里）。`refreshModelCatalog(root)` 按当前端点/key 通用重探 `/models`（不写死 Magpie），同步顶层与钥匙串快照，返回 `removed/added/currentGone`；**当前模型已下线只标记、不静默改用户选择**。三处触发：页面进设置页每 10 分钟静默刷一次、「刷新模型」按钮、`closeout --auto` 挑便宜模型前刷一次；CLI `convledger llm --refresh`。hub 返回 `catalogRefreshedAt`/`modelGone`，总览区显示「后台模型策略：只用便宜…目录 HH:MM 刷新」。资源 `?v=9`。
- **MCP 检查覆盖全部宿主**（2026-11-27）：`features.mjs` 的 MCP 状态与 `status.mjs` 的 `mcpOf` 必须逐家查真实注册位，不许只看 `settings.json`、不许把 qoder-cn / trae-cn / codebuddy 回落到 Qoder 路径。八家：Qoder `~/.qoder/settings.json` · Qoder CN `~/.qoder-cn/settings.json` · Claude `~/.claude.json` · WorkBuddy `~/.workbuddy/mcp.json` · OpenCode `~/.config/opencode/opencode.jsonc` · Codex `~/.codex/config.toml` · Trae CN `%APPDATA%/Trae CN/User/mcp.json` · CodeBuddy `~/.codebuddy.json`。selftest 钉住八家检查表与各自文件；真机 `statusSnapshot` 逐家核过。
- **UI 改完先自验再交付**（RULES §16，2026-11-27 用户定）：改 `tool/web/**`、托盘视觉、快捷方式图标或任何面板/布局/文案/档位显示，必须自己真机打开页面、读回实际渲染的文案与样式、截图存 `tool/out/`、量卡面无静默裁字、跑该功能的定向断言零新增，之后才能 `present_files` 或回复「改好了」。代码绿、副本一致都不算界面验证；同一类漏验第二次按第 8 条处理。
- **托盘单击只唤起可见窗**（2026-11-28）：`tray.ps1` 的 `Show-App` 只把 `Visible` 的应用窗当真看板；warm-app 停在屏幕外（`--window-position=-32000,-32000` + `ShowWindow(0)`）的隐藏热窗 URL 带的是上一代 hub token，hub 重启后把它显示出来就是 403 黑窗。隐藏窗一律 `WM_CLOSE`，再走 `Start-App`（经 `openAppWindow` 单实例锁 + 当前 token）开新窗；`Start-App` 先等旧窗关闭，避免同时两扇。`Show-App` 里不再有 `ShowWindowAsync(h,5)` 恢复隐藏窗这条路。
- **错题页随应用窗缩放**（2026-11-28）：`.mgrid` 必须 `grid-template-columns:minmax(0,1fr)`、`.panel` 在 `#view-mistakes` 作用域内 `min-width:0;max-width:100%;overflow-x:clip`，`.mtitle` 用 ellipsis，`.mmeta`/`.mops` 换行、字号 `clamp()`。修前实测 1024px 窗横向溢出 248px、390px 溢出 658px；修后四尺寸（1440/1024/820/390）全部 0 溢出。selftest 钉住这两条契约。
- **WorkBuddy brief / PostToolUse 已取证**（2026-11-28，5.11.3）：`caps --json` 的 workbuddy `gaps=[]`。SessionStart 注入 426 tok 进 `hook-probe.jsonl` 且文本当轮出现在宿主上下文；PostToolUse 载荷进 `hook-inputs/PostToolUse-workbuddy-*.json`。`HOSTS.md` 与 `MECHANISM.md` 同步改为已验证。
- **后台补账显示口径统一**（2026-11-27）：三个档位各管一件事，界面必须说清，不能让用户看成矛盾——**收尾档位**（每轮/每 5 轮/压缩时）管何时起 `closeout --auto` 后台循环；**补账档位**（每轮/缺 5 块/压缩时）只在没接模型时管当前对话要不要提示 Agent；**前台档位**管派不派活。接了模型后补账档位不生效，后台循环自己按 `SUMMARY_BATCH_NEAR=4 / SUMMARY_BATCH_OLD=1` 分批。key 卡空闲行不再写死「收尾或会话结束时自动起」，按实际收尾档位显示；下拉 `title` 与说明页两处同口径。资源 `?v=7`。方案 `.plan/PLAN-closeout-status-copy.md`。
- **hook 命令必须 bash 安全**（2026-11-27 真机根因）：WorkBuddy / Claude Code 把 `command` 字符串交给 `bash -c` 执行；Windows 反斜杠路径会被 bash 吃掉，表现为 `exit 127: C:Users…node.exe: command not found`——hook 在 `settings.json` 里注册齐全、HookManager 也每次触发，但脚本一次都没跑，补账与错题全静默失效。`hooks/install.mjs` 的 `shellCmd()` 对这两种宿主统一正斜杠 + 始终加引号；Qoder 用 command+args、Codex 用 .cmd 包装，不改。改完重注册（`--client workbuddy --errors` 才含 PostToolUse 错题采集），用 WorkBuddy 日志的 HookExecutor exit code 与 `tool/out/hook-inputs/*-workbuddy-*.json` 验证，不能只看注册。
- **任务栏/托盘图标同源**（2026-11-27）：`tray.ps1` 的 `TrayArt` 每几秒把自绘图标写回 Edge 应用窗，只换页面 favicon 会被盖回旧图。托盘必须与 `web/icons/icon-192-v2.png` 同色：碳黑底 `(17,17,17)` / 纸白气泡 `(245,245,245)` / 石墨折线 `(55,55,55)` / 信号红 `(220,55,60)`，按目标像素矢量重绘、无青紫渐变；`hub` 的 `/favicon.ico` 与 `/convledger.ico` 也指向多尺寸 `convledger-v3.ico`。改完必须重启托盘并截图核对任务栏与右下角托盘，不能只看代码。
- **地图中景/近景卡面 v3**（2026-11-27）：吸收目标图的可取之处做增量提升，不替换四档结构。中景/近景标题优先显示账本真人原话（`say`，按档截 42/88 字并标出处，不再只给 20 格派生题）；卡面新增块内逐段「做了什么」条目（`psegs`：段号 + `titleOf` 派生标题 + 工具/产物计数，中景两条/近景三条，多的去右栏看），计数行补「写 N 件 / ⚠ / 留问」，头部补 turn 范围。近景原有阶段/章归属、已证摘要、原文依据、操作入口、进度条全部保留。`--ch-mid` / `CH_T.mid` = 420px，`--ch-near` / `CH_T.near` = 490px，资源 `?v=10`；盒高按最坏条目数实测定（卡片 `.tm/.tn` 不许静默溢出）。细节见 `.plan/PLAN-atlas-card-tiers-v3.md`。
- **小卡徽标字号**（2026-11-27）：glyph 档深色徽标里 05 与「步」必须同字号，当前都设 32px；资源 `?v=9`。预览 `tool/out/ui-audit/badge-equal.png`。
- **中景卡片对齐**（2026-11-27）：标题预留 60px、解决行 52px、状态 chip 行 48px 且不裁切；DOM 顺序固定为 chip 行 → 进度条 → 底脚，卡片之间文字色块上下对齐。`--ch-mid` / `CH_T.mid` 同步为 300px，资源 `?v=8`。预览 `tool/out/ui-audit/mid-align-check3.png`。
- **深色徽标数字可见**（2026-11-27）：`.fstep b { color: var(--fg) }` 比 `.stepbadge` 更具体，会把深色徽标里的数字写回背景色；必须用 `.p .fstep.stepbadge b, .p .fstep.stepbadge i { color: var(--bg) }` 显式压回。资源 `?v=7`。预览 `tool/out/ui-audit/badge-check2.png`。
- **最小档保留远景小卡**（2026-11-27）：map 缩到最小时不再只留黑步号；glyph 档也显示深色徽标 + meta + 绿点 + 一行标题 + 段支，字号按世界坐标放大，`CH_T.glyph` / `--ch-glyph` 同步为 130px，`atlas.css/js` 升 `?v=6`。细节见 `.plan/PLAN-glyph-tier.md`。
- **工具区与红条避让**（2026-11-27）：顶部无边框工具按钮 `top:18px`、高 32px，错题红条 `margin-top` 必须 ≥60px（窄屏 52px），否则刷新/全局暂停会压在红条上；红条出现时主区 padding 收到 16px。`app.css` 必须带 `?v=5` 让旧窗刷新拿到避让修复。细节见 `.plan/PLAN-tools-alert-overlap.md`。
- **模型配置页 v2**（2026-11-27）：页面顶部一行状态总览（后端/模型/自动补账/最近测试/后台补账），长解释压成单行短句并把原文移入 `title`；接入表单两列网格，按钮竖排；Key 卡模型 chip 默认只显示 8 个，展开按钮复用原逻辑。`app.css/js` 带 `?v=6`。本机 Magpie 接入状态、测试与补账空闲的排查见 `.plan/PLAN-model-page.md`。
- **Qoder CN 适配与归因**（2026-11-28）：`~/.qoder-cn` 是独立宿主，会话源 `~/.qoder-cn/projects`、配置位 `QODER_CN_CONFIG_DIR`，hooks 6 条 / Skill / MCP 均落在 `~/.qoder-cn`。Qoder CN 会把 `QODER_CONFIG_DIR` 也指向同一目录；`project` / `detectAdapter` / 按片建账 / 会话清单必须按来源根目录与 `QODER_PRODUCT_ID` 消歧，不能把同形记录认成 Qoder。Qoder / Qoder CN hook 一律用裸 `node`，不保存安装器临时 `process.execPath`。0.5.21 真机已验证压缩边界、SessionStart、PreToolUse / PostToolUse 投递与独立 `qoder-cn` 归因；2026-11-29 又补齐 Stop 与模型后端 `closeout --auto` 执行，当前会话写入 29 项且零失败。状态仍为 `partial`、无模型独立派活通道仍为 `none`。重装：`node tool/hooks/install.mjs --client qoder-cn --mcp` 与 `node tool/skill/install.mjs --client qoder-cn`；改用户配置前备份原 settings.json。细节见 `tool/HOSTS.md` 与 `.plan/PLAN-qoder-cn.md`。
- **本机 Agent 检测口径 v3**（2026-11-28）：安装证据与接入痕迹分开。原生配置/业务内容、有内容的会话源、PATH 可执行、开始菜单快捷方式、仍存在的注册表安装路径才算安装；hooks/MCP/Skill/插件/备份、空目录、缓存/日志/诊断/临时内容、纯注释配置都不算。`statusSnapshot()` 在服务端过滤，不能靠前端隐藏冒充修复。只有接入痕迹的 Qoder CN 不进「本机 Agent」，真安装并产生会话源后按同一判据进入；Kimi 的 `.kimi-work`/WebBridge 工具组件不是独立 Agent。换机路径从 HOME/env 派生，登记表是单一数据源；细节见 `tool/HOSTS.md`「发现口径 v3」与 `.plan/PLAN-agent-discovery-audit.md`。
- **每次更新必须全落点刷到最新**（RULES §15）：源码、Skill 正本与八家副本、宿主 hooks/MCP 配置、deploy 水位、hub 进程、文档与测试全部对齐。**副本一致 ≠ 最新**——先改正本 `tool/skill/convledger/SKILL.md`，再跑 `node tool/skill/install.mjs` 刷八家副本（该脚本无 `--help`，带参数也直接装）；`upgrade --check` 现在是**四项**（`skills` / `skilldoc` / `hub` / `deploy`），一律按**代码内容指纹**判定，不看文件 mtime：`hub` 比 hub 启动时记下的指纹与当前源码指纹，`deploy` 比水位指纹与当前源码指纹，`skilldoc` 比正本同步快照与当前代码/正本指纹。文档提交、文件被原样重写（hook 安装器重落一遍）都不会改变指纹，不会再误报「运行旧版 / 版本过期」；老 hub 没有指纹字段才回退到时间判据。正本旧时 `upgrade` 不会把旧版刷到八家（避免白刷）。仍要逐条 grep 核对新功能关键词——指纹只能判新旧，判不了内容对不对。本地 Agent 发现额外用卸载注册表作可选证据（`reg.exe` 被安全黑名单拦时静默回退）；看板顶部旋转圈轮播显示「谁在做什么」（看板刷新步骤 + 各宿主补账阶段）。

闸门不过就不写，**不要改判据去迁就文字**。

## 记忆三层与更新节奏（别按日历推，按增量）

记忆有三层，粒度不同，各有各的触发条件。**把任何一层写成「每周更一次」都会和真实进度脱节**——一天 5–10 个会话，一周压 30–70 个一起消化，中间的判断全失准。

| 层 | 单位 | 什么时候动 | 判据 |
|---|---|---|---|
| 块经验（综述的 `lesson`） | 一个块一条，约 27 字 | 补账写综述时顺手写 | 不走阈值，跟着块 |
| 项目记忆（`进度/经验/规则/探索`） | 项目级几条 | 增量够了才归纳 | 自上次归纳：新增 ≥8 条带 lesson 的块，或 ≥3 个新会话 |
| 用户画像（`画像`） | 跨项目，每条要 ≥2 个不同会话的证据 | 增量够了才归纳 | 自上次画像：新增 ≥8 个会话 |

怎么归纳（两步，都过闸门，不编）：
- 项目：`convledger memory --digest --project <键>` 取材（约 4k tok）→ 按 `进度/经验/规则/探索` 写 JSON → `convledger memory --put -`（默认项目作用域）→ 看一眼 `convledger memory` 是否读得回。
- 画像：`convledger memory --digest --class 画像` → 按 `目标/边界/规则/偏好/背景/验收/分工/反馈/性格` 写 → `convledger memory --put - --scope user`。
- 两类条目都可带可选 `scenes` 多标签（活动/产物/互动/环境四轴，枚举见 digest 末行）；标的是这条记忆适用的工作场景，不适用就留空。brief 选择时场景命中优先，旧条目没标签才按维度兜底。

三条硬规矩：
- **不每轮归纳，也不固定按周/按天**：判据只看「自上次以来新增了多少」。
- **增量没涨就不提**：没干活的时候不要催，否则这条提示会变成噪音。
- **归纳是模型的活**：工具只负责在增量够时提一句，不替 agent 写完再落盘。成本不是理由——三层全跑也就一万 token 量级，瓶颈是时机。

## 命令总表

`[--session <前缀>] [--store <DIR>]` 两个旗标所有命令通用（`--store` 换账本根，自测用；日常不要动）。

| 命令 | 旗标 | 返回什么 |
| --- | --- | --- |
| `version` / `--version` | — | 打印当前版本（与 `tool/package.json` 同源） |
| `index <jsonl\|目录>` | `--all` `--project` `--limit` | 建账回执：段数、路由层 token、回合/工具/压缩统计 |
| `raw <前缀>` | `--from B` `--limit N` | 只读展示更早、还没建账的原始记录（按行原文，不生成段/卡/索引）；末尾给下一片 `catchup` 与再往前翻的 `--from` |
| `catchup <前缀>` | — | 长历史按片往前补账：一次再建一片（默认 256KB，追平即止，段 id 用全文件绝对行号不动旧段）；`raw` 的写入侧 |
| `sessions` | `--all` `--json` | 一本文一行：段数 / MB / 在写 / 最后写入 / **整理过没有**（默认最肥 8 本）；`--all` 逐本列全，`--json` 给源路径与 `organize` 字段 |
| `projects` | `--json` `--all` | 项目层：同一 cwd 的会话归一组；键/名字/会话数/段数/最近活动/最近主线步 |
| `context` | `--project <键\|名字>` `--mode pointer\|full` `--json` | 项目上下文：默认带来源的完整包（≤800 tok）；pointer 只出自动注入短行（≤120 tok）；完整包不自动注入 |
| `memory` | `--digest` `--put <file\|->` `--scope project\|user` `--promote Mxx` `--unpromote Uxx` `--forget Uxx` `--project <键\|名字>` `--all` `--json` `--class` `--max N` | 跨会话记忆：读取（现在到哪＋项目四类＋用户画像）、素材（`--class 画像` 跨项目）、写入（G0–G9 全过才落盘）、晋升/撤销（G8）、删一条用户表（合并重复画像） |
| `guard` | `--put <file\|->` `--retire G001` `--promote G001` `--hit G001` `--avoided G001` `--report` `--match` `--json` `--all` | 错误守卫：可判定签名 + 症状 + 修法 + 锚点；同签名去重、单项目 ≤50；命中/采纳计数、退役、同签名 ≥2 项目才晋升用户表 |
| `mistake` | `--all` `--show M001` `--ignore M001` `--resolve M001` `--record <file\|->` `--stats` `--rebuild` `--json` `--project` | 错题本：原始错误事件（hook 自动采集 + 手动补记）；同指纹去重、按次数计；忽略/解决只改状态不删原文 |
| `mcp` | `--check` | 启动薄 MCP（stdio，12 个工具）；`--check` 列工具面；宿主注册用 `setup --mcp`（Qoder / Claude Code 形状已核实） |
| `archive` | — | 把源日志逐字归档进账本；回执含归档字节、本次新增、同步时刻 |
| `anchors` | — | 逐段校验锚点是否仍可解引用；源没了对归档校验，行里标 `archived` |
| `export` | `--project` `--all` `--list` `--check` `--dry-run` `--force` `--migrate-legacy` | 写 `out/exports/projects/<项目名>--<项目键>/`：进度、画像、清单、历史快照（内容变了才存，每项目合计留 30 份，自动刷新不剪；`--dry-run` 预览裁剪；`--list` 打跨项目总索引） |
| `usage` | `--json` `--refresh` | 工具相关真实用量：后台收尾 + 回填后首个调用 + 含 convledger 调用的回合（普通对话不计；缓存命中不计）；按 agent/会话列；注入与回读只给文本体积估算（不计入）。Qoder / Qoder CN 只报 credits、Codex 本机没有 token_count；`--refresh` 忽略增量缓存重扫 |
| `progress` | `--project <键|名字>` `--task PT001` `--json` | 项目任务进度（只读）：主阶段/欠项/下一行动、计数、任务清单；未整理时如实说没有 |
| `sync --prepare` | `--project` `--session <ID>` [`--from-line N`] | 冻结增量素材与 batchId（不写状态、不推进游标）；预算 6,000 tok |
| `sync --put` | `--put <文件|->` `--project` `--session` [`--actor`] | 校验并提交任务/事件/候选/处置；分层回执（任务/记忆发布/导出），成功后自动刷新导出 |
| `sync --status` | `--project` `--json` | 各会话分析位置、未决调用、候选、待发布 outbox、最近批次 |
| `sync --retry` | `--project` | 只重试 outbox 里待发布的记忆，不越过闸门 |
| `sync --dismiss C001` | `--project` `--why` | 把失败候选标 dismissed；该条目没有其他待发布候选时一并收口 |
| `prefs` | `--summary <each\|every5\|compact>` `--closeout <each\|every5\|compact>` `--profile <auto\|off>` `--foreground <off\|on\|bookkeeper>` `--guards <auto\|off>` `--host <宿主>` `--session <前缀>` | 补账/收尾/画像/前台/守卫档位，前四档三层可覆盖：会话级 > Agent 级 > 机器级（守卫只走机器级）。**`--foreground off`（默认）＝零前台**：没接模型后端时不再把补账/收尾/画像派给当前对话，欠项留着；`on`＝自己补账；`bookkeeper`＝前台补账，这家成为补账工：任意会话对话时由 hook 派活、任务进它自己的前台会话、用宿主额度做账（OpenCode Zen 免费额度可用），不 headless 代跑，不接 `llm.json`、不开子代理、额度不足自动暂停并恢复续补；补后复查欠项、欠项变了自动续派，失败单列 failed。**全机只留一个补账工**：把第二家设成 `bookkeeper` 会自动把前一家切回零前台并回执提示（CLI 与面板 toast 都有），防止两家互派抢额度；机器级 `foreground` 不指定额度主体，不算补账工。给 `--host`/`--session` 即在该层设（值 `reset` 回到上层）；不带则显示机器级 |
| `map` | `--port` `--rebuild` `--session` `--open` `--stop` | 确保 hub 在跑并给出本会话画布地址 `/s/<ID>/`（横幅：URL、会话、宿主、cwd、段数、归档） |
| `app` | — | 确保 hub 在跑，用专属应用窗口打开（Edge/Chrome `--app`；找不到就退回默认浏览器） |
| `restart` | `--port N` | 硬重启桌面端：关掉本项目 profile 的全部浏览器进程 → 硬停 hub 并等端口释放 → 用当前 token + `fresh=1` 开新窗（跳过旧快照）。托盘右键「重启」与它同一条底层链路；页面「刷新生效」仍只是 reload，不是重启 |
| `upgrade` | `--check` `--port N` | 同步八家 Skill、刷新快捷方式、装 post-merge hook、重启 hub、登记水位；hub 以新代码启动时也会自动对齐水位（指纹一致才写，`--check` 仍如实报副本/正本不同步）；`--check` 只读检查 `skills/skilldoc/hub/deploy` 四项 |
| `update` | `--check` `--port N` | 异步检查远端；执行 `git pull --ff-only` + `upgrade`，脏树拒绝，持久任务终态写 `out/state/update-job.json` |
| `model-policy` | `--json` | 当前模型、后台模型、可用与排除数量；供 OpenCode 等入口先判断能否运行 |
| `url` | `--copy` | 确保 hub 在跑，打印会话库地址；`--copy` 放进剪贴板 |
| `llm` | `--key <key>` `--bridge` `--base-url <url>` `--model M` `--reasoning auto\|low\|medium\|high` `--test` `--clear` | 接模型后端（给补账用）。**只给一个 API key 就够**——工具自己认出是哪家、端点在哪、有哪些模型；`--bridge` 直接读本机 OW Bridge 的 key；`--base-url` 接任意 OpenAI 兼容网关（Magpi / OpenRouter / 本地 Ollama 都走这条）；`--test` 发一条最短请求验通不通（显式探活可测昂贵模型，不代表后台会选它）。**已接上时只给 `--model` / `--reasoning` 就能换模型或思考深度**，端点与 key 不动；后台只接受合格低价模型，OmniRoute 默认挑 `auto/cheap`，没有合格模型时停止，测试/补账按 120 秒超时。**同样的事在 App 左栏「设置」页点点就能做**：每条 Key 一张卡片，底下列出自己的模型，点模型即切换；自动路由的 Key 不用选模型。配置落 `<store>/llm.json`（`tool/out/` 已 gitignore，key 不入库），所有回执里 key 一律脱敏 |
| `closeout` | `--auto` `--session 前缀` `--max N` | 后台补账循环：接了模型（见 `llm`）就由它静默把缺综述的块补完——每轮一小批、闸门照过、自动跨合格模型/已保存接口切换、写 `<store>/closeout-result-*.json`；没接模型或所有接口都失败时明确拒绝并留结果。宿主 hook 只派发、不预拿锁；检测到已接模型时不再要求当前 Agent 补综述（压缩边界自动起这份循环），没接才走老路 |
| `doctor` | `--purge` | 体检宿主进程：每套实例一行（保留·有窗口 / 残留·无窗口）。Electron 宿主崩溃后主进程可能退不掉，留下没有窗口却占几个 G 的僵尸树；`--purge` 清掉它们（只清**无窗口且启动超 90 秒**的，有窗口的绝不碰）。`map`/`app`/`url` 启动时也会顺手清一次 |
| `setup` | `--client <id\|all>` `--choose` `--hub` `--check` `--build N` `--all` `--no-hooks` `--no-shortcut` `--no-open` `--no-hub` `--uninstall` | 新设备装：**按 Agent 选装**（`--client qoder` 只装 Qoder；`--choose` 交互选；不给 client 才装全部检测到的），装 Skill/hooks、**只建当前这一段账**（历史不建）、写桌面入口；**默认不起 hub**（装完不占后台内存，双击桌面「convledger 地图」或 `convledger map` 才起），要装完就起加 `--hub`；`--build N`/`--all` 才建历史，`--uninstall` 只撤自己写的 |
| `status` | — | 连接状态分层：hooks 每家几条 · Skill 每家挂没挂（含 Junction 指向）· hub · 桌面入口 · 账本；末尾给「已断开 / 仍连接」判定 |
| `off` | `--all` `--keep-hub` | **断开**：撤 hooks 与 Skill、停 hub；账本与历史原样留着；`--all` 连桌面入口一起撤；Junction 只解链接不删真本 |
| `on` | — | 接上：按检测到的宿主把 hooks 与 Skill 装回去，并还原断开前的单源链接；hub 不自动起 |
| `outstanding` | `--json` | 链路自检：缺哪些块综述/任务题名/尾段阶段/未成章阶段/待证候选/待办请求；只列不写 |
| `lessons` | `--limit N` `--json` | 可复用经验：已写 lesson 的块（新→旧），带当时要求与回读锚点；锚点失效的不列 |
| `brief` | `--phase N` `--chapter N` | 恢复第一跳：有章出章模式（每章一行＋目的，只展开最后一章），没章出阶段摘要＋尾段声明；末尾附**协作画像**（记忆表里按 验收/边界/反馈/分工/目标 挑的几条，同一维度只取一条）；`--chapter` 给该章九格，`--phase` 给该阶段六格与块表 |
| `handoff [N\|all]` | — | 接手一页：默认最后一个已写章的九格（目的/走到哪/规则/任务/碰壁/注意/架构/怎么接手），`all` 出全部 |
| `steps` | `--json` | 块表：第几步、主线/插曲、句范围、解决了什么、回读命令 |
| `show` | — | 路由表：所有段的一行索引（约 1 次调用） |
| `card S07[,S08]` | — | 路由卡全文（单段 ≤300 tok 的预算） |
| `body S07[,S08-S11\|all]` | `--text` `--full` `--max N` `--after LINE` | 按锚点回源读正文（默认 12000 tok 预算，满预算给续读行号） |
| `prove S07[,S08]` | `--json` | 写增量的素材：编号句子＋上游牌子＋结构事实＋判据 |
| `claim S07` | `--move` `--topic` `--takeaway` `--evidence` | 落一条已证增量；`--json -` 从 stdin 批量，全过才落盘 |
| `branches` | `--state` `--json` | 任务支表：头、段数、四级完成度、落地物、有无被后续任务回读 |
| `digest` | `--block N[,N-N]` `--tasks` `--phases` | 写综述/阶段说明的素材：`--block` 可单块/逗号列表/区间（**分小批补账用**）；不带给全部缺块素材；`--phases` 给全量步表＋文档标题清单 |
| `summarise` | `--put <file\|->` `--missing` | 写入模型综述/任务题名；闸门全过才落盘并重建（长度两倍目标内宽容收下） |
| `phases` | `--json` `--put <file\|->` `--docs-root` | 阶段表：连续步区间、六格说明、引用的文档章节；写入同样过闸门；尾段可追加（JSON 里 `append:true`，只校验新区间，旧阶段原样保留） |
| `chapters` | `--json` `--put <file\|->` `--digest [--chapter N]` `--docs-root` | 章表（阶段之上的一大块）：九格接手页；边界必须落在阶段边界上、每章 ≥3 段阶段、从第 1 步起首尾相接；`--put` 支持 `append`；写过章 `brief` 自动换章模式 |
| `topics` | — | 话题表：已成支的、暂挂的、覆盖到哪些段 |
| `label S04 T1` | `--name` | 给段挂话题（话题名必须逐字出现在该段已证增量里） |
| `rules` | `--part N` `--json` | 已证 rule 增量汇成的清单 |
| `notes` | `--json` | 人写的标注（`basis=human-note`，永不参与六条判据） |
| `requests` | `--pending` `--json` `--done R01` | 地图底部续做请求；`--done` 标完成 |
| `lines 113-218` | — | 直接读源文件的行区间 |
| `facts [a.b.c]` | `--all` | 结构账本摘要；点路径取子块（如 `facts boundaries`） |
| `find <文本>` | — | 关键词定位到段与行（兜底，能用锚点就别用） |
| `trace` | `--reset` `--all` | 本会话的数据访问审计（回补次数、读回 tokens）；明细默认只给最近 20 条，`--all` 给全量 |
| `hooks` | — | 推送通路体检：挂没挂、宿主发过哪些事件、最近一次注入多少 tok |
| `caps` | — | 宿主派活能力表：每家走哪条通道（独立后台会话 / 异步子代理 / 同步 / 不派）、依据与实测状态；代码按 `channel` 出文案，不写 if。改 `out/host-caps.json` 即可覆盖，不用动代码 |
| `help` | `--help` | 用法行 |

## 连接与断开（用户说「太费 token / 一直挂着我关不掉」时看这段）

连接不是一件事，是四层：hooks（五家 `settings.json`/`hooks.json` ＋ OpenCode 插件）、Skill（八家目录）、hub 常驻、桌面入口。**说「断开」时按下面这套办，别自写临时脚本摘配置**：

- 先看清：`convledger status` —— 逐层列出 hooks 每家几条、Skill 每家挂没挂（是链接会写出指向哪）、hub 在不在跑、账本多少会话。末尾给「已断开 / 仍连接」判定。
- 断开：`convledger off` —— 撤 hooks、撤 Skill、停 hub；账本与历史原样留着。`--all` 连桌面入口一起撤，`--keep-hub` 留着看板。
- 接回：`convledger on` —— 按检测到的宿主装回去；断开前是单源链接（Junction 指向一份真本）的，接回时还原成链接，不会变成各写一份副本。
- 只断一家：看板卡片上的「断开」，或 `hooks/install.mjs --client <家> --remove` ＋ `skill/install.mjs --client <家> --remove`。

代价落在哪，说清楚再让用户决定：
- **Stop hook 的 `decision:'block'`** 是主要开销——它把当前对话拽回来多跑一轮，还可能派一段后台会话（后台会话 token 另算）。想省钱先关这一层，注入本身很便宜。
- `SessionStart`/`PostCompact` 注入约 300–1000 tok／次，量级远小于上面那条。
- hub 常驻只是内存与页面轮询；账本会话越多、列表越慢。看完板 `map --stop`，不要让它一直开着。

## 红线

- 不放宽闸门换覆盖率：没有就如实说「没有」，不编。
- 外挂表带锚点 hash：账本一变，旧条目自动失效回落，**不把旧说明挂到新内容上**。
- `--put` 会先按当前源重建、再拿新账本算锚点：核对回执那句「N 段……重建后仍新鲜 M 段」，M < N 就是过期了，**别去放宽 hash 换落盘**。
- `basis:model` 的综述永远不是 verified；只有过六条判据的 claim 才配 verified。
- 页面上模型写的内容会标「模型综述 / 模型说明（归纳，不过六条判据）」——转述时保留这个限定。
- hook 是**只读推送层**：拿不到账本就一个字都不注（fail-open），也不许在 hook 里现写阶段/综述——那等于绕过闸门往上下文里塞话。
- 归档是源的最后一次逐字镜像，**不是新的真相**：源还在就以源为准；别把归档当输入回写账本。

## 常见故障

- 页面打不开：hub 没起（`map` 会自己起）或端口被别的程序占着。
- 端口报「不是本工具的 hub」/ hub 起不来：那个端口被别的程序占着。会自动顺延到空位并打印临时地址（`ensureHubAuto`）；也可 `convledger map --port N` 指定。腾出后重跑 `map` 回到 8765。详见 `tool/ANTI-PATTERNS.md`。
- 横幅写着「按最新写入判定」：没有同工作目录的会话，它取了全机最新的一段——若不对，用 `--session` 指定。
- 最后一段括号消失：账本长大了、锚点变了，该段按设计失效；等会话停下来再补写。
- 提示「store 里有 N 个会话，加 --session」：只读命令会先按「env → 同工作目录最新 → 全机最新」自己认一段会话（认到的写在 stderr 说一句，连凭什么认的一起写），认不出来才走到这条；那就加 `--session <前缀>`，或先 `convledger sessions`。`sync` 写项目任务仍必须显式给 `--session`（它还要核这条会话属不属于这个项目）；`summarise`/`phases`/`claim` 不给也会自动认，认错了会被锚点闸门挡下——但**别赌**，写入口一律带上 `--session`。
- `hooks` 显示事件发了但没投递：看判定行（事件）与投递行（哪一路真送到）；压缩边界后没出现 brief，先手动 `convledger brief` 兜底。

## 维护

正本在仓库 `tool/skill/convledger/SKILL.md`；改完跑 `node {{TOOL_ROOT}}/tool/skill/install.mjs` 同步到各宿主用户级目录（Qoder、Qoder CN、Claude Code、WorkBuddy、OpenCode、Codex、Trae CN、CodeBuddy），`--check` 只比对不写。正本里的入口用 `{{TOOL_ROOT}}` 占位，install.mjs 安装时渲染成仓库实际路径——换机器或搬仓后重新安装即可，不用改正本。

- 自测：`node {{TOOL_ROOT}}/tool/test/selftest.mjs`；跨平台用 `CONVLEDGER_SELFTEST_SESSION` 指一段会话。
- **按影响面选测试区间，不默认全量**（RULES §18，2026-12-02 用户定）：纯文档只核链接与关键词；单页面 UI 小改只跑该功能定向断言 + 真机读回；改数据层/判据/路由/安装器跑相关模块 + 直接依赖面；只有跨层、公共基设、批量重构或升级才跑全量。定向跑法：`node --test --test-name-pattern="关键词" {{TOOL_ROOT}}/tool/test/selftest.mjs`（脚本吃 `--test-name-pattern`，不必烧全量）。真机自验照做，只是不再默认配一次全量；跑着别改源码。
- 宿主差异（配置位置、hook 形状、真实事件名、投递证据与状态）见 `tool/HOSTS.md`：改 hook/安装器前先读它，改完**必须**更新它并重新核对全部已接入宿主（RULES 第 7 条）。
- 提交前密钥扫描：`node {{TOOL_ROOT}}/tool/scan-secrets.mjs`（扫历史与暂存区，`--staged` 只扫暂存）；本仓已把 `core.hooksPath` 指到 `.githooks`，`pre-commit` 会跑一次。
- 公开仓发布与同步规则见 `PUBLISH.md`：私有为源、公开单向镜像、白名单与专用凭据；推送等明确指令。

**改了 `tool/src/` 或 `tool/web/` 之后，页面要重启 hub 才变**：hub 是常驻进程，`project-page.mjs`、`map.mjs` 这些模块在进程启动时就加载进内存了（`atlas.js`/`atlas.css` 是每次请求现读，带 mtime 版本号，刷新即可）。所以改完 src 记得 `convledger map --stop && convledger map`，别对着没变的页面怀疑自己改错了。
