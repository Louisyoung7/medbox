# medbox-admin · UI 框架选型

> 本文只记录**当前采用的结论与依据**，供后续在 `medbox-admin/` 增加页面时遵循；变更历程看 `git log`。

## 一、现状

`medbox-admin/` 是一个 **Vue 3 + Vite + Element Plus** 的薄客户端，当前三个页面：`/login`、`/test-data`（测试数据清理）、`/dashboard`（监控看板）。所有数据来自 `medbox-server` 的 REST 接口，鉴权复用 `POST /auth/login` 的 JWT + `role==ADMIN` 路由守卫，统一响应 `R<T>` 与错误码以 `medbox-spec/02` 为准。

管理后台在项目中是**配角**：核心链路是「设备上报 → 判定 → WebSocket 推送 → 客户端体验」，后台只承担少量运维与只读聚合。

## 二、结论：不引入 likeadmin 这类全栈脚手架

**不把 likeadmin（或若依、芋道等全栈后台脚手架）整包迁入本项目。** 理由：

1. **价值前提不成立**：这类框架最值钱的是代码生成器 + 自带 RBAC，但都依赖"后端也是它自己那套"。本项目接口、鉴权、数据模型已在 `medbox-server` 成型，生成器产出的后端代码对本项目无效。
2. **维护两套系统**：引入即多一套账号体系、权限体系、数据库和部署流程，每次后端字段 / 枚举 / 错误码变更都要同步两遍，是长期税。
3. **技术栈方向相反**：likeadmin Java 版为 `Spring Boot 2.7 / Java 8 / MySQL / Sa-Token / Redis`，本项目为 `Spring Boot 4 / Java 21 / PostgreSQL / 自定义 JWT`，为一个非重点模块往回拉一代技术栈不划算。
4. **需求体量不匹配**：框架解决的是"大量标准 CRUD + 细粒度权限 + 多角色租户"；本项目当前只有单角色（ADMIN）和少量运维页面，现有路由守卫已够。

## 三、同类框架对比（借鉴用，不迁入）

### 3.1 纯前端模板 —— 可借鉴

| 框架 | 技术栈 | 借鉴点 | 贴合度 |
|------|--------|--------|--------|
| **Vue Pure Admin** | Vue3 + Vite + Element Plus + TS，MIT | 侧边栏 / 顶栏 / 标签页布局、表格 + 搜索表单封装、主题切换 | ⭐⭐⭐ 最高，UI 库一致，页面级可搬 |
| **vue3-element-admin** | Vue3 + Element Plus + Vite7 + Spring Boot，MIT | 前端版式、若依式权限路由，后端示例同为 Java | ⭐⭐⭐ 前后端都同构 |
| **Vue Vben Admin** | Vue3 + Monorepo + Shadcn / AntD，MIT | 工程化架构、路由 / 权限分层、多布局抽象 | ⭐⭐ 学架构可以，Monorepo 过重，不整包抄 |
| **Soybean Admin** | Vue3 + Naive UI + UnoCSS，MIT | 状态管理、TS 类型组织 | ⭐ 组件库不同，只借思路 |

### 3.2 全栈脚手架 —— 只看源码，不引入

| 框架 | 可看什么 |
|------|----------|
| **RuoYi-Vue3（若依）** | 代码生成器、RBAC 表设计 |
| **芋道 yudao-ui-admin-vue3** | 更细的权限模型 |
| **gin-vue-admin** | Go 生态，对本项目无直接价值 |

这些框架自带的用户 / 角色 / 菜单表与认证体系，和 `medbox-server` 完全平行，迁入即冲突。

## 四、借鉴范围（只取这四块）

1. **布局壳**：侧边栏菜单 + 面包屑 + 顶栏；菜单可写死，不做动态路由。
2. **表格页范式**：搜索条件区 + `el-table` + 分页封装，`/test-data` 与后续管理页复用。
3. **请求层**：拦截器统一处理 token 与错误码；现有 `src/api/request.js` 保留，只对照模板查漏，不推翻。
4. **权限指令**：`v-permission` 之类了解即可；单角色场景下现有路由守卫够用，不引入 RBAC。

**选型落点**：外壳抄 Vue Pure Admin，表格范式参考 vue3-element-admin，RBAC / 代码生成器看若依源码，其余一概不进仓库。

## 五、AI 重构的约束

用 AI 做视图层重构可行，但必须守住一条：**契约一致性**。

- `medbox-spec/02`（接口、字段、错误码）与 `medbox-spec/06`（表结构）是固定输入，**API 层不许改**；
- AI 只动视图与布局，禁止"顺手把接口路径或响应结构改得更规范"；
- 重构后 `npm test` 与 `npm run build` 必须通过，确认请求层单测未回归。
