# 战图 · 重构方案（阶段一：现状扫描与重构设计）

> 状态：**执行中**。Step 0、Step 1 已完成并通过验收，见 §12 执行进度。
> 目标形态（已确认）：**Java(Spring Boot) 后端 + 程序客户端（CLI）**；规则引擎由 **Node 子进程托管，逻辑零改动**。
> 生成日期：2026-12-01 · 基线提交：`1a055ea`

---

## 0. 一分钟摘要

现有项目是**纯静态浏览器 SPA**：没有 `package.json`、没有构建工具、没有任何后端，17 个 JS 文件靠 `index.html` 里 17 个 `<script defer>` 拼接，全部通过 `globalThis.CivilWarXxx` 互访。

好消息是**规则层是干净的**：`engine.js`（6163 行 / 84 个 API）与 `data.js`（711 城镇 / 125 部队 / 30 剧本）**零 DOM、零 Canvas**，且已经是浏览器/Node 双兼容（`typeof module !== 'undefined'` 分支），现有 `scripts/mass-sim.cjs` 已在 Node 里跑两万局。

坏消息是**表现层与业务判定是混在一起的**：`app.js` 单文件 6000 行 / 147 个函数 / 405 处 DOM 引用，最大单函数 `openWW2CampaignPanel` 1066 行；策反成功率判定、存档校验补全这类**业务规则**写在了 UI 文件里。

因此本次重构的正确做法**不是重写引擎**（那会把「行为等价」变成赌博），而是：
1. 把 `engine.js` 原样搬进一个独立的 Node 引擎服务；
2. 用 Spring Boot 做会话管理、分层、统一规范、持久化；
3. 用 CLI 取代网页作为客户端。

---

## 1. 现状快照（实测数据）

### 1.1 代码规模（`node` 实测，非估算）

| 文件 | 行数 | 体积 | DOM 引用 | GL/Canvas 引用 | 角色判定 |
| --- | ---: | ---: | ---: | ---: | --- |
| `engine.js` | 6163 | 316 KB | **0** | **0** | ✅ 纯规则层，可移植 |
| `app.js` | 6000 | 369 KB | **405** | 104 | ⚠️ 巨型 UI 层（屎山主体） |
| `map.js` | 3935 | 208 KB | 31 | 429 | 渲染层（保留在 web 侧） |
| `world-map.js` | 3293 | 170 KB | 1 | 612 | ⚠️ 数据/渲染/2 个游戏构造器混合 |
| `human-3d.js` | 2451 | 129 KB | 2 | 64 | WebGL 渲染（保留在 web 侧） |
| `data.js` | 1926 | 126 KB | **0** | **0** | ✅ 纯数据 |
| `command-room.css` | 1146 | 72 KB | - | - | 样式 |
| `ww2-data.js` | 793 | 82 KB | **0** | **0** | ✅ 纯数据 |
| `world-cities-ext.js` | 506 | 45 KB | **0** | **0** | ✅ 纯数据加工 |
| `unified-theaters.js` | 327 | 15 KB | **0** | **0** | ✅ 纯适配器（二战/朝鲜 → 引擎数据） |
| `korean-war-data.js` | 303 | 27 KB | **0** | **0** | ✅ 纯数据 |
| `timeline.js` | 93 | 5 KB | **0** | **0** | ✅ 撤销/回放 |
| `save-store.js` | 186 | 7 KB | **0** | **0** | ✅ 存档（已支持注入 storage） |
| `region-cards.js` | 128 | 5 KB | 2 | 2 | 小工具 |
| `portraits.js` | 163 | 6.5 KB | **0** | **0** | ✅ 纯数据 |
| `models-3d.js` | 20 | **1.87 MB** | 0 | 0 | 内嵌 GLB base64（资源） |
| `geography.js` | 2 | **1.38 MB** | 0 | 0 | 高程数据（资源） |
| `world-geography.js` | 2 | **1.36 MB** | 0 | 0 | 世界地形数据（资源） |

### 1.2 引擎能力面

- `CivilWarEngine` 导出 **84 个方法** + **40 个 metadata 键**。
- `CivilWarTimeline` 维护 **58 个指令动作白名单**（`order`/`createPlan`/`buildFort`/...），这是现成的「合法命令」权威清单。
- 剧本 30 个（`war1946`、`liaoshen`、`huaihai`…），支持国共/二战全球/抗美援朝/全球沙盒四个时代。
- `data.js` 实际 **711 座城镇 / 1053 条链接 / 125 支部队**（README 里写的「406 个城镇节点」已过期，属文档漂移）。

### 1.3 性能与体积基线（决定架构的关键数字）

| 指标 | 实测值 |
| --- | --- |
| `createGame` | 10 ms |
| `step` 1 天（冷启动首次） | 28 ms |
| `step` 30 天 | 522 ms（17.4 ms/天） |
| `step` 180 天 | 1125 ms（6.3 ms/天） |
| 单局 `state` JSON（1 天后） | 314.6 KB / 421 支部队 |
| 单局 `state` JSON（180 天后） | 446.8 KB / 413 支部队 |
| 空存档（含时间线原点快照） | 555.4 KB |
| 现有测试 | **133 个全通过，1.35 s** |

**结论：`state` 必须常驻在 Node 进程内。** 446 KB/次 若随每个 HTTP 请求来回搬运，单是 JSON 序列化就足以吃掉全部性能预算。这条约束直接决定了 §4 的运行时拓扑。

### 1.4 确定性与非确定性

| 文件 | `Math.random` | `Date.now` | `new Date()` |
| --- | ---: | ---: | ---: |
| `engine.js` | **0** | **4** | 0 |
| `timeline.js` / `data.js` | 0 | 0 | 0 |

引擎**几乎完全确定**（一切都由 `state.date` 驱动），这是预测/回放/时间线分支能成立的根本原因。4 处 `Date.now()` 全部用于生成部队 ID（`'direct-'`、`'guer-'`、`'detach-'`）以及战报的一个 `at` 时间戳字段。

> ⚠️ **已发现原代码缺陷（仅标注，不修改）**：`engine.js:5717 / 6004 / 6062` 用 `Date.now().toString(36).slice(-3)` 生成部队 ID，仅剩 3 个 base36 字符（约 4.6 万取值空间），**存在同毫秒内 ID 碰撞的理论可能**；同时使存档**无法字节级复现**，直接削弱 §6 的等价性校验手段。建议修复为 `state.nextUnitSeq += 1` 单调计数器 —— 但这会改变存档中的 ID 字符串，需要你确认后才能动（见 §9 决策点 D3）。

---

## 2. 屎山痛点清单（按严重度排序）

### P0 — 阻塞级，必须解决

| # | 痛点 | 证据 | 后果 |
| --- | --- | --- | --- |
| P0-1 | **全局命名空间拼装**：17 个 `<script defer>`，模块间靠 `globalThis` 通信，**加载顺序即隐式依赖** | `index.html` 17 个 script；`app.js` 读取 11 个全局 | 任一顺序变动即静默失效；无法按需加载；无法 tree-shake；无法在 Node 里独立测试任一模块 |
| P0-2 | **app.js 单文件 6000 行**：147 个函数、405 处 DOM、涵盖渲染/对话框/数据变换/业务判定，且**同时服务三个时代**（国共、二战、朝鲜） | `openWW2CampaignPanel` 1066 行、`appoint` 475 行、`openKoreanWarPanel` 401 行、`applyView` 167 行 | 任何改动都需重读 6000 行；无法并行开发；无法单测；合并冲突高发 |
| P0-3 | **业务规则滞留在 UI 层** | `evaluateDefectTier()`（策反成功率判定，app.js:2593）、`validateSave()`（存档迁移补全，app.js:215）、`ownedCityCount()`（app.js:247） | 核心玩法规则**不可测试**，且 CLI 客户端无法复用 → 必须重写一遍 → 两端行为漂移 |
| P0-4 | **引擎跑主线程**，单次 180 天推演 1125 ms | §1.3 | 长推演期间界面完全冻结；服务器多会话下互相阻塞 |

### P1 — 高优先级

| # | 痛点 | 证据 |
| --- | --- | --- |
| P1-1 | **字符串拼装视图**：43 处 `innerHTML =`、412 处 `'<div'`、3 处内联 `onclick=` | 全项目仅靠一个 `escape()` 做转义，且**并非每处都用**；无组件边界、无 diff、无类型 |
| P1-2 | **常量双写且语义已分歧**：`sides` 同时在 `app.js`（`中国共产党/中国国民党`）和 `engine.js`（`共产党/国民政府`）各定义一份 | grep 证实 `const sides` 出现在两个文件 |
| P1-3 | **同名全局函数靠加载顺序生效**：`applyWorldCitiesExt` 仅在 `world-cities-ext.js:445` 定义，却被 `map.js:281`、`unified-theaters.js:137` 调用 | 加载顺序错则静默跳过（`typeof === 'function'` 守卫） |
| P1-4 | **`world-map.js` 混合三个职责**：数据（L5–324）＋ 二战构造器（L325）＋ 朝鲜构造器（L2667）＋ 渲染（L1733–2666, L3000+） | 3293 行单文件，引擎侧只需要前两段，却被整个 170 KB 拖进来 |
| P1-5 | **状态对象无边界**：314–446 KB 的 `state` 全程按引用传递给 147 个函数，任何函数都能改任何字段 | 无 invariant 保护，回归难以定位 |
| P1-6 | **存储语义分裂**：IndexedDB 主存 + localStorage 兜底 + 4.5 MB 配额降级重试 | `save-store.js` 200 行里有一半在打配额攻防战 |

### P2 — 清理项

| # | 痛点 |
| --- | --- |
| P2-1 | 硬编码：`storageKey = 'civil-war-map-v1'`（app.js:68）、端口 `8099`（serve.cjs:14）、`'mapDockCollapsed'` 键 |
| P2-2 | 调试残留：`globalThis.__civilTrace` / `__civilTraceDate` 共 19 处埋在 `engine.js` 生产路径里（需先确认 `scripts/` 无人依赖再清理） |
| P2-3 | 文档漂移：README 写「406 个城镇节点」，实际 711；`使用说明.md` 与代码已有多处不一致 |
| P2-4 | 死代码/重复工具：`app.js` 顶部 20+ 个 `let` 模块级可变状态（`selectedUnits`、`pendingOrder`、`deckMoreOpen`…）散落无归 |

---

## 3. 什么必须原样保留（行为不变性契约）

重构期间以下内容**冻结**，任何改动都算破坏兼容：

1. **`engine.js` 全部 84 个方法**的入参顺序、返回结构、副作用顺序。
2. **存档格式** `{ format:'civil-war-map', version:1, state, timeline }` —— 用户已能导出 JSON 文件，这是**外部契约**。新增字段只允许「加」，不允许改名/删。
3. **`timeline.js` 的 58 个动作白名单** —— 它同时是「合法命令」的权威定义，CLI 网关直接复用。
4. **胜负/停战判定**、**战报字段名**、**剧本 `id` 与日期**。
5. **`data.js` 数值**（711 城镇、125 部队、20 位将领、18 个派系、30 个剧本、事件表、史料链接）。
6. **133 个现有测试**必须保持全绿，且**不得修改断言**。

> 判断标准很简单：**引擎搬家用「移动文件」，不用「重写代码」。** 这样「等价」是构造出来的，不是验证出来的。

---

## 4. 目标架构

### 4.1 运行时拓扑

```
┌─────────────────────┐
│  zhantu-cli (Java)  │  程序客户端：命令驱动，无浏览器
│  picocli 命令表      │
└──────────┬──────────┘
           │ HTTP/JSON (REST, Result<T>)
┌──────────▼───────────────────────────────────┐
│  zhantu-server (Spring Boot 3.4 / Java 21)   │
│  Controller → Service → Repository/Entity    │
│  · 会话管理 · 权限 · 持久化 · 统一异常/返回    │
│  · 不做任何战局计算（无状态服务）              │
└──────────┬───────────────────────────────────┘
           │ 本地 HTTP (127.0.0.1:随机端口, JSON-RPC)
           │ 启动握手：stdout 打印 ENGINE_READY {port}
┌──────────▼───────────────────────────────────┐
│  engine-service (Node 20+)                   │
│  · 唯一持有 state（314–446 KB/局，常驻内存）   │
│  · engine.js / timeline.js 原样迁入           │
│  · Map<sessionId, {data,state,timeline}>     │
│  · 空闲逐出 → 快照落盘                        │
└──────────────────────────────────────────────┘
```

**为什么 Java 不持有 `state`？** 因为 446 KB × 频繁读写 + 6–28 ms/天的计算量，把它塞进 JVM 再做 JSON 往返是纯亏。Java 侧做成**无状态编排层**（会话元数据、权限、持久化、规范），战局本体留在 Node。这也让 Spring Boot 的标准分层依然名正言顺：`Entity` = 会话/存档元数据，`Repository` = 元数据表，`Service` = 编排，`DTO/VO` = 协议载体。

**为什么选本地 HTTP 而不是 stdin/stdout JSON-RPC？** 随机端口（`listen(0)`）天然无冲突，且能用 `curl` 直接验证，排查成本低一个数量级。stdout 握手机制保证 Java 不用猜端口。

### 4.2 目录树

```
国共内战策略游戏/                    ← 仓库根（保留 git 历史）
├── docs/
│   ├── refactor-plan.md            ← 本文件
│   └── parity/                     ← 等价性验收产物（Step 6）
├── engine-service/                 ← 新增：Node 规则引擎宿主
│   ├── package.json
│   ├── bin/engine-service.js       ← 启动入口，打印 ENGINE_READY {port}
│   ├── src/
│   │   ├── main.js                 ← HTTP 服务 + JSON-RPC 路由
│   │   ├── host/session-host.js    ← 会话生命周期 / 空闲逐出
│   │   ├── host/snapshot-store.js  ← 存档落盘（替代 IndexedDB）
│   │   ├── protocol/whitelist.js   ← 84 方法白名单（由 engine API + timeline actions 派生）
│   │   ├── view/projection.js      ← state → VO 投影（只读裁剪）
│   │   ├── engine/engine.js        ← 原 engine.js，逐行迁入，不改逻辑
│   │   ├── engine/timeline.js      ← 原样
│   │   ├── engine/save-store.js    ← 原样，注入文件存储适配器
│   │   ├── data/civil.js           ← 原 data.js
│   │   ├── data/world-cities-ext.js
│   │   ├── data/ww2.js             ← 原 ww2-data.js
│   │   ├── data/korea.js           ← 原 korean-war-data.js
│   │   ├── data/world.js           ← 原 world-map.js 的「纯数据段」（暂不拆，见 Step 7）
│   │   └── era/adapters.js         ← 原 unified-theaters.js
│   └── test/                       ← 原 tests/ 130 个 + 新增协议测试
├── zhantu-server/                  ← 新增：Spring Boot
│   ├── pom.xml
│   └── src/main/
│       ├── java/.../
│       │   ├── ZhantuApplication.java
│       │   ├── common/     Result.java · ErrorCode.java · BusinessException.java
│       │   │               GlobalExceptionHandler.java(@RestControllerAdvice)
│       │   ├── config/     WebConfig.java(CORS) · OpenApiConfig.java · EngineProperties.java
│       │   ├── api/        GameController · OrderController · PlanController
│       │   │               CatalogController · SaveController · CommandController
│       │   │   ├── dto/    CreateGameRequest · StepRequest · OrderRequest · CommandRequest
│       │   │   └── vo/     GameStateVo · UnitVo · CityVo · OrderPreviewVo · MetadataVo
│       │   ├── service/    GameService · OrderService · PlanService
│       │   │               CatalogService · SaveService
│       │   ├── bridge/     EngineBridge · EngineProcess · EngineRpcClient
│       │   ├── repository/ GameSessionRepository · SaveSlotRepository
│       │   ├── domain/entity/ GameSessionEntity · SaveSlotEntity
│       │   └── exception/  EngineException · EngineTimeoutException
│       └── resources/      application.yml · application-dev.yml
├── zhantu-cli/                     ← 新增：程序客户端
│   ├── pom.xml
│   └── src/main/java/.../
│       ├── ZhantuCli.java
│       ├── client/GameApiClient.java
│       ├── command/{New,Status,Units,Order,Step,Plan,Save,Load,Undo}Command.java
│       └── render/BattlefieldFormatter.java   ← 终端表格/符号渲染
├── index.html / app.js / map.js / …  ← 【本期不动】web 版保持可用，作为行为参照
└── tests/                            ← 迁移期保留，Step 1 副本进 engine-service/test
```

### 4.3 分层职责（严格单一职责）

| 层 | 职责 | 禁止 |
| --- | --- | --- |
| `api/controller` | 参数校验、调用 Service、包 `Result<T>` | 业务判断、直接碰 `state` |
| `api/dto` | 请求参数，带 `@NotNull`/`@Min` 校验注解 | 复用 Entity |
| `api/vo` | 响应投影，字段扁平 | 暴露 Entity、暴露完整 `state` |
| `service` | 业务流程编排、事务边界 | 拼 SQL、渲染文本 |
| `bridge` | Node 进程生命周期、RPC 编解码、超时/重试 | 业务判断 |
| `repository` | 元数据 CRUD（会话、存档槽） | 存 446 KB 战局 blob |
| `domain/entity` | 仅 `GameSessionEntity`、`SaveSlotEntity` | 映射 84 个引擎方法 |

**战局本体不落关系库**：`state` 快照写成磁盘文件（`${zhantu.data-dir}/sessions/{id}/{timestamp}.json`），`SaveSlotEntity` 只存清单行（id、槽名、日期、阵营、城镇数、字节数、文件路径）。关系库用 H2（dev）/ MySQL（prod），JPA 起步，后续可换 MyBatis 而不动上层。

---

## 5. 接口规范与接口清单

### 5.1 统一返回结构

```java
public record Result<T>(int code, String message, T data, long timestamp) {
    public static <T> Result<T> ok(T data)            { return new Result<>(0, "ok", data, System.currentTimeMillis()); }
    public static <T> Result<T> fail(ErrorCode c, String msg) { return new Result<>(c.code(), msg, null, System.currentTimeMillis()); }
}
```

- `ErrorCode` 枚举：`OK=0`、`PARAM_INVALID=400xx`、`SESSION_NOT_FOUND=404xx`、`ENGINE_REJECTED=409xx`（引擎返回 `{ok:false,error}`）、`ENGINE_TIMEOUT=504xx`、`INTERNAL=500xx`。
- `@RestControllerAdvice` 统一捕获：`BusinessException`、`MethodArgumentNotValidException`（参数校验）、`EngineTimeoutException`、兜底 `Exception`。**引擎的 `{ok:false,error}` 必须映射为 `ENGINE_REJECTED` 且原样透传中文错误消息**，因为那些消息是玩法反馈（如「政治点不足」「运输船不足」），CLI 要直接展示。

### 5.2 后端配置（`application.yml`，杜绝硬编码）

```yaml
server:
  port: ${ZHANTU_PORT:8080}
zhantu:
  engine:
    command: ${ZHANTU_ENGINE_CMD:node}
    entry: ${ZHANTU_ENGINE_ENTRY:../engine-service/bin/engine-service.js}
    startup-timeout-ms: 10000
    call-timeout-ms: 30000
    idle-evict-minutes: 30
  data-dir: ${ZHANTU_DATA_DIR:./data}
  cors:
    allowed-origins: ${ZHANTU_CORS:http://localhost:*}
```

前端的 `.env` 在 CLI 场景下退化为 `zhantu-cli/src/main/resources/cli.properties`（`zhantu.server.base-url`），含义一致。

### 5.3 接口清单

#### A. 会话与推进（7）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/games` | 建局：`CreateGameRequest{era,scenarioId,side,difficulty,historyMode,goal,scope,prepDays}` |
| GET | `/api/v1/games/{id}` | **摘要** `GameStateVo`（日期、双方城镇数、部队数、胜负、经济四指标）——**绝不返回完整 state** |
| DELETE | `/api/v1/games/{id}` | 释放会话 |
| POST | `/api/v1/games/{id}/step` | `StepRequest{days}` → `StepResultVo{date,winner,ceasefire,newLogs[]}` |
| GET | `/api/v1/games/{id}/units` | 分页 `UnitVo`，`?side=&city=&page=&size=` |
| GET | `/api/v1/games/{id}/cities` | 分页 `CityVo`，`?side=&region=` |
| GET | `/api/v1/games/{id}/log` | `?since=N` 增量战况简报 |

#### B. 命令与计划（9）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/games/{id}/orders` | `OrderRequest{unitId,type,target}` → `OrderResultVo` |
| POST | `/api/v1/games/{id}/orders/preview` | 不落地，返回 `OrderPreviewVo{reachable,days,reason}` |
| GET | `/api/v1/games/{id}/orders/preview/{unitId}` | 该部队全部可执行命令 |
| POST | `/api/v1/games/{id}/plans` | 建作战计划 |
| PUT | `/api/v1/games/{id}/plans/{planId}` | 改计划 |
| POST | `/api/v1/games/{id}/plans/{planId}/execute` | 执行 |
| POST | `/api/v1/games/{id}/plans/{planId}/pause` | 暂停 |
| POST | `/api/v1/games/{id}/plans/{planId}/delegate` | 委任司令员 |
| DELETE | `/api/v1/games/{id}/plans/{planId}` | 删除 |

#### C. 语义命令网关（1 个端点覆盖长尾）

84 个方法里有 ~60 个是「低频、参数简单」的语义操作（`buildFort`、`researchTech`、`setAirMission`、`intelOperation`、`diplomacyAction`、`reformSpirit`…）。为它们各写一个 Controller 是**过设计**。

```http
POST /api/v1/games/{id}/commands/{command}
{ "args": ["jinan", "trench"] }
→ Result<CommandResultVo>
```

- `{command}` 必须同时命中 **`Engine[command]` 存在** 且 **`timeline.js` 的 58 动作白名单包含之** 才放行；否则 `PARAM_INVALID`。白名单是现成的，直接复用，避免手写 60 个 DTO。
- 高频、参数复杂的前 20 个操作走 A/B 段的强类型端点，享有校验与 OpenAPI 文档。

#### D. 目录与存档（6）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/catalog/metadata` | 40 个 metadata 键（国策树、科技线、师编制、内阁…） |
| GET | `/api/v1/catalog/scenarios` | 30 个剧本 |
| GET | `/api/v1/catalog/cities` | 711 城镇（静态） |
| GET | `/api/v1/catalog/units` | 125 部队定义（静态） |
| GET | `/api/v1/catalog/eras` | civil / ww2 / korea / grand |
| GET·POST | `/api/v1/games/{id}/saves`、`/saves/{slot}`、`/export`、`/import` | 存档清单、写入、载入、导出、导入 |

### 5.4 OpenAPI 与 CORS

- `springdoc-openapi-starter-webmvc-ui`，`/swagger-ui.html`；`GameStateVo`/`UnitVo` 全部带 `@Schema(description=...)`。
- CORS 走 `WebMvcConfigurer#addCorsMappings`，白名单读 `application.yml`，**不用** `@CrossOrigin` 散点标注。

---

## 6. 等价性保障策略（本次重构的核心风险控制）

「严禁破坏原有业务」在这里不是口号，是可度量的验收：

1. **搬家而非重写**：`engine.js`、`timeline.js`、`data.js` 等在 Step 1 逐行迁入 `engine-service/src/`，**只改 `require`/导出形式，不改任何一行逻辑分支**。等价性由构造保证。
2. **测试随迁**：`tests/` 133 个用例整体迁入 `engine-service/test/`，Step 1 结束必须仍是 133/133 通过（这条是 Step 1 的准入门槛，不是收尾工作）。
3. **黄金回放**：固定 `scenarioId + side + difficulty + 命令脚本`，两端各跑一次，比对 `date / winner / tally / owners`。判据用**语义字段**而非字节（因为 §1.4 的 `Date.now()` ID 缺陷会让字节必然不等）。
4. **现成基线**：仓库已有 `docs/mass-baseline.json`（10144 行）与 `playtest-100-report.json`，直接作为回归金标准，`mass-sim` 的胜负分布不得显著漂移。
5. **旁路对照**：Step 2–5 期间 web 版**保持可运行**（`index.html` 只改 `<script src>` 路径），随时可做人工对照。

> Step 6 是硬闸门：等价性未通过，不进入 Step 7。

---

## 7. 分步迁移计划

> 每步都给出**可执行验收命令**。任一步验收不过，就地回滚，不往下走。

### Step 0 · 基线固化（不改代码）

- 记录 `node --test` 输出（133/133, 1.35 s）、`docs/mass-baseline.json`、一份 180 天标准存档样本到 `docs/parity/baseline/`。
- **验收**：`node --test` 输出快照与当前一致（133 pass / 0 fail）。

### Step 1 · 抽离 engine-service（最大风险步，也最机械）

- 新建 `engine-service/`，`package.json`（`"type":"commonjs"`，无第三方依赖）。
- 迁入 `engine.js`、`timeline.js`、`save-store.js`、`data.js`、`ww2-data.js`、`korean-war-data.js`、`world-cities-ext.js`、`portraits.js`、`unified-theaters.js`、`world-map.js`（先整份搬，不拆）。
- 新增 `src/main.js`：HTTP 服务监听 `127.0.0.1:0`，stdout 打印 `ENGINE_READY {"port":NNNN}`；两个端点 `GET /health`、`POST /rpc {method,args}`。
- 新增 `src/host/session-host.js`：`Map<sessionId, {data, state, timeline, touchedAt}>`，`createGame/step/...` 全部转发到 `Engine[method]`。
- **web 版改 3 行**：`index.html` 里各 `<script src>` 指向新路径，保证网页仍能打开。
- **验收**：
  ```bash
  cd engine-service && node --test test/          # 期望 133 pass
  node bin/engine-service.js                     # 打印 ENGINE_READY {"port":xxxxx}
  curl 127.0.0.1:xxxxx/health                    # {"ok":true}
  curl -X POST 127.0.0.1:xxxxx/rpc -d '{"method":"createGame","args":[{"scenarioId":"war1946","side":"ccp"}]}'
  ```
  同时手工打开 `index.html` 确认网页版照常开局。

### Step 2 · Spring Boot 骨架 + 桥接打通

- `zhantu-server/`：`Result<T>`、`ErrorCode`、`@RestControllerAdvice`、CORS、OpenAPI、`application.yml`。
- `bridge/EngineProcess`：`ProcessBuilder` 拉起 Node、读 stdout 握手、优雅停机（`destroy()` + 超时兜底）；`EngineRpcClient`：`WebClient` + 超时。
- 打通 `POST /games`、`POST /games/{id}/step`、`GET /games/{id}`（摘要 VO）。
- **验收**：
  ```bash
  cd zhantu-server && mvn -q spring-boot:run
  curl -X POST localhost:8080/api/v1/games -d '{"scenarioId":"war1946","side":"ccp"}'
  curl -X POST localhost:8080/api/v1/games/1/step -d '{"days":30}'
  curl localhost:8080/swagger-ui.html -I     # 200
  ```

### Step 3 · 投影层与只读接口

- `engine-service/src/view/projection.js`：`state → {summary, units[], cities[], logs[]}`，支持分页与字段裁剪。
- Java 侧 `UnitVo`/`CityVo`/`MetadataVo` + `CatalogService`；接上 A/C/D 段只读端点。
- **验收**：`GET /games/{id}/units?page=0&size=20` 返回 ≤20 条且字段完整；`GET /catalog/metadata` 与 `Engine.metadata` 40 键一致。

### Step 4 · 命令、计划、存档持久化

- B 段 9 个端点 + C 段命令网关（白名单校验）。
- `GameSessionEntity` / `SaveSlotEntity` + `SaveService`：快照落盘 + 清单入库；`/export` 产出与现网**完全一致的** `{format,version:1,state,timeline}`。
- **验收**：`POST /commands/buildFort` 成功；非法命令返回 `PARAM_INVALID`；导出文件能被 `Timeline.parse` 解析且 `prepare` 后继续 `step` 不炸（复用 `mass-sim.cjs` 的回环逻辑）。

### Step 5 · 程序客户端 zhantu-cli

```bash
zhantu new --scenario war1946 --side ccp --difficulty normal
zhantu status
zhantu units --side ccp --city jinzhou
zhantu order nw4 advance jinzhou
zhantu step 30
zhantu plan create --units nw1,nw2 --mode advance --target jinzhou
zhantu save --slot "锦州前夜"
zhantu load --slot "锦州前夜"
zhantu undo
```
- picocli + 终端表格渲染（`BattlefieldFormatter`）；`--json` 开关输出原始 `Result<T>` 便于脚本化。
- **验收**：上述 10 条命令全部跑通；`--json` 输出可被 `jq` 解析。

### Step 6 · 等价性验收（硬闸门）

- 30 个剧本 × 双方 × 3 难度，固定命令脚本，web 版与 CLI 版各跑一遍。
- 比对 `date/winner/ceasefire/tally/owners` 与 `docs/mass-baseline.json` 分布。
- **验收**：`docs/parity/step6-report.md` 全项一致或差异有逐条归因；不通过则回 Step 4。

### Step 7 · 性能与可扩展性（按需触发，不提前做）

- 触发条件：P95 `step` > 500 ms，**或**多会话互相阻塞。
- 方案：Node 侧 `worker_threads` 池，会话固定绑定 worker（state 不跨界拷贝）；空闲逐出阈值下调。
- 顺带拆 `world-map.js` → `data/world.js` + `render/world-canvas.js`（此时 web 已可下线，拆分安全）。
- **验收**：`mass-sim` 吞吐不低于基线；10 会话并发 `step` 无互相阻塞。

### Step 8 · 归档 web 版（需你确认后执行）

- `index.html`/`app.js`/`map.js`/`style.css` 等移入 `legacy-web/` 并标注只读；GitHub Pages 部署需另行决定。
- **验收**：CLI 完成 web 版全部只读与命令能力（以 `使用说明.md` 逐条勾选）。

---

## 8. 风险登记

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| Node 运行时成为新部署依赖 | 中 | 明确要求 Node 20+；`engine-service` 零第三方依赖，`node` 单文件即可起 |
| 双进程调试链路变长 | 中 | 引擎侧随机端口 + `curl` 可单测；`/health` 与 RPC 日志入库 |
| 446 KB 投影裁剪过度导致 CLI 信息不足 | 中 | 投影提供 `?fields=` 与分页；保留 `--json` 逃生口 |
| Step 6 发现真实行为差异 | **高** | 这就是 Step 6 存在的意义；发现问题先归因再修，不静默放过 |
| 引擎 `Date.now()` ID 缺陷影响可复现性 | 中 | 见 §9-D3，需你决策 |
| 一次性改动过大 | 中 | 8 个独立 Step，每步有验收入口；Step 1 后 web 版始终可回退 |
| H2 → MySQL 迁移 | 低 | JPA 起步，仅两张元数据表 |

---

## 9. 需要你决策的点

| # | 决策点 | 我的建议 | 备选 |
| --- | --- | --- | --- |
| D3 | 引擎 `Date.now()` 生成部队 ID（§1.4 已标注的缺陷） | Step 1 一并改为单调计数器 `state.nextUnitSeq`，换取存档可复现；**这会改变存档里的 ID 字符串** | 保持原样，Step 6 用语义比对而非字节比对（较弱） |
| D4 | 关系库 | 起步 H2（可零配置跑起来），建表方案按 MySQL 写 | 直接上 MySQL / 改用 MyBatis |
| D5 | 命令网关的边界 | 高价值 20 个操作走强类型端点，长尾 60 个走白名单网关 | 全部强类型（60 个 DTO，过设计） |
| D6 | web 版去留 | 保留到 Step 8，由你决定是否归档 | 保留双端并行（维护成本翻倍） |
| D7 | `__civilTrace` 调试钩子 | 确认 `scripts/` 无依赖后清理 | 保留 |

**无需决策、按建议执行**：Spring Boot 3.4 + Java 21、picocli、单 Node 进程起步、随机端口握手、快照落盘而非入库。

---

## 10. 范围外说明

- 原需求中的 **Vite + Vue 3 / Pinia / VueUse / Axios** 已被「程序客户端」取代，本期不做。由于服务端接口是 UI 无关的，将来若仍要网页版，新增 `zhantu-web/` 直接消费同一套 REST 即可，**无需改动 server**。
- `models-3d.js`（1.87 MB GLB）、`geography.js` / `world-geography.js`（各 1.38 MB 高程）、`human-3d.js`（WebGL）、`map.js`（Canvas）**均属渲染资源，不进入 engine-service 运行时**，仅在 Step 7 拆分 `world-map.js` 时区分数据段与渲染段。

---

## 11. 建议的确认口径

请回复「确认执行」，或直接给出 §9 的决策（例如「D3 改计数器，D4 直接 MySQL，其余按建议」）。

确认后我从 **Step 0（基线固化）** 开始，每完成一个 Step 汇报：改了什么、怎么验证、验证结果，验收通过再进入下一步。

---

## 12. 执行进度

### Step 0 · 基线固化 ✅ 已完成

**产出**
- `scripts/capture-baseline.cjs`：固定种子 + 固定命令脚本跑真实引擎，产出**语义指纹**（日期、胜负、711 城归属、全部部队战力/组织度/命令、经济、战绩、计划、战况尾部）。
- `scripts/compare-parity.cjs`：逐字段比对两次运行，退出码即判定结果。
- `docs/parity/baseline/`：4 个基准样本。

**为什么用语义指纹而不是字节比对**：`engine.js` 有 4 处 `Date.now()` 生成部队 ID（§1.4 已标注），字节级必然不等；但玩法等价只需要语义一致。

**基准结果**

| 场景 | 结束日期 | 胜负 | 城镇 ccp/roc | 部队数 | 存档 |
| --- | --- | --- | --- | ---: | ---: |
| war1946/ccp/normal | 1946-10-01 | roc | 105 / 606 | 421 | 736 KB |
| liaoshen/ccp/hard | 1948-11-21 | roc | 128 / 583 | 922 | 1318 KB |
| liaoshen/roc/normal | 1948-12-11 | 未决 | 326 / 385 | 927 | 1309 KB |
| huaihai/ccp/devil | 1949-02-01 | roc | 156 / 555 | 1078 | 1348 KB |

### Step 1 · 抽离 engine-service ✅ 已完成

**做了什么**

用 `git mv` 迁移（保留文件历史，逻辑**一行未改**）：

| 原路径 | 新路径 |
| --- | --- |
| `engine.js` | `engine-service/src/core/engine.js` |
| `timeline.js` | `engine-service/src/core/timeline.js` |
| `save-store.js` | `engine-service/src/core/save-store.js` |
| `data.js` | `engine-service/src/data/civil.js` |
| `ww2-data.js` | `engine-service/src/data/ww2.js` |
| `korean-war-data.js` | `engine-service/src/data/korea.js` |
| `world-cities-ext.js` | `engine-service/src/data/world-cities-ext.js` |
| `unified-theaters.js` | `engine-service/src/data/adapters.js` |
| `world-map.js` | `engine-service/src/data/world.js` |
| `portraits.js` | `engine-service/src/data/portraits.js` |

新增（全部是新代码，不触碰引擎）：

| 文件 | 职责 |
| --- | --- |
| `engine-service/src/core/index.js` | 按依赖顺序装配 10 个模块，导出命名空间 + `dataForEra()`（civil/ww2/korea/grand） |
| `engine-service/src/protocol/whitelist.js` | 从引擎导出与 timeline 白名单**自动派生**命令分类，不手抄名单 |
| `engine-service/src/host/session-host.js` | 会话生命周期、`state` 常驻内存、空闲逐出 |
| `engine-service/src/host/snapshot-store.js` | 原子写文件快照，取代 IndexedDB + localStorage 双写与配额降级 |
| `engine-service/src/view/projection.js` | `state` → 摘要/部队分页/城镇分页/日志增量的只读投影 |
| `engine-service/src/main.js` | 本地 HTTP 门面，随机端口 + `ENGINE_READY` 握手 |
| `engine-service/bin/engine-service.js` | 启动入口 |

**已修正的引用**：`index.html`（17 个 script）、6 个测试文件、6 个 `scripts/*.cjs`。

**验收结果**

```
node --test
ℹ tests 142   ℹ pass 142   ℹ fail 0        ← 原 133 + 新增 9

node scripts/compare-parity.cjs docs/parity/baseline docs/parity/after-step1
比对项 49，差异 0。
✓ 等价性通过：语义指纹完全一致。

node engine-service/test/smoke.cjs
断言 25 项，失败 0 项。                   ← 握手/建局/推进/分页/预览/命令/导出/导入/快照/错误

index.html 资源自检
script 17 个 + css 2 个，全部存在 ✓        ← 网页版仍可打开
```

**性能实测（服务端）**：握手到可用 < 1 s；`step(10天)` 约 0.3 s；`GET units` 分页响应 < 10 ms。

### Step 1 期间发现的原代码缺陷（已标注，未修改）

`engine-service/src/protocol/whitelist.js` 把 84 个方法划成三类，其中 **9 个方法会改变战局并消耗资源，却不在 `timeline.js` 的动作白名单里**：

`upgradeCivilMIO`、`designCivilEquipment`、`buildCivilRadar`、`relocateCivilIndustry`、`suppressCivilResistance`、`civilNavalThreeLineBattle`、`endPrepEarly`、`declareSandboxWar`、`continueSandboxMode`

**后果**：这些操作执行后不会写入 `timeline.commands`，因此「时间线分支」回放会丢失其后果（例如把工业内迁了，回放到该日期后工业又回到原处）。

**处理**：按你的要求只标注、不静默修改。它们在白名单里单独归为 `UNTRACKED`，接口响应带 `untracked: true`，CLI 可据此提示用户「此操作无法撤销/回放」。修复方案见 §9-D3 同类问题，需你确认后再动。

### 下一步

进入 **Step 2 · Spring Boot 骨架 + 桥接打通**：`Result<T>`、`@RestControllerAdvice`、CORS、OpenAPI、`EngineProcess`（拉起 Node、读握手、优雅停机）、`EngineRpcClient`，打通建局/推进/摘要三个端点。

### Step 2 · Spring Boot 骨架 + 桥接打通 ✅ 已完成

**环境准备**
- 本机原有 JDK 17（Temurin 17.0.19），**足够**运行 Spring Boot 3.4，无需再装 Java 21。
- 缺少 Maven，已下载 **Apache Maven 3.9.16** 至 `~/tools/apache-maven-3.9.16`，写入用户级 PATH，新开终端即可 `mvn`。
- 平台默认编码是 GBK，已在 `pom.xml` 显式锁定 UTF-8（`project.build.sourceEncoding`、`maven-compiler-plugin`、`surefire argLine`），避免中文乱码。

**新增结构**

```
zhantu-server/
├── pom.xml                      Spring Boot 3.4.1 / Java 17 / springdoc 2.7.0
├── src/main/java/com/zhantu/
│   ├── ZhantuApplication.java
│   ├── common/      Result · ErrorCode · BusinessException · GlobalExceptionHandler
│   ├── config/      EngineProperties · WebConfig(CORS) · OpenApiConfig
│   ├── bridge/      EngineProcess · EngineBridge · EngineUnavailableException · EngineTimeoutException
│   ├── service/     GameService
│   └── api/         GameController · CatalogController
│       ├── dto/     CreateGameRequest · StepRequest
│       └── vo/      CreateGameResponse · JsonNodeMapper
├── src/main/resources/application.yml
└── test/            e2e.cjs · verify.cjs
```

**关键设计**

| 决策 | 理由 |
| --- | --- |
| Java 侧**无状态**，不持有 `state` | 446 KB/局 × 频繁读写，塞进 JVM 再 JSON 往返是纯亏；战局留在 Node |
| 建局/推进/摘要走**强类型 DTO + VO** | 参数校验、OpenAPI 文档、契约稳定 |
| 投影层字段用 `Map` 承载 | 引擎投影字段随玩法演进，强类型 VO 会导致每加一个字段就改一次代码；强类型留给 DTO |
| 端口用**环境变量** `ZHANTU_PORT` 传入 | `-Dspring-boot.run.jvmArguments` 带空格会被 Windows shell 拆散（本次踩到） |
| `EngineProcess` 读 stdout 握手 | 随机端口 + 单行 `ENGINE_READY` 协议，天然无端口冲突；stderr 单独线程转发 |

**统一规范落地**

- `Result<T>{code,message,data,timestamp}`，成功 `code=0`。
- `ErrorCode` 枚举含 HTTP 状态映射：`PARAM_INVALID=40001`、`SESSION_NOT_FOUND=40401`、`ENGINE_REJECTED=40901`、`ENGINE_TIMEOUT=50401` 等。
- `@RestControllerAdvice` 捕获业务异常、参数校验、JSON 解析、引擎超时/不可用、兜底异常。
- **引擎的 `{ok:false,error}` 原样透传中文消息** —— 那些是玩法反馈（「政治点不足」「运输船不足」），CLI 要直接展示。

**验收结果**

```
node zhantu-server/test/verify.cjs
=== 1/4 编译 ===      编译通过
=== 2/4 启动服务 ===   服务已就绪（约 12 s）
=== 3/4 端到端验证 ===  断言 20 项，失败 0 项
=== 4/4 关闭服务 ===
✓ Step 2 验收通过
```

覆盖：建局、摘要、推进 30 天、部队/城镇/战报分页、元数据、会话列表、释放会话、未知会话 404、非法参数 400、超范围 400、非法阵营 400。

**另经验证**：OpenAPI 8 个端点正常（`/v3/api-docs`）；CORS 回显 `http://localhost:5173`、预检 200；`swagger-ui.html` 302 重定向到 UI。

### 下一步

进入 **Step 3 · 投影层与只读接口**：`projection.js` 已就绪，本步补齐 Java 侧 `UnitVo`/`CityVo`/`MetadataVo` 的强类型封装与 `CatalogService`，并把剧本、城镇、部队定义等静态目录端点接上。

### Step 3 · 投影层与只读接口 ✅ 已完成

**引擎侧新增（`projection.js`）**

7 个静态目录投影函数，全部支持分页与过滤，只透出稳定字段：

| 函数 | 过滤维度 | 数据量 |
| --- | --- | --- |
| `scenarioCatalog` | — | 30 剧本 |
| `cityCatalog` | region / terrain / search | 711 城镇 |
| `unitCatalog` | side / group / area / search | 125 部队 |
| `leaderCatalog` | side | 71 将领 |
| `groupCatalog` | side / region | 18 派系 |
| `eventCatalog` | from / to / city / side | 78 事件 |
| `checkpointCatalog` | scenarioId | 11 历史节点 |

对应 7 个新端点 `/catalog/{scenarios,cities,units,leaders,groups,events,checkpoints}`。`metadata` 的 `counts` 也补全了 events / battleLayers / checkpoints。

**Java 侧新增**

| 文件 | 职责 |
| --- | --- |
| `api/vo/GameSummaryVo.java` | **强类型摘要**（19 个固定字段），取代此前直接返回 `Map` |
| `api/vo/PageVo.java` | 通用分页信封 |
| `service/CatalogService.java` | 7 个目录的编排，统一注入 `era` 参数 |
| `api/SaveController.java` | 导出（**不包 Result**，直回原始 JSON）/ 导入 / 快照 |
| `api/dto/ImportSaveRequest.java` | 导入入参校验 |

**关键设计：导出不套 `Result`**

网页版导出的 `{format:'civil-war-map', version:1, state, timeline}` 是**外部契约**（用户手里已有这种文件）。若包进 `Result<T>`，CLI 拿到的就是 `{"code":0,"data":"{\"format\"..."}` 这种二次编码，既不能直接用 `jq` 处理，也会让导入端要剥两层。所以导出端点直接回传字节流 + `Content-Disposition`。

**验收结果**

```
node --test                        →  144/144 通过（+2 个目录测试）
node zhantu-server/scripts/verify.cjs  →  断言 46 项，失败 0 项
```

新增覆盖：7 个目录端点、按战区/阵营/日期/剧本过滤、关键词搜索、分页元信息、剧本史料来源、将领照片字段、强类型摘要字段，以及**存档往返**（导出 → 导入 → 继续推进 → 快照落盘，字节数 > 100 KB）。

**本次踩到的坑**

`main.js` 里 `const q = query(url)` 原本声明在 `catalog` 分支之后，新加的目录端点提前引用它，触发 TDZ（暂时性死区），5 个端点全部 500。已把 `q` 提前到分支开头。

**另一处调整**：`zhantu-server/test/` 改名为 `zhantu-server/scripts/`，因为 `node --test` 的默认发现规则会把 `test/` 下所有文件当单元测试执行，而 e2e 需要服务在运行。

### 下一步

进入 **Step 4 · 命令、计划与存档持久化**：B 段 9 个计划端点 + C 段命令网关（白名单校验、`untracked` 标记透出）、`GameSessionEntity` / `SaveSlotEntity` + JPA 持久化。

