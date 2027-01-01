# AGENTS.md — 给 AI 助手的工作约定

> 适用范围：**单个仓库 `medbox`**，代码与文档同仓。接口文档在 `medbox-spec/` 下，**不通过 git subtree 同步**（没有 `spec-repo` 远端）。
> **本文件放在仓库根目录**（AI 工具会自动加载），是**唯一权威副本**；`medbox-spec/` 下不放同名文件，也**不使用软链**（Windows 下 git 对软链支持不可靠）。
> **AI 助手在动手写代码之前，必须先读完本文件，再读 `medbox-spec/00_README_文档索引.md`。**

> **与 AOCI 认知层的关系**：本文件（`aoci:begin` 托管区块之外）与文末 AOCI 托管区块**并存、不冲突**，职责分开：
> - **本文件 = 项目契约层**：改哪个端、文档怎么同步、Flyway 编号、测试报告怎么交 —— **优先级最高，任何时候不得绕过**。
> - **AOCI 区块 = 工具工作流层**：只管认知索引怎么读、条目怎么写、收尾时怎么维护，不涉及任何业务口径。
> - **开工顺序**：读完本文件（含 AOCI 区块）→ 调 `aoci_rules` + `aoci_overview` 建立系统认知（索引本身就是导航层）→ 再按需读 `medbox-spec/00_README_文档索引.md` 定位口径 → 然后才动手。
> - **导航分工（AI 的默认路径）**：**AOCI 索引 = AI 导航层**，`aoci_overview` / `aoci_get_entries` 回答「这块东西在哪、谁依赖谁、改它会牵动谁」，**不要靠遍历目录树或全量 grep 硬找**；**`medbox-spec/00_README_文档索引.md` = 给人看的入口**，AI 定位口径时才翻。
> - **权威归属**：**业务口径以 `medbox-spec/` 为准**；AOCI 索引（`aoci.txt` / `aoci.meta.txt` / `aoci.code.txt` / `aoci.database.txt`）是系统结构速查，**只读不改**任何项目文件。索引与 spec 不一致时以 spec 为准，并修正索引（`aoci.database.txt` 的表级认知与 `medbox-spec/06` 重叠时同样以 06 为准）。
> - **接口契约真相源 = `medbox-spec/openapi/*.yaml`**：`api-docs-*.html` 是 Redocly 生成物、**不入 Git**（在 `medbox-spec/` 下 `npm ci && npm run docs` 重建），**AI 不要依赖它、更不要手改它**；`swagger-ui.html` 是手写的调试页，入库。
> - **托管区不要手改**：`aoci:begin` 与 `aoci:end` 之间由 AOCI 维护；手改会被 `aoci doctor` 检出，修复方式是重跑 `aoci init` 刷新。本区块（托管区之外）可自由编辑。

---

## 0. 项目一句话

家用智能药品箱：设备（药箱主控 + 传感器 + 摄像头）经 **MQTT(EMQX)** 上报，Java 后端落库并判定，**WebSocket** 推给 uni-app 客户端（主交付端为 Android APK，H5 仅用于开发联调），**HTTP REST** 供客户端读写，AI 问答走大模型（OCR 与 Embedding 本地化）。当前全部为**局域网**通信。

---

## 0.1 仓库目录约定（单仓多目录）

| 目录 | 端 | 技术栈 | 任务清单 | 本期 |
|------|----|--------|----------|------|
| `medbox-server/` | Java 后端 | **Spring Boot 4 + Java 21 + Gradle（Kotlin DSL）** | 首轮清单见 `archive/07`（已归档） | ✅ 实现 |
| `medbox-app/` | uni-app 客户端（Android APK，H5 仅本地联调） | Vue3 + Vite | 首轮清单见 `archive/08`（已归档） | ✅ 实现 |
| `medbox-admin/` | Web 前端 / 管理后台 | 本期先做「测试数据清理」dev/QA 工具（设计见 `archive/09`，已归档） | — | ⏸ |
| `medbox-spec/` | 本文档集（唯一权威副本） | — | — | ✅ |

**给 AI 的三条硬要求**：

1. **先确认自己在哪个端**：接到需求先判断落在 `medbox-server/` 还是 `medbox-app/`，**不要跨端改动**（一个分支只动一个端；确实需要跨端时必须先向用户说明并尽量拆成两个分支）。
2. **相对路径是相对端目录的**：文档里写 `src/main/resources/application.yml` 指 `medbox-server/src/main/resources/application.yml`；写 `src/config/index.js` 指 `medbox-app/src/config/index.js`。**不要在仓库根建 `src/`**。
3. **`medbox-admin/` 本期只做测试数据清理工具**：设计与首个分支 `feat/admin-testdata-cleanup` 见归档 `archive/09`（后端接口依赖 `feat/backend-admin-cleanup`）。真实产品后台（用户管理/设备管理/统计看板等）仍待设计，届时**先在 `02`/`06` 补接口与表结构**，再按分支命名规则开工；用户若要求超出测试数据清理的 Web 前端，先提醒"文档未设计、需先补接口"。

---

## 0.2 文档阅读与维护分工

- **人日常看的第一层是仓库根 `docs/`**：产品使用说明、调试测试流程、API 与配置对接；
- **第二层是各端 README，含 `tools/` 里的 README**：`medbox-server/README.md`、`medbox-app/README.md`、`medbox-admin/README.md`，以及 `medbox-server/tools/device-sim/README.md`、`medbox-app/tools/mock/README.md` 等；
- **`medbox-spec/` 是唯一权威副本，主要由 AI 维护和查阅**：契约以 `openapi/*.yaml` 为准，规则以 `07` / 分册规则表为准，表结构以 `06` 为准；人只在讨论口径、评审契约 diff 时按需查，不用通读；
- **维护责任对应阅读层级**：改了接口 / 字段 / 表结构仍必须同步 `medbox-spec/`（铁律 3）；若改动影响使用或联调方式，还要同步更新对应的 `docs/` 或端 README，保证人常看的那层不过时。

---

## 1. 铁律（AI 发现违反时，必须先提醒用户再继续）

1. **绝不在主分支开发**：一切改动都在 `feat/xxx` 特性分支上做。分支命名约定：后端 `feat/backend-xxx`、客户端 `feat/app-xxx`、Web `feat/admin-xxx`、文档 `docs/xxx`（首轮 37+23 个分支的清单已归档至 `medbox-spec/archive/07` / `08` / `09`，查历史分支去归档）。
2. **每次开工前先拉最新**：`git switch main && git pull`，代码与文档一起更新；再看 `git log --oneline -5 -- medbox-spec/` 判断文档有没有变、有没有影响自己这一端（变更历史以 git 为准，不再维护 CHANGELOG）。
3. **完成特性分支、合并前必须更新文档**：修正与实现不一致的接口/字段；**文档只写当前最新口径，不留旧痕迹**（变更历史看 `git log`，不写进文档正文，也不再维护 CHANGELOG；原 `CHANGELOG.md` 已移至 `medbox-spec/archive/CHANGELOG.md` 冻结归档）。
   - **文档可与代码分分支**：文档改动可单独提交到 `docs/<对应特性名>` 分支（基于 `main`），与代码分支 `feat/xxx` 分别评审、分别合并；但**代码分支合入 `main` 前，对应文档分支必须已合入**（否则 `main` 上会出现「文档已说删除、代码尚未删除」的短暂不一致）。
   - 传统「文档与代码同 PR」做法仍允许（历史提交多为此方式，保留兼容）。
4. **远程有更新时用 rebase，不要 merge**：切回主分支 fetch/pull，再回特性分支 `git rebase main`（冲突处理见第 4 节）。
5. **修 Bug / 重构不单独开分支记账**，但仍要走特性分支，随所在模块一起提交。
6. **一个分支只动一个端**（见 0.1）。

---

## 2. 开始开发前（每次会话都要做）

```bash
# ① 确认自己在特性分支上（不是 main）
git branch --show-current

# ② 拉最新（代码 + 文档同仓，一次 pull 全都有）
git switch main && git pull && git switch -

# ③ 看文档这次有没有变（git 即变更源，不再维护 CHANGELOG）
git log --oneline -5 -- medbox-spec/
```

然后读文档：

- 后端任务 → 按模块读 `medbox-spec/02`（接口）、`medbox-spec/06`（表结构）、`medbox-spec/03`（MQTT）；
- 客户端任务（`medbox-app/`）→ 读 `medbox-spec/02`、`medbox-spec/04`；
- 不确定口径 → 查 `medbox-spec/01`（目录结构、时区、权限、过期、鉴权等全局口径）。

**提醒义务**：如果用户直接在主分支上让我改代码，或本次会话还没 pull 过，我必须先说一句：

> ⚠️ 当前在 `main` 分支 / 尚未同步最新代码与文档，建议先 `git switch -c feat/xxx` 并 `git switch main && git pull`，需要我帮你做吗？

---

## 3. 开发中

- 严格按文档实现：**字段名、错误码、枚举值、Topic、Payload、时区口径**以文档为准；
- 发现文档有歧义或与实际不符：**不要擅自偏离文档**，把问题记下来，在第 4 步"更新文档"时一并修正并说明；
- 新增接口 / 字段 / 表 → 同步改 `medbox-spec/02` / `06` / `03`，不要只在代码里加；
- 不确定时先问用户，不要猜。

### 3.1 三条实现约定（2026-10-10 新增，所有功能分支适用）

1. **功能分支必须带集成测试，并输出测试报告**
   - 地基分支（骨架 / 统一响应 / 建表 / 认证）有单元测试即可；**从第一个功能分支起**，凡新增接口或判定逻辑，必须补集成测试（后端用 MockMvc 打真实接口链路，客户端侧至少覆盖请求层与编排层）；
   - 交付时**把测试报告贴给用户**（`./gradlew test` / npm test 的结果摘要：用例数、通过数、失败项），不要只说"已实现"；
   - **客户端侧另跑 Mock 端到端 + 契约**：每个功能分支完工时，在 `npm test`（单元测试）之后**自动执行 `npm run test:e2e`**（`medbox-app/tools/mock`：自起服务、自选 18099 端口、247 项检查、跑完即关，不占用 8080），以及 `npm run test:contract:mock`（`medbox-spec/contracts` 的核心场景对 Mock 双跑之一），三份结果一并贴给用户；后端接口未落地时的联调与回归也用 `npm run mock` 起这个假后端；
   - 目的：把"人工手动跑一遍"从瓶颈里摘出来。用户的验证动作降级为**看报告**，不再逐接口手点。
   - **后端测试分两层**：`./gradlew test` 保持**不依赖外部 DB**（CI 无 PostgreSQL）。凡 `@SpringBootTest` 会触达 `@Transactional` 服务，用 `@TestConfiguration` 提供一个 `@Primary` 的**嵌入式 H2 `DataSource`** 替换真实 DataSource，Mapper 仍 `@MockitoBean` 打桩、不跑真实 SQL；
   - 真实 SQL / Flyway 放 `@Tag("infra")`，由 `./gradlew infraTest` 执行（Testcontainers 起 PostgreSQL，需 Docker）；缺 Docker 时明确失败，不静默跳过。CI 的 `ci-server` 另跑 `infra` 与 `real-e2e`（真 PostgreSQL + EMQX + 契约 `--profile real` + device-sim smoke），详见 `medbox-spec/08_测试体系与CI.md`。
     - ⚠️ **Spring Boot 4 已移除 `@AutoConfigureTestDatabase`**（4.x 的 `spring-boot-test-autoconfigure` 的 jdbc 包只剩 `AutoConfigureDataSourceInitialization`），别再用它，改用 `@Primary` H2 方案。
     - ⚠️ 怀疑"本地绿、CI 红"时，用 `./gradlew test --no-build-cache --rerun-tasks` 强跑，排除构建缓存假绿（本次 `feat/device-core` 的 CI 全红就是 `register` 的 `@Transactional` 在无 Postgres 时开连接失败，本地因装了 Postgres 一直绿）。
2. **判定型分支先出规则表，再写代码**
   - "判定型" = 含业务规则与优先级的分支（漏服 / 提醒触发 / 计划时间线展开 / 库存扣减 / 权限校验顺序等）；
   - 动手前先输出一张规则表给用户确认：**输入 → 判定条件与优先级 → 输出 → 边界用例**（如"容忍时长：计划级 > 老人级 > 系统 15 分钟"）；
   - 用户确认后才写代码，规则表一并沉淀进 `medbox-spec/02` 或 `06`；
   - 目的：这类逻辑写错了不会报错、只会悄悄算错，返工成本远高于先对齐口径。
3. **合并同类分支，不要为每个待办单开一个分支**
   - 能在**同一个分支内写完并一起测试**的待办合并成一个分支（如"药品 CRUD + 库存录入"、"记录列表 + 详情 + 补录"、"抓拍上传 + 读取"）；
   - 合并后的分支名示例（首轮清单见归档 `archive/07` / `08`，如 `feat/device-core`、`feat/app-record`），PR 描述写明对应模块与分支名；
   - 目的：省掉重复的分支 / PR / 文档改动开销，也让相关代码在同一次测试里被覆盖。

---

### 3.2 Flyway 迁移编号约定（2026-10-25 新增，所有涉及 `db/migration` 的分支适用）

1. **版本号 = 合并进 `main` 那一刻的「当前最大版本号 + 1」，在那一刻才定**：开迁移分支时不要去想"我的功能在 spec 里排第几"，直接取仓库里已有的最大 `V{n}` 的 `n+1`。
2. **绝不在 `medbox-spec/06` 里"预留 `Vxx` 给某个未来分支"**：spec 规划的分支顺序 ≠ 实际合并顺序。一旦预留的号被晚合 / 没合，已升到更高版本号的库再遇这个更低的号就会 **Flyway out-of-order 校验失败、应用起不来**（`[2026-10-25]` 的 `V11`/`V12` 就是这么炸的：`V11` 被预留给 admin 种子、`V12` 先合、admin 隔天才合，导致已升到 V12 的库无法补跑 V11）。
3. **新迁移：取到 `max+1` 后立即合并**，别长期挂在特性分支上累积多个未合迁移。
4. 若发现历史已存在"预留导致的 out-of-order"：本地 dev 库直接 `DROP DATABASE medbox` 重建（或临时 `spring.flyway.out-of-order=true` 跑一次缺失迁移再关掉），**切勿为此去改已发布迁移的编号或内容**（`validate-on-migrate=true` 会让改过的迁移启动失败）。

## 4. 完成一个特性分支时（合并前必做）

```bash
# ① 先拉最新（避免改在旧版本上、也避免与他人更新冲突）
git switch main && git pull && git switch -

# ② 更新 medbox-spec/ 下受影响的文档（与代码同 PR，或单独在 docs/<特性名> 分支提交，见铁律 3）
#    - 修正与实现不一致的接口 / 字段 / 表结构；文档只写当前最新口径、不留旧痕迹（变更历史看 git log，不写 CHANGELOG）

# ③ 一起提交（同 PR 时）；分分支时文档单独提交到 docs/<特性名>
git add medbox-server/ medbox-spec/      # 或 medbox-app/ medbox-spec/
git commit -m "feat(<模块>): <说明>；docs(spec): 同步最新口径"
```

**rebase / pull 冲突处理**：解法是机械的：

1. 逐段核对冲突、**别整文件 `--ours` / `--theirs` 覆盖**；其余文件若冲突，按同样原则逐段核对；
2. 解决后 `git add` + `git rebase --continue`；
3. ⚠️ **continue 前必须 grep 一遍 `<<<<<<<` / `=======` / `>>>>>>>`**：编辑器替换容易漏掉**文件末尾**的标记行（2026-10-20 `feat/mp-plan` rebase 就漏过一个 `>>>>>>>`，靠 continue 后的复查才抓住，已 amend 修正）；
4. 冲突只涉及文档（非接口契约）→ 直接 continue；冲突波及**代码或接口契约**（`02` / `06` / `03`）→ `npm test` / `./gradlew test` **重跑一遍再 continue**。

**提醒义务**：如果用户说"这个分支做完了 / 帮我合并"，而 `medbox-spec/` 还没有文档改动（修正与实现不一致的接口/字段），我必须先提醒：

> ⚠️ 合并前请先更新 `medbox-spec/` 文档（修正与实现不一致的接口/字段）。可随代码同 PR 提交，或单独在 `docs/<特性名>` 分支提交，但**代码合入 `main` 前文档必须已合入**，否则文档会落后于代码。需要我来做吗？

---

## 5. 远程仓库有更新时（同步主线）

```bash
git stash -u                 # 有未提交改动先收起来
git switch main
git pull                     # 或 git fetch && git merge --ff-only
git switch <特性分支>
git rebase main              # 用 rebase 保持线性历史
# 冲突：解决后 git add <file> && git rebase --continue
git push --force-with-lease  # 分支已推送过时用，不要用 --force
git stash pop                # 恢复未提交改动
```

**提醒义务**：用户说"拉取一下最新代码 / 远程更新了"时，提醒按上面流程走（**先回主分支 fetch，再回特性分支 rebase**），不要直接在特性分支上 `git pull origin main`（会产生合并提交）。

---

## 6. 常用命令速查

| 场景 | 命令 |
|------|------|
| 新建特性分支（后端） | `git switch -c feat/backend-xxx main` |
| 新建特性分支（客户端） | `git switch -c feat/app-xxx main` |
| 开工同步（代码 + 文档） | `git switch main && git pull && git switch -` |
| 跑后端测试（出报告） | `cd medbox-server && ./gradlew test` |
| 看文档改了什么（git 即变更源） | `git log --oneline -5 -- medbox-spec/` |
| 文档改动提交 | 可与代码同 PR（单独 commit），或单独分支 `docs/<特性名>`（基于 `main`）提交；`git add medbox-spec/ ...` |
| 同步主线 | `git switch main && git pull && git switch - && git rebase main` |

> **已废弃**：`git subtree add/pull/push --prefix=spec spec-repo ...` —— 单仓后不再有文档仓库与 `spec-repo` 远端，见到这类命令请忽略（详见 `medbox-spec/00_README_文档索引.md` 的《文档就在本仓库》）。

---

## 7. 自检清单（每次回答前过一遍）

- [ ] 我这次改的是**特性分支**，不是 `main`？
- [ ] 我清楚自己改的是**哪一个端**（`medbox-server/` / `medbox-app/`），没有跨端乱改？
- [ ] 本次会话**pull 过最新代码与文档**了吗？
- [ ] 实现与 `medbox-spec/` 里的字段 / 错误码 / 枚举**一致**吗？
- [ ] 改了接口或表结构 → **`medbox-spec/02` / `06` / `03` 同步改了**吗？
- [ ] 改了文档 → **文档正文只写最新口径、不留旧痕迹**吗？（变更历史看 `git log`，不写进文档，也不再维护 `CHANGELOG.md`）
- [ ] 改了使用 / 联调方式 → **`docs/` 或对应端 README（含 `tools/` 下的）同步更新**了吗？
- [ ] 是功能分支 → **写了集成测试并把测试报告给了用户**吗？是判定型分支 → **先出规则表再写代码**了吗？客户端分支 → **`npm run test:e2e`（Mock 端到端）也跑了吗**？
- [ ] 能合并的待办合并成一个分支了吗？没有为单接口 CRUD 单开分支？
- [ ] 功能已完成 → 受影响的 `medbox-spec/` 文档已随代码同 PR 或已在 `docs/<特性名>` 分支完成？
- [ ] 用户要合并 → 提醒过"先更新文档再合并"吗？
- [ ] 用户要拉远程更新 → 提醒过"回主分支 fetch + 特性分支 rebase"吗？


<!-- aoci:begin -->
## AOCI 仓库认知

AOCI 为本仓库维护一个稳定、可版本化、可增量更新的仓库级认知层，供模型跨任务复用对系统的理解。

`aoci.txt` 是面向模型的结构化认知索引。它以每个受管理文件、数据库表或其他受管理对象一条独立 Entry 的方式，用符号标签与 F/R/A/S 语义表达对象的核心职责、重要关系、对外契约，以及理解或修改系统时必须知道的非显然约束和设计决策。

Header、目录段和全部 Entry 共同组成完整仓库索引，可以覆盖前端、后端、配置、数据库结构及其他受管理内容。受管理内容发生变化时，通常只需维护受影响的认知条目，不需要重新生成整个索引。

AOCI 提供系统架构、对象职责、重要关系、对外契约和关键约束的高密度视图。

### 工作原理

AOCI 采用“模型生成、模型读取”的认知闭环。

Header、Entry 和 Curation 语义的创作只按当前机器签发的 Plan 与实时 Guide 执行；由 Host 模型基于当前绑定证据独立完成。

Entry 的语义必须来自模型对真实证据的理解。不得仅依据路径、文件名、扩展名、AST、符号列表、依赖扫描、正则、固定模板或规则引擎推导、预填、拼接或改写索引语义。

对 Fresh Bootstrap，只按当前机器签发的 Plan 和实时 Guide 执行。当它们要求创作时，Host 模型创作 Root、Meta、Tag 和 F/R/A/S，提供 authoring-run 声明，并把它绑定到 Plan、Evidence 与完整 Candidate。不得要求 AOCI 填写 `origin=host_model`、制造 Receipt 或把程序生成的 Framework 当作语义。本文件不自行重建 Onboarding 流程。内部批次不是用户决策；只有遇到既有批准边界或真实的安全、漂移、CAS、Recovery 条件才停止。

### 最小使用入口

- `aoci_rules`：取得当前AOCI版本的会话运行合同。
- `aoci_overview`：建立或恢复本仓库的完整认知。
- `aoci_maintain`：受管理对象达到最终稳定状态后检查认知是否需要维护。
- `aoci_update_entry`：提交与当前证据和源码摘要绑定的完整语义更新批次。

其他MCP工具、CLI命令、参数和专项流程，以当前工具说明、Guide和 `--help` 返回内容为准，不在本文件中重复完整手册。

本区块只规定仓库接入、认知使用和收尾原则。`aoci_rules` 承载当前会话合同，Guide实时输出承载当前Plan的执行顺序与停点，工具Schema、Spec和Validator承载机器结构与判据；Prompt、Description、README和静态文档不能覆盖这些机器事实。

### 建立、生成和恢复认知

1. 每个新的 Agent Run 开始时，应先判断：

   - 本仓库是否已经存在可用的完整AOCI索引；
   - 当前上下文中是否已有与本仓库根、当前索引版本和当前AOCI服务相匹配，并且模型仍可可靠使用的完整仓库认知。

2. 仓库已经存在可用的完整索引，但当前Run没有可靠完整认知时，先调用 `aoci_rules`，再调用 `aoci_overview`。

   完整认知仍可靠时直接复用。局部不确定本身不要求机械重读系统全貌。可靠认知建立后，默认以它作为仓库级系统上下文，只读取当前任务直接需要的源码、测试、配置与契约，只有某个缺失的具体事实可能改变回答或验证结论时才扩大证据范围；AOCI不能替代修改对象与验证行为所需的直接源码证据。

   本Run从已知Host上下文压缩恢复时（包括宿主注入的压缩摘要），必须把此前模型认知视为不可靠。压缩handoff不得保留或摘要正式Whole-Index，也不得保留或摘要任何Overview Header、Entry、Chunk、Challenge或Attestation正文；只能保留安全续接所需的receipt身份、未完成write或Recovery状态，以及立即重载指令。复制进handoff的Whole-Index语义或receipt不能证明恢复后模型的当前认知可靠。若当前上下文已无法可靠保留运行合同，先调用 `aoci_rules`。继续业务任务前，使用 `refresh_reasons=["context_compaction"]` 和新的 `refresh_event_id` 调用普通完整Whole-Index `aoci_overview`（不设置 `check_only` 或设为false）；不得使用 `check_only` 或认知probe。原样跟随每个 `next_cursor` 直到 `completed=true`，确认交付，并且只基于新交付正文提交一次Attestation。完成这次新的完整传输后，即使Attestation为partial或fail也消费该generation，并按既有合同继续source-bound任务，不再自动调用第二次Overview。若该请求返回 `delivery_mode=capacity_stop`，说明Whole-Index装不进本Host的上下文：不得重试或调小 `chunk_tokens`；该停止消费本generation，任务按source-bound继续，且不作无保留的完整系统认知声明。

   AOCI可以针对 `context_compaction`、项目 `cognition_refresh_threshold` 下的机器 `semantic_threshold` 或主要 `phase_transition` 提供checkpoint与认知状态事实。只需要这些紧凑事实时使用 `check_only=true`；这些事实只向Agent提供建议，不替模型决定是否需要系统全貌。

   Agent显式调用普通 `aoci_overview`（未设置 `check_only` 或为false）时，只要能形成一致的CognitionSet，AOCI必须完整交付请求scope。不得因为已有receipt、阈值未达到或没有待处理刷新原因而抑制正文；唯一例外是待处理压缩刷新的上述容量停止。正式认知Dirty或Stale时仍交付正文，但必须标记不可靠。存在未决恢复或无法形成一致snapshot时失败关闭，不返回混合正文。

   普通Overview返回 `continuation_required=true` 时，必须原样提交 `next_cursor` 并自动继续到 `completed=true`。不得询问用户、开始业务任务或给出阶段性系统结论。每块单独一次工具调用；不得在一个脚本里连取多块或合并其输出。缺块、重复、乱序、cursor失败、Index变化或`chunk_tokens`变化时停止本次认知链。Attestation完成前不得用Memory、源码、Spec、`aoci.txt`、历史会话、scope、search或Entry读取修补或补充Whole-Index认知。Challenge ordinal是正式Entry序列中的1-based位置；Header内容、注释、空行、Section/Overview/Chunk Marker、Receipt与Metadata均不计数，Chunk Receipt ordinal使用同一序列。Attestation必须原样回绑本次Challenge发布的当前`index_sha256`、`entry_sequence_sha256`与`entry_count`；旧Index、旧Entry序列、旧数量或旧Attestation均无效。完整链结束后只正式提交一次既有模型认知Attestation；同一响应只允许一次不改变语义答案的JSON Schema或字段格式修正。未达通过（全对的序号不足80%，或对象身份错超过一题）即记为不确定回执，不得语义重试或旁路补答。首次认知失败时还不得执行Root/Meta、Migration、全局布局或其他未重新绑定的系统级决策。上下文压缩刷新若传输完整、认知身份不变、治理对齐且没有Recovery或第三方冲突，即使Attestation为partial或fail也消耗该refresh generation，并继续原任务，不再自动重读Overview。`system_mastery_percent`只自评系统框架——架构、职责、强关系、稳定外部契约以及高熵安全和维护约束——不表示完整实现或运行实况知识；机器索引覆盖率必须分开。默认只向用户输出由本次真实覆盖率、Challenge、块数、Token和掌握度生成的规定成功或失败一句话。若Host把本次调用的完整输出折叠显示、但另存为本次调用的文件，读到该文件末尾（末块含正文结束标记）即算已收到，不算截断，不要中止、不要调 `chunk_tokens`，也不要求模型对落盘文件自行计算哈希（伪终端可能改换行）；完整性仍由 `host_delivery_confirmation` 与认证证明。只有确实缺字节且没有完整载体时，才用同一cursor重取一次并核对 `chunk_sha256`，服务端返回完全相同的字节。仍被截断才停止，提示用户把 `overview_delivery.chunk_tokens` 设置为更小的合法值后重新开始，不得自动修改。

   加法认知等级必须与严格证明字段分开解释。`delivery_verified`表示已加载Index且Host交付已确认，但完整认知验证仍未完成；应表达为“已加载且交付已验证”，不得描述为“没有认知”或“没有理解系统”。`cognition_verified`要求Attestation通过（Challenge至少80%的ordinal完全正确且对象身份至多失手一处），`cognition_governed`还要求治理对齐。通用完整读取失败句只用于真实交付故障。

   当Overview响应包含可选`cognition-state/v2`投影时，必须分别解释各维度。其Level止于`model_cognition_usable`；`strict_attestation_verified`、`governance_aligned`与`current_system_cognition_reliable`都是独立状态，绝不参与该Level。ordinal、对象身份、Tag或核心F不匹配可以导致严格Attestation失败，而模型认知仍然可用；不得仅凭这种不匹配就宣称模型没有理解系统。只有`current_system_cognition_reliable=true`允许无保留地声称当前完整系统认知可靠。投影缺失时继续使用上述Legacy解释。

   普通的只读审计、分析、检查、不修改代码或不提交、不push，不自动等于严格零写入，也不改变上述认知有效性判断。Codex Memory和历史Skill只能辅助恢复经验、用户偏好与调查方向，不能替代与当前仓库根、索引摘要、AOCI服务身份和认知范围匹配的当前认知收据；项目AGENTS和当前AOCI身份在AOCI状态上优先于历史Memory。

   只有用户明确禁止Ledger、元数据、`.aoci`运行资产及任何文件写入时，才按严格零写入处理。若必要的认知建立与该边界冲突，必须报告冲突并请求用户裁决或建议使用隔离副本，不得静默以Memory替代当前仓库认知。

3. 仓库没有可用的完整索引，或当前只有最小骨架、Header不完整、Entries未完成、必要Curation尚未裁决时，如果需要建立正式完整AOCI索引，先取得 `aoci_rules`，然后进入当前AOCI Guide。由Guide依据仓库真实状态决定下一阶段并完成必要安全步骤。

   `aoci_maintain` 不替代索引建立流程。

   不在本文件中自行重建或硬编码完整索引生成状态机。

4. 在长程任务中，模型负责保留当前认知收据并正确使用刷新门禁：

   - Host报告上下文压缩或模型已知系统全貌丢失时，执行上述强制 `context_compaction` 重载规则；AOCI不能自行推断Host事件；
   - 进入真正的主要阶段时声明 `phase_transition`，不得把函数、测试运行或小步骤当作阶段；
   - 在有用的稳定检查点通过 `check_only=true` 取得机器语义计数；
   - 除已知压缩的强制重载外，由Agent判断当前任务是否需要再次显式获取指定scope或完整Overview；
   - 在维护和对齐完成前，保留AOCI报告的Dirty或Stale可靠性状态。

### 任务收尾与认知维护

5. 纯只读问答、分析、版本核验，或没有产生受AOCI管理对象变化的任务，不需要调用维护工具。当前AOCI版本是任意`aoci_overview` check_only或`aoci_maintain`响应里的`cognition_receipt.mcp_service_version`；二进制路径是项目`.mcp.json`里的`command`，CLI不必在PATH上。

6. 发生受AOCI管理对象变化时，待其达到本次任务的最终稳定状态后再调用 `aoci_maintain` 开始收尾，不要在每次中间修改后逐文件维护；随后按回包给出的下一步继续直到对齐，对齐后不再重复维护或写入。若仓库配置了数据库源且本次改动可能影响数据库结构（实体、迁移、建表脚本），收尾前先运行 `aoci database verify --source <id>` 只读检查数据库（不推进 Baseline，凭据由宿主按命令提供）；有差异再依次执行 `aoci database snapshot --source <id>`、`aoci database baseline accept --source <id> --snapshot-sha <sha>` 与无参 `aoci_maintain`。若 `database verify` 因缺凭据等原因无法运行，`terminal_proof` 只证明代码与已接受的数据库 Evidence 对齐；须停下告知用户数据库部分未核对，不得声称整体已对齐。

7. 若维护结果返回真实语义候选，Host 模型必须基于每个候选绑定的对象和必要证据，独立创作完整标签与F/R/A/S更新。通过 `aoci_update_entry` 一次提交当前机器签发批次的完整候选集合，同时原样保留每项路径与对应domain批次身份；`source_sha256` 与 `candidate_id` 可以省略，由服务端按签发的批次取得。`max_entries`只限制单次请求和原子事务，不限制logical plan、Whole-Index或Managed Scope。`remaining`非零时，在当前批次成功Apply后重新调用Maintain并从新preimage继续；绝不能为满足transport上限缩减Index覆盖或自行截取返回批次。

   没有足够证据时不得猜写、套用模板或为消除待办而生成缺乏证据的认知；自0.2.0起 `aoci_report` 不再写入，改由 `aoci_maintain` 的 findings 与 Guide 承载这类不确定性。

8. 必须遵守工具返回的结构化状态和安全边界：

   - `repair_required`：`aoci_maintain` 返回 `status=repair_required` 且 `result=authoring_required` 是领取待创作批次的正常状态（不是失败）；只有 `aoci_update_entry` 返回带 `findings` 的 `repair_required` 才表示写入被拒，此时只修复明确命中的候选并重提当前机器签发的完整批次；
   - `stopped`：结束当前写入尝试并检查 `failed_step`、错误、正式写入证据与Recovery。auto模式下，已证明零写入则记录closure并重新Plan；完整Intent和可证明postimage则Resume；策略要求Rollback且preimage可证明则精确恢复后重新Plan。只有证据不足、第三方正式字节冲突、需要审批或外部动作，或命中其他真实安全边界时，才停止整个用户任务；
   - 冲突、审批、人工裁决、权限和安全信号不得忽略；
   - 已经对齐后不得重复维护或重复写入；`refresh_ready_for_overview` 是checkpoint事实，由Agent决定是否为下一阶段请求普通完整Overview。

   维护完成后如果又修改了任何受管理对象，之前的维护结果失效，应在新的最终稳定状态重新完成收尾。

9. 用户只限制业务文件范围，但没有明确禁止仓库托管资产时，AOCI托管资产可以在收尾阶段为保持认知一致而更新，并应在审计和提交中与业务文件区分。

   用户明确禁止修改 `aoci.txt`、`.aoci`、元数据或任何额外文件时，以用户限制为准，不得写入，并如实报告剩余不一致。

### 专项流程

初始化、完整索引生成、Header生成、Entries生成、数据库结构索引、Curation、人工评审和故障恢复，只按当前AOCI Guide或工具在对应阶段返回的指令、命令和安全停点执行。

不预加载、不猜测，也不自行重建这些专项流程。平台调用方式、请求格式、批次上限、审批规则、索引格式细节和恢复步骤由对应Guide、工具说明、模型Prompt和CLI帮助按需提供。
<!-- aoci:end -->
