# 03 · 设备接入协议（MQTT，Broker = EMQX）

> 链路：设备 ⇄ EMQX ⇄ 后端　|　局域网内网部署

## 1. 连接与鉴权

| 项 | 约定 |
|----|------|
| Broker | **EMQX**，局域网内网部署：`tcp://{内网BrokerIP}:1883`（明文），详见文档 01 第 4 章。**设备**连这个地址；**后端**与 EMQX 同机时连 `localhost:1883` |
| clientId | = deviceId。**必填**（即使匿名连接也必须有）：EMQX 靠它区分身份、维护会话与遗嘱；相同 clientId 再次连接会踢掉前一个。`deviceId` 由设备固件生成并固化，后端只在注册时校验格式与唯一性 |
| KeepAlive | 60s，心跳维持在线判定 |
| 遗嘱消息 LWT | topic=`.../status`，payload `{"online":false}`，异常掉线即时感知 |
| QoS | 遥测 QoS0/1；命令/事件 QoS1；关键下行命令 QoS1 且带 ack |
| Retained | status（在线状态）retained=true，订阅即得最新态 |
| 后端接入方式 | 后端以订阅方身份连到 EMQX，订阅 `.../up/#` 消费上报、向 `.../down/#` 发布下行 |
| 连接主体 | **一个药箱只有主控建立 MQTT 连接**，clientId = 药箱 `deviceId`。系统不再建模传感器 / 摄像头子设备，也没有子设备编号；温湿度 / 光照读数由主控直接上报、不带 `sensorId`；**摄像头独立经 HTTP 直连后端上报服药事件（用同一个主控 `deviceId`，取药结论 + 格号 + 仅未取药时附原图，见第 4 章），不走 MQTT** |
| 消息幂等 | **所有上行消息必须带 `msgId`**，格式固定为 **`{deviceId}-{10位递增序号}`**（如 `BOXA-DEBUG-01-0000000124`，序号持久化、重启不归零）。断线重连重发时服务端按 `msgId` 去重，避免重复写入服药记录 / 告警 |
| 下行确认 | 下行消息带 `msgId` 与 `needAck`；设备处理后向 `.../up/ack` 回执。**重发策略：超时 5s 未回执则重发，最多 3 次**；3 次仍无回执则标记该下发失败并生成告警（见第 2 章） |

EMQX 自带 Dashboard（默认 `http://{内网IP}:18083`），用于查看连接与 Topic 监控；它只作协议层观察手段，设备侧模拟统一走第 5 章的 `tools/device-sim`。

## 2. Topic 规范

统一前缀 **`medbox/{productKey}/{deviceId}/…`**（MQTT 规范不推荐以 `/` 开头，会产生空层级，故去掉前导斜杠），区分上行 up（设备发布）与下行 down（后端发布）。

Topic 的完整定义以代码为准：`medbox-server/src/main/java/com/medbox/server/mqtt/MqttTopics.java`（前缀拼装 / 解析、上行 `up/#` 与 `status` 订阅、上下行方向常量）与 `medbox-server/src/main/java/com/medbox/server/mqtt/DownlinkPublisher.java`（下行 subTopic 常量 `SUB_TOPIC_SCHEDULE` / `SUB_TOPIC_COMMAND`）；各上行 topic 由 `medbox-server/src/main/java/com/medbox/server/mqtt/` 下的处理器按 `supports()` 匹配（`TelemetryUpMessageHandler` / `AckUpMessageHandler` / `DeviceErrorUpMessageHandler` 等）。本文不重复 topic 清单。

## 3. Payload 与消息口径

Payload 字段与报文形态以 `medbox-server/src/main/java/com/medbox/server/mqtt/payload/` 为准（`BaseUpPayload` / `TelemetryPayload` / `StatusPayload` / `DeviceErrorPayload` / `AckPayload` / `CommandDownlinkPayload`；下行计划载荷见 `medbox-server/src/main/java/com/medbox/server/mqtt/ScheduleDownlinkPayload.java`）。本文只保留消息口径，不重复字段表与示例。

上行·服药事件：**不走 MQTT**，由摄像头经 HTTP multipart 上报（端点与字段见 `02b_设备管理.md` §1.1）。`takenResult` 二值（`TAKEN` 已取药 / `UNTAKEN` 未取药）+ **格号 `cellNo`（1/2/3）**；**仅 `UNTAKEN` 附抓拍原图作留证，`TAKEN` 不上图**。后端据 `cellNo` + 就近时间槽落记录，不做人脸识别、无置信度、无第三态。

> **格号即合同**：`cellNo` 1/2/3 由固件固定对应早 / 中 / 晚三个物理药格，后端不理解、也不下发格内放什么药。设备到点对 `slot.cellNo` 对应的格做本地声光 + 解锁；**数组里没有的格号 = 该格不提醒、不解锁**。

> `op` 取值：`UPSERT`（新增 / 修改 / 启用，覆盖写该计划，载荷含完整 `slots` / `repeat` / `alarm`）与 `DELETE`（删除 / 停用，设备按 `planId` 停该计划全部提醒，其余字段可空）。服务端在计划写事务提交后下发，设备回执 `up/ack` 成功 → 后端把 `med_plan.sync_state` 翻成 `SYNCED_TO_DEVICE`；回执 `FAILED` 或 5s 超时（重发 3 次仍无回执） → `SYNC_FAILED`。

**蜂鸣（`BUZZ`）/ 解锁（`UNLOCK`）由设备本地或客户端本地触发，后端不下发这两类指令**（见 01 §2.3）；后端下发的命令白名单见文档 02b_设备管理.md §1.0.1。

## 4. 摄像头识别与上报链路（摄像头 → 后端 HTTP）

摄像头端侧判定「对应格位的药格是否被取走」，直接经 HTTP 把取药结论 + **格号 `cellNo`** 上报后端（复用 `02b_设备管理.md` §1.1 的 captures 端点），路径里用**药箱主控 `deviceId`**，不再有摄像头子设备 ID。单片机与摄像头之间的协同（谁触发判定、如何取流）是设备固件内部实现，协议只约束「摄像头 → 后端」这一跳 HTTP。

```
摄像头(端侧判定格位是否取走) --HTTP multipart(cellNo + takenResult + 仅UNTAKEN附file)--> 后端(据格号+时间落记录, 不跑识别)
```

**职责划分**：

- **摄像头**：端侧判定并经 HTTP 上报 `cellNo` + `takenResult`（仅 `UNTAKEN` 附原图留证，可同时本地留证）；
- **单片机**：本地时钟基准与提醒触发（到点本地声光 + 解锁对应格，见 01 §2.3），不参与服药事件上报；环境遥测仍经 MQTT 上报；
- **后端**：只接收格号与取药结论、不运行图像识别；据「该格在规定时间内是否收到上报」判漏服（`MISS`）；`onTime` 由后端按「该格就近槽 + 三级最小容忍时长（计划级 > 老人级 > 15 分钟，见 07 §5）」重算，单侧窗口只判迟到，**改阈值无需重烧固件**。完整判定规则表见 `07_业务规则.md`。

## 5. 设备模拟工具（dev/QA）

没有真机时，用 `medbox-server/tools/device-sim/` 作为**设备对端**跑通上行 → 落库/判定 → 下行回执 → WebSocket 推送链路；它严格复用第 1～4 章已定义的 topic、payload、`msgId`、ack 与 multipart 字段，不扩展协议，工具本身不进生产构建、不占用 8080。命令、开关表、场景表、测试与边界（含未覆盖项）全在 `medbox-server/tools/device-sim/README.md`。

**与 `POST /api/v1/_debug/mqtt/publish` 的区别**（两者并存，不可互相替代）：前者是**服务端单发报文**（不建会话、不订阅 `down/#`、不回执，受 `medbox.devtools.enabled` 门禁）；`tools/device-sim` 是**真实设备会话 + HTTP 直报**。
