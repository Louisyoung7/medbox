# 02 · REST 接口设计

> 所有路径均相对 Base URL：`http://{后端主机内网IP}:8080/medbox/api/v1`　|　变更历史看 `git log -- medbox-spec/`
> 标注【鉴权】表示需携带 JWT，监护数据类接口需校验权限。AI 相关接口见文档 05，机器可读契约见 `openapi/02i-ai.yaml`；客户端版本检查（免登录）见 `02j_客户端版本.md`，契约见 `openapi/02j-app.yaml`。
>
> **接口契约（端点 / 字段 / 响应示例 / 错误码）以 `openapi/*.yaml` 为事实源**（经 redocly lint；调试页 `openapi/swagger-ui.html?spec=<模块>.yaml` 已入库）。可读 WebUI `openapi/api-docs-*.html`（Redocly 生成物，**不入 Git**） 是 Redocly 生成物、**不入 Git**，本地在 `medbox-spec/` 下执行 `npm ci && npm run docs` 生成。本文件只写**通用约定**；`02a`~`02h`、`02j` 分册只写**判定规则表、边界用例与口径说明**（AI 的对应内容在 `05`，契约在 `02i-ai.yaml`）。三者分工互不重复，不一致即视为缺陷。

## 1. 通用约定

| 项 | 约定 |
|----|------|
| Base URL | `http://{后端主机内网IP}:8080/medbox/api/v1`（局域网内网地址，见文档 01） |
| 请求体格式 | `application/json; charset=utf-8` |
| 认证方式 | Header: `Authorization: Bearer {JWT}`（设备端走 MQTT，本期匿名连接，不走此通道；抓拍上传的设备身份校验见 `02b_设备管理.md` §1.1） |
| 时间格式 | ISO-8601 **UTC**，如 `2026-10-03T07:04:00Z`；前端本地化展示 |
| 时区口径 | 除服药计划的 `slots[].time`（见 `02d_服药计划与提醒.md` §1）外，**所有时间一律 UTC**。`med_plan.slots[].time` 存**设备本地墙钟时间**（如 `"08:00"`），时区取 `device.timezone`（默认 `Asia/Shanghai`）；服务端判定时换算成 UTC 后再比较 |
| 幂等 | 写操作支持 Header: `X-Request-Id`（UUID）去重 |
| 分页 | query 参数 `page`(从 1 起)、`size`(默认 20, 上限 100)；响应返回 `total` |
| 版本 | URI 版本化 `/v1`；向后兼容字段追加不升版本 |

### 1.1 统一响应结构

> 统一响应信封 `R<T>` 的字段与示例以 `openapi/common.yaml` 的 `R` schema 为准；以下是不看契约也必须知道的约定与例外。

- **`traceId`**：请求进来时由后端生成（32 位十六进制、无连字符）；客户端可用 `X-Request-Id`（即幂等头）自带，后端校验字符合法性后原样沿用，并同时用 **`X-Trace-Id` 响应头**回写；日志带 `[trace=xxx]`，凭 traceId 可直接 grep 同一次请求的全部日志。幂等去重不在这一层。
- **`timestamp`**：epoch **秒**（不是毫秒）。
- **`data` 为 null 时**：受全局 `non_null` 配置影响，**该字段不出现在 JSON 里**；客户端判定失败只看 `code != 0`，`data` 缺失按 `null` 处理，不能把"取不到 data"当异常。
- **`/medbox/actuator/**` 是 Spring 原生格式，不套这层包装**；业务接口一律 `R<T>`。
- 客户端对**写方法**（`POST`/`PUT`/`PATCH`/`DELETE`）自动注入 `X-Request-Id`（32 位小写十六进制，无连字符），与后端同形；`GET` 不注入。

### 1.2 通用错误码

| code | HTTP | 含义 |
|------|------|------|
| 0 | 200 | 成功 |
| 40001 | 400 | 参数校验失败；**请求体 JSON 非法 / 缺参 / 参数类型不匹配一律此码**，提示取第一条错误 |
| 40101 | 401 | 未登录 / Token 过期 |
| 40102 | 401 | 账号或密码错误 |
| 40301 | 403 | 无权限（越权访问他人数据 / 设备） |
| 40302 | 403 | 监护关系未生效（关系仍为 PENDING，老人端尚未确认） |
| 40401 | 404 | 资源不存在；**未知路径 / 方法用错（405）也返回此码 + HTTP 404**（而非 Spring 默认错误页） |
| 40901 | 409 | 状态冲突（如设备离线无法下发命令、重复创建计划） |
| 42901 | 429 | 触发限流 |
| 50000 | 500 | 服务端内部错误；**未捕获异常一律此码**，堆栈只进日志、不回显客户端 |
| 50310 | 503 | AI 大模型服务暂不可用 / API Key 无效 |
| 40902 | 409 | 活跃账号禁止经管理接口硬删（测试数据清理：`/admin/users` 硬删 `ACTIVE` 用户） |

> **上表是封闭集合**：新增错误码必须同时改本表与后端 `ErrorCode` 枚举，二者不一致即视为缺陷。

### 1.4 限流（42901）

> 落地分支：`feat/ai-limit`（依赖 `ai-chat`，首轮清单见归档 `archive/07`）。

为防 BYOK 大模型配额被刷爆、登录接口被暴力破解、单台药箱被命令洪水拖垮，对三类高成本 / 高风险接口做**内存固定窗口计数器**限流（单实例、局域网部署，不依赖 Redis 等外部组件；重启即丢、多实例各计各的，本期可接受）。

| 维度 | 命中接口 | 限流 key |
|------|----------|----------|
| 登录防爆破 | `POST /api/v1/auth/login` | 客户端 IP（`X-Forwarded-For` / `X-Real-IP` 回退 `remoteAddr`） |
| AI 问答额度 | `POST /api/v1/ai/chat`、`POST /api/v1/ai/chat/stream` | 调用者 `userId`（来自 `AuthContext`） |
| 命令下发 | `POST /api/v1/devices/{deviceId}/commands` | `deviceId`（路径变量） |

- 超限统一返回 **HTTP 429 + `code=42901`**（"请求过于频繁，请稍后再试"），结构与其他接口一致（统一 `R<T>`）。
- 阈值与开关走 `medbox.ratelimit.*`（`application.yml`）：顶层 `enabled` 为总开关（逃生用，`${MEDBOX_RATELIMIT_ENABLED}`），每维度可单独覆盖 `limit` / `window-seconds`（未填回落到 `application.yml` 中的默认值）。
- 限流在 Web 层拦截器完成（`RateLimitInterceptor`，注册于 `AuthInterceptor` 之后）；对未命中任何策略的请求是纯 no-op，不影响其它接口与既有业务逻辑。

### 1.3 权限默认规则

除接口上显式标注【鉴权·仅监护人】等限定外，按下述默认规则校验（角色定义见文档 01 第 3 章）：

| 角色 | 默认权限 |
|------|----------|
| 老人本人（ELDER） | **只读本人数据**：本人计划、记录、告警、设备状态、AI 问答；不可改计划 / 配置 |
| 监护人（GUARDIAN） | 对**已生效（ACTIVE）监护关系**下的老人：**可读可写**（计划、药品档案、告警处理、阈值、AI Key 配置） |
| 设备端 | 仅 MQTT 通道（不走 REST，见文档 03） |

**通用校验顺序**：① 是否登录（40101）→ ② 对目标 `elderId` / `deviceId` 是否有监护 / 管理关系（40301）→ ③ 关系是否已生效（40302）→ ④ 该角色是否具备此操作权限（40301）。越权一律 40301，不区分"资源不存在"与"无权限"，避免资源枚举。

#### 1.3.1 权限判定规则表

**输入**：当前登录用户（`userId` + `user.role` ∈ {ELDER, GUARDIAN}）、目标资源归属 `elderId`（`deviceId` 先解析成 `elderId`）、本次操作所需的 `Permission`、监护关系记录。

| 步 | 检查 | 通过条件 | 不通过 |
|----|------|----------|--------|
| ① | 是否登录 | `AuthContext` 中存在当前用户 | **40101** |
| ② | 是否有关系 | 老人本人 → 目标 `elderId` 必须等于自己；监护人 → 必须存在监护关系记录，目标确实是老人，且 `status != REVOKED` | **40301** |
| ③ | 关系是否生效 | `status == ACTIVE`（老人本人直接通过）。`REVOKED` 与状态为空（脏数据）走第 ② 步的 40301 | `PENDING` → **40302** |
| ④ | 角色操作权限 | 命中下方权限矩阵 | **40301** |

**输出**：放行返回访问身份（`kind` = SELF / GUARDIAN、`relationStatus`：监护关系状态 `PENDING` / `ACTIVE` / `REVOKED`，放行时 GUARDIAN 恒为 `ACTIVE`，`SELF` 无此字段）；拒绝抛 `BizException`，HTTP 403 + `code` 为 40301 / 40302。

> 权限矩阵共 **19** 个权限项（含 `AI_INSIGHT`，枚举名保留兼容，语义为 AI 问答）。

**权限矩阵**（行 = 访问身份，列 = 权限；✅ 放行，空白 = 40301）：

| Permission | 老人本人 | GUARDIAN |
|------------|:--------:|:------:|
| `READ_PLAN` `READ_MEDICINE` `READ_RECORD` `READ_ALARM`<br/>`READ_DEVICE` `READ_ENV` `READ_ADHERENCE` `READ_GUARDIAN` | ✅ | ✅ |
| `WRITE_PLAN`（创建 / 修改 / 停用 / 删除计划） | | ✅ |
| `WRITE_MEDICINE`（药品档案增删改） | | ✅ |
| `WRITE_RECORD`（监护人手工补录 / 确认） | | ✅ |
| `HANDLE_ALARM`（告警处理闭环） | | ✅ |
| `EXPORT_RECORD`（导出服药报告） | | ✅ |
| `CONFIG_LLM_KEY`（配置大模型 Key） | | ✅ |
| `WRITE_ALARM_SETTINGS`（配置老人级告警阈值：提前期 / 环境上下限 / 漏服容忍） | | ✅ |
| `READ_CAPTURE`（查看抓拍图片） | ✅ | ✅ |
| `WRITE_CAPTURE`（删除抓拍图片） | | ✅ |
| `WRITE_DEVICE`（下发控制命令） | | ✅ |
| `AI_INSIGHT`（AI 问答助手；枚举名保留兼容） | ✅ | ✅ |

> `READ_CAPTURE` / `WRITE_CAPTURE` 仅老人本人与 GUARDIAN 可见 —— 用药图像属敏感健康数据。

**边界口径**：

| 场景 | 结果 | 说明 |
|------|------|------|
| 无 / 无效 / 过期的 access token | 40101 | 拿 refresh token 当 access 用也算无效（`typ` 校验） |
| 拿 refresh token 当 access | 40101 | 同左 |
| 老人访问他人 `elderId` | 40301 | 只读本人 |
| 老人执行写操作 | 40301 | 老人只读，不可改计划 / 配置 Key |
| 监护人与目标无监护关系 | 40301 | 越权 |
| 关系 `PENDING` | **40302** | 老人端尚未确认；此判定**优先于**第 ④ 步 |
| 关系 `REVOKED` / 状态为空 | 40301 | 与"无关系"同码，不回 40302，避免泄漏"曾有关系" |
| 目标 `elderId` 不存在 / 不是老人 | 40301 | 不返回 40401，防资源枚举 |
| `elderId` / `deviceId` 为空 | 40001 | 参数校验失败 |
| `GET /users/me` 但账号已不存在 | 40401 | 唯一例外：当前用户自己的资源，不泄漏任何东西 |

## 2. 核心数据模型

> 全部实体清单与建表 DDL 见文档 06《数据库设计》（§1 实体关系总览；**DDL 的唯一权威是 `medbox-server/src/main/resources/db/migration/` 的迁移脚本**）。本文件只写接口侧约定，不重复实体清单。


---

## 3. 模块索引（各 REST 业务模块分册）

> 以下模块已从本文件拆出为独立分册，便于分模块评审与联调。通用约定（§1）与核心数据模型（§2）仍在本文件；各分册内的接口细节以分册为准。

| 模块 | 分册文件 | 鉴权 |
|------|----------|------|
| 认证与用户 | `02a_认证与用户.md` | 【鉴权】 |
| 设备管理 | `02b_设备管理.md` | 【鉴权】/设备身份 Header |
| 药品档案 | `02c_药品档案.md` | 【鉴权】 |
| 服药计划与提醒 | `02d_服药计划与提醒.md` | 【鉴权】 |
| 服药记录与依从性 | `02e_服药记录与依从性.md` | 【鉴权】 |
| 告警 | `02f_告警.md` | 【鉴权】 |
| 环境监测 | `02g_环境监测.md` | 【鉴权】 |
| 管理员接口 | `02h_管理员接口.md` | 【ADMIN】 |
| 客户端版本 | `02j_客户端版本.md` | 免登录 |

