# CHANGELOG · convledger

只记**对外可见的行为变化**：命令面、页面行为、回执文案与被修掉的故障。

倒序，日期为提交日期。历史条目里的状态描述是当时的结论；当前宿主接入状态以 `convledger caps --json` 为准；内部判据与实测数字不随公开版发布。


---


## 2026-12-03  常驻补账会话：不用先发消息就能补账

- 补账工插件 setup 起定时器（默认 15 秒，`CONVLEDGER_BK_POLL_MS` 可调），自己 `bookkeeper-worker get` 拿常驻会话 → `pump --session <worker>` 从队列取单 → `ctx.session.prompt` 注入那段可见会话。


## 2026-12-03  工作台「错误」tab 重做为项目错题画像

- `renderErrors()` 改为复用现成 `/mistakes.json?all=1&project=<key>`（主线程只读 jsonl、不扫账本、不新增接口），前端自己按 project 二次过滤并算**项目级统计**（总数/待补/有修法/守卫，不用全机 `summary.totals`），结构化渲染统计卡 + 错题清单（编号/标题/状态徽标/分类/修法，三档筛选 全部/待补/有修法）+ 项目守卫卡 + 跳全机错题本（带当前项目过滤）。


## 2026-12-03  「规则与经验」跨项目兜底——从项目文档读铁律与经验

- `buildProjectContext` 加通用文档兜底——账本无规则/经验时，从项目自己的 内部文档 / 内部文档.md / CLAUDE.md / README.md / SKILL.md 按语义标题（铁律/规则/规范/纪律/约束/原则、经验/踩坑/教训）发现，每条带 doc 来源与 hash；项目自己的文档优先于仓库根候选（修 repo 上跳），H1 标题节不算规则正文，长编号项逐行裁剪。
- 两处空态文案改为「账本暂无归纳；上方规则/经验一节可能已列出项目文档里的内容」，不再让「上面有规则、下面说没有」自相矛盾。


## 2026-12-03  工作台画像跨项目适配（不只服务本项目）

- 新增 `src/project-profile.mjs`——探测项目类型（code/app/skill/data/doc/unknown，只读浅层文件名与 package.json），按「角色」（identity/boundary/status/architecture/data/interfaces/lifecycle/capabilities/engineering/rules）从候选文档发现来源（本项目专属文件仍是高优先级候选，探测到优先用），按类型发现源码目录与扩展名、从 package scripts/Makefile/文档发现命令。
- `project-portrait.mjs` 升级 schema/2，章节内容改走角色发现；`chapterApplicable()` 按类型判适用性，不适用章标 `not-applicable`（不显示空表、不报缺失），适用但无来源才标 missing；profile（类型/信号）随画像输出，顶部显示项目类型徽标与「不适用」计数。
- 上下文签名只纳入实际存在的候选文档（换项目能正确感知变化，不再依赖本项目专属文件）；insights 空态去掉项目专属命令术语，改通用表述；画像来源回源全部 200（doc/code）。


## 2026-12-03  工作台「内容与架构」改为结构化项目画像（首屏版）

- 新增 `src/project-portrait.mjs` 确定性生成器，从仓库文档、源码 import 关系、项目任务/git 派生 12 章画像（身份/边界/状态/总览/模块依赖/领域数据/接口/生命周期/能力宿主/工程运行/规则经验错误/缺口来源）；块化排版 facts/table/flow/stats/refs，每章带 ready/partial/missing/conflicting/stale 与来源 hash。
- `refresh.mjs` 详情缓存带 `portrait`；`map.mjs` 把画像透传页面与 `data.json`；`readProjectSource` 加 `extraSources` 参数并支持 `code` 类来源回源到源码/目录，不污染 800 tok 短包；画像来源用 `doc:`/`code:` 锚点带 hash，可点开回源。
- `project-page.mjs` 顶部覆盖条（章节/完整/部分/缺失/冲突 + r）、左侧 12 章导航带状态圆点、右侧章节卡片按块排版；架构链路与账本层级用 flow、模块依赖/宿主/命令用表格，缺口显式黄条；有画像走结构化、旧缓存回退原文、轮询感知画像变化。


## 2026-12-03  补账指令精确化 + OpenCode 侧收口

- OpenCode 前台会话确实按 brief 补了 4 块综述、sync 到 r462， Zen 免费额度可用（16% used），内部文档 的前台路线走通。
- `src/bookkeeper-dispatch.mjs` 新增 `buildBookkeeperBrief()`，一次给全 CLI 绝对路径、digest/summarise/sync 可复制命令、五格字段名与字数、JSON 落盘路径；硬边界明写「不读源码、不搜目录、不试错命令、不跑 outstanding、记忆/画像/阶段/章节不归本轮、新增欠项下一轮再说、中途插入的其它 convledger 提示忽略」。
- OpenCode 自己说「本轮结束」，但状态一直 `running`，面板假「正在补」，10 分钟内新欠项被 `bk-running` 挡住——收口只挂在 WorkBuddy 的 Stop hook 上，OpenCode 侧没人调用。


## 2026-12-02  补账改前台会话执行 + 提示 UI 重设计

- OpenCode Zen 免费额度只能在自己的前台会话里用；headless `opencode run` 相当于中转代理，会触发平台风控。
- 派活只写 `out/store/bookkeeper-queue/<宿主>.json` + 状态 `queued`；补账工自己的 hook / 插件把 brief 注入当前会话（OpenCode 插件 `ctx.session.prompt`，其他宿主 `additionalContext`），状态转 `running`；会话 Stop 时复查真实欠项收口。
- 补账条与错题条相邻时只留一份 60px 顶距，空白带消失；新增「补账」标签 + 单行短状态，完整报错放 `title`；卡片角标 `nowrap` 省略号，不再撑成多行；新增 `queued` 蓝色档（待接单）。


## 2026-12-02  前台补账 A1/A2/B1：会话 ID 合规、失败状态单列、补后复查续派

- `opencode run` 报 `Expected a string starting with "ses" at ["sessionID"]`——补账 worker SID 原来是 `convledger-bk-opencode`，宿主只收 `ses` 开头。
- 运行失败原来写成 `state=idle` 还带失败原因，面板显示「待命」却挂着报错。
- 执行成功后再读目标会话真实欠项。还清就收工；欠项变了按新指纹立即派下一批（自 detached 拉起自己，hook 把目标全 ID 传进来）；指纹没变被去重挡掉，不空转；连续 6 轮仍有欠项转暂停并提示检查。


## 2026-12-02  前台补账工全机唯一：设第二家自动顶掉第一家

- 用户口径：两家同时设「前台补账」会互派、抢同一份额度，全机只留一个补账工。
- 数据层根治：`prefs.mjs` 新增 `enforceSingleBookkeeper()` 纯函数——写侧抢占式（谁最后被设成 `bookkeeper` 谁留下，先前那家自动退回 `off`），读侧兜底归一（历史脏文件留了两家也只认一家，派活/面板同口径）。
- 回执：CLI `prefs` 与面板 toast 都会提示「已把 XX 切回零前台（全机只留一个补账工）」，降级名单经可选 info 回传，不写进 `prefs.json`。


## 2026-12-02  前台补账改成事件驱动派活（补账工无需自己有对话）

- 用户口径纠正：设 `bookkeeper` 档＝那家是补账工；**任意**其他 Agent 有实时对话（Stop / 压缩）就派它补当前这段，不是「补账工自己要有会话才触发」。
- 重构：新增 `src/bookkeeper-dispatch.mjs`（找补账工宿主、挑当前活跃欠项会话、指纹去重、暂停/恢复）与 `bin/bookkeeper-run.mjs`（detached 用 `opencode run --file` 无对话拉起，走宿主自己的额度；解析 Windows `.cmd` shim；/quota 自动暂停、30 分钟冷却自动续）。
- 面板反馈：`agents.json` 带 `bookkeeper` 视图，顶部动态条 + 补账工卡片角标显示「正在补谁的账 / 额度不足已暂停 / 待命」。


## 2026-12-02  根治版本水位误报：hub 启动自愈 + 判定以实际运行为准

- 根因：改完功能后源码指纹从 `bd920f86…` 变成 `1e7ac679…`，hub 重启时记下了新指纹，但 `deploy.json` 只在 `upgrade` 最后一步登记，仍停在旧值；`deriveVersionState` 见 deploy 指纹不匹配就直接 `outdated`，而 `status.mjs` 把同一个全局版本判定传给每张宿主卡，于是八个 Agent 右上角一起变「版本过期」。
- 改法：`version-state.mjs` 新增 `alignDeployWatermark()`——hub 以新代码启动成功后、且 hub 指纹确认等于当前源码，才把 `deploy.json` 的 `codeHash/head/skillCodeHash/hubStartedAt` 对齐；`map.mjs` 在写完 hub.json 后调用（复用旧 hub 的分支提前 return，不会把旧进程误记成新水位）。
- 落点：`version-state.mjs`、`map.mjs`、`upgrade.mjs`（re-export）、`selftest.mjs`（新断言）、SKILL 正本与八家副本、`内部文档`。


## 2026-12-02  前台补账档位：文档与八家副本同步（第 4 步）

- 功能口径：新增 `--foreground bookkeeper`「前台补账」档，按机器/Agent/会话三层解析；该档位会话在 Stop 与压缩边界找「活跃、有欠项、不是自己、不是内部 worker、不是另一台 bookkeeper」的其他会话，把补账/收尾/画像命令写进本轮提示，用宿主自己的对话额度就地做——不接 `llm.json`、不开 `closeout --auto`、不另开子代理、不碰自身欠项，同批按指纹去重。
- 落点：`prefs.mjs` 枚举与标签、CLI help、看板档位下拉（从 labels 派生）、`hook/ledger-brief.mjs` 跨会话支路、新增 `src/bookkeeper.mjs`（纯数据层）、SKILL 正本与八家副本、`内部文档`。
- 验证：前台补账定向 、hook 影响面 、内部文档 可移植守卫  全绿；隔离 store 真跑 hook 返回 `decision:block`、提示指向另一段活跃会话、去重标记落盘、无 `closeout-spawn`。


## 2026-12-02  托盘「重启」改成真正的桌面端硬重启

- 根因：托盘菜单里的重启把时序写死在托盘进程里，只发 `map --stop` 不等端口释放，旧 hub 会被复用；`Start-Process` 在同时存在 `HTTPS_PROXY` / `https_proxy` 的机器上按大小写不敏感判成重复键，CLI 根本没起来却报成「打开应用窗失败」；新窗又先读 localStorage 旧快照，视觉上更像只重载。
- 功能口径：重启＝关掉本项目 profile 的全部浏览器进程并等零残留 → 硬停 hub 并等端口释放 → 用当前 token + `fresh=1` 开全新应用窗（跳过旧快照）→ 校验新 hub 与新窗。
- 改法：新增 `tool/src/desktop-restart.mjs` 与 CLI `convledger restart [--port N]`；托盘右键「重启」改为直接调用这条 CLI（不再内联旧时序），并加内部 `-Restart` 触发口用于真机验收；托盘启动/重启不再用 `Start-Process`，日志按 UTF-8 写；`app.js?v=26` 在 `fresh=1` 时跳过 `paintSnap()`。


## 2026-12-02  本机 Agent 检测按功能口径重做：卸载残留不再显示

- 用户纠偏：不是针对性修某一张卡，而是把「实时检测」这个功能做对，让卸载后仍显示的问题自然消失。
- 功能口径 v4：「装没装」只认当下本体——PATH 可执行、当前注册表安装项、快捷方式目标文件仍在、进程在跑；表里写了这些判据的家只剩配置/会话/Hook/MCP/Skill 痕迹时算卸载残留，不进列表。
- 前端口径：实时 hosts 不再与旧快照逐字段合并；`repaintAgents` 每轮独立重画，`sameAt` 与冷空壳都不吞 Agent；快照恢复时 Agent 区清空，只留账本数字。


## 2026-12-02  本机 Agent 列表与连接态改为实时检测

- 根因：已适配家虽然按本体证据过滤，但发现链路带 PATH 60 秒、注册表与泛扫 5 分钟缓存；连接态又由 `integration-receipts.json` 的长期回执压制（一次「连接失败」会一直显示到下次操作）。
- 改法：新增 `GET /agents.json` 轻量通道——`statusSnapshot` 加 `agentOnly` 模式，只探 Agent、不扫账本/经验/记忆、不写完整快照缓存；PATH/注册表各 5 秒短缓存，进程 3 秒；`deriveHostState` 加 `ignoreReceipt`，实时态只看当前 Hook/MCP/Skill 证据，持久回执降级为「最近操作」展示。
- 后台运行说明：hub 本来就是 detached 常驻，关应用窗不停（`convledger map --stop` 或托盘退出才停）；冷开「先快照后校准」是秒开设计，Agent 卡片现在在账本空壳期也能立刻显示。


## 2026-12-02  规则全落点补齐：测试按影响面选区间

- 用户要求「不要再每次都跑全量」。规则正文 §18 已随 `dabd02e` 进 `内部文档.md`，但复核发现三处连带面漏同步：`内部文档` 索引仍写「17 条」、SKILL 正本维护节仍是「全量 9–11 分钟」旧口径、CHANGELOG 正文没这条规则。
- 本轮补齐：`内部文档` 改 18 条；SKILL 正本维护节写入 §18 分层与 `node --test --test-name-pattern` 定向跑法（此前误以为不支持，实测可用）；CHANGELOG 补记。
- 落地口径：纯文档只核关键词；单页面 UI 小改只跑定向断言 + 真机读回；数据层/判据/路由/安装器跑相关模块 + 直接依赖面；跨层/公共基设/升级才全量。


## 2026-12-02  修掉看板「Qoder 正在补阶段 / 用户画像」假状态

- 根因两条叠加：① `closeout-auto.mjs` 的 `markActivity` 写死真实工具目录，selftest 用合成会话（`autospawn0000001`）跑 `runAuto` 时把假活动写进真实 `tool/out/activity.jsonl`；② 活动只在阶段**开始前**写入，补账结束（含失败）没有清除，靠 10 分钟 TTL 慢慢过期——host 早关了页面还挂着「正在补」。
- 改法：`activity.mjs` 新增 `clearActivities({ toolRoot, session })`，只清本会话行、幂等；`runAuto` 加 `activityRoot` 注入口（默认仍为工具目录，生产行为不变），`finally` 里撤掉本会话活动；selftest 四处 `runAuto` 调用传临时根，合成会话不再污染真实看板。
- 落点：`activity.mjs`、`closeout-auto.mjs`、`selftest.mjs`（新断言钉住清理与注入口）、CHANGELOG；活动表是派生数据，已清空现存两条测试残留。


## 2026-12-02  顶栏新增「赞赏」入口

- 应用看板顶栏「刷新」右侧加「赞赏」按钮，点开弹窗显示微信/支付宝两张收款码与提示语「如果你觉得这个工具很好用，请赞赏作者，这是作者不断更新的动力」；× / 点遮罩 / Esc 关闭。
- 收款码用 300px 缩略图随仓库走（`tool/web/reward/`），经 hub 正常 token 门禁加载，不公开暴露；资源版本 `app.css?v=21` / `app.js?v=23` 破缓存。
- 落点：`app.html` / `app.css` / `app.js`、`map.mjs` 图片路由、`features.mjs` 登记、SKILL 正本、selftest 新断言、八家副本。


## 2026-12-02  版本判定改为内容指纹：修掉「运行旧版 / 版本过期」误报

- 根因：四项判定全靠文件 mtime。hook 安装器把 `codex-hook.cmd` 原样重写一遍（内容没变）就把源码时间推到 08:24，正在跑的最新 hub 被判成「运行旧版」；README 等文档提交改了 git HEAD，又让水位报「版本过期」。
- 改法：hub 启动与部署登记时记下代码目录（src/web/hooks/bin/app）的 sha256 内容指纹，判定只比指纹；文档、out 派生、原样重写都不改变指纹，不再误报。
- 落点：`version-state.mjs` 内容指纹与六态判定、`map.mjs` 的 /health 与 hub.json 记录指纹、`upgrade.mjs` 四项与水位登记、selftest 新用例、SKILL 正本与 MECHANISM 同步。


## 2026-12-01  桌面图标启动热修：open-app.vbs 纯 ASCII 与桌面冒烟

- 双击桌面图标不再弹 Windows Script Host「缺少语句」（800A0400）：`open-app.vbs` 第 8 行的中文注释在无 BOM 的 UTF-8 文件里被 wscript 按 ANSI 解码，吞掉下一行 `Function`，导致第 22 行编译失败；注释改英文、全文件纯 ASCII。
- 自测新增硬守卫：`open-app.vbs` 不许有非 ASCII 字节，并用 cscript 真编译一次（启动行替换为立即退出，不留拉起 App 的副作用）。
- 固化用户要求「任何修改和升级都不许把桌面端改坏」：内部文档 增加桌面冒烟，AGENTS 列为第 6 条必须项，升级后同样要复验启动器与 Hub。


## 2026-12-01  后台补账误报修复：回执优先、同批核账与 outbox 限量

- 后台补账不再把「已提交」报成失败：`sync --put` 只要打印过 `✓ 已提交/同批重放` 就按已落盘处理，退出码只决定要不要再自纠，不触发换载荷重提。
- 撞「同批不能改写」时先查项目批次表，batchId 已在就收口（「同批回执已在，未重复改写」）；`sync --prepare` 遇到已有回执的批次整轮跳过，不叫模型。
- 根因是提交后的 outbox 发布风暴：21 项待办各重跑整项目重建＋证据扫描，单次 put 冲到 1.25 GB / 120 秒被超时杀掉。


## 2026-12-01  断供通知收口：配置池口径、单 Key 探活隔离与自绘弹窗

- 断供文案不再让人误读：快照新增 `pool={endpoints,models}`，正文追加「（当前配置 X 个模型 / Y 个接口）」；接口连不上跳过其余模型时写明「其余 N 个模型未试」。
- 单条 Key 测试失败不再全局误报：`testLlm(narrow)` 只记该条 Key 的成败，不立断供也不清既有断供；全池测试与后台补账保持全局口径。
- 托盘断供提示从系统气泡换成自绘卡片：白卡片＋砖红左条、标题「模型断供」、正文为断供明细、脚注「点击打开 ConvLedger，自动收起」，7 秒收起、× 关闭、不抢输入焦点；不再顶着「Windows PowerShell」的名字和图标。


## 2026-12-01  桌面启动热修：白闪、误报失败与重复浏览器窗

- 打开桌面端不再闪白：隐藏守护以 5 ms 轮询，在标题就绪前藏住该 profile 的**所有**可见 `Chrome_WidgetWin_1`，包括 0,0 辅助窗，不再只藏最大一扇。
- 守护拉起 Edge 后 `spawnSync` 不再误报 `ETIMEDOUT`：Edge 继承 PowerShell 的 stdout/stderr 管道，默认编码会一直等管道 EOF；改为 `stdio:'ignore'`。
- 误报失败不再另开系统浏览器，也不弹「convledger app failed」：出错分支先认领已经长出来的应用窗（聚焦或短等），成功则只提示守护误报并以 exit 0 收尾；真正的失败才回退默认浏览器。


## 2026-12-01  D1.6 已确认小 bug 清零：功能状态、画像/功能/错题失败态

- 功能表不再把损坏档冒充默认开：`prefs.json`、`guards-summary.json`、`mistakes-summary.json`、`llm.json` 读/解析失败时对应项标 `error` 并写明文件；文件确实不存在才按合法空态。
- 画像、功能表与错题页拉取失败保留上次成功数据，显示原因、上次成功时间与专用重试；首次失败给失败面板，不渲染成 `0 条`/`暂无错题`/空列表。
- 修复损坏 `mistakes-summary.json` 缺 `recent` 导致 `/status.json` 崩溃；坏档现在回合法空摘要并报格式错误。


## 2026-11-30  D1.5 任务范围与规则/经验有效集

- 任务统一投影 `scope=in-scope/suggested/cancelled/unknown` 与 `scopeCounts`；缺失范围不再默认承诺，完成率只以有效 in-scope 任务为分子分母，范围外建议、取消与未知分列显示。
- 下一步只选择 in-scope 任务，范围外依赖不再卡住承诺任务；规则/经验统一 `basis=factual/model` 与 `validity=verified/unverified/stale`，模型归纳不升级为事实，stale 不覆盖来源。
- 项目页、完整上下文、导出与自动注入共用有效集；无证据和失效条目不进入正文，页面保留失效数量与原因。


## 2026-11-30  D1.4 复核热修：成功回执、独立 MCP 断开与共享 Skill 失败

- `installed` 现在同时要求必需层磁盘证据与成功接入回执；历史层证据齐全但没有回执保持 `partial`，不再冒充已确认连接。
- 断开时 Hook 配置缺失会继续处理 Claude/WorkBuddy 等宿主的独立 MCP 文件；只删本工具条目并保留其他服务与顶层配置。
- Skill 卸载遇到父级共享链接、拒绝穿透删除时返回非零；`disconnect` 据此写失败回执，不再“拒绝删除但报成功”。


## 2026-11-30  D1.4 安装结果、升级检查与状态缓存隔离

- 宿主状态统一为 `off/partial/installed/failed/outdated/running-old` 六态，按最近失败回执、Hub/源码版本、deploy/Skill 水位、实际 Hook/MCP/Skill 层证据依次判定；六家适配宿主与仅发现 MCP/Skill 的候选使用不同必需层。
- 安装/连接/修复/断开结果原子写入 `state/integration-receipts.json`，保留操作 id、动作、起止时间、逐步退出码与输出；输出脱敏并限长 4000 字符。
- 显式连接新增 `--ensure-config`，配置根缺失时创建并真实接入；批量检测仍跳过未安装宿主，不再把跳过当成功。


## 2026-11-30  D1.4 前热修：自动补账首次派发与 Qoder CN 用量

- 修复 Stop hook 在 detached 派发前预写 `closeout-prompt.json`，导致 `maybeAutoSpawn()` 被自己的新标记挡下、首次自动补账始终不启动的问题；现在只在子进程启动成功后写 10 分钟静默标记，并记录 `closeout-spawn`。
- 补齐 Qoder CN 用量入口：从 `QODER_CN_CONFIG_DIR` 或 `~/.qoder-cn` 派生项目根，纳入主会话与子代理扫描、逐调用解析、注入匹配和工具回合归因；Qoder 与 Qoder CN 的 credits 独立汇总，token 全 0 仍记未上报。
- 新增自动补账真实子进程回归，并扩展用量夹具覆盖 Qoder CN 去重、子代理、上下文峰值、注入后首调用、工具回合与独立来源；定向  通过。


## 2026-11-30  D1.3 统一新鲜度、缓存身份与失败恢复

- 新增统一 `freshness={state,generatedAt,lastSuccessAt,error}`，状态限 `fresh/refreshing/stale/failed/source-unreadable/worker-failed`；status、会话库、用量、项目清单/详情与地图使用服务端生成时间，304 也携带 freshness，不再用浏览器时间补洞。
- status/session/usage/项目清单/详情按规范化 store root 隔离，项目详情再拼项目键，单会话视图再拼 session id；跨 store 不再命中旧缓存。
- 项目上下文依赖改为完整内容 hash，覆盖文档、任务状态、项目/用户记忆与守卫、错题与汇总、Git HEAD、成员账本/claims/facts/index/summaries/phases/chapters/topics/requests；insights 签名覆盖实际输出与 stale 过滤。


## 2026-11-30  D1.2 当前计划、唯一下一步与 coverage

- 项目上下文新增共享 `plan` DTO，统一读取 PLAN 真实当前标题、最新日期 progress、任务/里程碑、范围外建议与未决项；CLI、MCP、HTTP 和项目页消费同一投影，最多给出一个带任务来源的下一步。
- 下一步按 `blocked → active → awaiting-verification → planned` 选择，planned 必须依赖全部有效完成；取消与模型建议不候选，缺失字段不借其他字段冒充。
- coverage 改为 `ready/partial/missing/conflicting/stale/unknown` 六态；缓存 stale 或 revision 不一致时页面降级为 stale，不再无条件标 `covered`。


## 2026-11-29  D1.1 项目投影一致性与来源回源

- 项目总览、执行与来源统一消费 `projectView(state)`：字段值区分 `known/unknown/missing`，读取失败单列，已知空数组显示「无」；模型建议不进入承诺范围计数，验收缺失、失败或过期的 `done` 有效状态退回 `unknown`，任务焦点按有效状态取结果、阻塞或下一步。
- CLI `progress/context` 与 MCP `ledger_sync` 的只读 `progress/status` 共用同一领域语义；MCP 工具面仍为 12，文本最多 4000 字符，成功动作同时返回完整 `structuredContent`。
- 会话证据深链支持 `/s/<session>/?line=<N>`，画布按 `lineFrom/lineTo` 命中包含该行的段并从 `after=line-1` 回读；文档来源经项目 source 路由校验仓库真实路径、hash 与章节，非文档来源 302 到实际错题、画像、会话或项目详情。


## 2026-11-29  D1.0 桌面启动空帧与控制台闪窗治理

- 用户报告 ConvLedger App 打开后偶尔闪过立即关闭的黑框。真机轨迹确认可复现问题是 Chromium 应用窗先显示再绘制，造成约 0.29–0.32 秒白色空帧；无托盘 CLI 冷启同样复现，托盘不是必要条件。未再次捕获字面黑色控制台，因此不把有限观察冒充永久结论。
- 新增 Windows 隐藏启动守护：以 `UseShellExecute=false`、`CreateNoWindow=true`、隐藏样式启动 Edge/Chrome，25ms 轮询最大应用 widget，启动壳 `load + 2×50ms` 就绪并固定 `Convledger` 标题后才显示。
- 修正单实例与恢复：按专用 profile 枚举可见 widget，不再依赖 Chromium 根进程通常为 0 的 `MainWindowHandle`；重复启动只聚焦现有窗，并发启动等锁释放后重试，隐藏热窗关闭后再开并等待旧窗退出。


## 2026-11-29  后台闸门载荷自纠、已提交回执与失效尾段重写

- 真实 Stop 暴露三类问题：综述 `short` 超显示格、阶段 `state` 复读原话、`sync` 主批次已提交却因后续发布失败返回退出码 3。
- `closeout --auto` 改为载荷感知纠正：首次提交加最多三次修正，每次携带上一轮载荷、逐条错误与强化改写要求；相同载荷不再提交，重复错误要求整句重写。
- 综述与阶段首轮目标从 `cost.mjs` 硬上限派生并留余量；阶段引用改为文档清单里的 D 编号；项目记忆规则、经验、探索分别核对对应 claim `move`，没有合格证据就删条目或留空。


## 2026-11-29  后台补账根因修复、跨模型跨接口降级与失败可见

- 用户发现“每轮收尾、每 5 块补账”长期没有实际补写。根因是 Stop hook 先拿 `<sid8>.lock`，再 detached 启动 `closeout --auto`，子进程 CLI 又拿同一把锁，必然失败；旧代码 `stdio:'ignore'` 丢弃错误，却仍留下“已派发”标记。
- 锁改为子进程单 Owner 的 `wx` 原子锁，hook 只读检查后派发；过期锁才回收，解锁与心跳只操作当前 Owner 的锁。
- 模型调用按“当前接口 → 其他已保存接口”降级；接口内按最近成功、当前模型、其他合格低价模型排序，同一端点/模型每次调用只试一次。


## 2026-11-28  3195 会话增量缓存、秒开快照与 ETag 降载

- 用户反馈每次打开会话库都要长时间刷新；实测 2914 本已建账冷开 34.9 秒。根因是 800 条内存上限持续击穿、每本账读全量段卡、列表触发全库记忆扫描并撞空项目路径异常、status 重复算两遍会话库、2.48MB 清单每 5 秒重传，以及同步宿主进程探测阻塞首屏。
- 新增轻量整理度视图与文件签名缓存，内存不再设 800 上限，静态结果跨进程落 `out/state/library-cache.json`；只有变化的账本重算。
- 真实库首次冷建缓存 16,951ms，新进程磁盘命中 1,956–2,172ms，同进程热命中 1,176ms；磁盘 App 快照首包 62ms 返回 3195 会话并标后台校准，强制校准约 1.6 秒；空闲 10 秒 CPU 增量 0、工作集 150.9MB。


## 2026-11-28  Qoder CN 三处根因修复：可移植 hook、独立归因、投递证据

- 用户批准修复后，Qoder / Qoder CN 的 hook 命令从安装器临时 `process.execPath` 改为 PATH 解析的 `node`，脚本参数与六类事件保留；不会再把 WorkBuddy 已删除的 Node 绝对路径写进宿主配置。
- 新增按来源目录的 `adapterForSource()`：Qoder 与 Qoder CN 同形记录按根目录、`QODER_PRODUCT_ID` 与标准 `.qoder-cn` 目录名消歧；`project`、全量/按片建账、会话列表与 `ledger.runner` 同口径，别名根去重，目录外旧夹具仍按形状兜底。
- `.qoder-cn` 的 PostToolUse 证据改记 `host: "qoder-cn"`。


## 2026-11-28  远端检查频率收敛：启动一次 + 每小时一次

- 实测单次检查 4.5–5.7s、57 字节，但页面每 5 分钟 force 一次＝一天 288 次联网、约 24 分钟挂着 git 进程；`?refresh=1` 还绕过了服务端 24h 节流。
- 改为：启动（含关窗重开/机器重启后再开）force 查一次，之后每小时 force 查一次；页面恢复可见与升级中的 3 秒轮询只读缓存、不联网。
- 服务端 force 链路、24h 节流常量、15s 超时均未动；SKILL 正本与八家副本、PLAN、progress 同步；selftest 新增守卫钉住启动一次/每小时/可见不联网。


## 2026-11-28  远端更新检测修复：超时阈值与 brief 阻塞

- 用户问「新版本推送做得怎么样」，实测 `update --check` 三次里两次报「远端不可达」——根因是 `GIT_TIMEOUT_MS=5000` 卡在本机 `git ls-remote` 实测 4.4–5.3 秒的边界上，网络通着也静默，有新版本时可能检测不到。
- `GIT_TIMEOUT_MS` 5000 → 15000，只改常量与注释，不动检测/缓存/ff-only 闸门逻辑。
- `ledger-brief.mjs` 去掉同步 `checkRemote()`，开场 brief 改为只读缓存的 `remoteUpdateNotice()`——缓存由页面（启动/每小时）与 CLI 更新（频率见上条），注入路径不再被 git 查询阻塞。


## 2026-11-28  WorkBuddy 取证同步 + 桌面托盘黑窗 / 错题页缩放修复

- WorkBuddy 5.11.3 真机补齐两项取证：SessionStart brief 注入 426 tok（`hook-probe.jsonl` c7d6eb7c，文本当轮进宿主上下文）、PostToolUse 载荷进 `hook-inputs/PostToolUse-workbuddy-*.json`（`exitCode`/`sandboxDenied`）。
- 托盘黑窗根因：`Show-App` 在 `windows=1 visible=0` 时把 warm-app 停在屏幕外的隐藏热窗显示出来，而热窗 URL 带的是上一代 hub token，hub 重启后变 403 黑窗。
- 错题页随窗口缩放：根因是 `.mgrid` 的 grid item `min-width:auto` 被长原文撑爆（实测 1024px 窗溢出 248px、390px 溢出 658px）。


## 2026-11-28  项目上下文中枢：短指针、按需完整包与六组工作台

- 用户反馈 144 个 PM/PT 任务不是使用时的有效主线，工作台应突出项目目标、架构、范围、计划、规则、经验、错误与注意事项；多个 Agent 不互相对话也能接手，且最终必须节省 Token。
- 新增单一生成器 `tool/src/project-context.mjs`：保留稳定项目键与 `out/projects/<key>/`，按完整键、精确名字或 cwd 解析；汇总当前文档、任务、有效记忆、错题/守卫、扫描摘要与 git，每条正文带来源，stale 移除，`basis=model` 不升级为 verified，git 不冒充 Agent 归因。
- 自动注入改用 ≤120 tok 的项目短指针，替换旧项目长行，不叠加；CLI `context` 与 MCP `ledger_context` 显式返回 ≤800 tok 完整包，不自动注入任务全表、错题原文、会话正文或文档全文。


## 2026-11-28  本机 Agent 检测审计与误报根治

- 用户复核发现本机未安装 Qoder CN，看板却显示它。根因是接入器创建的 `~/.qoder-cn` 只有 hooks/MCP、备份与 Skill，旧检测把「配置目录存在」当成「宿主已安装」；不是跨电脑拉取数据。
- 安装证据与接入痕迹分离：原生配置/业务内容、真实会话源、PATH 可执行、开始菜单快捷方式、仍存在的注册表安装路径才算安装；hooks/MCP/Skill/插件/备份、空目录、缓存/日志/诊断/临时内容不算。
- `statusSnapshot()` 在服务端过滤可见宿主，不靠前端隐藏；Qoder CN 补齐统一登记、独立会话根、hooks/Skill/MCP 路径、进程识别与 `none/untested` 派活档。


## 2026-11-28  模型显式恢复与红绿状态

- 用户要求自动排除和手动弃用的模型都能手动恢复，并允许愿意承担费用的用户显式使用昂贵模型。
- `llm.json` 新增 `allowedModels`；恢复同时移出弃用表并加入允许表，弃用反向更新，`disabledModels` 始终优先。
- 模型配置改为「当前使用 / 可用 / 当前不用」；当前使用标绿、当前不用整框标红，弃用按钮危险色、恢复按钮绿色。


## 2026-11-28  升级链路、免费模型闸门与画像布局修复

- 根因是代码升级从未刷新快捷方式。`runUpgrade()` 现每次幂等重写桌面与开始菜单快捷方式，统一指向多尺寸 `convledger-v3.ico`；Windows 上刷新失败即判升级失败。不删快捷方式、不清系统图标缓存、不重启 Explorer。
- `/update.json` 改为异步单飞检查，启动/页面恢复可见/每 5 分钟触发；版本区常驻左栏并显示真实提交版本。
- 统一 `classifyModel()`，纳入 Flan/Free/Flash/mini 等低价特征、真实价格与免费组；只有 `auto/cheap` 可作 OmniRoute 自动路由。


## 2026-11-28  全局生效规则 + 模型目录实时刷新

- 用户口径：所有功能和规则必须全局生效——装到另一台电脑、换运行环境也要能用，不能只适配当前机器；功能从底层逻辑真正实现，不是前台表现上实现；后台实现了的功能前台也要显示，布局/显示/UI 要协调对称、前后一致。
- 可移植（运行逻辑零本机硬编码，路径从 homedir/execPath/env/TOOL_ROOT 派生；历史文档豁免）、底层实现（数据层/逻辑层，不许前端装样子）、前后一致（后台能力前台有展示位）、布局协调（§10 + §16 真机验证）。
- 接 key 时探一次 `/models` 存进 `llm.json` 快照，之后从不重探。


## 2026-11-28  后台只用便宜模型 + 用户弃用表

- 用户口径：后台补账/画像不要用贵模型（Pro 系列等），优先 Flash / Free / 免费模型；后来追加"规则排除为基础，漏掉的用户可自己勾选弃用"。
- `llm.mjs` 新增 `pickCheapModel()`：笼统名字特征判定——排除 Pro/Ultra/Max/K3/opus/large/reasoning/plus；优先 Free > Flash > mini/lite/small/nano；`group/` 只在 `owned_by=our-free-model` 时算便宜（本机 `group/kimi` 正确排除）；都不沾的返回 null，后台保留原模型并留痕、不静默换贵的。
- `closeout-auto.mjs` 建 cfg 后校正模型（只在后台路径，不动用户前台选择）。


## 2026-11-27  MCP 检查覆盖全部宿主

- 用户指出：用 settings.json 查 MCP 有几家报 NO 是因为注册位不同，以后所有宿主都要检查。
- 修法：两处都按 `hooks/install.mjs` 的真实注册位补齐八家（Qoder / Qoder CN / Claude / WorkBuddy / OpenCode / Codex / Trae CN / CodeBuddy），每家用自己的配置文件与形状；selftest 加断言钉住八家检查表与各自路径。
- 真机核对：`features` 报 7 家已注册（Trae CN 本机无文件，正确未报）；`statusSnapshot` 六家适配宿主各返回自己的路径，候选里 CodeBuddy 返回 `~/.codebuddy.json`。


## 2026-11-27  新规：UI 改完先自验再交付

- 用户定：以后改面板/布局，必须自己先真机验证，通过后才提交给用户查看。
- 落 `内部文档.md` §16（触发面、六步验证动作、四项完成判据、违反判定）；`内部文档` 索引同步为 16 条、五条最易违反清单加第 5 条；SKILL 正本与七家副本同步。
- 验证动作钉死：无头浏览器真机打开、读回实际渲染值、截图留 `tool/out/`、量 `scrollHeight/clientHeight` 无裁字、档位/主题各验一次、全量自测零新增。


## 2026-11-27  后台补账显示口径对齐

- 用户看到 key 卡「收尾或会话结束时自动起」与看板「收尾=每轮」像两回事，又发现「缺 5 块」设置和每轮收尾像矛盾。
- key 卡空闲文案改成按实际收尾档位显示；三组下拉加 `title` 说明；说明页「看板上的 agent 卡片」「档位与开关」两处同口径；资源升 `?v=7`。
- 验证：全量自测零新增失败；真机截图核对状态条与档位悬停。方案 `内部文档`。不改档位语义、不动补账逻辑、不放宽判据。


## 2026-11-27  后台补账/错题静默失效：hook 命令被 bash 吃掉反斜杠

- 用户质疑补账与错题没在跑。查证：注册齐全（37 hooks，WorkBuddy 7 类事件），WorkBuddy 日志里 HookManager 每次都触发，但 Exit 127：`/usr/bin/bash: C:Users周海龙…node.exe: command not found`——注册的是 Windows 反斜杠路径，bash 执行时反斜杠被吞，脚本从未启动，所以 `hook-inputs` 与错题表长期没有本会话数据。
- 修法：`hooks/install.mjs` 新增 `shellCmd()`，WorkBuddy / Claude Code 的 command 字符串统一正斜杠 + 始终加引号；Qoder（command+args）与 Codex（.cmd 包装）不动。
- 验证：隔离环境实跑注册命令 exit 0；WorkBuddy 日志新 spawn 用新命令且无 abnormal exit；`hook-inputs` 出现本会话 `*-workbuddy-*.json`；`hook-probe.jsonl` 出现真实 `mistake-record` M005/M006。


## 2026-11-27  任务栏与托盘图标仍是旧图：修根因并截图验证

- 用户指出任务栏 Convledger 图标和右下角托盘小图标还是旧的青紫渐变款。排查确认：页面 favicon 与缓存里都已是新「账本锚点」，但 `tray.ps1` 的 `TrayArt` 仍用 Navy/Cyan/Purple 每几秒 `WM_SETICON` 写回 Edge 应用窗，托盘自己也是旧图；`/favicon.ico` 路由还指向 16px 旧稿 `convledger.ico`。
- 修法：`TrayArt` 改成与 `icon-192-v2.png` 同源的碳黑底 / 纸白气泡 / 石墨折线 / 信号红锚点，保持按目标像素矢量绘制、无渐变；`map.mjs` 的 `/favicon.ico`、`/convledger.ico` 改指 `convledger-v3.ico`。
- 验证：重启托盘与 hub 后截图核对任务栏按钮和右下角托盘；不再只看代码或只看缓存。


## 2026-11-27  地图中景/近景卡面 v3：吸收目标图可取之处

- 用户给两张目标图，明确口径：**不是替换**，只吸收其中可取之处提升现有中景与近景。
- 卡面：中景/近景标题优先显示账本真人原话（`say`，按档截  字并标出处与回读链）；新增块内逐段「做了什么」条目（`psegs`：段号 + 账本派生标题 + 工具/产物计数，中景两条 / 近景三条，多的去右栏全列）；计数行补「写 N 件 / ⚠ / 留问」，头部补 turn 范围。
- 盒高按最坏条目数实测定：`--ch-mid`/`CH_T.mid` 420px、`--ch-near`/`CH_T.near` 490px；`atlas.html` 资源升 `?v=10`。


## 2026-11-27  Qoder CN 适配

- qoderCN 使用独立 `~/.qoder-cn`，原配置只有 `enabledPlugins`，`mcpServers` / `hooks` 为空；Convledger 原先只认 `~/.qoder`。
- 代码：`HOSTS` 新增 `qoder-cn`（会话源 `~/.qoder-cn/projects`，配置位 `QODER_CN_CONFIG_DIR`）；hooks 安装器 / Skill 安装器 / CLI / 连接状态 / 发现去重 / 看板宿主名与图标映射全部支持 `qoder-cn`。
- 实装：备份 `~/.qoder-cn/settings.json` 后，写入 6 条 convledger hooks（SessionStart / PreCompact / PostCompact / Stop / PreToolUse / PostToolUse）、MCP 注册与用户级 Skill；原有 5 个 `enabledPlugins` 完整保留。


## 2026-11-27  模型配置页 v2：状态总览与精简排版

- 排查：本机 Magpie（用户称 MacP）已接入（`htt<path>`，`group/deepseek-flash`，免 key，`enabled/autoOn` 均 true），`llm --test` 1783ms 返回「通了」。
- 页面：顶部新增状态总览条（后端/模型/自动补账/最近测试/后台补账，最后一项直接显示「未跑过」）；两段长解释压成单行短句，原文进 `title`；接入表单改两列网格、按钮竖排；模型 chip 默认 8 个 + 展开；关于信息压成一行页脚。
- 方案与排查记录 `内部文档`；截图 `tool/out/ui-audit/settings-after.png`。


## 2026-11-27  小卡徽标 05 与「步」同字号

- 用户反馈小卡徽标里 `05` 44px、「步」18px 差距太大。按「一个放大、一个缩小、最后一样大」处理：glyph 档两者都设 32px。
- 资源升 `?v=9`；预览 `tool/out/ui-audit/badge-equal.png` 确认同字号且清楚可见。


## 2026-11-27  中景卡片文字色块对齐

- 用户反馈中景卡排版不齐、待补 chip 被裁、底脚割断。
- DOM 顺序固定为标题 → 解决 → 状态 chip 行 → 进度条 → 底脚；标题预留 60px、解决行 52px、chip 行 48px 且 `overflow:visible`，五枚 chip 两行完整显示。
- `--ch-mid` / `CH_T.mid` 同步为 300px，让底脚完整可见；资源升 `?v=8`。


## 2026-11-27  深色徽标数字可见

- 用户截图最小档黑徽标里数字消失。根因：`.fstep b { color: var(--fg) }` 的选择器比 `.stepbadge` 更具体，把字写成和徽标背景同色。
- 加 `.p .fstep.stepbadge b, .p .fstep.stepbadge i { color: var(--bg) }`；资源升 `?v=7`。


## 2026-11-27  修复工具按钮与红色错题条重叠

- 用户截图显示刷新/全局暂停压在红条上。根因：工具按钮底边约 50px，红条只从 44px 开始。
- `.alertbar` 的 `margin-top` 桌面 44→60px、窄屏 52px；红条出现时 `main` 的 padding-top 20→16px，避免下方多出空白。
- selftest 加避让断言；截图 `tool/out/ui-audit/tools-alert-fixed.png` 确认按钮与红条间有空白；方案 `内部文档`。


## 2026-11-27  最小档也保留远景小卡

- 用户先发纯黑步号截图，随后补发目标小卡图，明确要的是深色徽标 + meta + 绿点 + 一行标题 + 段支。
- glyph 档不再隐藏 `.fwhat` / `.cardmeta` / `.cardled` / `.cardfoot`；盒高 96→130px，JS `CH_T.glyph` 与 CSS `--ch-glyph` 同步；字号按世界坐标放大（徽标 44px、meta 32px、标题 40px、底脚 28px），去掉左侧完成度色带。
- `atlas.css/js` 升到 `?v=6`；selftest 加 glyph 档断言；方案 `内部文档`。


## 2026-11-27  中景待补排版收敛 + 页内图标 v4

- 用户截图中景卡的「待补综述」整句橙字换行难看，且底部还单独一枚短 chip，重复。
- 删除中景长句 `msrc pend`，完整解释进 `title`；只留一枚 `mflag` 短 chip 进 `mmeta` 状态行，与阶段/复核/段支/已证同一行。
- `app.html` 与 `manifest.webmanifest` 的 SVG/PNG 图标引用全部从 `?v=3` 升到 `?v=4`，manifest 链接本身也带 `?v=4`。


## 2026-11-27  图标清晰度修复：多尺寸 ICO + 新文件名绕开缓存

- 用户反馈桌面图标糊、小图/缩略图/任务栏仍是旧图。根因：旧 `convledger.ico` / `icon.ico` 实际只有 16×16 一帧，被 Windows 放大；`favicon.ico` 不存在但仍被引用；同名 ICO 被系统缓存。
- 从 512px 母版重新生成 `convledger-v3.ico` / `icon-v3.ico` / `favicon-v3.ico`，每个含 ///256 七帧；`setup.mjs` 快捷方式改指 `convledger-v3.ico`，`app.html` 改指 `favicon-v3.ico?v=4`，`map.mjs` 加三条静态路由。
- 重建桌面/开始菜单快捷方式前，先把两个 lnk 备份到 `tool/out/ui-audit/shortcut-backups/`；只调 `writeShortcuts()`，不跑全量 setup，不动 hooks/Skill/账本/profile。


## 2026-11-27  地图卡片对齐用户给的大中小目标图

- 用户给出三张目标截图：远景小卡深色徽标 + meta + 绿点 + 一行题 + 段支；中景两行题 + chip/进度条 + 底脚；近景三行题 + 完整分节/操作/底脚。
- `atlas.js` 三档都加 `.stepbadge` / `.cardmeta` / `.cardled`；远景与中景补 `.cardfoot`；近景保留阶段/章归属、已证摘要、原文依据、操作入口与底脚。
- `atlas.css` 新增三档共用语义，按世界坐标放大字号（远景徽标 36px、中景 26px、近景 12px），避免缩放后糊掉；`atlas.html` 资源升到 `?v=5`。


## 2026-11-27  地图卡片 v2 真机可见修复

- 用户截图里卡片仍是旧样式。诊断：hub 已吐新版 CSS/JS（`no-store`），但用户截图是**中景档 45%**，v2 的阶段归属/摘要/依据/操作入口只加在近景；且旧应用窗不会热替换。
- `atlas.html` 的 `atlas.css` / `atlas.js` 加 `?v=4` 破缓存；`buildMid()` 补待补短 chip 与分段进度条，跟近景同一套视觉语法；近景完整字段不变。
- 截图 `tool/out/ui-audit/atlas-mid-v2-fixed.png` 确认中景卡出现新 chip 与进度条；方案 `内部文档`。


## 2026-11-27  地图卡片 v2：三档递进 + 近景完整信息 + 连接质感

- 用户连续反馈原近景卡「布局混乱、没质感、太素、标题只想一行省略」，多次预览后锁定：卡片本体有质感、状态与连接线都要保留、标题支持 2–3 行。
- 三档共用视觉语法：远景小卡一行题 + 级别灯 + 段支；中景两行题 + 阶段/复核 chip + 进度条；近景三行标题 + 待补提示 + 四枚状态 chip + 四段进度条 + 阶段/章归属 + 已证增量摘要 + 原文依据 + 操作入口 + 底脚信息。
- 卡宽 300→360px、近景高 268→360px；JS `CW` / `CH_T.near` 与 CSS `--cw` / `--ch-near` 同步改，避免行距错位。


## 2026-11-27  顶部挖空：Convledger 品牌融入左栏

- 用户要求去掉「Convaledger 制作人再来一杯海星酒」那一层横条，把品牌融入页面。
- 左栏品牌区改成「图标 + 文字块」：图标旁是 `Convledger`（Allo UI + 700 字重，一次性扫光，来自 `motion-css-shimmer-001`），下方小字是当前视图名与状态。
- 窗口标题与 `DOC_TITLE` 固定为 `Convledger`，制作人署名仍保留在 meta / 说明书页脚 / CLI 帮助 / README，不丢署名。


## 2026-11-27  重做应用图标 + 左栏五处真实动态提醒

- 用户觉得旧图标（深蓝圆 + 青紫渐变气泡）与现在的冷纸白/碳黑/信号红界面不搭。换成「账本锚点」：碳黑圆角底、纸白账本气泡、石墨折线、信号红锚点，无渐变；小尺寸版简化书脊与锚钩。
- 重写 `favicon.svg` / `icon.svg` / `icon-small.svg`，用 PIL 从矢量定义生成 ///512 PNG 与多尺寸 ICO；HTML/manifest 图标链接统一 `?v=3`，manifest 底色 `#eaeaea`。
- 左栏五处提醒全部绑定真实事件：用量 `/usage.json` 变化、画像 `/profile.json` 新增、工作台 `/projects.json` 变化各出红点（seen 值存 `cl:seen:*`，只读写不删）；地图 iframe 加载出转圈、加载/error/10 秒超时都会停；运行中会话 `totals.live > 0` 出绿色呼吸点。


## 2026-11-27  冷启动不再闪全 0：空壳不渲染、不覆盖快照

- 用户真机反馈重启后先全 0、没有加载标识、过一会儿数据突然蹦出来。根因：hub 冷开返回「结构完整空壳 + refreshing」，前端把它当最终数据 render 并 `saveSnap()` 覆盖，好快照被毁。
- `app.js` 新增 `isColdShell(st)`（refreshing + totals 全 0 + hosts 为空，三条件同时成立）。
- `saveSnap()` 加冷空壳闸门，绝不把 0 写回 localStorage；无快照时 30 秒超时才照实显示空状态，不无限转圈。


## 2026-11-27  字体全面换成有实感的清晰字体（用户硬规则）

- 用户反馈大多数字体细、不实、没质感，要求全项目换掉并把「以后 UI 不用细字」写成长期规则。
- 用户点名用素材库字体：`font-allo-001` Allo Variable（OFL）。
- 新增 `tool/web/fonts.css` 与 `tool/web/fonts/allo-ui.woff2`、`OFL-Allo.txt`；`map.mjs` 静态白名单加 `/fonts.css` 与 `/fonts/allo-ui.woff2`；四个页面都引入 fonts.css。


## 2026-11-27  二次打开秒开：快照守卫修复 + 后台静默更新

- `paintSnap()` 的全 0 守卫读 `snap.st.sessions` 等顶层字段，但真实数据在 `snap.st.totals`；判断永远为 false，快照从来没被画出来，所以每次都是白板。
- 守卫改读 `st.totals`；快照升级 `cl:snap:v2`（新增 `view` / `schema`），**只读迁移 v1，不删任何 localStorage 键**；保存并恢复上次查看的 view，URL 显式 view 优先。
- 二次打开：有快照就立刻 render 上次画面、撤掉启动骨架，顶部显示「正在更新面板…」；后台静默拉数据，完成后前台直接刷新、写回快照。


## 2026-11-27  UI 第二轮：说明页铺满、左栏重做、可见加载态

- 用户看截图反馈三处：说明页像内嵌网页、左栏观感差、每次打开先变 0 且不知道是不是卡死。
- 说明书去掉 `#view-guide` 1100px 限宽与十五张白卡外壳，改成 220px sticky 目录 + 整页章节文档；左栏从 76px 图标条改成 208px 分组侧栏（工作区 / 系统），选中整行黑底 + 橙色短标记，窄屏仍收成图标条 / 顶部横排。
- 启动骨架改成与正式界面同构的整屏轮廓（侧栏 + 顶栏 + 卡片占位），中心是 hxj-library `motion-galaxy-load-green-goat-59` 三点依次缩放 + `motion-css-shimmer-001` 扫光 + `motion-css-pulse-001` 缩放；三段状态「连接服务 → 读取账本 → 铺开面板」只绑定真实 fetch / render，不做假倒计时。


## 2026-11-27  看板 UI 全面升级：用 hxj-library 的色板/界面规范/零依赖动效

- 用户要求用个人素材库把 Convledger UI 全面升级。先跑技能的两步工作流：`ui-screen` 定位 `ui-invoice-001` 账本界面稿读密度规范；`ui-motion` 逐族检索零依赖 CSS；`color` 取库内 `color-palette-minimal-tech-001`（#EAEAEA / #111111 / #D53740）。方案 `内部文档`，用户点头后才改代码。
- 看板从「灰蓝小字面板」改成「冷纸白 + 碳黑主色 + 信号绯红告警」：等高 agent 卡网格、碳黑竖条导航选中态、覆盖卡大数字、读数区分级、黑底已连接胶囊、`title` 承接细节说明；保留全部数据口径与按钮 action。
- 动效按 14 部位表逐项给结论，实际接入 3 份源码 + 1 条曲线 token（署名段写在 `app.css` 末尾）：`motion-css-shimmer-001`（启动扫光）、`motion-css-press-squish-001`（按钮按下 110ms/松手 340ms 过冲）、`motion-css-hover-lift-001`（卡片上浮）、`motion-css-easing-001`（统一缓动）。


## 2026-11-27  桌面看板版本区：自动版本号 + 有新版提示 + 一键升级

- 用户要 ORCA/KuroCat 那种「当前 0.3.0 → 有新版本可升级，点击自动安装」的效果。
- 基线 `package.json` 0.3.0 + 相对基线提交数，当前显示 0.3.50；不写回文件（避免 pull→改版本→再 pull 的循环）。
- 新增 `GET /update.json`（只读缓存、不联网）返回 current/latest/behind/canUpdate/reason；`POST /update`（ORIGIN_OK + 脏工作树拒绝）detached 跑 `convledger update`，post-merge hook 自动 upgrade；前端轮询判断完成。


## 2026-11-27  远端新版本提示（仿 ORCA/KuroCat，适配 git 仓库）

- 用户想要 ORCA/KuroCat 那种「上新版本就提示更新」。查本机证据：ORCA 用 electron-updater（`orca-updater/` 里 `current.blockmap` + `installer.exe` + `pending/`），KuroCat 下载带版本号的 setup exe（`Temp/kurocat-updates/KuroCat-5.1.3-x64-setup.exe`）——本质都是「远端版本清单 → 低频比对 → 提示 + 升级动作」。
- 关键适配：Convledger 是 git 源码仓库、升级靠 `git pull`+`upgrade`，不是安装包。
- 新增 `tool/src/remote-update.mjs`：`checkRemote` 24h 节流 + 5s 超时 + 离线静默，缓存 `out/state/remote-head.json`；`remoteUpdateNotice` 只读缓存供 brief 用（不联网）；`canFastForward` 闸门。


## 2026-11-27  规则 §15：每次更新全落点刷最新；upgrade 加第四项堵体检盲区

- 用户定规矩：「每次更新都要把所有条目、Skill、脚本全部更新到最新，不要留旧版本，否则更新不白更新了吗？还总出现功能错误。
- 真机核查发现两处旧版：deploy 水位停在 11-15；**Skill 正本停在 11-26 16:12，七家副本互相一致但都是旧版**——`upgrade --check` 三项全绿却查不出，这是体检口径盲区。
- 已补：Skill 正本写入这几天全部新功能（意图账本/两类/绕过根治/注册表/活动表/安全拦截/轮播/全落点），刷新七家副本；跑完整 `upgrade` 重启 hub + 写水位 f67d7bfd。


## 2026-11-27  错题本：意图账本治漏记 + 可解/暂不可解两类 + 绕过与根治

- 错误发生了就必须进错题本，快慢其次。前三次都在打补丁加正则，换场景又漏——根因是采集全在事后，而下载卡住/被中断/超时被杀时工具**没返回失败信号**，信号源不存在。
- **意图账本**（`tool/src/intent.mjs`，`out/intent.jsonl`）：PreToolUse 在执行前记「准备做什么」（宿主不给 tool_use_id，用 session+tool+command 哈希配对）；PostToolUse/Failure 核销；PostToolUseFailure 宿主说失败就无条件记一条，不再靠正则认措辞；Stop 扫超过 10 分钟宽限仍未核销的意图，记 `category=incomplete`（执行了但没结果）。
- 读时派生 `solveClass`（solvable/unsolved），看板错题页加「全部/可解/暂不可解」筛选页签（存 localStorage）。


## 2026-11-27  错题本：echo 吞退出码的 git 推送失败不再漏记；WorkBuddy 开 PostToolUse

- **漏记根因**（用户发现）：命令写成 `git push ...; echo "PUSH EXIT=$?"`，末尾 echo 让整条命令 exit 0；`isErrorResponse` 在"明确 exitCode=0"时不再看正文，`scanTranscriptErrors` 也只认 is_error/非零码，两道采集都漏。
- 新增 `looksLikeGitFailure`（明确的 git 网络失败措辞：fatal: unable to access / CONNECT tunnel failed / Could not read from remote / 代理  等）与 `echoedExitCode`（从 `PUSH EXIT=128` 这类回显读回真码）。
- WorkBuddy 装上 PostToolUse（通用 + Bash matcher）与 PostToolUseFailure，加上原有 4 条共 7 条；配置备份 `settings.json.bak-convledger`。


## 2026-11-26  错题本：安全拦截永不填修法，探测命令不再冒充修法

- 真机回归（Stop hook 反馈）：M002（reg.exe 被安全策略拦）被 Stop 报成「已解决：改用 for c in reg.exe …」——那条只是枚举命令在不在 PATH，根本不是修法，而且问题没解决。
- 根因两条：①`security_blocked` 昨天加了类别，但修法配对逻辑没跟着排除（只排除了 `env_transient`）；②无路径命令的 `sameFiles` 恒真 + `cmdOverlap` 重合阈值过松，探测命令共享关键词就被当修法。
- 修法：`security_blocked` 与 `env_transient` 一样 `fixedBy`/`retriedBy`/`workaround` 恒 null；新增 `isProbeCommand`（`command -v`/`where`/`ls`/`grep` 等只读探测），无路径场景不拿它当修法；真命令的小改法仍能识别。


## 2026-11-26  看板顶部：旋转圈细化成「谁在做什么」，多条轮播

- 原先顶部只显示固定文案「正在更新最新信息」，只有一个布尔 `refreshing`，看不出在更新什么。
- 新增活动表 `tool/src/activity.mjs`（`out/activity.jsonl`，派生数据不入库）：追加式、同键去重、只留最近 50 条、超 10 分钟不算「正在做」；读不到回空、不阻塞看板。
- 后台补账 `closeout-auto` 每切一个阶段（补账/块综述/收尾任务/阶段/项目记忆/用户画像）就落一条带宿主名的活动；hook 派后台循环时把 `runnerOf(sid)` 通过 `--host` 传进去。


## 2026-11-26  发现：卸载注册表作可选证据（自动、不改交互）

- 新增 `tool/src/registry.mjs`：只读 `reg query` 查 HKLM（含 WOW6432Node）/HKCU 卸载注册表，解析 DisplayName/Publisher/InstallLocation；同名条目去重。
- 设计为可选增强：`reg.exe` 被安全策略拉黑时（真机 EPERM）静默回空数组，发现功能退回原有目录/快捷方式/exe 证据，不报错、不卡住。
- 登记表候选加 `registryPatterns`：卸载表里命中产品名就补一条「注册表」证据；装在 D 盘自定义目录、删了快捷方式也能发现。


## 2026-11-26  错题本：安全拦截单独归类、写人话，不给假修法

- 安全策略拦下一条 PowerShell 命令后，错题本把错误说明里的 `can run arbitrary code (e.g. …)` 当成修法命令，显示「建议：arbitrary code (…)」并给「复制即根治」按钮。
- 新增 `security_blocked` 类别（口径收窄，只认明确的安全拦截措辞）：仍记录，但 `headline` 写「安全拦截：…（不是代码错误）」，`explanation` 用人话写清发生了什么、为什么、怎么处理（换只读手段或显式放行，不要绕过安全策略）；`hint` 恒为 null，看板不显示建议与命令复制。
- `extractHint` 收紧为反引号命令或行首/句首祈使句，排除 `can run` / `to run` 等叙述用法；真正的 `Run \`cmd\`` 仍能提取。


## 2026-11-26  发现本地 Agent：消误报、补漏报、去噪声

- 候选检测只看「目录存在」。实测 `~/.kukuai` 只有百度 skill 包（无客户端/配置/exe/快捷方式），`~/.trae-cn` 还是本工具同步 Skill 时自己写的空壳——两家没装却被报成「已发现」。候选检测升级为强证据：目录要有本体（配置文件/会话/业务子目录），纯 `skills/` 不算；库库AI、Trae 的判据保留目录但由本体证据把关。
- 登记表没有本机实际装着的桌面 Agent，泛扫只认固定根（C 盘 Program Files/AppData/home）里的会话或配置结构，装在 D 盘自定义目录的全漏。
- 已适配家的配置目录名与衍生目录（`.claude`/`.codex`/`.qodersec`/`.qoder-cn` 等）下沉到泛扫去重，不再列成「疑似新家」；Docker 按厂商容器过滤（它的 `tasks/` 是容器任务 json，不是会话账本）。


## 2026-11-26  桌面看板：架构入口换成使用说明，标版本与制作人

- 左栏移除「架构」入口；最下面新增「说明」一级页，内置完整使用说明书：它是什么、安装与启动、界面地图、账本结构、Agent 接入、日常流程、命令手册、模型与补账、档位开关、工作台与任务、记忆画像错题、数据安全、排障、升级卸载。
- 说明页、左栏署名与看板页脚标当前版本；版本由 `tool/package.json` 在 hub 出页面时注入（`{{VERSION}}`），不在页面写死。
- 功能表 `arch` 项改为 `guide`（使用说明）；自测同步：不再要求 App 壳挂架构内嵌页，改为校验说明页、版本与制作人齐全，且页面里没有未替换的版本占位符。


## 2026-11-26  错题本 P1–P4：自动采集、守卫召回与看板爆红

- 新增 `tool/src/mistakes.mjs`：项目级 `mistakes.jsonl` 追加、同指纹去重、全局 `mistakes-summary.json`、脱敏、容量保护；不改 `summaries/phases/claims/memories`。
- 新增 `convledger mistake`：列表 / `--show M001` / `--ignore` / `--resolve` / `--record <file|->` / `--stats` / `--rebuild`，全部支持 `--json`。
- hook 采集：Qoder 默认注册 `PostToolUse`；**失败调用不触发 PostToolUse**（实测），改由 Stop 扫 transcript 的 `tool_result.is_error` / `toolUseResult.exitCode` 兜底；同一 `tool_use_id` 不重复计数。


## 2026-11-25  托盘重启真正关旧窗并重启 hub

- 托盘右键「重启」不再只发 WM_CLOSE（Edge 常常不关，单实例锁把新窗口吸回旧页）：现在先停离屏热窗助手 → 优雅关窗 → 强制清掉 `app-profile` 专用浏览器进程并等它们退出 → `map --stop` 停 hub → 再开新窗口，更新代码与页面一起生效。


## 2026-11-25  薄 MCP（stdio，10 工具 + 五家注册）

- 新增 `tool/src/mcp.mjs`：stdio JSON-RPC 服务端，10 个工具（brief/find/body/steps/digest/outstanding + summarise/structure/claim/sync），底层一律 spawn 本 CLI，闸门不复制；结果默认 ≤4KB，超了明确标截断。
- 新增 `convledger mcp` / `mcp --check`；`setup --mcp` 与 `hooks/install.mjs --mcp` 注册宿主，`--no-mcp` 摘除。
- 五家注册位全接：Qoder / Claude Code / WorkBuddy（`mcp.json`）写 `mcpServers.convledger`；OpenCode 写 `opencode.jsonc` 的 `mcp`（文本级插入，保留注释）；Codex 追加 `[mcp_servers.convledger]`（本机无 CLI，**投递未实测**）。


## 2026-11-25  错误守卫 R2（台账 + 匹配 + CLI）

- 新增 `tool/src/guards.mjs`：项目表 `out/projects/<键>/guards.json`、用户表 `out/user/guards.json`；签名去重、单项目 ≤50、fix/匹配/锚点闸门，一条不过整批不写。
- 新增 `convledger guard`：list / `--put` / `--retire` / `--promote` / `--hit` / `--avoided` / `--report` / `--match`；同签名 ≥2 个项目才晋升；`prefs --guards auto|off` 是机器级开关。
- 匹配口径：tools / pathGlobs 是约束，commandPatterns / keywords 是 pre 触发器，post 另需命中 symptom；显式带编码的安全命令不误报。


## 2026-11-25  功能注册表与看板功能区（R1）

- 新增 `tool/src/features.mjs`：看板「功能」区的单一数据源，25 项按 账本 / 记忆 / 接入 / 界面 / 运维 分组；`state()` 只读小文件，单项故障只标自己。
- hub 新增 `GET /features.json`：请求时计算、不走 8 秒应用快照缓存，新增/删减下一轮轮询即反映。
- 看板新增「功能」面板；导航与看板分区补 `data-feature` 标记。


## 2026-11-25  文档同步（发现 v2 落地后）

- `内部文档`：各轮 PRD 份数 22 → 26，索引补 `内部文档-discovery-v2.md`；「明确不做」补一条「不做 MCP 形态，对外只暴露一个 CLI + 一份 Skill 文档」。
- `内部文档` 追加「发现口径 v2」一节；`tool/内部文档` 的发现那条改成登记表 + 受控泛扫口径；`内部文档` 旧「发现与候选表」节加指向文末「发现口径 v2」的说明；`内部文档.md` 加「已被 v2 取代」说明；`src/discover.mjs` 头注释同步；`CHANGELOG.md` 行尾统一 CRLF。
- `convledger-改进清单.md` 追加「§8 进度与已定决策」：O1 已落地、N1（MCP）已定不做、发现项 v1/v2 状态与下一步。


## 2026-11-25  发现 v2（登记表 + 受控泛扫 + 接入分级）

- 新增 `tool/src/agents.registry.mjs`：发现与接入的**单一数据源**（5 家已适配 + 11 家只发现）。
- `tool/src/discover.mjs`：候选行带 `confidence` / `access`；新增受控泛扫 `scanHosts()`——只扫宿主根一二级，必须命中强证据（非空会话账本目录，或宿主配置结构 + 自己的可执行），先按负判据剔掉缓存目录 / 别人树里的组件 / 安装器遥测；登记表没写但盘上有的家列成「疑似新家」等确认。
- 泛扫不再跑在看板请求路径上（本机实测 ~1s，曾把 `/atlas` 拖回根）：默认先回上次结果、后台补扫，按宿主缓存 5 分钟；`discover({ scan: 'now' })` 主动重扫。


## 2026-11-25 · 发现本机的 agent：已适配的一键接入，没适配的只报不接

- 新增 `tool/src/discover.mjs`：`ADAPTED`（已适配 5 家）+ `CANDIDATES`（只发现的家，16 条候选）
- 看板「本机 agent」区新增**发现**：已适配 5 家仍是卡片（一键连接 / 修钩子 / 装 Skill / 断开）
- `status.mjs` 快照新增 `discovered`；`map.mjs` 的 client 白名单改为引用 `ADAPTED`，不再各写一份。


## 2026-11-25 · 零前台：当前对话不再被补账 / 收尾 / 画像占用

- 新增档位 `foreground`（`off` / `on`，**默认 `off`＝零前台**；三层可覆盖：会话级 > Agent 级 > 机器级）：没接模型后端时，hook 不再把补账 / 收尾 / 画像派给当前对话，欠项留着（`convledger outstanding` 可查）；接了模型后端仍由后台 `closeout --auto` 静默补。
- `convledger prefs` 的帮助、回执与 `--host` / `--session` 分支都带上前台档位。
- 看板「本机 agent」每张卡片新增 `前台` 下拉（现为 零前台 / 自己补账 / 前台补账，按 Agent 覆盖，默认落点零前台；旧名「允许派活」已改名，值 `on` 不变）；服务端 `/prefs` 与 `writePrefs` 原样接住，无需改动。


## 2026-11-16 · 块详情逐段展开：一句提问里的多个内部步骤不再只剩开头

- 画布右栏点开一块时，若这一块含多段（一次提问后 Agent 连着干了很多步），新增「这块里的 N 段」清单：每段一行，给段号、一句话、时间段、动了哪些类别/几个文件、报错与留问标记；点段号跳到该段详情。
- 切块口径不变：块仍按真人提问/压缩点切，步号、阶段、综述都不受影响；清单只展开已有段，不新造步。


## 2026-11-16 · 接本机 Magpie：回环网关免 key，列为内置端点

- `convledger llm --magpie` 一键接本机 Magpie 网关（`htt<path>`）：不需要 API key，直接读它聚合的模型目录；模型名按 `provider/model` 原样保留。
- 设置页「接入新的 Key」新增「接本机 Magpie」按钮；填回环端点（127.0.0.1 / localhost）也可以不填 key 直接接上，钥匙串里标「本机免 key」。
- `--key sk-magpie-…` 探测时优先试 Magpie，避免被前面的本机转接器抢答；Magpie 的超时按慢后端分档（chat 120s / test 60s）。


## 2026-11-15 · 设置页显示 Key 的真实可用性与后台补账状态

- 设置页「已存的 Key」顶部新增状态块：最近一次真实调用（成功/失败、时间、耗时、用途、模型、错误）、后台补账是否在跑（锁心跳）、上次补账写入几项/失败项、累计调用次数。
- 每条 Key 的当前模型标「模型可用 / 调用失败 / 未测」，模型清单上的小圆点同样只认实际调用结果；模型清单来自端点自报，没调用过不冒充可用。
- 每次 `chat()` 与 `llm --test` 都把结果写进 `tool/out/store/llm-status.json`（key 一律脱敏、不进版本库）；后台补账按阶段标注用途（块综述 / 收尾任务 / 阶段 / 项目记忆 / 用户画像）。


## 2026-11-14 · 托盘单击即出画面，右键换成现代圆角菜单

- 托盘右键不再用 WinForms 的 `ContextMenuStrip`（系统旧式方角菜单），改为自绘圆角面板：Segoe UI 字体、悬停胶囊、Fluent 图标、退出用危险色，带外侧阴影；位置跟随光标并夹在工作区内。
- 单击托盘图标直接把已有应用窗恢复并置前（Win32 `ShowWindowAsync` + `SetForegroundWindow` + `AppActivate`），没有窗口才启动新窗；不再依赖 `convledger app` 的启动锁去「顺带聚焦」。
- 托盘脚本保持纯 ASCII，中文菜单项由码点生成，避免 PowerShell 5.1 把无 BOM 文件读成乱码。


## 2026-11-14 · v0.3.0：多条 Key 分卡片，每条带自己的模型与思考深度

- 设置页「已存的 Key」改成一张 Key 一张卡片：归属、端点、脱敏 key、模型数、当前模型都在卡头；下面直接列这条 Key 自己的模型，点模型即切到该 Key 的这个模型。
- 每条 Key 可单独「使用这个 / 测 / 删」；测连通只借这条 Key 自己的配置，不切换当前 Key。
- OmniRoute 这类自动路由的 Key 标「自动路由」，不用选模型，只展示 auto 通道，具体提供方模型收进「其它模型」。


## 2026-11-14 · 适配 OmniRoute：auto 路由、120 秒超时与免重贴换模型

- 接 OmniRoute 时默认模型改为 `auto`（它自己的路由通道，会按当前已接通的提供方选路并在失败时回退），不再按 `flash/mini` 字面挑中需要 Devin 沙箱或 zcode CLI 的桥接模型（`dva/…`、`zc/…`）。
- `/v1/models` 只收能聊天的模型：带 `type: image/audio/embedding/video` 或 `output_modalities` 不含 `text` 的条目被过滤，模型目录上限从 200 提到 2000；设置页显示真实模型总数。
- OmniRoute 的测试与补账超时放宽到 120 秒（其它后端仍是测试 30 秒 / 补账 90 秒）。


## 2026-11-14 · v0.2.0：版本号、`--version` 与版本规则

- 工具版本从 `0.1.0` 提到 `0.2.0`。`v0.1.0` 之后的功能批次（模型接管补账、按 Agent 装、应用窗与托盘、记忆/阶段/章）统一归到这个对外版本，不再让版本号停在首版。
- `convledger --version`（或 `convledger version`）打印当前版本；`--help` 首行也带版本，和 `tool/package.json` 同源。
- 规则写进 README：**对外功能批次走小版本（0.1 → 0.2），修 bug 走补丁号（0.2.x），接口稳定之前不进 1.0**；`package-lock.json` 同步。


## 2026-11-14 · 公开仓切换为 PolyForm Shield 1.0.0

- 公开仓 `zhl110/convledger` 的 `LICENSE.md` 换成 PolyForm Shield 1.0.0，并写 `Required Notice: Copyright (c) 2026 再来一杯海星酒 (zhl110)`；README 许可段与 `tool/package.json` 的 `license` 字段同步。
- 新增私有 `PUBLIC-LICENSE.md` 作为公开许可正本；`PUBLISH.md` 增加「发布时用 `PUBLIC-LICENSE.md` 覆盖 `LICENSE.md`」的清理步骤与检查项，避免下次同步把公开许可冲回旧条款。
- PolyForm Shield 是源码可见许可（允许免费使用、修改与非竞争性分发，禁止提供竞争产品），不是 OSI 开源许可；GitHub 侧把 `license` 归为 `Other` 属预期。


## 2026-11-14 · 资产署名：制作人 再来一杯海星酒

- 应用窗标题固定为「convledger · 制作人 再来一杯海星酒」；左栏、看板页脚、设置「关于」、会话库页脚也带署名。
- 各网页 `<title>` 与 `author` meta、README、LICENSE、`package.json`、CLI 帮助与托盘提示统一写「再来一杯海星酒 · GitHub zhl110」。
- 新增署名一致性断言：应用标题、左栏、CLI、README、LICENSE、package.json 与四个网页 meta 同源。


## 2026-11-14 · 桌面应用窗卡在启动页：门禁钥匙不再随 hub 退出丢失

- hub 的 10 分钟人走灯灭退出时只删 `out/hub.json` 进程记录；门禁 token 改为单独落盘 `out/hub-token` 并优先复用，重启不再换钥匙。
- 带 `?k=` 的响应在 cookie 与当前 token 不一致时刷新 cookie：老窗口里残留的上一任 token 不再挡住 `/app.js`，页面不会停在启动页。
- 启动页 15 秒后显示「连接超时 · 关掉窗口重开」，不再无声转圈。


## 2026-11-14 · API Key 全面接管补账（收尾/题名/阶段/记忆/画像）

- 接了模型后端后，Stop hook 不再向宿主派「后台收尾 / 后台补账 / 后台画像」：`closeout --auto` 现在按轮覆盖块综述、任务题名、sync 收尾（任务/事件/候选/处置）、阶段说明、项目记忆与用户画像；每类落盘仍走各自的 `--put` 闸门，闸门被挡就把错误退回模型修一次，两次不过如实记失败。
- 模型明确「没有合格证据」时输出空数组：不调用写入口、不编条目，结果文件记 skipped。
- 纯版本升级（fast-forward、本地无源码改动）只做 `upgrade --check` 三项 ✓ ＋ hub `/health`；全量自测只在改过 `tool/src` 或 `tool/test` 时跑。


## 2026-11-14 · 画像场景扩成多轴并随记忆落盘

- 项目记忆与用户画像新增可选 `scenes` 多标签：活动/阶段（`plan` `research` `design` `build` `test` `review` `deliver` `operate` `closeout`）、产物/领域（`ui` `web` `graphic` `docs` `data` `code` `arch` `tooling` `config`）、互动/习惯（`tool-choice` `workflow` `scope` `feedback` `quality` `pacing`）、环境（`local` `multi-agent` `host` `project`）以及 `general`。
- 选择顺序：条目自带 `scenes` 命中优先；旧条目没有标签时按维度兜底；关键词命中仍可跨场景补条目；项目规则不按用户场景过滤。
- `memory --digest`（项目与画像两类素材）提示可选 `scenes` 与合法枚举；`memory --put` 校验未知场景，整条拒绝。


## 2026-11-14 · 用户画像按当前任务选择注入

- 用户画像仍全局一份（`out/user/memories.json`），但 brief 不再固定只注入前两条：先保底 `验收 / 边界 / 反馈`，再按当前场景（界面 / 文档 / 测试 / 收尾 / 交付等）映射到约束维度挑相关条目；最多 2 条项目规则 + 5 条用户画像。
- 选择用「关键词命中优先 + 场景维度兜底」双通道：关键词命中能跨场景补条目，没命中时再按场景维度选；不再只靠关键词，也不把整张画像表塞进上下文。
- Qoder、CLI brief 与 OpenCode brief 共用同一套选择逻辑。


## 2026-11-14 · 补账素材去噪：工具回执与系统提醒不进记忆

- `sync --prepare` 的材料单元只保留真人原话、assistant 结论和写/改类调用摘要；工具回执、读/搜/运行类调用、系统提醒、attachment 与控制记录不再进入补账素材。
- 收尾提示改为分别报告原始行数、真人消息、写/改动作、其它工具调用、工具回执、控制/附件和过滤后的有效素材单元；不再把原始 JSONL 行数称为「新记录」。
- 以一段 1668 行原始区间实测：素材单元 689 → 102，素材 token 37.5k → 14.3k（约 −62%）；系统提醒/附件 4.4MB 本来就不进 material units，现在也不再按「新记录」计数。


## 2026-11-14 · 工作路线图改成运行时路线

- 架构页「工作路线图」不再展示本仓 PM/PT 设计任务，改为 Three.js 三维运行时路线：宿主会话/事件 → 源日志 → 适配切段 → 结构账本 → 模型外挂表 → 读面 → 收尾闭环；hooks brief 注入、refresh worker、sync/export 画在对应节点上。
- Three.js 作为本地 vendor 文件随仓库分发（`tool/web/vendor/three.module.min.js`，MIT），不装 npm 包、不访问 CDN。
- 移除 `/architecture.json` 与页面内嵌的项目任务快照；项目任务仍只在项目工作台看。


## 2026-11-14 · 桌面主窗关闭后缩成系统托盘图标

- Windows 新增 `tool/tray.ps1` 托盘助手：应用启动后在通知区域常驻 ConvLedger 小图标；关掉主窗后仍留在这里。
- 用 `NotifyIcon` + `ApplicationContext` 保持消息循环，没有可见窗体也不会自己退出；不引入 Electron。
- 助手由 `convledger app` 经 `cmd start` 拉起，能活过启动器退出；用命名互斥量保证只存在一份。


## 2026-11-14 · 架构页默认展示运行链路

- `/architecture` 默认视图从八层模块图改为「运行链路」：宿主原文 → 适配/切段 → 结构账本 → 模型外挂表 → 读面 → 项目闭环；底部单列逐字归档、后台 worker、闸门三条支撑。
- 主干卡片可点，直接下钻到「模块明细」对应模块并打开右栏职责；「工作路线图」保留为第三个 tab。
- 窄屏隐藏品牌副标题与搜索，tab 不再竖排；默认链路在 720px 两列、宽屏一行铺开。


## 2026-11-14 · 收尾/补账分档；开关放进本机 Agent 卡片

- `closeoutCadence` 与 `summaryCadence` 彻底分开：收尾按真人回合数（each / every5 / compact），补账按缺综述的块数（each / every5=缺 5 块 / compact）；`compact` 时收尾任务改在压缩边界交出去。
- 看板「本机 agent」每张卡片里直接选收尾/补账；画像、建账留在看板顶部；模型配置页保持原样。
- 移除内置 `workbuddy → compact`：WorkBuddy 不再被写死压缩时，默认跟机器级，需要时自己在 WorkBuddy 卡片里改成压缩时。


## 2026-11-14 · 去掉 Electron 壳，桌面窗回到 Edge/Chrome 应用窗

- 用户明确否决 Electron 壳（有 bug）：移除 `tool/app/`、`electronApp()` 与 CLI 的 Electron 分支、`electron` devDependency 和 lockfile 条目；桌面入口回到 Edge/Chrome 的 `--app` 应用窗，项目运行时依赖仍为零。
- 任务栏/窗口图标继续由 `/favicon.ico`、`/convledger.ico`、`/manifest.webmanifest` 免票提供；浏览器 Web 入口仍 403，只认带 token 的桌面应用窗。
- 修 Edge 桌面快捷方式复发：专用 profile 首次启动时 Edge 会生成「Microsoft Edge」快捷方式（`--source-shortcut-location=desktop`，真机复现）。


## 2026-11-13 · 补账总闸：设置页一个开关，关了 LLM 与 Agent 都停

- 这是补账**总闸**——
- `llm --on / --off`：同一开关的命令行等价。
- `POST /llm {enabled}` 与 `setEnabled()`：只翻开关不动 key；「关」永远可用，「开」在没接模型时明确拒绝。


## 2026-11-13 · 补账优先级：接了模型就后台静默补，Agent 退出

- 后台补账循环。每轮 `outstanding → 分批（复用既有策略）→
- `closeout-<sid前8>.lock`，10 分钟过期——防双份循环并发写一本账，进程崩了也不永久卡死。
- `summariseFor` 开头认模型后端，接了直接


## 2026-11-13 · 设置页：在软件里直接填 API key

- 填一个 API Key 点「接上」即可，不用开终端。端点留空时由工具拿这个 key
- 直接取它写在本机的 key 与 `127.0.0.1:41980/v1`，不用手抄。
- 发一条 16 token 以内的请求，回显耗时与 token 数；失败按「key 不对 /


## 2026-11-13 · 工具可以自己接模型了：只给一个 API key

- 补账不必再借宿主的 Agent。只给一个 API key，工具拿它逐个探候选端点
- `llm --bridge`：直接读本机 OW Bridge 的 `api-key`（`%APPDATA%\Buddy Bridge\api-key`）并探
- `llm --key <k> --base-url <url>`：接任意 OpenAI 兼容网关（Magpi / OpenRouter / 本地 Ollama /


## 2026-11-13 · 长历史按片建账，主线程不再扫全库

- `build()` 改为按片——首片只解析尾部 256KB，`catchup` 每轮往前补一片，段 id 用全文件绝对行号保证旧段不改名。
- `status`／`sessions`／`projects`／`usage`／`project` 全部搬进懒起 worker + 单飞缓存，主线程只回缓存并标 `refreshing`；`/health` 不碰磁盘，恒 <1ms。
- 宿主进程探测在 worker 线程会同步阻塞到连 5s 超时都触发不了，status 任务永远算不完、看板永远空白。


## 2026-11-13 · 补账档位可分层设置，WorkBuddy 默认「压缩时才补」

- 档位按 **会话级 > Agent 级 > 内置宿主默认 > 机器级** 逐字段解析。
- 欠账 ≤8 块一次补完；长会话本轮只补**最近 3–4 块**，再往前的每轮往前补 1 块；提示明写「不要一次把所有缺块都补上」。
- Stop 一个都不派，只在压缩边界随简报把该补的档列一次。原因是它在 WorkBuddy 里属「当前对话内的团队成员」，会让回答结束还挂着占前台。


## 2026-11-13 · 没补综述的块显示原话截断，「待补综述」标注保留

- 没写模型综述的块，标题改为这一块的**真人原话截断**，不再落成「待补综述」占位、也不留空；有综述仍用综述题，没有原话才退回按产物/结构派生。
- 卡片来源行、卡片 chip、右栏说明、顶栏计数。「待补综述」不再当标题，但读者仍能看出这块还没写综述。
- 右栏「我的要求」直接给原文截断（不空着），下方注明补完会自动替换。


## 2026-11-13 · 安装改为按 Agent 选装，每家一个独立脚本

- 只装指定那一家，其余标「不装」；交互模式列出现有 Agent 让用户挑；未知 Agent 明确报错并非零退出。
- `install-qoder`／`install-claude-code`／`install-workbuddy`／`install-opencode`／`install-codex` `.cmd`，各一行委派 `--client <agent> %*`（额外参数如 `--check` 也转发）。
- `install.cmd` 无参时改为先问装哪个（`setup --choose`），不再一键全装。


## 2026-11-13 · 装完不常驻，App 加全局暂停

- 装完只打印「hub：未启动（默认不常驻，装完不占后台内存）」，要起加 `--hub`；`--no-hub` 语义保留。
- 暂停是全局开关，只有用户主动启动才解除。
- 暂停期间宿主事件与自动升级不再把服务拉起来。


## 2026-11-13 · 宿主崩溃后的残留实例自动清理；Electron 壳去掉同步阻塞

- `ensureHub` 从 `spawnSync`（最长卡 60s）改为异步 + 8s 超时，超时先开窗让页面重试；`window-all-closed` 后补 5 秒 `app.exit(0)` 硬退兜底，避免留下没有窗口的僵尸主进程。
- Electron 分支加 15 秒防连点标记。
- `summarise --put` 原先无条件从源重建整本账（23MB 需 1562ms），改为乐观校验 + 失败重试——历史块的锚点 hash 不随源增长而变，只有尾块段列表会变。


## 2026-11-13 · 停掉卡死的常驻工作台，加载纪律收敛

- 新增本机暂停标记 `tool/out/HUB-PAUSED`：宿主事件 `ensureHubFromHost` 与拉代码后的 `upgrade` 都读它，暂停期间只停旧服务、不新起；删标记即恢复。
- [`内部文档.md`] 默认档位口径与 `prefs.mjs` 对齐成 `autoBuild:off`（文档原写 `active` 默认，与代码已不一致）。
- [内部文档.md §13]：只处理当前对话、长历史按轮补、主线程不扫全库、常驻服务由显式命令启停，用户本轮新增规则原话入档。


## 2026-11-13 · 宿主状态改为机器可读单一源，堵住「只有两家能用」的旧口径

- `host-caps.mjs` 每家加 `status`（三档）/ `gaps`（还差哪段没取证）；`convledger caps` 首行打印权威状态摘要、每行打印状态与缺口，`--json` 输出 `status` / `statusLabel` / `gaps` / `statusSummary`。
- selftest 新增状态单一源守卫：能力表 / HOSTS 一页表 / 每家节状态行 / SKILL 正本与五家已装副本 / `caps` 输出五处必须一致；活跃文档出现过期结论、状态回退或副本不同步即报红。
- HOSTS 顶部、CHANGELOG 头部、README、SKILL 正本与五家副本统一口径：**Qoder / Claude Code / WorkBuddy / OpenCode 已验证，Codex 未实测**。


## 2026-11-13 · 派活踩坑复盘入档：五家特质、出处与防再犯闸门

- [`内部文档`] 新增「五家的脾气」横向对照（运行环境、能给什么后台、该用哪档、一句话记住）与「派活入口必须先核实」复盘：同型错误两次——WorkBuddy 抄 Qoder 的会话工具 → 空指令退化成同步子代理堵主线；Claude Code 写 `Task` → 2.1.x 里那是任务表工具。
- `convledger caps` 每行多打「出处」，`--json` 出结构化表（含 evidence 与警告）；缺出处、缺真机证据、缺后台参数、命中证伪入口都会点名。
- [`内部文档.md`] 第 12 条、[`tool/内部文档`](tool/内部文档) #12 落成纪律与反模式。


## 2026-11-13 · Claude Code 补齐真机派活：改正工具名，闭环验到「后台不堵主线」

- 能力表 `claude-code` 的派活工具从 `Task` 改成 **`Agent`**，补上 `run_in_background: true`。
- `dispatchFor` 的异步子代理文案补上「半路倒了或权限被拒，别在主线重试，欠项下一轮再提」。
- 主会话调 `Agent(run_in_background:true)` → `Async agent launched successfully`；主线 11s / 4 turns 回复 `dispatched`，后台 `local_agent` 22s 后写出探针文件并 `task_updated(completed)`。


## 2026-11-13 · Claude Code / OpenCode 真机实测：修掉两处不完美

- hook 的 `scanRoots()` 不再手写 Qoder/WorkBuddy 两个根，改为复用 `src/project.mjs` 的 `sourceRoots()`（与 CLI 的 `ADAPTERS` 同一份清单）。
- 开场时源太短、build 认不出 runner 而没建成账的会话，Stop 补建一次（`late-build`）再判，一轮短会话不再白过。
- OpenCode 插件跨实例重复派活：后台 service 与每个 TUI/CLI 各加载一份插件，进程内 `Map` 挡不住同一事件被派两次，且节流只写在「closeout 无文本」分支。


## 2026-11-13 · 拉完代码自动升级：两台各自 pull 都自己到位

- `tool/hooks/git-post-merge.mjs`：受版本控制的 post-merge 目标脚本。
- `convledger on` 新增 `git` 一层装转发壳，`convledger off` 对称摘掉。
- 宿主补起从「仅 SessionStart」放宽到所有宿主事件：Agent 命令会话里 `upgrade` 起的新 hub 会被会话清理带走，下一个 `PostToolUse`/`Stop` 就从宿主侧补回（宿主不在那个会话组）；非开场事件只兜「进程没了」，不每回合扫源码。


## 2026-11-13 · 代码更新后一键同步工具状态（upgrade）

- `convledger upgrade [--check] [--port N] [--json]`：拉新代码后把本机工具同步到最新——比对代码 HEAD 与 `out/state/deploy.json` 水位、五家已装 Skill 副本与正本、常驻 hub 启动时间与源码面最近改动；落后时同步副本、重启 hub、登记水位。
- 开场 brief 在版本落后时注入一行可行动提示（`tool/src/upgrade.mjs` 只做文件判断，不联网），压缩后第一跳就能看到；升级完成后提示自动消失。
- 宿主 `SessionStart` 顺手确认工作台还在：`upgrade` 若在 Agent 的命令会话里重启 hub，那个子进程会随命令退出被会话清理带走；由宿主侧 hook 派生一个加载最新代码的常驻进程补上。


## 2026-11-13 · Token 用量看板：总量、每会话、每次注入；未上报不记 0

- App 壳新增「用量」入口（`/app?view=usage`，会话库顶栏同址）：**只算 Agent 使用本工具的用量**——后台收尾／回填上下文／工具回合三类，普通对话不计；按 agent 汇总；每个用工具的会话分组（默认 4 条可展开、可搜索）；每次注入列出回填后首个调用的真实用量；CLI 回读只给文本体积估算。
- `convledger usage [--json] [--refresh]`，`GET /usage.json`，旧地址 `/usage` 302 到用量视图。
- 增量缓存 `out/usage-cache.json`：按文件 size/mtime/已读偏移/去重键只补新行；删缓存可从宿主日志全量重建。


## 2026-11-13 · brief 注入先保最近一程：章太多时不再把尾部整段截掉

- 核验发现：会话写到 31 章后，`brief` 全文约 2656 tok，hook 按 2000 tok 硬顶从尾部裁——**恰好把最后一章七格、协作画像、查法、项目任务全裁掉**，只剩章列表。
- 改为预算感知：先保留尾部（最后一章七格 + 其阶段 + 未成章/尾段 + 请求 + 协作 + 查法）与 head/current，再把剩余预算用于章列表；装不下就从最旧的章省，并如实写「…前面 N 章省略（handoff all / brief --chapter n）」。
- hook 与 CLI 先算出项目任务行的预算再交给 `briefText`（`reserve`），保证「brief + 项目行」合计不超过 1800 tok，hook 的 2000 硬顶不再触发。


## 2026-11-13 · 导出统一收进工具目录，不再往每个项目里塞 convledger-export

- `convledger export` 的目标从 `<项目>/convledger-export/` 改为工具自己的派生目录：`tool/out/exports/projects/<项目名>--<项目键>/`（`PROGRESS.md`、`USER-PROFILE.md`、`INDEX.md`、`archive/`、`sessions/`）；跨项目总索引仍在 `out/exports/INDEX.md`。
- 旧位置的导出不会丢：下一次导出会先把旧目录**原样复制**到新位置（不删旧目录）；`convledger export --migrate-legacy [--all] [--dry-run]` 可显式搬走并删除旧目录。
- 记忆写入后的自动刷新、`--all`、`--check`、`--list` 全部走新位置；手写同名文件仍不覆盖（`--force` 才覆盖）。


## 2026-11-13 · 合入另一台机器的改动后：修两处 Windows 假红与窗口显示

- frontmatter 正则只认 `\n`，Windows 检出成 CRLF 就判「不是 YAML frontmatter」。
- 夹具取的是本机活会话前 480 行，段数会随会话增长；断言却写死「5 段」。改为按夹具实际切出的段数取期望值（夹具仍要求 ≥5 段、S05 存在）。
- `show:false` 等 `ready-to-show`，在这台机器的 GPU/驱动组合下该事件没触发，窗口一直隐藏。


## 2026-11-12 · OpenCode 走 `plugin` 档：插件自己派活，agent 完全不用管

- 能力表加第五档 `plugin`：由宿主插件自己开后台会话派活，**agent 不做任何事**（再派一次只会多开一段重复会话，所以文案明确写“你不必做任何事”）。
- OpenCode 从 `none` 改成 `plugin`。它的插件本来就有这套能力：`ctx.session.create({directory})` → `switchModel`/`switchAgent` 抄源会话 → `ctx.session.prompt(sessionID, text)` → `internal --add/--set` 登记复用（封顶一段），prompt 头带 `[convledger-internal]` 哨兵防递归。之前只是没登记进能力表。
- **`closeout` 在“素材都分析完”时直接 skip**，于是综述/阶段/记忆归纳的欠项永远没人补——OpenCode 不走 Stop 事件，这是它独有的死口。


## 2026-11-12 · 最后一项也查清了：夹具源含哨兵，被当成「自己派的后台会话」静默退出

- 该用例的源改用合成会话（`synthLines`），天然不含哨兵。


## 2026-11-12 · 核实结果：记忆层那四项不是产品 bug，是夹具的假设过期了

- `68` 报 `Cannot read properties of undefined (reading 'contentHash')`，栈指向**测试自己的 `segHash()`**（`selftest.mjs:3633`），不是产品代码。
- 夹具写的是「校准会话前 240 行 → 5 段，S01/S05 有真人原话」。实测：**前 240 行现在只切出 3 段**（S01–S03），S05 根本不存在 → `find(...).contentHash` 崩。
- 改成 480 行确实够 5 段，但紧接着暴露更深的事实：**那段源整份 14 段，0 段有中文真人原话**（S01 是英文 "This work was delegated…"，其余是 Bash 回执）。


## 2026-11-12 · A 类假红清完：测试不再绑在「这台机器那段会话」上（15 项 → 5 项）

- **块综述层 / 阶段层 / 章层 / 收尾检查** 四个用例以前直接拿默认机器上的那段会话当样本，断言写死它的特征（某块恰好有 ≥16 字中文原话、主线 ≥60 步、前 240 行里恰好有真人消息）。
- **已证增量**那条「本会话应至少 3 条 verified」删掉——那是校准会话的期许，别的会话不该因此变红。
- **校准三项**（第 17 轮六路扇出、第一次压缩的位置、手工核对的总量表）改为 `{ skip: ... }` 显式跳过，理由写在用例里：它们钉的是某一段特定历史会话，那段还在长；要恢复只有一条路——把 jsonl 冻结成夹具并让 `CALIBRATION` 指向它。


## 2026-11-12 · 实测：WorkBuddy 后台子代理不会被回合结束回收（`subagent-async` 成立）

- 派发 `Agent(run_in_background: true)` 后**立即返回**，当前回合继续可用——"占住主线"在派发这一层不存在。
- 子代理 `sleep 150` 后写文件：`startedAt 19:32:25` → `wroteAt 19:35:07`（154 秒），全程**没有用户输入**，即宿主回合早在 19:32:40 就结束了，它仍自己活满全程并落盘；事后无残留进程。
- 结论：WorkBuddy 的 `channel: subagent-async` 成立，"回合结束就回收子代理"的担心不成立。


## 2026-11-12 · 派活方式从「代码里写 if」改成「能力表」：新增宿主只加一行

- 新增 `src/host-caps.mjs`：宿主派活能力表 + 四档通道 + 文案模板。
- 通道只有四档，语义由工具定：`session`（独立后台会话，最好）/ `subagent-async`（异步子代理，占进程不占上下文）/ `subagent-sync`（同步子代理，会堵主线，默认不给）/ `none`（不派，欠项留到下一轮——agent 直接结束本轮也是正确结果）。
- `out/host-caps.json` 覆盖默认表：改哪家写哪家，没写的继续用默认；未知通道不认、坏文件回落默认表。


## 2026-11-12 · 记忆归纳从「文档规则」变成「代码判定」：三层增量触发落进 outstanding／收尾／项目页

- `cost.mjs` 三个阈值常量：`MEMORY_PROJECT_LESSON_DUE=8`、`MEMORY_PROJECT_SESSION_DUE=3`、`MEMORY_USER_SESSION_DUE=8`。
- `profile-auto.mjs` 新增 `memoryDue(root, key)`：判「自上次归纳以来新增了多少」——项目记忆数带 `lesson` 的块与新会话，画像数新会话。
- 落到三处，都不新增交互成本：


## 2026-11-12 · 规则先行：记忆三层各按增量触发，不按日历（实现待做）

- `内部文档.md` 新增 §十二「节奏」：把记忆拆成三层的规则写死——块经验（综述的 `lesson`，一个块一条）、项目记忆（`进度/经验/规则/探索`）、用户画像（跨项目、≥2 会话证据）。
- 启动阈值：项目记忆 新增 ≥8 条带 lesson 的块 或 ≥3 个新会话；用户画像 新增 ≥8 个会话。
- 成本基线一并记进文档：110 条 lesson 全量 2,993 字（≈2k tok）、两种 `memory --digest` 各 11.3 KB（≈4k tok）——**瓶颈是时机不是成本**，不许拿省 token 当不更新的理由。


## 2026-11-12 · 画像不再只是「存着」：随 brief 一起注入，当协作规则用

- 从两张记忆表里挑 2–4 条，跟着压缩后第一跳一起注进上下文。以前画像只存在 `out/user/memories.json` 里，agent 得主动 `memory` 才读得到——等于攒了不用。
- 挑法：项目表优先（那些规则本来就是在这个项目里攒的，取 `class=规则`），用户表补「怎么配合他」那几类（`验收 / 边界 / 反馈 / 分工 / 目标` 按此优先级）；**同一维度只取一条**，否则两条同类会把别的维度挤掉。
- 只读两个 JSON 文件（`out/projects/<键>/memories.json`、`out/user/memories.json`），不走 `buildContext`——后者要把 store 里几千本账全读一遍，那是 `put` 时才付得起的代价，不能放在每轮注入里。


## 2026-11-12 · 补账指令改成批量：一次取材、一次写、一次落盘

- 派发文案写的是 `digest --block N`（单块），于是每块都走一轮"模型往返 + `summarise --put`"。
- 现在指令改成：`digest`（不带 `--block`，一次拿到这批全部缺块素材，单块素材只有约 700 字节）→ 一次写成 `{"blocks":[…]}` → 一次 `summarise --put -` 落盘。
- 同一口径清掉另外三处逐块引导：`outstanding` 的「补法」行、项目页「经验 0 条」的空状态、SKILL.md 的工作流与命令说明（顺带把「画布顶栏两个档位」更正成三个：补账 / 画像 / 建账）。


## 2026-11-12 · 派活文案按宿主分流：WorkBuddy 不再被要求用 Qoder 的接口

- **补账/画像的派发指令写死了 Qoder 的工具名**（`create_chat_session` / `send_message_to_chat_session`）。
- 现在按会话来源（`ledger.runner`）分流：Qoder 保持原样；**WorkBuddy 明确用 `Agent` 工具 + `run_in_background: true`，并写「派出去就结束本轮，不要等它、不要读它的返回」**；其余宿主给「有后台会话就用、只能子代理就异步、两样都不行就直接结束本轮什么都不做」的出口——以前没有出口，agent 只能在本对话里硬做。
- 真机 hook 直喂 stdin（runner=workbuddy）：reason 里已是 `run_in_background: true` 与「不要等它」。


## 2026-11-12 · 新机器接入不再把历史全建一遍：只建你正在用的那一段

- **`setup` 默认建账范围：最近 20 段 → 0 段历史**。以前新机器接入会按写入时间把最近 20 个会话全建一遍，但一台真实的机器上有 2900+ 段会话、1.6GB 源，「接入就把历史跑出来」既跑不完也挤占机器。现在默认只认**你此刻正在用的那一段**：已有账本就报已有，没有就只建它；历史一个都不碰。要历史用 `--build N` 或 `--all`，显式说。
- hub 起来后不再在后台 sweep 建账，只在你打开某段会话时建那一段。想恢复活跃集/全量，在画布顶栏「建账」下拉里改。
- `--no-hub` 一直没进无值旗标表：写进用法、实际会被当成带值旗标吞掉下一个参数，于是「只装不起服务」从来没生效过。


## 2026-11-12 · 压缩后注入的记忆：块名不再被自己的提示污染；尾段该收阶段时给出区间

- `[convledger · 收尾检查] …` 在宿主日志里也是 user 记录，被当成「这块里第一句人话」，块名于是变成 `[convledger · 收尾检查] 这个项目还没有任务表`。
- `brief` 里那行「尾段还没有阶段说明」以前只说去跑 `digest --phases`，没有区间，读到也下不了手。
- 区间切法抽成 `brief.draftPhaseRanges`，`outstanding` 与 `brief` 共用一份——两处各写一遍，边界迟早会漂。


## 2026-11-12 · Electron 装进项目；剥掉 ELECTRON_RUN_AS_NODE 才能开出真窗口

- 宿主本身是 Electron 应用时会给自己派生的子进程设 `ELECTRON_RUN_AS_NODE=1`，从这个环境里跑 `convledger app`，`electron.exe` 会退化成纯 Node——进程起、窗口没有、几秒后静默退出，回执还写着「已打开」。
- 卸载/安装过程中删掉的桌面与开始菜单快捷方式已重建（`writeShortcuts`）。
- Electron 从「全局装」改为**装进项目**：`tool/node_modules/electron`（45.3.1，约 359MB，`node_modules/` 不进 git）。


## 2026-11-12 · 连接有了反向：`off` / `on` / `status`（断开不再靠临时脚本）

- `convledger off`：一条命令断开——撤 hooks（四家 `settings.json`/`hooks.json` ＋ OpenCode 插件）、撤 Skill（五家），停 hub。
- `convledger on`：接回同一套。断开前是单源链接的（Junction 指向一份真本），接回时按 `out/connection-state.json` 的 `linkPlan` 还原成链接，不退化成各家一份副本。
- `convledger status`：分层状态——hooks 每家几条、Skill 每家挂没挂（链接写出指向）、hub、桌面入口、账本；末尾三档判定：已断开 / 已断开但某家挂在你自己的共享目录 / 仍连接。


## 2026-11-12 · 桌面窗口改成 Electron 壳（真软件窗口，自动回退）

- `tool/app/`：Electron 桌面壳（`main.js` + `package.json`）。
- `convledger app` / 桌面快捷方式优先用 Electron：检测本机（`CONVLEDGER_ELECTRON` → `tool/node_modules` → `%APPDATA%/npm` → `<path>` → `/usr/local/lib`）的 Electron，找得到就开独立窗口，找不到自动回退 Edge/Chrome 的 `--app` 窗口。
- README 与 `setup` 收尾提示补安装方法：`npm i -g electron`（国内网络用 `ELECTRON_MIRROR=http<path>`，GitHub 直连会失败）；卸载 Electron 即回退。


## 2026-11-12 · 看板区分「界面在线」与「只剩后台服务」

- OpenCode 关掉界面后会留下 `opencode.exe serve --service` 后台进程；之前看板只看「进程在不在」，于是显示「在线」。
- 在线行允许换行并保持词组不断开（「最近写入」在窄卡片上自动落到下一行右对齐）。


## 2026-11-12 · 窗口图标与「安装为应用」说明校正

- 真机实测（Edge 157，当前版本）：应用窗的窗口/任务栏图标**就是 ConvLedger 自己的**（窗口图标读取为 `icon-192-v2.png`，页面已挂 favicon + manifest）。
- 「安装为应用（PWA）」保留为可选：想要完全独立的应用身份（开始菜单、任务栏都不依赖浏览器进程）时再用，步骤写在 README。
- 说明桌面上名为 **Microsoft Edge** 的快捷方式（目标带 `--source-shortcut-location=taskbar`）是 Edge 在“从任务栏取消固定”时自建的，与安装器无关，可直接删；安装器只写「convledger 地图」那一个。


## 2026-11-12 · README 与安装收尾补「安装为应用」步骤

- README 新增「想让任务栏显示 ConvLedger 自己的图标（可选）」：说明 `--app` 应用窗的任务栏归浏览器所有、桌面快捷方式图标只管桌面；给出 Edge/Chrome 的「应用 → 将此站点作为应用安装」步骤，并说明浏览器可能额外留一个指向浏览器本体的桌面快捷方式、可直接删。
- `setup` 的「下一步」第 4 条补同一句提示（安装为应用后走 `--app-id`，任务栏图标才是自己的）。


## 2026-11-12 · App 看板：在线/使用中、刷新语义、未建账会话不再显示 0 段

- `在线` / `未运行` / `进程状态读不到`，再加 `使用中` / `空闲` 与「最近写入 X」。
- 手动点刷新会带 `force=1` 绕过 8 秒快照缓存（`/status.json`、`/sessions.json` 都认），按钮期间置灰并显示加载态；一键连接成功后也强制刷新。
- 2.2.6 迁表后旧 `session` 表停更，之前会话标题全丢、未建账会话显示成 cwd（`<path>`）。


## 2026-11-12 · 宿主接入状态单一源（防重复踩坑）

- **仓库里多一份宿主档案** [内部文档]：五家（Qoder / Claude Code / WorkBuddy / OpenCode / Codex）各一页，固定字段——运行环境（含“真实可执行文件是哪个”）、会话来源与投影、Hook 位置/形状/真实事件名、能不能挂、接入命令、最小验证、已知坑、投递证据、状态（**已验证 / 部分验证 / 未实测**）、核对日期与 commit。
- 内部文档第 7 条与服务 Skill 的维护节都指向这份档案：改 hook/安装器必须回填；新增来源要先加 `ADAPTERS` 适配器、再补档案页。
- selftest 新增一条防过期断言：`ADAPTERS` 里的每个 id 都必须在 内部文档 有对应页；每页状态必须分层，不许写“已适配”；内部文档必须指向 内部文档。


## 2026-11-12 · OpenCode hook 适配 2.2.6 V2 插件 API（旧插件静默失活）

- V1 的「命名导出返回 `{ 'experimental.session.compacting': … , event: … }`」在 2.x 里**连 setup 都不会跑**（真机探针实测：只有 module-eval，没有工厂调用；二进制里已无 `experimental.session.compacting` 这个 hook）。
- 插件改为 **V2 形状** `export default Plugin.define({ id:'convledger', setup(ctx) {...} })`：
- 压缩边界：`ctx.session.hook('compaction', (event) => event.system.push({type:'text', text: brief}))`（对应旧的 compacting 注入）；


## 2026-11-12 · 第五个来源：Codex（rollout → 投影接入）

- 新增 `codex.mjs`——递归扫 `~/.codex/sessions/**/rollout-*.jsonl`（深层嵌套＋信封记录：顶层 type + payload），投影成 `out/codex/<会话>/<会话>.jsonl` 的规范 JSONL（session_meta→system、developer/user message→system/user、助手/工具调用/压缩→对应块），再走同一套派生；`project.mjs` 加 codex 适配器并入 `ADAPTERS`，`listSessions` 列会话前先同步投影。
- 本机 9 个 rollout 只含 session_meta + developer/user message + 脚手架，**没有助手消息 / 工具调用 / 压缩记录**；这三类映射按 Codex rollout 格式写、**标注未实测**，等真跑出这类记录再对拍。
- selftest 新增「Codex rollout 投影→识别→建账」用例（伪造含开发注入/环境上下文/真请求/助手/工具调用的 rollout），并把测试的 Codex 源指到空目录（不扫真机）。


## 2026-11-12 · App 看板去说明文案＋字体升级；架构页浅色化、连线流光、模块补全

- 删掉「本机 agent」副标题、经验/记忆/事件标题旁的补注、会话页与工作台底部的操作说明；标题＋字段自解释。
- Latin/数字走 Segoe UI、中文优先等线 DengXian（回落雅黑），加 `-webkit-font-smoothing` 去毛边。
- 整页改浅色仪器风（浅底白卡＋品牌青强调，融入 App 面板、不再像深色块嵌进来）；连线叠一层流动光点（按 dashoffset 朝箭头走，`prefers-reduced-motion` 时停）。


## 2026-11-12 · 后台收尾复用单个工作会话；内部会话自我排除

- 不再每次收尾都新开一段（一晚开了 6 段、还会无上限地增）。新增 `convledger internal` 记一个 worker id；收尾信号把活用 `send_message` 续派给**这段已有的工作会话**，没有才 `create_chat_session` 新建并登记——后台会话封顶 1 段。
- 登记在册的后台工作会话——从**会话库/App 左栏隐藏**（`sessions`、`/sessions.json` 都不列）；**不算画像「新会话」**（`profileDue` 登记表 + 源哨兵双过滤，防分析器自己催自己）；**收尾不再对它触发**（`closeoutFor` 登记表 + 哨兵双过滤）。
- `convledger internal [--json] [--set <id>] [--add <id>] [--clear]`：后台工作会话/内部会话登记表（`out/store/internal-sessions.json`，派生数据、不入库）。


## 2026-11-12 · 端口 8765 被占时自动顺延；新增《反模式与修补方案》

- `map`/`setup`/`app`/`url` 走新的 `ensureHubAuto`——先复用已有 hub（哪怕上次已顺延到临时端口，不留孤儿），没有则首选 8765，被别的程序占用就**自动顺延到下一个空位**并打印临时地址；腾出 8765 后重跑 `convledger map` 回到 8765。
- `tool/内部文档`：《反模式与修补方案》维护手册——端口被占、测试抢真端口、后台会话自我增殖、收尾占当前对话、`map --stop` 杀不掉、改 `tool/src` 要重启、首屏白屏、密钥入库、公开/私有仓边界、锚点失效；每条给症状与修补。
- `setup` 支持 `--port`；`--no-hub` 下照实报「跳过」，不起服务。


## 2026-11-12 · 收尾/画像改后台会话（不占当前对话），并防「总结工具自我增殖」

- Stop hook 改成只发一句「后台收尾」派发信号——当前对话只调一次宿主能力另起一段**独立后台会话**（Qoder 用 `create_chat_session`，沿用当前对话的模型；其它宿主用各自后台会话/子代理），重活移出当前对话；派发后 10 分钟内不再重复催。
- 派出的后台会话 prompt 头带哨兵 `[convledger-internal]`，hook 读到即 `skip: internal-session`——收尾/补账/画像整条都不对这类会话做。
- 只装 Skill/hooks、不起常驻 hub（测试隔离 / 不想常驻时用）。测试环境设 `CONVLEDGER_NO_RESIDENT_HUB=1` 时 `ensureHub` 一律只报「跳过」、不 spawn。


## 2026-11-11 · App 外壳统一五入口：地图/工作台进左栏，内嵌去掉第二层 chrome

- 看板 / 会话 / 地图 / 工作台 / 架构。地图（会话画布）与工作台（项目任务）不再藏在画布顶栏 tab 里，成为左栏独立入口，左栏不再空荡。
- 地图与工作台在 App 里以 `?embed=1` 加载，各自隐藏品牌、视图切换 tab、左栏会话清单与身份行——地图只留一条功能控件（搜索/现在/适应/主题/补账/画像/建账/同步），工作台只留四档缩放＋滑杆。
- 顶栏项目选择只列「有任务状态」的项目（与 `/projects.json` 同一把尺），默认最近同步的那个；一个任务表都没有时给如实空状态（说明跑一次收尾同步才生成）。


## 2026-11-11 · 负载优先级与懒建账：多 agent / 长对话不再全量同步建账卡死

- 活跃＝当前正在看的会话 ∪ 15 分钟内还在写的会话。旧/idle 且没打开的会话永不自动建账；会话库仍列出它们（标灰「未导入」），打开才建。机器级档位 `autoBuild`：`active`（默认）/ `all`（旧全量行为）/ `off`（只靠打开）。
- 主线程不再 `listSessions()`/`build()`；15s 节流＋封顶＝后台建账有界，前台永远空闲。
- 冷开无 ledger 即时回 `building` 占位＋骨架，worker 建完下一轮自动切真视图，不内联 build。


## 2026-11-11 · 打开与刷新不再卡前台：后台重算 ＋ 转圈提示

- 病根是同步 `build()`（本会话 272MB 源实测一次 11.6 秒）在请求路径里跑，那几秒整个 hub 停摆——App 壳、别的会话、连 `/health` 都答不了。
- 画布顶栏的实时灯点变成旋转环 ＋「正在更新最新信息」，App 壳顶栏多一枚同款转圈胶囊；算完自动换回「已同步 · 时间 · 落后 N 秒」。
- 后台 build 的 11.6 秒里 `/health` 6–8ms、`/data.json` 37–44ms（标 refreshing），算完翻 false；冷开 App 快照首算 ~1 秒里 `/health` 6–11ms、`/data.json` 36–47ms，算完 `/status.json` 2ms、`/sessions.json` 4ms。


## 2026-11-11 · 应用端界面重做：浅色仪器面板

- 换成「白昼仪表」浅色仪器面板——冷灰中性 chassis ＋ 白色面板 ＋ 取自 logo 的品牌青强调色；墨色只留在画布与架构两块内嵌显示屏里，其余表面不再用深色。
- 大号等宽百分比 ＋ 进度条 ＋ 一枚灯点（有实时会话亮绿、空闲转灰），旁边九宫读数用发丝线分格、数字等宽对齐，一眼看清账本总量与块综述覆盖。
- 宿主连接态（已连接 / 待来源 / 未连接）与会话整理度（已整理 / 欠 N 项 / 未整理）都用小圆点配色，不再用胶囊标签。


## 2026-11-11 · 应用端：本机看板成为 App 落点

- **应用窗口现在落在 `/app` 本机看板**，不再落到网页会话库：`convledger app`、桌面/开始菜单快捷方式和 PWA `start_url` 都指这里；浏览器里的 `/` 仍是会话库，画布与项目工作台地址不变。
- 左侧常驻导航（看板 / 会话 / 架构）＋右侧内容区；顶部给实时会话数与更新时间，`R` 或「刷新」立即重读，5 秒自动刷新。
- 每张卡写源会话数、Skill、钩子、最近事件与连接状态；「一键连接」同时装 Skill 与钩子，「修钩子」「装 Skill」可单独跑。


## 2026-11-10 · Hook 覆盖 Claude Code 与 Codex；Linux 首跑夹具修正

- 这一页不再只是任务表——还装着经验、用户画像与会话实时；画布入口、页面标题、空页、架构页与文档统一改名，路由 `/p/<键>/` 不变。
- 画布顶栏新增「画像」档位（自动 / 关，存 `out/prefs.json`）。自动档下，当「≥2 段会话晚于上次画像」时，Stop hook 在同一条阻断里附带 `[convledger · 画像]`，让当前会话的 agent 先 `memory --digest --class 画像` 取材、按 G4 写 JSON，再 `memory --put --scope user`；同一批（按会话集合）只催一次，关掉就不提。画像口径收两类：工作要求/偏好，以及可复用的沟通、决策与性格特征（如直接、要实证、要完整），但不做心理诊断、不贴贬义标签。工具仍不自己分析、不调外部模型，证据不足就如实不写。
- 目标 / 边界 / 规则 / 偏好 / 背景 / 验收 / 分工 / 反馈 / 性格，与 class 正交；项目记忆与用户画像都可写。


## 2026-11-09 · 清理对外文案里对其它产品的引用

- README、Skill、代码注释与内部工程文档中，凡「参考/借鉴某产品、抄某实现」的表述改为中性描述（「沿用既有做法」「外部原型」）；不再出现其它产品的名字与源码路径。
- 原型对照脚本从 `tool/test/` 移到 `experiments/prototype-compare.mjs`（研究用途，不属于产品测试），相对路径与文案同步改中性。
- 行为与判据未改；只动措辞与文件位置。


## 2026-11-09 · Linux 支持首版

- Linux：`setup` 写应用菜单入口 `~/.local/share/applications/convledger.desktop`（Exec 直接起 hub 并开浏览器），`--uninstall` 只删这一个文件；`open-map.sh` 作为统一启动脚本。
- `scan-secrets.mjs` 在非 Windows 上用 `which` 找 gitleaks，缺了会给出对应平台的安装提示。
- 脚本记录可执行位（`open-map.sh`、`.githooks/pre-commit`）。


## 2026-11-09 · 自定义许可与自愿赞赏入口

- 根目录 `LICENSE.md`：免费使用全部功能、允许二创、**允许非商业分享**；不得售卖或收费分发；二创须把改动回传本仓，未回传的修改版不许分享。
- README 增加「许可」小节与文末「如果它帮到了你」（微信＋支付宝两张自愿赞赏码并排，各 160px；声明个人打赏、非购买服务、不开票）。
- README 增加**免责声明**（仅供学习、风险自负、赞赏不承诺支持、违规用途自负），`LICENSE.md` §5 同步。


## 2026-11-09 · 项目页长出经验与画像，导出带走会话笔记

- 项目页顶部两块实时内容（随 `/p/<键>/data.json` 每 5 秒刷新）：**经验 · 按阶段**（块综述的 lesson 按「会话＋阶段」收拢，带会话号回画布）与**用户画像 · 做事方式**（用户表＋项目表的条目）；0 条如实写 0 条与写入口。
- 画布阶段六格下方新增**「这一程的经验」**：该阶段各块 lesson 收在一处。
- `convledger export` 在 `PROGRESS.md` 增加「经验（按阶段）」一节，并生成 `convledger-export/sessions/<会话>-notes.md`（阶段、经验、回读命令），回执打印本地路径。


## 2026-11-09 · 补账档位：块综述随收口自动补

- 画布顶栏新增**「补账」档位**（每轮 / 每 5 轮 / 压缩时），存本机 `out/prefs.json`，所有会话共用；`GET /prefs.json` 读、`POST /prefs` 写，只接受本页请求。
- Stop hook 按档位把「已收口但缺综述的块」变成一条 `decision:"block"` 指令交给**当前会话的 agent**（沿用它正在跑的模型，不另接 API）；同一批块只提示一次，`stop_hook_active` 不循环；有项目收尾提示的那一轮让位。
- 压缩时档：Stop 不拦，只在压缩边界的注入末尾补一行「还有 N 块缺综述」。


## 2026-11-03 · v0.1.0：第一个 tag 与 Release

- README 补齐三件读者要的事：**章层与接手页**写进能力面（此前只到阶段层）、「**版本、升级与卸载**」一节（tag 策略、升级 = `git pull --ff-only` + 重跑 `setup` + 重启 hub 并刷新一次页面、`--uninstall` 撤到哪一步、非 Windows 少什么）、开头一行指向 CHANGELOG 与 Releases。
- 「当前规模」那句改成**带时点的数**（2026-11-03 · 项目状态 r171），并写明权威出口是 `progress --project <键>` 与 `outstanding`——以前那种不带日期的计数每次跑测试都在变，读者无从判断新鲜度。
- 安装第 3 步按平台分开写：Windows 双击 `install.cmd`，macOS/Linux 直接跑 `setup`（快捷方式只做 Windows，其余步骤一样），不再让人以为非 Windows 双击也能装。


## 2026-11-03 · 新设备一键装：从头走一遍才看得见第一步的坑（§九十九）

- **`setup` 默认建「最近 20 个会话」的账**（以前只给每个来源冒烟一个，新用户打开会话库看到满屏「未建账」，像没装好）。
- 地址 / 点进去会看到什么（含「落后 N 秒」归 0 才叫画到最新）/ 还缺什么（没建账的个数、没接的来源、被 `--no-hooks` `--no-shortcut` 跳过的部分自动汇成一句）/ 页面关了怎么回来。
- 只撤自己写的东西——Skill 文件与空目录、`settings.json.hooks` 里自己的四个条目（别人的键原样保留）、桌面与开始菜单那两个 `.lnk`。


## 2026-11-03 · 章笔记：不点也能读出一大块（§九十八）

- 这一大块（章）的**目的 / 走到哪 / 怎么接手**三行不用点击就能读，末尾一枚「打开九格 · 阶段 a–b（n 程）」按钮，点开还是那份九格。
- 判据是「视口正中那一张**块**属于哪一章」，与「定位到第 N 步」共用同一个视口口径；该章的章牌同时亮一圈描边。
- `stage` 的拖动会 `setPointerCapture`，把 `click` 重定向到 `stage`——章笔记的按钮与**搜索命中清单**（这条暗雷一直踩着）都收不到事件。


## 2026-11-02 · 画布长出章带：点一下读完一大块（§九十七）

- 主线行上方现在是两条带——上面一条章括号（同色系更暗一档、线粗 2×），下面一条阶段括号。
- 一开始的目的／走到哪／核心规则与原则／主要任务／碰过的壁／接下来要注意／架构现状／怎么接手，外加账本复算的两行事实（范围·计数）、该章每一程的阶段链（点一行跳回阶段六格）、「定位到第 N 步」和**「复制 handoff」**。
- 不拿占位带冒充内容；页脚照旧写明「模型说明（归纳，不过六条判据）」。剪贴板不可用时当面说不可用，并选中页面文本让人自己抄。


## 2026-11-02 · 章层：把很多程并成一页接手文档，注入不再被截断

- **第五层「章」**（`chapters.json`，长在阶段之上）：章＝一大块目标，边界必须落在阶段边界上、每章 ≥3 段阶段、从第 1 步起首尾相接；尾部允许没成章，如实报「未成章」。
- 一开始的目的 / 走到哪 / 核心规则与原则 / 主要任务 / 碰过的壁 / 用户点名的注意事项 / 架构现状 / 怎么接手 / 章名。
- 有新鲜章时每章一行＋一行目的，**只展开最后一章**；没有章或章失效就原样走阶段模式。


## 2026-11-02 · 会话画布的连线改成流式：缺口沿行进方向走

- **画布上三种连线都会流动**（主线灰、岔出橙、汇回绿）：`stroke-dashoffset` 沿箭头方向匀速推进，读者顺着缺口就知道下一步在哪。
- 给它加的是 10:2 的缺口（屏幕恒为 10px 实段 + 2px 缺口），虚实语法不变，图例不用改读法。
- 虚线周期、缺口长度、推进量都由 `applyCam` 按 `1/z` 写并共用同一个 12 的周期，缩到哪一档都是 12 屏幕像素/0.62s，缩放过程中不会和虚线错拍。


## 2026-11-02 · 三条积压一次做完：看得出哪段整理过、`sessions` 说人话、并发换行噪声清账

- 绿「已整理 · 综述  · 阶段 29 · 题名 」、黄「欠 N 项 · …」、灰「未整理 · 只有结构账（N 块）」；悬停给写过多少条、最后一次写于何时、失效几条。
- 顶栏加「全部 → 只看未整理 → 只看整理过」三档筛，筛时自动摊开分组；总数行改成「238 个会话 · 3 进行中 · 整理过 1 / 238」，分组头补「整理过 N 段 / 这组一段都没整理」。
- 画布左栏同一条会话上也挂这个小标（只给写过的那几段，236 段没写的保持安静）。


## 2026-11-02 · 以「第一次用的人」的身份走一遍，修掉走查出来的毛病

- `resolveCurrent` 的 preferred 分支不补 cwd，于是 `export --check --session demo0001` 报「store 里有 40 个项目」——越明确越瞎。
- `steps`/`show`/`body`/`facts`/`digest`… 以前只会甩一句「加 --session」，而同一 store 里 `map`/`lessons`/`outstanding` 早就自己认。
- `progress` / `sync` 不带 `--project` 时按 cwd 认项目（以前只有 `export`/`memory` 会认，同一个工具两套规矩）。


## 2026-10-31 · 没写过综述的会话，卡片也能读

- 没有阶段表的会话不再只在压缩点切块：现在从第 1 句真人提问起就一问一块。实测一段 WorkBuddy 会话由 **4 块**变 **16 块**（16 句人话、10 步、6 处插曲），不再把整段长对话压成几张读不懂的卡。
- 没有模型综述的卡片，标题改取这块的第一句真人提问（整句/整分句；带路径或链接时停在它前面，不截半截），页面标「你的要求 · 还没有块综述」；第二行在没产物时写这段的第一句回复（「回：…」），不再只印「写 brief.md 等 18 件」「这段只有结构」这类读者看不懂的派生句。
- 整段会话一段阶段都没写时，括号牌写「**未划阶段**」，块上的 chip 与右栏标题同口径——不再把第 1 步叫「尾段」。


## 2026-10-31 · 四个来源的会话标题统一用宿主原名

- 会话库标题不再各来源各一套：Qoder 读 `main.sqlite`、WorkBuddy 读 `workbuddy.db` 的 `custom_title`（用户改过名）优先、其次 `title`、OpenCode 读 `opencode.db` 的 `session.title`，跟各自桌面端左侧逐字一致。
- Claude Code 没有可读的标题表，仍回落到账本派生标题（跟它自己 resume 列表显示首条提问同源），这是它的上限，不是漏接。
- hub 每 15 秒在收到页面请求时顺手扫一遍：源日志 >20KB 但还没有账本的新会话直接建账，不用等 agent 手动 `build`。


## 2026-10-31 · 顶栏显示可读模型名

- 画布顶栏不再直接印内部代号：`qfmodel` → Qwen3.8-Flash、`dfmodel` → DeepSeek-Flash，并覆盖 Qwen/DeepSeek/GLM/Kimi/MiniMax 等已知别名；原始代号留在悬停提示里。
- 最后一个 runtime-config 视为当前模型，名称用强调色并带「当前」徽标；历史模型保持普通样式。
- 未收录的新代号原样显示，不猜名称。


## 2026-10-31 · 左栏 agent 顺序可调

- 会话库与画布左栏的 agent 分组可以自由调整顺序：拖动分组标题，或聚焦标题后按 Alt+↑/↓。
- 顺序存在本机（`convledger.groups.order`），两处共用；新出现的来源自动排在已知来源之后，不影响已保存顺序。


## 2026-10-31 · 可复用经验出口 `lessons`

- 新增 `convledger lessons [--limit N] [--json]`：把已写 `lesson` 的块按步号新→旧列出，带「当时的要求」与原文回读锚点；块内容变了（hash 不符）的旧经验自动不列。
- 收尾流程改为先看 `lessons` 再写新综述，踩过的坑、找到的根因、下次怎么避免优先写进 `lesson`，不要只留在回复里。
- 本次把「UI 缺陷先查同名类与作用域撞车，再核对同组件其它状态」写进块 215 的 lesson，并用 `lessons` 验证可直接读出。


## 2026-10-31 · 顶栏重整与项目页「会话实时」

- 会话画布顶栏改成两行网格：第一行品牌 / 视图切换 / 指标 / 搜索 / 画布操作 / 同步状态，第二行只放这段会话的身份；视图与操作各自成组，按钮同高，搜索框加宽。
- 「已同步」只留「落后 N 秒」，完整构建时间移到悬停提示；窄屏先收起指标与副标题。
- 「← 返回项目」从品牌下方移进视图组，不再挤成第三行。


## 2026-10-31 · 会话库标题对齐桌面端工作区

- 会话库（`/` 与会话画布左栏）的标题不再只靠账本派生：**优先读 Qoder 桌面端 `chat_sessions.title`**，与工作区左侧的会话名逐字一致；宿主没有这段会话、库被锁或 Node 没有 `node:sqlite` 时，仍回落到原来的任务/块/阶段/索引标题。
- 宿主库只读打开，不写回、不迁移；标题按库文件（含 `-wal`）的 mtime+size 失效，5 秒 TTL，运行中的新标题会自动出现。
- 会话库与画布左栏的每条会话下面新增一行「工作区 · <目录名>」，不用再靠悬停看 cwd。


## 2026-10-31 · 画布视觉重整：状态色条、胶囊标签、橙色待办

- 沿用既定视觉语言：块卡加左侧状态色条（灰/蓝/青/金四档）、圆角与软阴影；状态/阶段/已证等标签全部胶囊化。
- 有未决问题（`open`）的块用橙色虚线边，有错误（`errs`）的块用红色边；底部续做框改成橙色虚线待办风格。
- 阶段牌改成胶囊 + 编号；尾段仍用橙色虚线表示「待写」。


## 2026-10-31 · 中景取消阶段聚合，恢复小块卡

- 中景不再把同一阶段的块压成一张长条阶段卡：**块保持一小块一小块**，阶段信息只放在上方括号牌。
- 阶段聚合层默认隐藏、不再给块加 `grouped`，半透明长条和透出来的插曲块一并消失。
- 画布地址支持 `#z=0.58` 这类缩放深链，便于复现与分享同一档视图。


## 2026-10-31 · 尾段阶段可追加，补齐 45–144

- 不再要求最后一段追到当前末步（`to ≤ M`），避免当前一步还在长时每次写阶段都被最后一块的 hash 拖过期。
- 只校验并追加尾段新区间，旧阶段原样保留；输出会写明新覆盖到哪一步、尾段从哪步开始。
- **`outstanding` 的尾段欠项带候选区间**（每 8 步一段，末段不足 2 步并回），收尾时知道先写哪几段。


## 2026-10-31 · 链路自检与路线图实时化

- 一次列出缺块综述、缺任务题名、尾段无阶段说明、待证候选、待办请求；只读不写。Qoder/OpenCode 的收尾提示与 Skill 都会带上这条清单，提醒 agent 顺手补，补不动就如实留欠。
- 架构页的 PM/PT 路线图进页面时实时读项目状态；内嵌 JSON 只作离线兜底，不再停在上一次生成的版本。
- 工具只负责发现与提醒；综述/题名/阶段仍是模型写、工具验，不会为了“自动完成”绕过闸门编内容。


## 2026-10-31 · 块详情改成「我的要求 / 经验」

- 点块的右栏不再放「你说的 / 我回的」（原文就在下面），换成 **我的要求 / 经验 / 做成什么**；任务行补「这一步在做「…」」，主线任务没有模型题名时显示「任务未命名」，不再拿原话截断顶替。
- 块综述新增两格选填 `need`（我理解的用户要求）与 `lesson`（可复用经验），同样过字数、反截段与接地闸门；`digest` 提示同步。
- 尾段块的阶段格改写为「未划入阶段（尾段 X–Y 步）」，不再只说「阶段说明待写」。


## 2026-10-30 · 架构页补 OpenCode 与 setup，路线图刷新

- 架构页输入层从「三种宿主」改为「四种宿主」，新增 OpenCode SQLite 与 `setup.mjs` 两个模块及连线（adapter/archive、cli→setup→hooks/hub）。
- 页面里嵌的工作路线图从 `progress-state.json` 重新生成：r61/23 个任务 → **r87/33 个任务**，与项目页同源。


## 2026-10-30 · 网址常驻：开始菜单入口与 `url --copy`

- 确保 hub 在跑，打印会话库地址；加 `--copy` 顺手放进系统剪贴板。
- **`setup` 同时写桌面与开始菜单快捷方式**「convledger 地图」：目标仍是 `open-map.vbs`，双击会先确保 hub 在跑再开浏览器；开始菜单搜 convledger 就能找到。
- README 与 Skill 的“关掉页面怎么回来”改为指向这两个常驻入口，并写明地址永远固定为 `htt<path>`。


## 2026-10-30 · 架构页移出会话画布；Agent 内打开方式

- 它是工具级页面，不属于任何一段会话，也不是读图时要用的东西。入口改到会话库顶栏「架构与路线图」，画布顶栏只留会话自己的「▤ 项目页」。
- `map` / `setup` 加 `--no-open`，由 agent 用宿主内置浏览器打开打印出的地址；`--open` 只开系统浏览器。
- 工具进程唤不起宿主的面板（那是 agent 侧的 browser-use 能力）；双击 `install.cmd` 这种没有 agent 的路径只能用系统浏览器。


## 2026-10-30 · 新设备一键适配

- **`convledger setup`**（根目录 `install.cmd` 双击即跑）：体检 Node / 账本目录 / 8765 端口 → 找到 Qoder、Claude Code、WorkBuddy、OpenCode → 只给装了的宿主装 Skill 与 hooks → 每个有会话的来源冒烟建一段账 → 在 Windows 建/更新桌面快捷方式「convledger 地图」→ 起 hub 并打开会话库，最后给一页就绪/缺失报告。
- 旗标：`--check` 只出计划不动手；`--no-hooks` / `--no-shortcut` / `--no-open` 逐项跳过；`--all` 顺带全量建账。
- 安装时渲染成仓库实际路径，换机器或搬仓不用改说明书；`skill/install.mjs` 新增 `--client qoder|workbuddy`，只装指定宿主。


## 2026-10-30 · 左栏 agent 图标

- Qoder、Claude Code、WorkBuddy、OpenCode 用 `asset/` 里对应的图标裁成 64px 圆角 PNG，放在 `tool/web/agents/`，hub 按白名单直出 `/agent-icons/<runner>.png`，左栏以 18px 显示。
- Codex 图标也已接入映射（白底黑云反相成深底白线），等来源接入即可用；没有图标的 runner 回落成原色块，悬停会显示「缺图标：<runner>」。
- `asset/` 里的原图不改、不入库；`CUDA.jpg` 是显卡标识，不是 agent，未接。


## 2026-10-30 · 关掉页面后的一键回来

- 双击即「确保 hub 在跑 → 用默认浏览器打开本项目最新的画布」。hub 还活着就复用，死了就顺手起一个；失败时弹窗并留下 `tool/out/open-map.log`。本机已建桌面快捷方式「convledger 地图」（图标在 `tool/web/icon.ico`），快捷方式本身不入库。
- 关浏览器页面从来不会停 hub（它 detached 跑在 8765）；这个入口只负责把页面拉回来。


## 2026-10-30 · 工具图标（SVG）与页头标志

- 按浅色版轮廓矢量化——账本气泡（左侧双线读书脊、左下对话尾巴）+ 三节点路径 + 锚点；`currentColor` 描边，深/浅主题跟随文字色。
- hub 直出 `/icon.svg`、`/icon-small.svg`；四个页面（会话库、画布、项目页、架构页）都挂 favicon 与页头图标；README 顶部用 `tool/web/icon.svg` 作展示图。
- `asset/` 下三张设计稿（本机素材，未入库）保持原样；SVG 是按「浅色背景」那版形态重画的，不是位图描摹。


## 2026-10-30 · 会话库按 agent 分组可折叠

- 分组头可点开/收起（记住选择），组尾有「展开全部 N 条 / 收起」；正在看的那段即使很旧也留在第一屏。
- Qoder 蓝、Claude Code 橙、WorkBuddy 青、OpenCode 紫，色块在组名前面。


## 2026-10-30 · OpenCode hooks 与任务同步入口

- **OpenCode 插件**（`tool/hooks/opencode-plugin.js`，`install.mjs --client opencode` 安装到 `~/.config/opencode/plugins/convledger.js`）：
- `tool/hooks/opencode.mjs`：brief / closeout 的判据与去重都在这里，插件只转发；`--session ses_…` 可手工预演。
- 任务进度同步：OpenCode 会话走同一套 `sync --prepare/--put --session ses_…`；身份守卫按会话 cwd 判项目，跨项目写入明确拒绝（实测 `ses_ec6f…` 属 <path>，写本项目被拒）。


## 2026-10-30 · 项目页实时刷新、OpenCode 画布跟随 DB

- `/p/<键>/data.json` 的 `revision` 变了就原地重画（档位与选中保留），新任务/新状态不用手动刷新。
- hub 重建前先按单段会话同步投影（`session.time_updated` + 消息数没变就不写），新消息到就能在画布上看到。
- 61 段 OpenCode 会话全部建账，会话库不再只显示前 38 段。


## 2026-10-30 · 第四个来源：OpenCode（只读层）

- 读 `~/.local/share/opencode/opencode.db`（SQLite），把 session/message/part 投影成 append-only JSONL（`out/opencode/<会话>/`），再走现有「段→块→步→阶段」管线；`compaction` part 成为压缩边界，工具调用与回执按 `callID` 配对。
- 会话库与画布标注 `OpenCode`；`index --all`、`sessions`、`map` 前自动增量同步投影（`session.time_updated`/消息数没变不重写，投影 mtime 设成会话更新时间）。
- 新增 `内部文档.md`；自测加夹具（临时 SQLite → 投影 → 建账 → 画布 + 追加式增长前缀不变），全量 ****。


## 2026-10-30 · 架构与工作路线图页（/architecture）

- 一个可交互的架构图＋工作路线图（单文件、零依赖、由 hub 直出）。
- 架构：31 个模块按「输入 → 派生 → 账本 → 外挂表 → 读面 → 项目闭环 → 落盘」七层摆放，点节点看职责、关键文件、命令、上下游；搜索缩暗无关节点；可拖拽平移、滚轮缩放。
- 路线图：PM001–PM003 三列任务卡（状态与结果），点开看验收项；数据从 `progress-state.json` 生成并内嵌。


## 2026-10-30 · 项目页加「返回会话」

- 从画布点「▤ 项目页」时带上 `?from=<画布地址#档位>`；项目页顶栏出现 **「← 返回会话」**，回到刚才那段对话的画布并保留档位与选中。
- 回程链接同时带上 `?from=/p/<键>/`，所以回到画布后仍有「← 返回项目」，往返闭环。
- 项目页那段客户端脚本原先把正则写在模板字符串里，反斜杠被模板吃掉导致整段脚本语法错误——改为不用正则的字符校验。


## 2026-10-30 · 会话画布加「项目页」入口

- 画布顶栏新增 **「▤ 项目页」**：按会话的 cwd 算出项目键，一跳进 `/p/<键>/`（总览/远景/中景/近景与任务验收）。
- `/s/<id>/data.json` 的 meta 新增 `projectKey`；测试钉住格式（`p-` + 12 位十六进制）。
- Skill 写明：画布 →「项目页」→ 来源会话 →「← 返回项目」的往返路径。


## 2026-10-30 · 底部 HUD 不再叠在一起

- 图例占底部左起一行（右侧给地图留位、不换行），续做框与提示条按「续做 52px / 提示 108px」上移并让出右侧小地图宽度；矮窗口（≤620px 高）收起长提示条。
- 窄屏（≤980px）隐藏小地图，续做框占满一行。


## 2026-10-30 · 块卡片标题改为综述，不再截断用户原话

- **中景卡标题优先用模型综述**；没有综述时只允许「写 xx 等 n 件」「这段只有结构」这类派生标题，不再把用户原话剪一段当标题（旧行为会把「现在的这个对话地图里面啊，我感觉就是他」这类半句话印在卡上）。
- 卡面下方标明「无模型综述 · 标题按产物与结构生成」；右栏仍保留「你说的 / 我回的 / 做成什么」。
- 177 块全部写入五格综述（41–177 为本次补写），有综述的块标题直接等于综述的题。


## 2026-10-30 · 块粒度：归档区与实时区

- 越过水位线（`phases.json` 的 `askSplitFrom`，本会话＝44）之后，块在每条真人提问处新起一块；71 条提问挤一块的「块 71」已被拆开。
- 没写阶段说明的步显示虚线括号「尾段 · 第 a–b 步 · 阶段说明待写」，点开只报账本事实与补写命令。
- 中景档把同一阶段的块聚合成一张阶段卡（阶段号、短名、步区间、块数），点开进阶段六格；近景还原原块。


## 2026-10-30 · 画布显示落后秒数、导出保留口径修正、Skill 体检

- N＝源最后写入时刻 − 账本构建时刻（源不比账本新就是 0）；`/s/<id>/data.json` 的 meta 新增 `lagSec` 与 `sourceMtime`，源不可读时 `lagSec=null`（页面显示「源不可读」）。
- 导出改为「每项目合计 30 份、自动刷新只添不删、`--dry-run` 预览裁剪」；frontmatter 触发词加入项目任务页与 progress/sync 收尾；页面说明写明落后秒数与「综述/阶段/任务题名不随重建自动变」。
- 从「每类留 30 份」改为真实的「每项目合计 30 份」。


## 2026-10-29 · 项目任务进度闭环：progress/sync、项目页四档、Stop 收尾

- 项目任务进度（只读）——主阶段/并行、当前欠项、下一行动、计数与任务清单；未整理时如实说「没有」。
- 增量收尾。prepare 冻结字节区间素材与 batchId（6,000 tok 预算、按完整记录切批）；put 校验身份/版本后原子提交任务、事件、候选与处置，成功自动刷新导出；status 看各会话分析位置与待发布；retry 只重试机械发布。
- 四档语义缩放（总览/远景/中景/近景）、依赖箭头、连续缩放（滑杆 + Ctrl/⌘+滚轮，带滞回）、任务锚点与「来源会话」往返（`?from=` 返回保持档位与选中）、Tab 全链路与可见焦点；会话库顶部列出有任务状态的项目。


## 2026-10-28 · L0 基线：路由卡与 facts 口径修复，测试写进一次性目录（§三十九）

- 卡内每条引用路径封顶 40 字符，「看过」一行也进入预算丢弃序（此前单条 130 字符的哈希文件名可把卡推到 304t）。
- 宿主每轮重注的 `attachment` 记录（任务清单，单条最大 95KB）不再按区间总和计入「已测量内容」—— 个压缩边界因此算出的测量值反而大于 runner 自报的 preTokens。
- 分母由「单个压缩窗口」改为「它替代的整段会话内容」；旧分母与 40t/段的增长上限在约 200 段后自相矛盾（实测 42.7% → 1.15%）。


## 2026-10-28 · 记忆写进项目：`convledger-export/`，带时间/身份/项目标注，内容变了才存快照

- 把项目进度与用户画像写进 `<项目>/convledger-export/`——`PROGRESS.md`（稳定入口：现在到哪＋阶段＋四类记忆＋最近会话）、`USER-PROFILE.md`（跨项目画像＋晋升规则）、`INDEX.md`（现存快照清单）、`archive/`。
- 生成时间、项目名与键、工作目录、生成会话（`sid8`）、agent（runner＋模型）、第几步、内容指纹；归档文件名同时带**时间、类型、agent、会话、步、指纹**。
- 指纹＝正文 sha256 前 12 位，与现有文件一致时连 mtime 都不动；每类保留最近 **30** 份，更早的在导出时删除。


## 2026-10-28 · 会话画布 hub：一个端口服务所有会话，地址不再随会话变

- `/` 是会话库整页（按宿主分组、搜索、绿点），每段会话的画布在 `/s/<会话ID>/`；`/s/<ID>/data.json`、`/body`、`/sessions.json`、`/note`、`/request`、`/health` 都挂在这个前缀下。
- 探 `GET /health`，是 hub 就直接用；不是就 detached 起一个 `map --serve`，命令立刻返回并打印本会话地址 `htt<path>`。
- 用系统浏览器打开（给没有内置浏览器面板的客户端用）。**`map --stop`**：读 `out/hub.json` 的 pid 停掉 hub；没有 pid 文件就如实说没有。


## 2026-10-28 · 用户层与出口：画像进用户表，规则要跨 ≥2 个项目才能晋升

- 写用户表 `out/user/memories.json`；只收 `画像`——证据必须带 `project`、跨 ≥2 个不同会话、每个会话至少一条 `kind=say`（工具回执与压缩摘要挡在门外），`text` 不得是 say 引文的连续截段。
- G8 晋升。只有该规则在**另一个项目**里也有一条等价规则（文本重合 ≥40%）才写用户表副本 `Uxx`，合并全部来源证据；各来源条目回填 `promoted_to:"global"`。失败非零退出且不写任何文件；同来源再晋升刷新同一个 `Uxx`，不新增。
- 删用户表副本，来源条目 `promoted_to` 回 `null`（只认晋升来的 `规则`，画像不走这个命令）。


## 2026-10-28 · 项目层与项目记忆：会话按 cwd 归组，`memory` 读/素材/写各有闸

- 项目＝`cwd` 整串相等（大小写/尾斜杠算同一个，父子目录算两个）；键 `p-<sha12(normCwd)>`；无 cwd 的账只进「未归组」；`--all` 附成员，`--json` 全量。
- 跨会话项目记忆读取。第二段「现在到哪」由工具现算（最新会话/最后一步/阶段覆盖/待办/已证/open/rule），零记忆也答得出；四类条目（进度/经验/规则/探索）默认隐藏失效并计数，`--all` 给原因。
- 写记忆的素材（只读派生层，不读正文）；默认最近 8 个会话，30000t 硬顶，超预算从最旧**整段**丢并在头上写明丢了哪些。


## 2026-10-28 · 左栏会话库：已建账的会话一张清单，绿点呼吸，最窄收成 32px 灯条（§三十六）

- 按宿主分组（Qoder → Claude Code → WorkBuddy），每行标题＋会话前 8 位＋段数＋最后写入；绿点＝15 分钟内有写入，灰点＝其余；当前画布行标「本页」；搜索框过滤，`L` 键或按钮收起/展开，宽度拖动 32–460px，模式存 localStorage；清单每 15s 刷新，内容没变不重排 DOM。
- 只读清单（分组、live、idleMin、标题与来源层级），不读正文、零模型调用。
- 跳到该会话自己的画布；已在别的端口跑着就复用，没跑就现起一个子画布（父服务停时一起收）；未知会话 404，非 GET 405。


## 2026-10-28 · 一段会话一张画布：map 绑当前会话、端口只复用同一段，画布自带逐字归档（§三十五）

- 不带 `--session` 时依次按「环境变量 `CONVLEDGER_SESSION` > 同工作目录且源文件最新 > 全机最新写入」解析当前会话，账本还没建就先建。
- 把源日志逐字同步进 `out/store/<sid>/source.jsonl`；`map` 启动时和每次重建前自动同步（`--rebuild 0` 也同步）。
- 页面顶栏新增一行身份标注：宿主徽章 · 模型 · 工作目录末两级 · 会话前 8 位 · 首末消息时间 · 归档大小；`map` 横幅打印同一组信息。


## 2026-10-28 · hook 不再按项目站岗：所有项目的会话都建自己的账、注自己的 brief（§三十四）

- `SessionStart` / `PreCompact` / `PostCompact` 不再要求 `cwd` 在本仓，每段会话按自己的 transcript 建账并注入自己的 brief。
- `cwd` 只剩一个用途：**新会话自己还没有源文件时**借读同项目（`ledger.json.cwd` 整串相等）的上一段账本；载荷没带 `cwd` 就一律不借。
- 安全边界未动：`transcript_path` 仍只采信已知根目录（`~/.qoder/projects`、`~/.qoder/chat-sessions`、`~/.workbuddy/projects`）下的 `.jsonl`，坏 stdin／缺 session_id／查无此账仍 fail-open。


## 2026-10-28 · WorkBuddy 的会话也能建账：第三个 runner、hook 与 skill 一并接上（§三十三）

- **第三个 runner：WorkBuddy**（`~/.workbuddy/projects/<slug>/<sid>.jsonl`）。
- `hooks/install.mjs --client qoder|workbuddy|all`（默认 `qoder`，旧行为与命令行不变）；`convledger hooks` 体检现在同时读两个宿主的用户级 `settings.json`，注册行按宿主标注。
- `skill/install.mjs` 同时装 `~/.qoder/skills/convledger` 与 `~/.workbuddy/skills/convledger`，`--check` 比对两边。


## 2026-10-28 · 地图只剩一个界面：根地址就是流程图，skill 一用就拉起服务（§三十二）

- 删 `tool/web/index.html`、`app.css`、`app.js`。
- 每次用到先探 `GET /health`，200 就复用（不起第二个），否则在 `tool/` 下后台起 `map`；入口 `htt<path>`，用户在本机时顺手用系统浏览器打开。
- `/` 200 且标题＝`convledger · 会话流程图`；`/atlas` 200；`/app.js`、`/app.css` 404；浏览器在根地址渲染 54 块、10 条阶段带，状态行 `已同步`。


## 2026-10-28 · 压缩后拿到的必须是这次的账（§三十一·五）

- **压缩边界的同文去重让新上下文吃旧账**。fork 子会话手动 `/compact` 实测：压缩那一刻的 `SessionStart` brief 与压缩前那次会话启动逐字相同，被**同一事件的历史 hash** 挡成"同文去重"；而宿主**缓存最近一次 `SessionStart` 输出**，在压缩后第一个模型回合贴进上下文——于是新上下文拿到的是压缩前那份（模型逐字回读的「注入于」是旧时刻）。现在 `PostCompact`（每次都在压缩边界）与 `SessionStart(source:"compact")` 不吃同文去重（`freshContext`），留痕补 `source`／`freshContext`；普通 `SessionStart` 的同文重放仍去重。复验：再压一次，fork 回读的 footer 变成压缩那刻（00:25:23）的新时间戳。
- 原来的断言拿 `PostCompact` 当载体，而每次 `PostCompact` 都发生在新上下文里，按新语义不该去重；"反复 resume 白吃 token"的场景本来就属于 `SessionStart`。
- 手动 `/compact`（当消息发）与自动压缩发**同一组事件**：`PreCompact(trigger:"manual")` → `PostCompact` → `SessionStart(source:"compact")`；`PostCompact` 的 `additionalContext` 依旧从不投递（55 次 `compact_boundary`、0 行 `PostCompact` 的 `hook_output`）。


## 2026-10-27 · 压缩取证：事件发了，投递走的是另一条（§三十一）

- **新会话不再空手**。一条全新会话在 `SessionStart` 那一刻自己的源 jsonl 还不存在，旧写法直接静默（实测留痕 10:10:18 `skip 账本不可用（找不到源 jsonl）`）。现在按 `cwd` 兜底读**本项目最活跃那段会话**的账本，首行写明是借来的并给出所属 `sid8`（`本项目上一段会话 demo0001 的账本（不是你当前会话——你这条还没有账本）`），留痕补 `ledger`／`foreign` 两个字段。借用只到读为止，写表一律要显式 `--session`。
- **`convledger hooks` 新增「投递：」行**，与「判定：」分开写。
- **去重跨事件共槽＝自己把唯一生效的那次静音**。一次自动压缩会连发两个事件（实测 10:07:59.752 `PostCompact` → 152ms 后 `.904` `SessionStart`），旧去重把第二次挡成"与上次注入同文"。去重键从「来源」改成**「来源＋事件＋会话」三键**（`hook.json` 的 `byKey`，旧 `byOrigin` 形状不再被读也不再带下去）。这是同一处第二次咬人：上次是手工自跑闷死线上（`b782b64`）。


## 2026-10-27 · 压缩边界的自动推送：hook 把 brief 注进新上下文（§三十）

- **`tool/hooks/ledger-brief.mjs` + `tool/hooks/install.mjs`** —— 把待批项 #38 那半句"账本是拉取"补成推送：`SessionStart`／`PostCompact` 自动注一段 brief（≈1.2k tok）进新上下文，`PreCompact` 只按当前源重建账本。
- **`convledger hooks`** —— 推送通路体检，免 `--session`：settings.json 挂没挂、宿主实际发过哪些事件、留痕与注入的**来源分布**、最近一次注入多少 tok／多少 ms，并给判定行"压缩后推送已实测通 / 还没取证"。
- **selftest 第 29 条** —— 钉住八件事：坏 stdin／外项目 cwd／查无此会话 一律 exit 0 且 stdout 空（fail-open，绝不编「我记得」）；注入形状合法（`hookEventName` 对得上、首行标"工具派生，不是模型记忆"、含下一跳与新鲜度边界、≤2,000 tok）；同文去重；**内容一变就再注**（去重不许变成消音开关）；PreCompact 重建后的尾部锚点等于按当前源重算的锚点；hook 源码里不许出现写表与网络的符号（`writePhases`/`writeSummaries`/`fetch(`/`http<path>`）；每行留痕都带 `origin` 且注册的 args 是 `[脚本, --origin, host]`；**判定行两面都不许说谎**（只有手工留痕时必须"还没取证"，补一条 host 留痕后必须"已实测通"）。


## 2026-10-27 · 参数解析：`--help` 与前置旗标（§二十九）

- **`convledger --help` 不再要求 `--session`**。旧 `parseArgs` 无条件把 `argv[0]` 当命令名，`--help` 落进 `cmd`，用法行的短路永远进不去——多会话 store 下只回一句「store 里有 47 个会话，加 `--session`」。
- **`convledger --store DIR <cmd>` 以前会静默改用默认 store**（同一根因的第二张脸，也更坏）：`--store` 被当成命令名，旗标根本没解析。
- **selftest 第 28 条** —— stub 一个只有两个会话的 store，断言 `--help`／`help`／裸调用 三种都 exit 0 且打的是用法本体；同库跑 `steps` 仍非零退出并回「store 里有 2 个会话，加 `--session`」（路由提示没被顺手放宽）；`--store <fixture> steps` 报的必须是 **2** 个会话，不是默认库的 47。


## 2026-10-27 · 第十八轮：`brief` 与「落盘顺序」

- **`convledger brief` / `convledger brief --phase n`** —— 压缩后的第一跳。
- **selftest 第 26 条** —— 把 brief 的诚实性做成可复算的断言：阶段数＝新鲜阶段数、覆盖满时尾段声明必须消失、`≤1,800` token、六格逐字且 CLI 与模块同文、越界 `--phase` 非零退出、空表不编阶段行。
- **内部文档.md 第 6 条不变量「落盘顺序」** —— 覆盖口径按**步**计；`kind=boundary` 的压缩边界段不进块、不进阶段，所以文档不许写成"每段都有阶段说明"。


## 2026-10-27 · 第十七轮及以前的呈现层收尾（同日入库）

- **阶段括号层**（`6b736cb`，§二十四）：主线连续几步算一程，图上挂中括号，右栏六格（做了／进度／成了／对照／进度文件／规则）。
- **Skill 外壳**（`cf77c8a`，§二十五）：`tool/skill/convledger/SKILL.md` 是正本，`install.mjs` 同步到用户级；只写"什么时候用哪条命令"，不采用判据细则、不放 `scripts/`、不做 MCP。
- **块综述改由模型写**（`02d01cd`，§二十三）：五格外挂表 + 四道闸门，把"从原话里截一段充综述"机械挡在门外。


## 2026-10-26 · 呈现层第三～八轮批量入库

- 任务支 frame、横排几何、部分层两级视图（全景 ⇄ 点开摊开）一次入库；**`354ab4a`**：覆盖 `conversation-map-split.html` 到当天 15:51 那版。
- 结构事实（写判据前必须先确认）：插曲支**终结它的宿主支**，所以主线回来时是一条**新支**；"回到主线"按宿主支的段算会大面积误报，改成 `rejoin`＝该支之后第一个主干支头。


## 2026-10-23 · M1/M2 与独立仓

- 会话结构账本与路线图页面首次入库——段/锚点/路由卡从追加式 JSONL 现算，正文一律回源日志读，派生数据可随时重建。
- M2 认识增量层——六条反编造判据让"编造"在结构上过不去，而不是靠规则搬运；只有过判据的 claim 才配 `verified`。
- **12 条已证增量刻意留在 `tool/out/`**（`d06e4ce`）：入库规则不覆盖它，这是一条持久化边界，不是遗漏。
