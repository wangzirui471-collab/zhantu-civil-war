# 变更说明（Step 0 – Step 3）

> 日期：2026-12-01
> 范围：前后端分离重构的第一阶段，含基线固化、规则引擎抽离、Spring Boot 骨架、只读接口
> 状态：已完成并验收通过；**尚未提交 git**，改动都在工作区

---

## 一、一句话总结

把原来「17 个 `<script>` 拼起来的浏览器单页游戏」，拆成了 **Node 规则引擎服务 + Spring Boot 编排层** 两层；引擎逻辑**一行未改**（用 `git mv` 搬家），Java 侧提供统一返回结构、全局异常、CORS、OpenAPI 与只读接口。网页版仍然可以正常打开。

---

## 二、为什么要这么拆

原项目的事实（实测，非估算）：

| 事实 | 数值 |
| --- | --- |
| `engine.js` 行数 | 6163 行 / 84 个导出方法 |
| `app.js` 行数 | 6000 行 / 147 个函数 / 405 处 DOM 引用 / 最大单函数 1066 行 |
| 模块通信方式 | 17 个 `<script defer>` + `globalThis`，**加载顺序即隐式依赖** |
| 后端 | **不存在** |
| 构建工具 | **不存在**（无 `package.json`） |
| `engine.js` 的 DOM 依赖 | **0** |
| 现有测试 | 133 个，1.3 秒跑完 |
| 单次推进耗时 | 6–28 ms/天 |
| 单局状态体积 | 314–446 KB |

关键判断：**引擎是干净的，表现层和业务判定是混在一起的。** 所以重构不能重写引擎（那会把「行为等价」变成赌博），而是把引擎原样搬进一个服务，再用 Java 包规范层。

`engine.js` 里零 DOM、零 Canvas、零 `Math.random`，只由 `state.date` 驱动——这是它能被 Node 直接托管的前提。

---

## 三、改动清单

### 3.1 文件搬迁（`git mv`，逻辑未改）

保留了 git 历史，`git status` 显示为 `R`（rename）而非删除+新增。

| 原路径 | 新路径 | 大小 |
| --- | --- | --- |
| `engine.js` | `engine-service/src/core/engine.js` | 330 KB |
| `timeline.js` | `engine-service/src/core/timeline.js` | 4.8 KB |
| `save-store.js` | `engine-service/src/core/save-store.js` | 7.4 KB |
| `data.js` | `engine-service/src/data/civil.js` | 155 KB |
| `ww2-data.js` | `engine-service/src/data/ww2.js` | 82 KB |
| `korean-war-data.js` | `engine-service/src/data/korea.js` | 27 KB |
| `world-cities-ext.js` | `engine-service/src/data/world-cities-ext.js` | 45 KB |
| `unified-theaters.js` | `engine-service/src/data/adapters.js` | 14 KB |
| `world-map.js` | `engine-service/src/data/world.js` | 183 KB |
| `portraits.js` | `engine-service/src/data/portraits.js` | 8 KB |

**这 10 个文件的业务逻辑一个字符都没动。** 只改的是它们被谁、以什么路径加载。

### 3.2 新增：`engine-service/`（Node 规则引擎宿主）

| 文件 | 行数量级 | 职责 |
| --- | --- | --- |
| `package.json` | 20 | 零第三方依赖，`"type":"commonjs"`，要求 Node ≥ 20 |
| `bin/engine-service.js` | 15 | 启动入口 |
| `src/core/index.js` | 71 | 按依赖顺序装配 10 个模块，导出命名空间 + `dataForEra()` |
| `src/protocol/whitelist.js` | 94 | 从引擎导出与 timeline 白名单**自动派生**命令分类 |
| `src/host/session-host.js` | 254 | 会话生命周期、`state` 常驻内存、空闲逐出 |
| `src/host/snapshot-store.js` | 71 | 原子写文件快照（临时文件 + rename） |
| `src/view/projection.js` | 313 | `state` → 只读投影（摘要/分页/日志/7 个目录） |
| `src/main.js` | 290 | 本地 HTTP 门面，随机端口 + `ENGINE_READY` 握手 |
| `test/smoke.cjs` | 190 | 25 项冒烟断言 |

### 3.3 新增：`zhantu-server/`（Spring Boot 编排层）

```
com.zhantu
├── ZhantuApplication
├── common/     Result<T> · ErrorCode · BusinessException · GlobalExceptionHandler
├── config/     EngineProperties · WebConfig(CORS) · OpenApiConfig
├── bridge/     EngineProcess · EngineBridge · EngineUnavailableException · EngineTimeoutException
├── service/    GameService · CatalogService
└── api/        GameController · CatalogController · SaveController
    ├── dto/    CreateGameRequest · StepRequest · ImportSaveRequest
    └── vo/     CreateGameResponse · GameSummaryVo · PageVo · JsonNodeMapper
```

技术栈：Spring Boot 3.4.1 / Java 17 / springdoc 2.7.0 / H2（本阶段未启用持久化）。

### 3.4 新增：验收脚本

| 文件 | 用途 |
| --- | --- |
| `scripts/capture-baseline.cjs` | 固定种子跑真实引擎，产出**语义指纹** |
| `scripts/compare-parity.cjs` | 逐字段比对两次运行，退出码即结论 |
| `zhantu-server/scripts/e2e.cjs` | 46 项端到端断言 |
| `zhantu-server/scripts/verify.cjs` | 编译 → 启动 → e2e → 关闭，一条命令验收 |
| `tests/engine-service.test.cjs` | 10 个 Node 单元测试（含服务真实启动） |

基线样本在 `docs/parity/baseline/`（4 组）与 `docs/parity/after-step1/`（搬迁后）。

### 3.5 修改的既有文件

| 文件 | 改了什么 |
| --- | --- |
| `index.html` | 17 个 `<script src>` 指向新路径（**其余未动，网页版照常打开**） |
| `tests/*.test.cjs`（6 个） | 只改 `require` 路径，**断言一条没动** |
| `scripts/*.cjs`（6 个） | 只改 `require` / 文件数组里的路径 |
| `.gitignore` | 新增运行时数据、构建产物、`*.tmp` 规则 |

---

## 四、新增接口一览

### 4.1 引擎服务（Node，随机端口，仅 127.0.0.1）

| 方法 | 路径 |
| --- | --- |
| GET | `/health` · `/stats` |
| POST/GET | `/sessions` |
| GET/DELETE | `/sessions/:id` |
| POST | `/sessions/:id/step` |
| GET | `/sessions/:id/units` · `/cities` · `/logs` |
| GET | `/sessions/:id/export` |
| POST | `/sessions/:id/snapshot` · `/sessions/:id/orders` · `/sessions/:id/orders/preview` |
| GET | `/sessions/:id/orders/preview/:unitId` |
| POST | `/sessions/:id/commands/:name` |
| POST | `/sessions/import` |
| GET | `/catalog/eras` · `/metadata` · `/scenarios` · `/cities` · `/units` · `/leaders` · `/groups` · `/events` · `/checkpoints` |

### 4.2 编排层（Spring Boot，对客户端暴露）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/games` | 建局 |
| GET | `/api/v1/games/{id}` | **强类型摘要**（19 字段），不返回完整战局 |
| GET | `/api/v1/games` | 会话列表 |
| DELETE | `/api/v1/games/{id}` | 释放会话 |
| POST | `/api/v1/games/{id}/step` | 推进 |
| GET | `/api/v1/games/{id}/units` | 部队分页（side/city/page/size） |
| GET | `/api/v1/games/{id}/cities` | 城镇分页（side/region/page/size） |
| GET | `/api/v1/games/{id}/logs` | 战报增量（since/limit） |
| GET | `/api/v1/games/{id}/export` | 导出存档（**不包 Result**） |
| POST | `/api/v1/games/import` | 导入存档 |
| POST | `/api/v1/games/{id}/snapshot` | 写快照 |
| GET | `/api/v1/catalog/{eras,metadata,scenarios,cities,units,leaders,groups,events,checkpoints}` | 静态目录 |

---

## 五、验收结果（全部实测）

```
node --test
ℹ tests 144   ℹ pass 144   ℹ fail 0        ← 原 133 + 新增 10（engine-service.test.cjs）+ 1 动态命名用例

node scripts/compare-parity.cjs docs/parity/baseline docs/parity/after-step1
比对项 49，差异 0。
✓ 等价性通过：语义指纹完全一致。

node engine-service/test/smoke.cjs
断言 25 项，失败 0 项。

node zhantu-server/scripts/verify.cjs
断言 46 项，失败 0 项。
✓ 后端验收通过
```

**等价性证据**：搬迁前后各跑 4 组固定种子（含 180 天全自动推演），比对日期、胜负、711 城归属、421–1078 支部队的战力/组织度/命令、经济、战绩、作战计划、战况尾部，**49 项零差异**。

**网页版可用性**：`index.html` 的 17 个 script + 2 个 css 路径逐一验证存在，网页版仍能正常开局。

---

## 六、设计决策与理由

| 决策 | 理由 | 备选方案为何不选 |
| --- | --- | --- |
| 引擎**搬家不重写** | 等价性由构造保证，而非事后验证 | 重写 6163 行规则，数值/边界偏差几乎不可能全发现 |
| `state` 留在 Node，Java **无状态** | 446 KB/局 × 频繁读写，塞进 JVM 再 JSON 往返是纯亏 | Java 持有状态 → 每请求全量序列化，性能不可接受 |
| 随机端口 + stdout 握手 | 天然无端口冲突，握手协议只有一行 | 固定端口 → 多实例冲突；stdin 管道 → 调试成本高 |
| 命令白名单**自动派生** | 引擎增删方法时白名单自动跟随，不会和维护者不同步 | 手抄 84 个方法名 → 必然漂移 |
| 导出**不包 `Result<T>`** | `{format,version,state,timeline}` 是既有外部契约，包一层会变二次编码字符串 | 包 `Result` → `jq` 无法处理，导入端要剥两层 |
| DTO 强类型、投影用 `Map` | 参数要校验、要有文档；投影字段随玩法演进，强类型会导致每加字段改代码 | 全强类型 → 维护成本高；全 `Map` → 无契约 |
| 引擎错误**原样透传中文** | 「政治点不足」「运输船不足」是玩法反馈，不是技术错误，玩家要看 | 统一成「服务端错误」→ 玩家失去关键信息 |

---

## 七、环境变更

| 项 | 说明 |
| --- | --- |
| Java | 沿用你原有的 **JDK 17（Temurin 17.0.19）**，Spring Boot 3.4 最低要求 17，**无需升级到 21** |
| Maven | 新装 **Apache Maven 3.9.16** 至 `~/tools/apache-maven-3.9.16`，已写入用户级 PATH（新开终端生效） |
| 编码 | 你的平台默认编码是 GBK，已在 `pom.xml` 三处锁定 UTF-8（编译、报告、surefire） |

> winget 源里没有官方 Maven 包，所以是从 Apache 官方镜像 `dlcdn.apache.org` 直接下载的。

---

## 八、常用命令

```bash
# 引擎 / 规则层
node --test                                  # 144 个测试
node engine-service/bin/engine-service.js    # 独立启动引擎（打印 ENGINE_READY {port}）
node engine-service/test/smoke.cjs           # 引擎冒烟

# 等价性
node scripts/capture-baseline.cjs docs/parity/xxx
node scripts/compare-parity.cjs docs/parity/baseline docs/parity/xxx

# 后端（一条命令完成编译+启动+验收+关闭）
node zhantu-server/scripts/verify.cjs

# 后端手动启动
cd zhantu-server && mvn spring-boot:run      # 默认 8080，Swagger UI: /swagger-ui.html

# 网页版
node scripts/serve.cjs 8099                  # 或直接双击 index.html
```

---

## 九、已知 Bug 与风险

见 `docs/known-issues.md`，那里逐条列了严重度、影响、复现方式和修复建议。

---

## 十、下一步

见 `docs/next-steps.md`。

---

## 十一、编码规范

见 `docs/coding-standards.md`。

---

## 十二、Step 4 变更记录（2026-12-01）

### 12.1 前置 Bug 修复

- **BUG-01**：将原本遗漏的 9 个改状态方法纳入 `engine-service/src/core/timeline.js` 的 `actions` 与 `usesData`，补齐分支回放单测；`whitelist.js` 清空 `KNOWN_UNTRACKED` 并保留 `UNTRACKED` 自动兜底检测。
- **BUG-02**：将 `engine.js` 中 3 处 `Date.now().toString(36).slice(-3)` 改为单调计数器 `state.nextUnitSeq`。
- **BUG-03**：将 `artilleryFire` 战报的 `at` 字段改为确定性游戏日期 `state.date`。
- **BUG-04**：将 `ownedCityCount`、`evaluateDefectTier`、`validateSave` 从 `app.js` 下沉至 `engine-service/src/core/engine.js` 并导出，`app.js` 与 `session-host.js` 均改为直接复用引擎实现。
- **BUG-07**：更新 `README.md` 中的城镇数（406 → 711）与目录结构说明。

### 12.2 新增接口与持久化（Step 4.1 – 4.4）

- **作战计划 9 端点**（`PlanController` / `PlanService` + 引擎侧 `/sessions/:id/plans*`）：
  `GET/POST /api/v1/games/{id}/plans`、`GET/PUT/DELETE /api/v1/games/{id}/plans/{planId}`、`GET .../preview`、`POST .../execute|pause|delegate`，强类型 DTO/VO 校验与不可执行中文原因透传。
- **通用命令网关与单兵下令**（`CommandController` / `CommandService`）：
  `POST /api/v1/games/{id}/commands/{name}`（带 `tracked` / `untracked` 标记、非法方法 400、玩法拒绝 409/40901 透传中文），以及 `POST /orders`、`GET /orders/preview/{unitId}`、`POST /orders/preview`。
- **JPA 元数据持久化 + 命名存档槽**（`GameSessionEntity`、`SaveSlotEntity`、`SaveService`、`SaveController`）：
  H2 只存会话与存档槽元数据，快照 JSON 仍由引擎 `SnapshotStore` 原子写盘；新增 `GET/POST /api/v1/games/{id}/saves`、`POST /api/v1/games/{id}/saves/{slot}/load`、`DELETE /api/v1/games/{id}/saves/{slot}`。

### 12.3 Step 4 实测验收

```
node --test                               148/148
node engine-service/test/smoke.cjs        29/29
node zhantu-server/scripts/verify.cjs     74/74
node zhantu-server/scripts/e2e-save.cjs   12/12（含跨重启恢复与磁盘清理）
compare-parity（4 组 180 天语义指纹）       48/48 零差异（engineApiCount: 84→87）
```

---

## 十三、Step 5 变更记录（2026-12-01）

- 新增独立命令行客户端模块 `zhantu-cli/`（Java 17 + picocli + Jackson + Maven Shade 可执行包）：
  - `DisplayWidth` 与 `TableRenderer`：按全角/半角终端显示宽度对齐中文表格列宽；
  - `SessionContextStore`：本地会话上下文持久化，支持 `--context` / `ZHANTU_CONTEXT`；
  - `ZhantuApiClient` 与 `CliCommandBase`：支持 `--json` 原始输出、中文路径编码，玩法拒绝（40901）原样展示中文提示（退出码 2），不暴露生硬 HTTP 状态码；
  - 完整子命令：`new`、`status`、`units`、`cities`、`order`、`step`、`plan`（7 个子命令）、`command`、`log`、`save`、`saves`、`load`、`delete-save`；
  - 启动脚本：`zhantu-cli/bin/zhantu.cmd` 与 `zhantu-cli/bin/zhantu`。
- 实测与问题修复：修复了嵌套子命令 `plan create` 等向上查找根命令引用时 `ClassCastException` 的问题；`mvn -B package` 单元测试全绿，`node zhantu-cli/scripts/verify-cli.cjs` 23 项全绿。

---

## 十四、Step 6 全量等价性验收记录（2026-12-01）

- 新增全量双端验收脚本 `scripts/verify-step6-parity.cjs`，自动拉起后端服务，在 **30 个剧本 × 2 阵营 × 3 难度 = 180 局** 上同时运行「引擎直调」与「完整后端链路」，并抽样通过 `zhantu-cli` 校验摘要一致性。
- 实测结论（见 `docs/parity/step6-report.md`）：
  - **180 / 180 局全部零差异**（覆盖日期、胜负、停战、711 座城镇归属、战绩、全部部队、经济四项，以及 3 组命令行客户端抽样）。
  - 10 天推进耗时 **P50 = 164 ms、P95 = 358 ms**（远低于 >500 ms 的扩容阈值，按计划不提前触发 Step 7）。

---

## 十五、Step 8 归档网页版记录（2026-12-01）

- 使用 `git mv` 将原浏览器网页版文件（`index.html`、`app.js`、`map.js`、`style.css`、`command-room.css`、`human-3d.js`、`models-3d.js`、`region-cards.js`、`geography.js`、`world-geography.js`、`军舰审阅.html`）统一移入 `legacy-web/` 并标注只读（见 `legacy-web/README.md`）。
- 同步修正 `legacy-web/index.html` 的脚本相对路径与 `tests/` 中的 4 处旧路径引用，更新根目录 `README.md`。
