<div align="center">

<img src="tool/web/icon.svg" width="88" alt="convledger">

# convledger

### 把 Agent 的聊天记录，变成一本**查得到、回得去、接得上**的账

零 Node 运行时依赖 · 只用 Node 内置模块 · 三维路线页内置 Three.js（本地 vendor） · 全程只读宿主日志 · 数据只在你本机

**制作人：再来一杯海星酒** · GitHub [@zhl110](https://github.com/zhl110) · 仓库 [zhl110/convledger](https://github.com/zhl110/convledger)

[![zero runtime deps](https://img.shields.io/badge/runtime%20deps-0-4fd6a7)](#为什么它不糊弄你)
[![node](https://img.shields.io/badge/Node-%E2%89%A520-5aa9ff)](#五分钟跑起来)
[![release](https://img.shields.io/badge/release-v0.3.127-b98cff)](https://github.com/zhl110/convledger/releases/tag/v0.3.127)
[![served locally](https://img.shields.io/badge/served%20on-127.0.0.1%3A8765-f2b45a)](#页面长这样)

![本机看板：整理覆盖、账本总量、六家 agent 卡片与错题告警](docs/img/app.png)

<sub>当前版本的本机看板真机渲染；会话标题与统计数字换成中性演示值，界面结构与实际状态一致。</sub>

</div>

---

## 它能解决什么问题

| 你遇到的问题 | 它怎么解 |
| --- | --- |
| 上下文一压缩就失忆，新会话接不上前面几十程 | 压缩边界自动注入**章层接手页**：目的、走到哪、碰过什么壁、怎么接手一次给全；`brief` 是第一跳，`handoff` 是完整九格 |
| 聊着聊着开了很多话题，事后看不出主线、支线和各自走到哪 | 会话画布按内容切成段/块/步/阶段/章，主线与插曲分步；四档缩放看阶段括号、块题名与依据 Sxx，跨多次压缩仍接着画 |
| 想查「上次那个结论是什么」，只能重读整段会话（实测 226 段全读约 560 万 token） | 段/块/步/阶段/章都有锚点；`body S07` 只回读那一段，一次恢复记忆约 **1,200 token** |
| 项目任务散在对话里，做完没验收、接手不知道下一步 | 每项目独立上下文中枢收目标、架构、进度、计划、规则、经验与错误；`sync` 把每轮变化并进任务状态，`context` 按需取带来源的完整包 |
| 同一个错反复犯，或者每次都用同一个绕行方案绕过去 | 错题本自动记错误、修法和绕行；同类再出现会在 Stop 召回；已绕过的条目给出根治命令，补全后从错题本移除 |
| 你的规则、边界、验收习惯每次都要重新讲 | 用户画像 + 项目记忆两条表，按场景挑相关条目注入；压缩后仍能带上 |
| Qoder / Qoder CN / Claude Code / WorkBuddy / OpenCode / Codex 各一套记录，进度不在一起 | 一个本机 hub 服务所有会话；hooks 自动采集注入，MCP 按需查写，Skill 和 CLI 兜底 |
| 交接靠嘴复述，新接手的人或 agent 要重新问一遍 | `handoff`、导出的 `PROGRESS.md`、会话笔记与块表都能直接交给下一个人/agent |
| token 和成本看不见，不知道 agent 到底花了多少 | 用量页按 agent、会话、每次注入列宿主上报的 tokens/credits 与本工具回读开销 |

## 功能总览

| 分组 | 功能 | 一句话 |
| --- | --- | --- |
| **账本** | 建账 · 块综述 · 阶段 · 章 | 把长会话压成段 → 块 → 步 → 阶段 → 章，正文留在源文件里按锚点回读 |
| **账本** | 收尾同步 · 导出 | 把本轮变化并入项目任务、验收与交接文件，不靠人记 |
| **记忆** | 项目记忆 · 用户画像 | 项目规则与跨项目做事方式，压缩后按场景带回 |
| **错题** | 错题本 · 错误守卫 | 记错误与修法、召回、绕行根治移除；永久规则才需要人确认 |
| **接入** | 六家宿主 hooks · Skill · MCP · CLI | 自动采集注入、按需查写、手动全量；没接 hook 的 agent 仍可用 MCP/CLI |
| **接入** | 本机 Agent 发现 · 后台收尾 · 模型后端 | 发现装了哪几家、复用单后台会话收尾、接模型后自动补账 |
| **界面** | 看板 · 会话库 · 画布 · 项目工作台 | 整理状态、阶段括号、项目上下文与任务验收，一屏看清主线 |
| **界面** | 画像 · 错题 · 用量 · 模型配置 · 说明 | 全局偏好、错题处置、真实成本、Key/模型与完整使用手册 |
| **界面** | 架构页 | 运行链路、模块明细与 Three.js 三维工作路线图；从会话库顶栏进入，不在 App 左栏 |
| **运维** | 升级 · 全局暂停 · 托盘与应用窗 | 拉代码后自动同步、需要时释放内存、桌面双击即开 |

看板的「功能」区按同一份注册表实时渲染，每项标可用 / 关闭 / 异常；新增或删减功能会自动对应，不用另写清单。

## 页面长这样

<table>
<tr>
<td width="50%"><img width="100%" src="docs/img/canvas-far.png" alt="画布：阶段括号与每块一句题名"></td>
<td width="50%"><img width="100%" src="docs/img/library.png" alt="会话库：按 runner 分组与整理状态"></td>
</tr>
<tr>
<td><b>画布</b>——按压缩边界切成块，主线按步号从左到右折返，插曲贴在宿主行下方；滚轮缩放换的是描述密度：近景全明细、中景一行干什么、远景只留块号与短题。底部「写入」框把续做请求直接落进账本。</td>
<td><b>会话库</b>——一个 hub 服务本机所有会话，按 runner 分组；顶部可切「用量 / App 看板 / 架构与路线图 / 全部」并搜索标题、工作目录或会话 ID，绿点＝15 分钟内写过，行尾色标标出整理状态，下方是项目任务进度。</td>
</tr>
<tr>
<td colspan="2"><img width="100%" src="docs/img/architecture.png" alt="架构页：运行链路、模块明细与三维工作路线图"></td>
</tr>
<tr>
<td colspan="2"><b>架构页</b>（从会话库顶栏进入）——三个标签：运行链路、模块明细、工作路线图；运行链路把宿主来源、切段、建账、投影、账本读写与收尾闭环摊开，模块明细可搜可点，工作路线图是 Three.js 本地渲染的三维路线。</td>
</tr>
</table>

<sub>看板／会话库／画布为当前版本真机渲染（标题与统计用中性演示值）；架构页是工具自身的模块图，不含会话内容。</sub>

## 一条对话是怎么变成账本的

<img src="docs/img/layers.svg" width="100%" alt="段 → 块 → 步 → 阶段 → 章 五层，正文留在源文件里按锚点回读">

| 层 | 是什么 | 谁写的 |
| --- | --- | --- |
| **段** | 压缩边界切出的区间，锚点＝源文件行区间 | 规则 |
| **块** | 一次真人提问管的那几段 | 规则 |
| **步** | 只有含主线块的步才编号，插曲另起一行 | 规则 |
| **阶段** | 连续几步算一程，配六格说明 | 模型写 · 工具验 |
| **章** | 几十程并成「一大块」，九格接手页 | 模型写 · 工具验 |

**正文一个字都不搬进账本。** 段、块、步、阶段、章都只是索引；要读原文就 `body S07`，锚点解引用回源 JSONL。源日志被宿主清掉了，会回落到画布服务过的那份逐字归档，并明确声明「读自归档，不是新的真相」——这份归档自此就是那份对话的**唯一副本**，清理 `tool/out/` 前先把它们备份走。

## 五分钟跑起来

```bash
# 1) 装 Node ≥20（接 OpenCode 要 22.5，低于它只是那一家来源跳过）
# 2) 克隆仓库
git clone https://github.com/zhl110/convledger.git
cd convledger

# 3) 装起来（按 Agent 选装，不再一键把所有检测到的全装上）
#    Windows：双击 install.cmd → 列出现有 Agent，问你装哪个；
#             或双击对应的 install-<agent>.cmd（如 install-qoder.cmd）只装那一家
#    Linux/macOS：跑下面这条（会问你装哪个），或 setup --client <agent>
node tool/bin/convledger.mjs setup --choose
```

`setup` **按 Agent 装**：先问装哪一家（`--choose`），只装你选的那家的 Skill 与 hooks，其余不碰；每家有独立脚本 `install-<agent>.cmd`；要一次装全部才用 `--client all`。装的样子：体检 Node、账本目录与 8765 端口 → 找本机装了哪几家宿主（**只数这台机器上真有源的**）→ 按选中那家装 Skill 与 hooks → **只建「你此刻正在用的这一段」的账，历史一段都不建**（打开哪段建哪段；要历史加 `--build N` 或 `--all`）→ 建桌面与开始菜单快捷方式。**默认不起常驻服务**（装完不占后台内存，不让人一装就卡）：双击桌面「convledger 地图」或跑 `convledger map` 才起；想装完就起加 `--hub`。结尾固定四行「下一步」，包括**还缺什么**（没建账的个数、没接的来源），不写「一切就绪」。

**全局暂停**：App 顶栏点一下写 `tool/out/HUB-PAUSED` 并停掉常驻 hub，之后 `setup`/`upgrade`/宿主事件都不自动再起；恢复靠双击桌面图标或 `convledger map`（会先删标记）。即使 hub 在跑，没有活动会话时也不会后台建账（`autoBuild` 默认关，综述只在会话收尾/压缩时由 agent 补）。

装完想先看看它长什么样，不用拿自己的会话试：

```bash
node tool/bin/convledger.mjs --version            # 看当前版本
node tool/bin/convledger.mjs sessions --all      # 本机有哪些会话、建账了没有
node tool/bin/convledger.mjs map                 # 起 hub，打印本会话画布地址
node tool/bin/convledger.mjs outstanding         # 链路欠项自检
node tool/hooks/install.mjs --client all         # 单独重挂压缩边界注入（Qoder / WorkBuddy / OpenCode）
```

关掉窗口不会停 hub。要回来：双击桌面或开始菜单里的「convledger 地图」，或跑 `convledger app`——打开的是 Edge/Chrome 的 `--app` 应用窗口（无地址栏、无标签页、不加载扩展，落在 `/app` 本机看板；重复点只会聚焦同一扇窗，没有 Chromium 浏览器才退回默认浏览器）。看板只认带 token 的桌面应用窗，直接开 `http://127.0.0.1:8765/` 会 403；需要地址时跑 `convledger url --copy`。

### 本机看板：九页一个壳
左栏固定九个入口，页面都在应用窗里切换，不跳到浏览器标签页：

| 入口 | 看什么 |
| --- | --- |
| **看板** | 整理覆盖（块综述进度）、账本总量、本机 agent 卡片（收尾／补账／前台档位、一键连接／修钩子／装 Skill，下方列出扫到但未适配的 agent）、最近经验、记忆摘录、功能面板、最近事件；有错题时顶部出红色告警条 |
| **会话** | 本机所有会话，按 runner 分组；搜标题／工作区／会话 ID，绿点＝15 分钟内写过，红点＝有错题；顶栏可进架构页 |
| **地图** | 当前会话的画布，内嵌 `?embed=1`，整屏只有一套导航 |
| **工作台** | 每项目六组：总览｜内容与架构｜规则与经验｜错误｜执行｜来源；任务明细、依赖、验收与回源在“执行”，内嵌 `?embed=1` |
| **画像** | 全局用户表按九类维度分组；永久错题只读展示 |
| **错题** | 单列：待补修法 / 已解决 / 已绕过 / 已固化 / 已忽略；点行展开完整报错、修法与锚点，已忽略另折成一栏；已绕过带根治命令与「复制」，可「已根治」移出；永久/例外仅非空时出现 |
| **用量** | 按 agent、每个会话、每次注入列宿主上报的 token／credits 与本工具回读开销；没上报就写未上报 |
| **模型配置** | 已存 Key 钥匙串：每条 Key 一张卡片，底下直接列自己的模型；点模型即切到该 Key 的这个模型，可单独测试／使用／删除。自动路由的 Key（如 OmniRoute）会标出来、不用选模型；需要选模型的 Key 可按模型能力调思考深度。另有接入新 Key、读本机 OW Bridge、接本机 Magpie、测试连通、断开与补账总闸。设置页顶部按真实调用结果标出当前模型能不能用（成功／失败／未测）与后台补账是否在跑 |
| **说明** | 完整使用说明书：安装与启动、界面地图、账本结构、Agent 接入、日常流程、命令手册、模型与补账、档位、工作台、记忆画像错题、数据安全、排障、升级卸载；页底标当前版本与制作人 |

看板顶部另有**全局暂停**：停掉常驻 hub 释放内存，之后 `setup`／`upgrade`／宿主事件都不自动再起；双击桌面图标或 `convledger map` 恢复。看板里的「画像」与「建账」是全局档位，和每张 agent 卡片里的「收尾／补账」分开。

### 桌面窗口：Edge/Chrome 应用窗

桌面入口和 `convledger app` 用 Edge/Chrome 的 `--app` 打开 `/app`：没有地址栏和标签页，也不加载浏览器扩展；并发/重复点击由 `out/app-launch.lock` 原子锁串行，只开一扇并聚焦已有窗口。窗口、任务栏分组与 Alt-Tab 归浏览器进程。窗口图标由 hub 的 `/favicon.ico`、`/convledger.ico` 与 `/manifest.webmanifest` 提供，这些静态资源免 token，避免任务栏回退成浏览器默认 logo。应用启动后，Windows 通知区域（任务栏右下角）常驻一个 ConvLedger 小图标；关掉主窗后仍留在这里。图标按系统托盘的实际像素尺寸（16/20/24px）矢量重绘，托盘进程 DPI 感知，高分屏下不发虚。任务栏上的应用窗图标由托盘直接设置：Chromium 只给窗口 16px favicon，150% DPI 下任务栏要 24px，会被放大发虚；托盘按 `SmallIconSize`/`IconSize` 重绘 HICON，用 `WM_SETICON` 写到窗口上，并每 1.5s 巡检盖回。浏览器标签页、收藏与快捷方式用彩色 `/favicon.svg` 加九帧 `convledger.ico`（16/20/24/32/40/48/64/128/256）。**单击图标直接把主窗恢复并置前**（没有窗口才新开一扇），右键弹出与应用同风格的圆角菜单「打开 / 重启 / 退出」，不再是系统旧式方角菜单。托盘在运行时每 4 分钟给 hub 一次保活，关窗后不会走空闲回收，退出托盘时显式 `convledger map --stop`；关掉主窗时托盘会在屏幕外留一扇同 profile 的热窗（关掉渲染节流），单击图标直接把它移回并置前，页面与原状态不重载。没有热窗可用时（首次启动/托盘刚重启），新窗口先铺上次的快照再更新，不会从白屏、0 会话重新加载。Windows 首次可能把它收进 `^` 溢出区，拖到任务栏一次即可固定。

**不使用 Electron 壳**：2026-11-14 用户明确否决（有 bug），因此仓库不再有 `tool/app/`、`electronApp()` 或 Electron 依赖，运行时依赖仍为零。Edge 首次启动专用 profile 时会往桌面生成名为 **Microsoft Edge** 的快捷方式（目标带 `--source-shortcut-location=desktop`）；应用窗启动参数已加 `--no-first-run` 与 `--no-default-browser-check`，真机复现验证不再生成。若机器上还有历史遗留的 Edge 快捷方式，可以直接删；安装器只写「convledger 地图」这一个快捷方式（目标 `wscript.exe … open-app.vbs`，图标 `convledger.ico`）。以后若要独立进程或独立任务栏身份，先提原生壳或 PWA 方案并获批，不擅自恢复 Electron。

在 Agent 里让它自己开页面：`map` / `setup` 别加 `--open`（那只开系统浏览器），拿到打印的地址后由 agent 用宿主的浏览器面板打开。

看板「本机 agent」每张卡片里直接调三件事：**收尾**（把本会话新记录并入项目任务，按真人回合：每轮 / 每 5 轮 / 压缩时）与**补账**（补缺综述的块，按缺块数：每轮 / 缺 5 块 / 压缩时）。**前台**（当前对话要不要亲自去补账／收尾／画像，按 Agent 覆盖：零前台 / 自己补账 / 前台补账，默认零前台）。地图顶栏和模型配置页都不再放这些开关。所有 Agent 默认跟机器级，不再给 WorkBuddy 写死「压缩时」；需要时自己在 WorkBuddy 卡片里选。

**前台档位（2026-11-25 起默认「零前台」）**：当前对话不再被补账 / 收尾 / 画像占用——没接模型后端时不再由当前 Agent 补账，欠项留着（`convledger outstanding` 可查），接上模型后端后由后台 `closeout --auto` 静默补。要恢复旧行为：`convledger prefs --foreground on`（可按 Agent / 会话覆盖）。

项目工作台按**总览｜内容与架构｜规则与经验｜错误｜执行｜来源**六组呈现，任务明细仍完整保留在执行组，不再遮挡项目主线。上下文组只读，每条正文带来源；文档或任务 revision 变化时缓存标 stale。Agent 开场只注入 ≤120 tok 的项目指针，需要接手时运行 `convledger context --project <键|名字>` 取 ≤800 tok 的完整包，不自动注入 PRD、任务全表、错题原文或会话正文。CLI、MCP `ledger_context`、hook 与工作台共用 `tool/src/project-context.mjs`，完整包由 worker 按单项目生成缓存，主线程不扫全库。

项目工作台的**「规则与经验」**读有效项目记忆与块综述 lesson，**「错误」**汇总待补修法、可复用错题与活跃守卫；`basis=model` 不升级为 verified。用户画像仍是全局一份；brief 先保底验收/边界/反馈，再按「条目场景标签优先 + 旧条目维度兜底 + 关键词补位」挑相关条目注入，不整表塞入。`convledger export` 会把经验写进 `PROGRESS.md`，并在 `out/exports/projects/<项目名>--<项目键>/sessions/<会话>-notes.md` 生成可直接拿走的会话笔记（章、阶段、经验、回读命令）。

## 给 Agent 用的时候

新上下文进来，第一跳不用人提醒就有东西读——压缩边界由 hooks 注入这一层：

```text
[convledger · 工具派生，不是模型记忆] 会话启动自动续上：
账本 demo0001 · 596 段 / 253 块 / 179 步 · 阶段 35 段覆盖第 1–176 步 · 章 6 段覆盖第 1–176 步
章 6 · 第 168–176 步 · 块 240–250 · 读得出也装得上
  目的：把前面每一层交给人读、交给新机器装：读的一方不点也能看懂一大块，装的一方一条命令就用得上。
查法：handoff（接手一页）· brief --chapter n（九格）· steps（全块）· body Sxx（逐字原文）
```

除了等 hooks 自动注入，支持 MCP 的宿主还能把账本当**本地数据源**按需查/写：`setup --mcp` 注册一个 stdio 薄服务端（12 个工具：brief / find / body / steps / digest / outstanding / context / summarise / structure / claim / guard / sync），底层仍是同一个 CLI、闸门不变。MCP 只负责「模型想起来去查」，采集与自动注入仍靠 hooks。`ledger_context` 显式取带来源的项目上下文；`ledger_guard` 让 agent 自报「有工具没用/走错路」或回执误报。

能力分四层，看板上每张 agent 卡都会标：**Hook** 自动采集/注入/收尾、**MCP** 按需查写、**Skill** 使用说明、**CLI** 手动全量命令。只有 Hook 是自动的——只接了 MCP 的 agent 仍然能查账本、写综述/阶段/任务，但不会自动建账、不会自动注入，也不会在收尾时被提醒；如果没有来源适配，它只能查/写已有账本。

一整块（章）的接手页长这样——`convledger handoff` 的真实输出，数据取自上面那张演示账本：

```text
章 2 · 第 16–30 步 · 块 16–30 · 阶段 4–6 · 搜得出也带得走
basis=model（归纳，不过六条判据） · 写于 2026-11-03 03:30
一开始的目的：让五千条笔记既搜得快、筛得准，又能整库导出与备份，最后打成别人双击就能用的包
走到哪：倒排索引与增量更新接上，组合筛选与高亮可用，导出备份恢复定时四条路跑通，免安装包在干净目录走过一遍
核心规则与原则：两处要显示同一件事就共用一份函数；性能要有基线才谈回归；首跑要在隔离环境从头走
碰过的壁：慢响应会盖住新结果，需按序号丢弃；安装路径含空格与中文时启动脚本没加引号直接起不来
怎么接手：这一章的产物都在文档与打包脚本下，接手先读上手指南，再从块表找对应块回读原文
```

块表是给人和 agent 共用的同一份编号——`convledger steps` 一次调用拿到全部块，每行自带回读命令：

```text
块 30 · 主线步 30 · 插曲支 0 条 · 已证增量 0/30 段（其余块只有结构，没有过判据的话可说）
  6   步6 主线     S06         第 6 句     支1 写2 | 换存储｜JSON 文件改数据库 ⇒ 写入不再整档重写，崩溃不留半截文件 | convledger body S06
  7   步7 主线     S07         第 7 句     支1 写1 | 迁数据｜迁老数据｜逐条核对条数 ⇒ 迁移可重放，核对报告可复查 | convledger body S07
```

## 错题本：不只记错，还要能根治

工具失败、用户纠正、测试失败会由 hooks 自动进本机错题本；`grep` 没匹配这类预期非零、压缩摘要和系统注入文本不算错误。

- 状态自动推进：**待补修法 → 已解决 / 已绕过 / 已固化 / 已忽略**；普通错题不要求人逐条裁决。
- 每条都能点开：完整报错、工具、出现次数、首次/最近时间、修法或绕行路径、命令与原文锚点；已忽略单独折叠。
- 同类错误再出现时，Stop 会召回上次修法并注入上下文，同时累计 `已召回 / 已避开`；原样重试、换方法成功、失败后直接 Edit/Write 同一文件，都会自动认作修法。
- **绕行不是终点**：`已绕过` 的条目直接显示错误原文里的根治命令和「复制」按钮——复制内容只有命令本身，可直接发给 Agent 执行。补全根因后点「已根治」把它从错题本移除；如果根治命令本身执行成功，Stop 也会自动移除。移除后不留召回负担，审计副本留在 `root-fixed.jsonl`。
- 只有同一错出现 ≥3 次且有修法时，页面才提示「升永久」；必须人点一下才写用户表。

命令：`mistake` · `mistake --root-fix M001` · `mistake --feedback M001 --outcome injected|avoided`；永久规则与误报回执仍走 `guard`。

## 为什么它不糊弄你

- **工具一次模型都不调。** 综述、阶段、章、记忆都是「模型写、工具验」的外挂表，写入口各有闸门：块综述四道、阶段八类、认识增量六条反编造判据、记忆 G0–G9。闸门不过就整批不写，**不改判据迁就文字**。
- **锚点带 hash，账本一变旧说明自动失效**，回落成结构事实，绝不把旧的概括挂到新的内容上。
- **模型写的一律标注**：页面上写着「模型综述／模型说明（归纳，不过六条判据）」，`basis=model` 永远不等于 `verified`。
- **标题不许截原话**：卡片题名优先用综述；没有综述只许写「写 xx 等 n 件」这类派生标题并标注，不拿半句用户原话顶替。
- **结构账本可整目录重建**，对源日志全程只读；`tool/out/` 删掉，账本从源文件重新长出来。**唯一例外是逐字归档**：画布服务过的会话在 `store/<会话>/source.jsonl` 留一份逐字副本，宿主清掉源日志后它就是那份对话的唯一副本，删了找不回来——`setup --uninstall` 会先点名哪些会话只剩归档。
- **hook 是只读推送层**：拿不到账本就一个字都不注（fail-open），也不许在 hook 里现写阶段或综述——那等于绕过闸门往上下文里塞话。

## 命令一览

`[--session 会话前8位] [--store 账本根]` 所有命令通用。下面是最常用的那几条，全部命令见 `convledger help`。

| 想做的事 | 命令 |
| --- | --- |
| 新设备按 Agent 选装 / 撤干净 | `install-<agent>.cmd` · `setup --choose` · `setup --client <id\|all>` · `setup --uninstall` · `setup --check` |
| 知道自己在哪 | `brief` · `brief --chapter n` · `handoff` |
| 逐程检索 | `steps` · `show` · `card S07` · `body S07-S11` |
| 写外挂表（模型写、工具验） | `digest --block N` → `summarise --put` · `phases --put` · `chapters --put` · `claim` |
| 给工具接一个模型（全面接管补账） | 打开 App 左栏「模型配置」填 API Key 即可；命令行等价：`llm --key <key>`（只给 key，自己认端点与模型）· `llm --bridge`（读本机 OW Bridge）· `llm --magpie`（接本机 Magpie 网关 127.0.0.1:3425，回环免 key）· `llm --key <k> --base-url <url>`（任意 OpenAI 兼容网关，回环可免 key）· `llm --test`。接上后每条 Key 的模型清单就在卡片里，点模型或 `llm --model <id>` 即可切换，`llm --reasoning low|medium|high` 调思考深度，都不用重贴 key。`closeout --auto` 接管块综述/收尾任务/题名/阶段/记忆/画像。**OmniRoute 默认选 `auto` 路由**（跨提供方自动回退），测试与补账按 120 秒超时；`--test` 会绕开它的语义缓存、真实打到上游。Magpie 同样按慢后端分档（chat 120s / test 60s），网关列出的 `provider/model` 名原样使用 |
| 链路自检与经验出口 | `outstanding` · `lessons` · `rules` · `requests --pending` |
| 跨会话记忆与交接 | `memory` · `memory --digest` · `export` · `export --check` |
| 错题本与守卫 | `mistake` · `mistake --stats` · `mistake --root-fix M001` · `mistake --feedback M001 --outcome injected\|avoided` · `guard` · `guard --report` · `guard --feedback G001 --outcome different-cause` |
| 看 token 消耗 | `usage` · `usage --json`（App 壳「用量」页同源） |
| 代码更新后同步工具 | `upgrade` · `upgrade --check`（Skill 副本／常驻 hub／版本水位）；`git pull` 后自动跑一次，触发器由 `convledger on` 装进本机 git hooks。**纯版本升级（无本地源码改动）只做 `upgrade --check` + hub `/health` 两项**；全量自测只在改过 `tool/src` 或 `tool/test` 时跑 |
| 项目任务闭环 | `progress --project <键>` · `sync --prepare` → `sync --put` |
| 把页面拉起来 | `app` · `map` · `url --copy` · `map --stop` |

## 系统与运行时支持

以 2026-11-14 本机核对为准。**平台门槛、常驻方式或桌面窗口有变化时，改这一节，并在同一次提交里重跑对应平台的测试。** 不拿旧平台的结论套新版本。

| 层面 | 现状 | 未覆盖 / 注意 |
| --- | --- | --- |
| 运行时 | Node ≥20（以 `node -v` 为准）；运行时零 npm 依赖 | OpenCode 来源需要 Node ≥22.5（`node:sqlite`）；Node 20 会跳过它，其它宿主不受影响 |
| Windows | 已验证：全量自测当前 **265/265**（零新增失败，以最近一次输出为准）；桌面与开始菜单快捷方式、ICO、PowerShell 进程识别、端口占用回退 | 「干净机器双击 `install.cmd`」只在隔离用户目录里走过装与撤，没在真桌面点过；无代码签名 |
| Linux / WSL | 部分验证：安装器写 `~/.local/share/applications/convledger.desktop`，剪贴板走 `xclip`、打开走 `xdg-open`；WSL Ubuntu 上次跑到 68/68（旧版本） | 用量看板之后**没有在 Linux 重跑全量**；应用菜单入口没在真桌面点过；WSL 必须用 `/mnt/c/...`，日志不要放 `/tmp` |
| macOS | 未实测：代码里有 `open` / `pbcopy` 分支 | 没有 `.app` 打包、签名或公证；用 `bash open-map.sh` 或 `convledger url --copy` 回到页面 |
| 常驻服务 | Hub 固定 `127.0.0.1:8765`，只绑本机回环；端口被占时自动顺延到空位并打印临时地址（`--port` 可手动指定） | **没有 Windows 服务、systemd unit 或 launchd**：hub 是当前用户进程，重启/注销后不会自己起来；靠桌面快捷方式、`convledger map` 或 `map --serve` 拉起 |
| 桌面窗口 | Edge/Chrome `--app` 应用窗：无地址栏/标签页、不加载扩展、单实例聚焦；任务栏图标由托盘按真实像素尺寸注入，favicon/manifest 免票提供 | 窗口、任务栏分组与 Alt-Tab 归浏览器进程；Edge 首次启动专用 profile 可能自建「Microsoft Edge」桌面快捷方式，已用 `--no-first-run` / `--no-default-browser-check` 抑制，历史遗留可直接删；不内置 Electron 或原生桌面壳 |
| 权限与数据 | 按用户安装，不需要管理员；只读宿主日志，写 `tool/out` 与用户级 Skill/hooks 配置；hub 只监听回环 | 系统休眠、锁屏、多用户并发没有专门验证；宿主 hook 投递仍依赖宿主应用本身在运行 |

宿主（Qoder / Qoder CN / Claude Code / WorkBuddy / OpenCode / Codex）的接入位置、事件名与投递证据**不在本节**，以 [tool/HOSTS.md](tool/HOSTS.md) 为准；状态分「已验证 / 部分验证 / 未实测」。

## 如实的边界

- 「干净机器上双击 `install.cmd`」这条路径在开发机上没法验（会动真桌面），只在隔离的临时用户目录里从头走过装与撤。
- OpenCode 插件投递与后台派活已在真机跑通（见 [`tool/HOSTS.md`](tool/HOSTS.md)），但**改完插件要重启 OpenCode**：常驻 service 不热加载用户目录里的插件；它的投影是缓存，锚点指向投影字节而非宿主原始行。Claude Code 真机也跑通了 SessionStart 注入、Stop 回流建账与 **Agent（`run_in_background: true`）后台派活**——后台子代理在主线结束后仍写出文件，压缩事件未单独取证；headless 用 `--allowedTools` 时要放行 Bash/PowerShell，子代理才跑得了 convledger。Qoder CN 0.5.21 已真机验证压缩边界、SessionStart 注入、PreToolUse / PostToolUse、独立 `qoder-cn` 归因，以及 Stop 与模型后端 `closeout --auto` 执行、结果落盘和冻结会话补写；仅未接模型时的独立后台会话派活仍未单独取证。改派活方式前先读 [`tool/HOSTS.md`](tool/HOSTS.md) 的「六家的脾气」与「派活入口必须先核实」：工具名必须在该宿主当前版本的 SDK/文档里对得上，并有真机留痕；`convledger caps` 会点名缺出处或已证伪的表项。当前六家接入状态以 `convledger caps --json` 的 `status` / `gaps` 与 [`tool/HOSTS.md`](tool/HOSTS.md) 一页表为唯一权威：**Qoder / Claude Code / WorkBuddy / OpenCode 四家已验证，Qoder CN 部分验证，Codex 未实测**；CHANGELOG 历史条目里的「未实测」是当时结论，不代表现在。
- 块综述、阶段与章说明**必须由模型在会话里补**，工具不代写；`outstanding` 是链路欠项的唯一出口，缺的就摆在报告里。
- 上面那些界面图是当前版本的真机渲染（架构页除外，它是工具自身的模块图）；看板与会话库的标题、统计数字用中性演示值，真实界面结构相同，内容是你自己的会话。

## 版本、升级与卸载

- **版本有两个号，别混**：**基准版**见 `tool/package.json`（只在对外功能批次时手动上调）；**构建号**是桌面应用窗与 brief 显示的版本 = 基准 patch + 自上次改 package.json 以来的提交数（会随开发提交递增）。**对外 tag / Release 一律用发布当天的构建号**——当前 `v0.3.127`（[发布说明](https://github.com/zhl110/convledger/releases/tag/v0.3.127)），不是基准版。`v0.1.0` 是第一个对外版本；接口稳定之前不进 1.0。发布记录在公开仓 [Releases](https://github.com/zhl110/convledger/releases)，行为级变更逐条在 [CHANGELOG.md](CHANGELOG.md)。命令行看对外版本：`convledger --version`。发布口径详见 `PUBLISH.md` 第 4 节。
- **v0.3.127 亮点**：设置页状态 hero 化与模型分组折叠；桌面启动闪窗根治（主窗首帧即见）；说明书按使用路径重排；综述长度改软上限（内容合理但长不再打回重写，卡片留白折叠）；前台补账常驻会话 + 定时器主动注入。完整清单见发布说明。
- **机制总览**：运行流程、收尾/补账/画像、档位位置、规则与已知边界一页看 [tool/MECHANISM.md](tool/MECHANISM.md)。
- **升级**：`git pull --ff-only` 落地后 `post-merge` 转发壳自动跑 `upgrade`，一次对齐八家 Skill 副本、快捷方式、hub 与版本水位；新机器先跑 `convledger on` 或 `setup` 装上钩子。纯版本升级只做 `upgrade --check` + hub `/health` 轻量确认，全量自测只在改过 `tool/src` 或 `tool/test` 时跑。改了 `tool/web/` 或 `src/` 要重启 hub（`map --stop` 再 `map`），**已经开着的页面刷新一次**。
- **卸载**：`setup --uninstall` 只撤自己写过的东西——Skill 文件、`settings.json.hooks` 里自己的六条（别人的 hook 与配置键原样保留）、那两个快捷方式。账本的结构部分是派生数据，命令只打印路径，删不删由你决定；但逐字归档不可重建——卸载时会点名「源日志已被宿主清掉、归档是唯一副本」的会话，删目录前先把它们备份走。

## 目录与工程侧

```
tool/
  bin/convledger.mjs        唯一入口（命令分发全在 src/cli.mjs）
  src/                      账本与派生：project/segment/build/facts/store/view
                            外挂表：claims/summaries/phases/chapters/topics/notes
                            读面：brief/map/project-page/library/current/projects
                            项目闭环：progress/state-io/sync/export/memories
                            错题与守卫：mistakes/guards
                            模型与维护：llm/closeout-auto/usage/upgrade/refresh/window
  web/                      app（本机看板壳）、hub、atlas（画布）、architecture（架构页）
                            agents/（宿主图标）、icons/、vendor/（Three.js 本地副本）
  hooks/                    ledger-brief.mjs（Qoder/WorkBuddy）、opencode.mjs + 插件、install.mjs
  skill/                    convledger 正本与 install.mjs（同步到各宿主用户级目录）
  out/                      派生数据：store/<会话>/（含逐字归档，宿主清源后唯一副本）、projects/<键>/、exports/（结构可重建，不入库）
docs/img/                   README 用的图
```

- 提交前密钥扫描：`node tool/scan-secrets.mjs`（gitleaks 扫历史与暂存区；`--staged` 只扫暂存）。
- 自测：`node tool/test/selftest.mjs`（含 LLM 接管与五段补账、升级轻量确认、OpenCode 投影与跨实例派活闸门、Claude Code 会话根与补建账本、setup 宿主检测与隔离 HOME 端到端装/撤、桌面窗与托盘、错题采集/召回/根治移除、署名与命令面漂移守卫）。
- 几条不能破的纪律：**正文不搬进账本**、**闸门不过就不写**、**没验过的不说通过**、**hook 只读**。细则见命令行 `--help` 与说明书页。

## 免责声明

- **代码可见/可用不等于作者兜底**：本项目仅供学习与自用，使用者自行承担使用风险。
- 本工具会读取本机会话日志、在本机起一个只监听 `127.0.0.1` 的服务，并可选地注册 hooks（会执行命令行）。请只在本机使用，不要暴露到公网，也不要把不信任的数据喂给它。
- **赞赏属于自愿捐赠**：不承诺 bug 修复、技术支持或售后。
- **不得用于任何违规用途**：使用者对自己的行为负责；因使用本项目引起的任何责任由使用者承担。

## 许可

源码可见：源码可见，**免费使用全部功能、允许二创、允许非商业分享；不可以售卖或收费分发**；二创必须保留 `Required Notice` 并遵守附加条款。完整条款见 [LICENSE.md](LICENSE.md)——采用 PolyForm Shield 1.0.0，不是 OSI 开源许可。

## 数据与隐私

账本、导出与会话原文只留在你本机，不会上传；工具只读宿主的会话日志，产出都写在 `tool/out/`。仓库不携带任何真实会话内容。

## 如果它帮到了你

这个工具免费，Node 运行时零依赖；三维架构页把 Three.js 作为本地 vendor 文件随仓库分发（`tool/web/vendor/three.module.min.js`，MIT），不装 npm 包、不访问 CDN，也不会为了功能向你要钱。
如果它确实替你省了时间，可以自愿请我喝杯咖啡——**这是个人打赏，不是购买服务**：不影响功能、排期与支持，也不开具发票。

| 微信赞赏码 | 支付宝赞赏码 |
| --- | --- |
| ![微信赞赏码](docs/img/reward-qr-wechat-300.png) | ![支付宝赞赏码](docs/img/reward-qr-alipay-300.png) |

微信 · 支付宝

扫码即表示你了解：这是个人赞赏，不是商品或服务交易。感谢支持。

内容由AI生成

---
AIGC:
  Label: "1"
  ContentProducer: 001191340100MA8QP9WJ5400000
  ProduceID: d32fc409-35c1-4789-b2f2-256f385a4490:b5d2e278-13df-4c86-b115-2ddcd2b5da8f
  ReservedCode1: ""
  ContentPropagator: 001191340100MA8QP9WJ5400000
  PropagateID: d32fc409-35c1-4789-b2f2-256f385a4490:b5d2e278-13df-4c86-b115-2ddcd2b5da8f
  ReservedCode2: ""
---
