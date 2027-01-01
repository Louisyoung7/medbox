# 04 · 实时推送协议（WebSocket，后端 → 客户端）

> 用途：告警实时推送、设备在线状态、实时监测看板　|　局域网明文　|　变更历史看 `git log -- medbox-spec/`

## 1. 连接与鉴权

| 项 | 约定 |
|----|------|
| 端点 | `ws://{后端主机内网IP}:8080/medbox/ws?token={JWT}&topics=elder:e-1001`（局域网明文） |
| 鉴权 | 握手校验 JWT；按订阅主题鉴权，**越权主题直接拒绝整个握手** |
| 主题语法 | 仅支持 **`elder:{elderId}`**，多个用逗号分隔（`topics=elder:e-1001,elder:e-1002`）；**`device:{deviceId}` 本期不支持**，传了返回 40001 |
| 归属判定 | 复用 REST 同一口径（02_REST接口设计.md §1.3）：订阅主题必须落在"我可见的老人"内（老人 = 自己；监护人 = 所有 ACTIVE 监护关系）。PENDING / REVOKED / 无关系一律按越权处理 |
| 握手失败 | 直接返回 HTTP 状态码 + **统一响应体**（`code/message/traceId/timestamp`）：`40001`→400、`40101`→401、`40301`→403。握手不走 MVC，客户端按 HTTP 状态与 `code` 判断即可 |
| 心跳 | 客户端每 **30s** 发 `{"type":"ping"}`，服务端回 `PONG`；服务端 **90s**（3 个周期）无任何客户端帧即关闭连接 |
| 重连 | 断线指数退避重连（初始 1s，上限 30s）；**重连时把 `lastEventId` 放在握手 query 上**（`&lastEventId=evt-9a1c`），服务端建连即补推增量 |
| 补推窗口 | 服务端**按主题**各保留最近 **200 条 / 最近 10 分钟**的事件；窗口内取不到"该给的下一跳"（被淘汰或已跨过）则回 **`RESYNC`**，客户端改用 REST 拉全量 |
| 连接期 token | 握手时校验一次；**连接存续期间不主动踢**（局域网场景，2 小时有效期），重连时自然重新鉴权 |
| 客户端回前台 | 幂等补连（同一时刻只保留一条连接）+ REST 补拉未读角标与最新 5 条告警；**实时弹窗只由 WS 帧驱动**，补拉不重复弹窗 |
| App 系统通知 | Android App 收到 `ALARM` / `REMINDER` 帧时，除应用内自绘弹窗外**同时生成系统通知栏消息**（本地通知 `uni.createPushMessage`，manifest 启用 Push 模块）；进程被杀时无法接收（局域网架构限制，不做云端推送）。通知点击按 payload.route 跳告警列表 / 计划页。详见 §4 |

## 2. 消息帧结构

帧结构以 `medbox-server/src/main/java/com/medbox/server/ws/WsFrame.java` 为准。

> `ts` 是 epoch **毫秒**，与 REST 响应体 `R.timestamp` 的秒不同，别混。

> `PONG` 是控制帧：**不带 `topic` 与 `payload`**（一条连接可能订阅多个主题，无从归属）。
> `RESYNC`：补推窗口过期时告诉客户端"别等补推了，改走 REST 拉全量"，否则客户端分不清"没有新事件"与"事件已被淘汰"。

## 3. 推送事件与判定口径

帧结构与事件类型以 `medbox-server/src/main/java/com/medbox/server/ws/` 为准（`WsFrame.java` 帧字段、`WsFrameType.java` 事件类型枚举、`payload/` 各事件载荷）；本文件只写**协议约定与判定口径**，不重复帧结构、类型枚举与消息示例。

> **`AI_STREAM` 本期不使用**：AI 问答流式统一走 HTTP SSE（见文档 05 §2.2）。

> **DEVICE_STATUS 只覆盖主控**：药箱离线/上线各推一条，不再有传感器子设备状态帧（`deviceType` / `parentDeviceId` 字段已删除）。

**REMINDER 生成规则**：后端定时扫描（默认 60s）取 `status='ENABLED' AND sync_state <> 'SYNC_FAILED'` 的计划，按设备本地时区在 `[now, now + lead-time-minutes]`（默认 10min）窗口展开"未来"服药槽，推 `REMINDER` 帧到 `elder:{elderId}`。设备本地声光提醒为主、云端 WS 为监护端兜底（默认不要求设备在线）。两道拦截：① 该槽已有 `med_record`（已服）跳过；② 去重表 `plan_reminder`（`dedup_key = REMINDER:{planId}:{cellNo}:{slotUTC}`）已存在则跳过。`REMINDER` 不是告警，不进 `alarm` 列表。

**DEVICE_STATUS 推送规则**：触发点是 MQTT 侧的在线状态跃变（status / 遗嘱），推到 `elder:{elderId}` 主题（归属老人从 `device.elder_id` 取），不扩展 `device:` 主题。只在状态真的变了才推（主控每 60s 有心跳，每次上行都推会把客户端刷爆）；设备未登记（无归属老人）时无主题可推，静默跳过；`medbox.ws.enabled=false` 时推送静默跳过，不影响上行链路。

**PLAN_SYNC 推送规则**：触发点是设备 `up/ack` 结算后 `med_plan.sync_state` 落库（回执 `OK` → `SYNCED_TO_DEVICE`，`FAILED` / 重试耗尽 → `SYNC_FAILED`），推到 `elder:{elderId}` 主题。手动同步 `POST /plans/{planId}/sync`（见 `02d`）走同一回执链路，故同样会推；该接口不写 `sync_state`，状态不闪回 `PENDING`、只有真实 ACK 才翻终态，无 MAIN 设备 / MQTT 禁用时状态保持原值、不推。客户端收到后按 `planId` 局部更新列表项的 `syncState`，不整页重拉。`medbox.ws.enabled=false` 时静默跳过，不影响计划同步链路。

## 4. App 系统通知栏（客户端行为约定）

> 本节只约定**客户端**行为，不改变后端推送协议（帧结构 / 主题 / 补推窗口均不变）。

| 项 | 约定 |
|----|------|
| 触发帧 | 仅 `ALARM`（4 种 type：MISS / ENV / DEVICE_OFFLINE / DEVICE_FAULT）与 `REMINDER`；其余帧（`DEVICE_STATUS` / `PLAN_SYNC` / `AI_STREAM` / `PONG` / `RESYNC`）不发系统通知 |
| 实现 | Android App 用本地通知 `uni.createPushMessage`（`src/utils/notify.js`），`manifest.json` 启用 Push 模块；**不走云端推送**（无公网、无 cid），断网时收到 WS 帧仍可生成通知 |
| 订阅挂载位置 | 系统通知 + 未读角标的 `onEvent` 订阅必须在 **JS 层单例模块**（`src/store/realtime.js`，由 `App.vue` 的 `onLaunch` 调用），**不要挂在 `App.vue` 的 `<template>` 组件里** —— uni-app App-PLUS 端不渲染 App.vue 的 template，组件不会 `mounted`，订阅不会注册（帧到了也不发通知）；应用内自绘弹窗组件（`AlarmRealtime.vue`）同理必须挂在**真实页面**（如首页 `pages/index`）|
| 弹窗并存 | 前台：应用内自绘弹窗（`AlarmRealtime.vue`）+ 系统通知栏**各一条**（即时反馈 + 留痕）；后台/锁屏：仅系统通知栏；进程被杀：无法接收（局域网架构限制）。两者各订阅一次、职责分离（JS 层管通知/角标，组件管弹窗 UI），不重复发通知 |
| 通知内容 | `ALARM`：标题按 type 映射（用药告警 / 环境告警 / 设备告警 / 设备故障）+ 级别，正文用后端 `payload.message`（MISS 只提格号与时间，不含药品信息）；`REMINDER`：标题「服药提醒」，正文只提格号与时间 |
| 覆盖策略 | `ALARM` 多条并存（`cover:false`）；`REMINDER` 连续覆盖上一条（`cover:true`），避免刷屏 |
| 点击跳转 | 通知 payload 带 `medboxType` + `route`：`ALARM` → `/pages/alarm/list`，`REMINDER` → `/pages/plan/plan`；App `onLaunch` 注册 `uni.onPushMessage`，`onShow` 兜底处理后台唤醒 |
| 静默降级 | 非 APP-PLUS 平台 / Push 模块缺失 / 通知权限未开 → 不发通知、不报错，自绘弹窗照常工作 |
| 与补拉的关系 | REST 补拉（回前台）只更新角标与列表，**不生成系统通知**；通知只由实时 WS 帧驱动，避免重复打扰 |
