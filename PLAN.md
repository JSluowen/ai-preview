### 标题

`webrtc-cdp-tech-plan.md` 统一整合为方案 A（Express + ws + playwright-core + npx SDK）

### Summary

- 方案统一为单一路线：**Node SDK + CLI 双入口**，服务端采用 **Express + ws + playwright-core（external CDP 优先）**。
- 前端栈固定为 **React 18 + Semi Design + TailwindCSS + Rsbuild**，前后端统一 **TypeScript(strict)**。
- 前端交互对齐 Cursor Simple Browser：`顶部导航栏 + 实时浏览视口 + 浏览器终端面板 + 连续点选模式`。
- 后端聚焦低延迟与可治理：`P2P WebRTC`、`Media Producer sidecar`、幂等回执、安全策略与可观测性。
- 文档主线仅保留方案 A；其他方案仅作为后续评估，不影响当前实现决策。

### Expected Final Outcome（预期最终效果）

- 产品效果
- 用户打开 Viewer 后可直接使用完整顶部导航（后退/前进/刷新/停止/地址栏/点选/终端），交互行为与 Cursor Simple Browser 一致。
- 浏览器画面稳定实时显示，命令执行与画面反馈可感知低延迟，支持弱网降级和自动恢复。
- 页面元素连续点选可持续工作，输出结构化信息（selector/xpath/frameId/shadowPath/boundingBox/textPreview/actionId）。
- 浏览器终端支持页面 JS 表达式执行与 console/error 输出，不暴露系统 Shell 能力。
- 技术效果
- 前后端统一 TypeScript(strict) 与共享类型，命令/事件/回执全链路类型可追踪。
- 传输链路清晰：REST 负责会话与命令提交，ws 负责事件与回执，WebRTC 负责媒体画面。
- 幂等与回执一致：`actionId + idempotencyKey` 保证去重、重试可控、UI 关联稳定。
- 安全与治理可落地：域名策略、内网拦截、频控、TTL 回收、CDP allowlist 全部可执行。
- 可运维效果
- 关键指标可观测：首帧时间、输入延迟、FPS、重传率、ICE 重连次数、命令成功率。
- 日志可按 `traceId/sessionId/actionId` 串联排障。
- `npx` 启动、`doctor` 自检、打包分发与 CI 检查可直接用于交付。

### Unified Architecture

- 入口与启动
- CLI：`npx @scope/browser-sdk serve --config ./config.json`、`doctor`、`install-browser(可选)`。
- SDK：`createBrowserServer()` 暴露服务实例；业务侧通过 `createSession / runCommand / onEvent` 交互。
- 启动流程固定：`配置加载 -> Express HTTP 启动 -> ws server 挂载 -> 浏览器模块延迟加载 -> warm pool 按需预热`。
- 组件分层
- `Viewer SPA`：导航、视口、点选、终端、状态展示。
- `Session Gateway(Express)`：REST 会话与命令入口。
- `ws Event Bus`：信令、回执、状态、日志事件流。
- `Command Executor(playwright-core)`：CDP 控制、页面操作、inspect/console 运行时执行。
- `Media Producer(sidecar)`：画面采集、编码、WebRTC track 推送。
- `Policy Guard`：域名/内网拦截、频控、TTL 回收、allowlist 校验。
- 核心链路
- 控制链路：`REST 创建会话/提交命令 -> ws 回执事件 -> 前端 actionId 关联展示`。
- 媒体链路：`Media Producer -> WebRTC(P2P) -> Browser Viewport`。
- 交互链路：`UI 输入 -> Command DTO -> CDP Input.dispatch* -> InputAck`。

### Frontend Technical Plan

- 技术栈与基础约束
- 运行时：`React 18` + `TypeScript(strict)`。
- UI：`@douyinfe/semi-ui`；样式：`tailwindcss`（`preflight: false`）+ `postcss` + `autoprefixer`。
- 构建开发：`Rsbuild` + `@rsbuild/plugin-react`。
- 通信：浏览器 `WebSocket`（事件）+ `WebRTC`（媒体）。
- 页面交互（对齐 Cursor Simple Browser）
- 页面结构固定：`Top Nav(56px) + Browser Viewport + Terminal Panel(底部抽屉，可拖拽高度)`。
- 顶部控件顺序固定：`后退`、`前进`、`刷新/停止`、`地址栏`、`页面元素点选`、`浏览器终端`。
- 地址栏规则：`Enter 导航`、`Ctrl/Cmd+L 聚焦`、无协议自动补 `https://`、非法 URL 前端拦截。
- 点选模式固定为连续模式：按钮开启后持续生效，再次点击按钮或 `Esc` 退出。
- 点选可视化：hover 高亮框 + 尺寸标签 + selector 预览；点击后输出结构化 pick 结果并保持模式。
- 终端固定为 DevTools Console 语义：JS 表达式执行、console/error 输出、历史命令、清屏。
- 终端边界：仅页面 JS Runtime，不提供系统 Shell。
- 前端状态机
- `IDLE -> CONNECTING -> LOADING -> INTERACTIVE -> PICKING -> DEGRADED -> ERROR`。
- 导航控件、点选按钮、终端按钮随状态切换可用态与禁用态。

### Backend Technical Plan

- 运行时与网关
- 运行时固定：`Node.js 20+` + `TypeScript(strict)`。
- REST 网关固定：`Express`。
- 实时事件与信令固定：`ws`（不引入 Socket.IO 协议）。
- 浏览器控制与媒体链路
- 浏览器控制固定：`playwright-core`（external CDP 优先，system chrome 兜底）。
- 媒体链路固定：`Media Producer sidecar` + `WebRTC(P2P)`。
- 默认媒体策略：`H.264`、`720p@30fps`，弱网降级 `540p@15fps`。
- NAT 穿透：`STUN + TURN(coturn)`，支持 ICE 重连与短时断网恢复。
- 命令执行、幂等与安全
- 命令状态机：`QUEUED -> RUNNING -> ACKED -> DONE|FAILED|TIMEOUT`。
- 会话状态机：`CREATED -> CONNECTING -> STREAMING -> DEGRADED -> CLOSED`。
- 幂等键固定：`actionId + idempotencyKey`，用于去重和回执关联。
- 导航与执行安全：`ALLOWED_DOMAINS`、内网/metadata 拦截、`CDP endpoint allowlist`。
- 频控与回收：按会话+用户+IP 限流，TTL 到期强制清理会话与连接资源。
- 可观测性
- 统一链路标识：`traceId / sessionId / actionId`。
- 指标采集：首帧时间、输入延迟、FPS、重传率、ICE 重连次数、命令成功率。
- 日志输出：结构化日志与错误码分层（导航、媒体、信令、CDP、策略）。

### Framework Panorama（Frontend / Backend / Engineering & Delivery）

- Frontend 框架全景


| 领域     | 必选                                | 推荐                       | 可选/后续     |
| ------ | --------------------------------- | ------------------------ | --------- |
| 运行时与语言 | `React 18`、`TypeScript(strict)`   |                          |           |
| UI 与样式 | `@douyinfe/semi-ui`、`tailwindcss` | `postcss`、`autoprefixer` |           |
| 构建与开发  | `Rsbuild`、`@rsbuild/plugin-react` |                          |           |
| 通信与能力  | 浏览器 `WebSocket`、`WebRTC`          |                          |           |
| 数据与状态  |                                   | `@tanstack/react-query`  | `zustand` |
| 校验与契约  |                                   | `zod`                    |           |
| 测试     | `vitest`、`@testing-library/react` | `playwright`             | `msw`     |


- Backend 框架全景


| 领域     | 必选                                 | 推荐                                   | 可选/后续          |
| ------ | ---------------------------------- | ------------------------------------ | -------------- |
| 运行时与语言 | `Node.js 20+`、`TypeScript(strict)` |                                      |                |
| 网关与实时  | `express`、`ws`                     |                                      |                |
| 浏览器控制  | `playwright-core`                  |                                      |                |
| 媒体链路   | `Media Producer sidecar`           | `ffmpeg`                             | 内嵌 Node WebRTC |
| NAT 穿透 | `coturn`                           | 公共 STUN                              |                |
| 安全治理   |                                    | `zod`、`rate-limiter-flexible`        |                |
| 可观测性   |                                    | `pino`、`OpenTelemetry`、`prom-client` | APM vendor SDK |
| 构建运行   | `esbuild`、`tsx`、`npm/npx`          |                                      |                |
| 测试     | `vitest`                           | `supertest`、`playwright`             | `k6`           |


- Engineering & Delivery 全景


| 领域    | 必选                             | 推荐                        | 可选/后续        |
| ----- | ------------------------------ | ------------------------- | ------------ |
| 代码质量  | `typescript-eslint`、`prettier` | `husky`、`lint-staged`     |              |
| 包与版本  | `npm`、`npm pack`               | `changesets`              | 私有制品库        |
| CI/CD |                                | `GitHub Actions`          | 自建 CI        |
| 运行与部署 |                                | `Docker`、`docker compose` | `Kubernetes` |


### Public APIs / Types / Runtime Config

- SDK（保持不变）
- `createBrowserServer(options): Promise<ServerHandle>`
- `createSession(params): Promise<BrowserSessionHandle>`
- `runCommand(sessionId, command): Promise<CommandResult>`
- `onEvent(sessionId, handler): () => void`
- Frontend Commands
- `Navigate`、`Back`、`Forward`、`Reload`、`StopLoading`
- `SetPickMode`、`PickElement`
- `ConsoleEvaluate`、`ConsoleClear`
- Events
- 信令与连接：`SignalOffer`、`SignalAnswer`、`SignalIceCandidate`、`SignalIceRestart`、`PeerConnectionStateChanged`
- 导航：`NavigationStarted`、`NavigationCommitted`、`NavigationFinished`、`NavigationFailed`、`HistoryStateChanged`
- 点选：`PickerModeChanged`、`PickerHoverUpdated`、`PickerSelected`
- 终端：`ConsoleMessage`、`ConsoleEvalResult`、`ConsoleEvalError`、`ConsoleExecutionContextChanged`
- 媒体与会话：`StreamFirstFrame`、`StreamDegraded`、`StreamRecovered`、`InputAck`
- Types
- `BrowserSessionHandle`、`BrowserCommand`、`CommandResult`
- `AddressBarState`、`PickerSelection`、`ConsoleEntry`
- `ConsoleEvalPayload`、`ConsoleEvalResultPayload`
- Runtime Config
- 浏览器与会话：`BROWSER_PROVIDER`、`CDP_ENDPOINT`、`WARM_POOL_SIZE`、`SESSION_TTL_MS`
- 安全策略：`ALLOWED_DOMAINS`、`CDP_ENDPOINT_ALLOWLIST`
- WebRTC：`ICE_SERVERS`、`TURN_USERNAME`、`TURN_PASSWORD`、`ICE_TRANSPORT_POLICY`
- 媒体：`VIDEO_PROFILE`、`TARGET_FPS`、`TARGET_RESOLUTION`、`MAX_BITRATE_KBPS`
- 实时通道：`WS_PATH`、`WS_HEARTBEAT_MS`、`WS_MAX_PAYLOAD_BYTES`

### Detailed Development Steps（开发步骤详细拆分）

- Phase 0：项目初始化与基线确认
- 建立目录约定：`apps/viewer`、`apps/server`、`packages/shared-types`（或等价结构）。
- 统一 Node/包管理版本，提交 `.nvmrc` 与基础脚本约束。
- 初始化 TypeScript 基线配置：根 `tsconfig` + 前后端子项目继承关系。
- 建立 lint/format/check 命令：`lint`、`format:check`、`typecheck`、`test`。
- 完成首轮“空跑验证”：安装依赖、执行 typecheck、确保脚本在 CI 可运行。
- Phase 1：共享类型与协议骨架
- 在 shared-types 中定义基础实体：`BrowserSessionHandle`、`BrowserCommand`、`CommandResult`。
- 定义命令枚举：`Navigate/Back/Forward/Reload/StopLoading/SetPickMode/PickElement/ConsoleEvaluate/ConsoleClear`。
- 定义事件枚举与 payload：导航、点选、终端、信令、媒体、回执事件。
- 定义统一错误码结构：`code`、`message`、`recoverable`、`hint`。
- 定义幂等字段规范：`actionId` 生成规则、`idempotencyKey` 去重窗口与冲突处理。
- 为全部外部输入/输出类型补 zod schema（或等价校验）并导出类型推导。
- Phase 2：Express 服务端骨架
- 创建 Express 应用与路由分层：`/health`、`/sessions`、`/sessions/:id/commands`。
- 加入中间件：请求 ID、JSON body 限制、统一错误处理、基础 CORS 策略。
- 挂载 ws server，定义连接握手、鉴权占位、心跳与超时断开策略。
- 约束 ws 消息 envelope：`type`、`sessionId`、`actionId`、`payload`、`timestamp`。
- 构建 Session Manager：创建、查询、关闭、TTL 回收与资源释放。
- 落地命令执行队列与状态流转：`QUEUED -> RUNNING -> ACKED -> DONE/FAILED/TIMEOUT`。
- Phase 3：Playwright/CDP 执行器
- 初始化 Browser Provider：external CDP 优先，失败后根据策略回退 system chrome。
- 建立 BrowserContext/Page 生命周期管理，与 session 绑定清理钩子。
- 实现导航类命令：goto/back/forward/reload/stop，补超时与错误映射。
- 实现输入类命令：click/type/scroll（按当前命令模型），输出 InputAck。
- 实现 inspect 执行：selector 生成、xpath 生成、frame/shadow 路径提取。
- 实现 console 执行：Runtime.evaluate、结果序列化、错误捕获与堆栈裁剪。
- Phase 4：Media Producer 与 WebRTC
- 建立 sidecar 进程管理：启动、健康检查、崩溃重启、优雅关闭。
- 定义 sidecar 与主进程通信协议：会话绑定、轨道参数、关键帧请求、状态回报。
- 完成 WebRTC P2P 信令对接：offer/answer/ice-candidate/ice-restart 事件流。
- 媒体参数默认值落地：H.264、720p@30fps；弱网降级为 540p@15fps。
- 接入 TURN/STUN 配置读取与动态下发，验证 ICE 连接路径。
- 实现媒体状态事件：首帧、降级、恢复、断流告警。
- Phase 5：安全治理与策略引擎
- 实现 `ALLOWED_DOMAINS` 校验与导航前拦截。
- 增加内网/metadata 地址拦截（IPv4/IPv6/域名解析后校验）。
- 实现 `CDP_ENDPOINT_ALLOWLIST`，阻断未授权 CDP 目标。
- 实现会话+用户+IP 多维限流（命令提交、ws 消息、会话创建）。
- 实现 `SESSION_TTL_MS` 强回收任务与资源清理确认日志。
- 增加安全错误码与修复建议文案（用于前端可恢复提示）。
- Phase 6：可观测性落地
- 接入结构化日志（pino）并统一字段：traceId/sessionId/actionId/userId。
- 接入指标埋点：首帧时间、输入延迟、FPS、重传率、命令耗时、成功率。
- 增加 ws 链路指标：连接数、断开原因、重连次数、心跳超时次数。
- 接入 OTel trace（HTTP + ws + command executor + media producer）。
- 建立“单次用户操作链路”日志串联示例，验证排障可用性。
- Phase 7：前端 Rsbuild 工程骨架
- 初始化 `Rsbuild + @rsbuild/plugin-react + React18 + TS` 项目。
- 集成 Semi 与 Tailwind，关闭 tailwind `preflight` 并确认样式无污染。
- 建立页面布局骨架：Top Nav、Viewport、Terminal Panel、状态栏。
- 建立全局状态层（session/connection/history/picker/terminal）。
- 接入类型化 API 客户端（REST）与 ws 客户端（事件分发器）。
- 完成基础错误提示、加载态、空态组件。
- Phase 8：顶部导航与地址栏交互
- 实现按钮行为：后退、前进、刷新、停止，并与历史可用态绑定。
- 地址栏实现 `Enter` 导航、`Ctrl/Cmd+L` 聚焦、协议自动补全。
- 实现非法 URL 前端校验与提示，不发起无效后端请求。
- 导航进行中切换 `刷新 -> 停止`，完成后恢复。
- 导航命令统一附带 `actionId/idempotencyKey` 并显示回执状态。
- Phase 9：连续点选能力
- 实现点选模式开关按钮与 `Esc` 快捷退出。
- 渲染 hover 高亮框、尺寸标签、selector 预览层。
- 点击后展示结构化结果面板并支持连续下一次点选。
- 支持 iframe/shadow DOM 目标，前端正确展示 frame/shadow 路径。
- 实现点选失败重试与错误提示（元素失效、跨域受限、页面切换中）。
- Phase 10：浏览器终端（DevTools Console）
- 实现终端输入框、提交、历史（上/下键）、清屏。
- 命令执行走 `ConsoleEvaluate`，回显结果、error、console 消息流。
- 支持对象/数组/异常的可读化渲染与折叠展示。
- 终端事件与命令回执按 `actionId` 关联展示状态。
- 终端面板支持展开/收起与拖拽高度记忆。
- Phase 11：前后端联调与体验打磨
- 打通 `createSession -> navigate -> pick -> console -> stop` 全链路。
- 校验页面状态机在连接中/加载中/降级/错误态下的 UI 可用性。
- 验证弱网下媒体降级与恢复提示一致性。
- 验证 ws 断连自动重连后的状态恢复策略（会话是否可复用）。
- 校验幂等：重复提交同 key 命令不重复执行且回执一致。
- Phase 12：测试体系建设
- 单元测试：shared types、命令序列化、错误映射、策略校验函数。
- 服务端集成测试：Express 路由、ws 事件流、命令状态机、限流与 TTL。
- 前端单测：导航栏交互、点选状态机、终端历史逻辑、错误提示渲染。
- E2E：启动服务后执行全链路脚本（导航、点选、console、会话关闭）。
- 回归测试：外置 CDP 不可达、TURN 不可达、ws 抖动、页面崩溃场景。
- Phase 13：发布与交付
- 完成 `npm pack` 白名单校验，确认产物不包含冗余文件。
- 验证 `npx @scope/browser-sdk serve`、`doctor`、`install-browser` 行为。
- 补齐部署文档：环境变量清单、TURN 配置示例、健康检查与故障处理。
- CI 设为门禁：lint/typecheck/test/e2e 通过后允许发布。
- 产出发布说明：功能清单、已知限制、回滚策略、观测看板入口。

### Test Plan

- 文档一致性
- 旧栈关键字检查通过，新基线统一为 `Express + ws + Rsbuild`。
- 构建与类型
- 前后端 `tsc --noEmit` 均通过，关键接口无 `any` 泄漏。
- 前端 `Rsbuild dev/build` 可用；后端 `esbuild` 打包与 `tsx` 开发启动可用。
- 功能闭环
- `createSession -> goto -> act -> inspect.pick -> stop` 全链路通过。
- 导航栏（后退/前进/刷新/停止/地址栏）交互与可用态切换正确。
- 连续点选可在 iframe/shadow DOM 返回有效结构化字段。
- Console 终端支持 JS 执行、输出回显、错误展示、历史回放、清屏。
- 稳定性与安全
- 并发会话无串控；`actionId/idempotencyKey` 幂等与回执一致。
- ICE 重连与弱网降级行为达标。
- TTL 回收、频控、导航拦截、allowlist 生效。
- 指标与日志可按 `traceId/sessionId/actionId` 关联排障。

### Assumptions

- 本次为文档重构与技术栈统一，不新增产品功能边界。
- v1 保持单会话单观察者（P2P）与单标签页模型。
- `ws` 为实时通道唯一主线，不引入 Socket.IO 协议。
- 生产环境可提供 external CDP 与稳定 TURN（coturn）服务。
- 可选框架仅作为后续演进，不作为当前里程碑阻塞条件。
- “刷新安妮”按“刷新按钮”实现。

