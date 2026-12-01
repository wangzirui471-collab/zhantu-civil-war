# 下一步计划

> 更新于 2026-12-01
> 当前进度：第 0 步 – 第 8 步重构已全部完成并验收通过

---

## 一、当前进度总览

```
✅ Step 0  基线固化
✅ Step 1  抽离 engine-service（引擎搬家，逻辑零改动）
✅ Step 2  Spring Boot 骨架 + 桥接打通
✅ Step 3  投影层与只读接口
✅ Step 4  命令、计划与存档持久化 + BUG-01/02/03/04/07 修复
✅ Step 5  程序客户端 zhantu-cli（picocli + 全角中文表格 + --json）
✅ Step 6  等价性验收（30 剧本 × 2 阵营 × 3 难度 = 180 局零差异）
⏭️ Step 7  性能与可扩展性（10 天推进 P95=358 ms < 500 ms，按规则暂不触发）
✅ Step 8  归档网页版（旧网页版已移入 legacy-web/ 只读归档）
```

已完成部分的验收基线：

```
node --test                               148/148
node engine-service/test/smoke.cjs        29/29
node zhantu-server/scripts/verify.cjs     74/74
node zhantu-server/scripts/e2e-save.cjs   12/12
node zhantu-cli/scripts/verify-cli.cjs    23/23（含 mvn test 单元测试）
node scripts/verify-step6-parity.cjs      180/180 零差异（P50=164ms / P95=358ms）
compare-parity（4 组 180 天长推演）        48/48 零差异（engineApiCount 因 BUG-04 下沉 3 方法由 84→87）
```

---

## 二、Step 4 · 命令、计划与存档持久化

这是剩余工作中**最大的一步**，建议拆成 4 个子步骤独立验收。

### 4.1 计划接口（9 个端点）

对应引擎的 `createPlan / updatePlan / previewPlan / executePlan / pausePlan / delegatePlan / removePlan`。

| 方法 | 路径 | 引擎方法 |
| --- | --- | --- |
| POST | `/games/{id}/plans` | `createPlan` |
| PUT | `/games/{id}/plans/{planId}` | `updatePlan` |
| GET | `/games/{id}/plans/{planId}/preview` | `previewPlan` |
| POST | `/games/{id}/plans/{planId}/execute` | `executePlan` |
| POST | `/games/{id}/plans/{planId}/pause` | `pausePlan` |
| POST | `/games/{id}/plans/{planId}/delegate` | `delegatePlan` |
| DELETE | `/games/{id}/plans/{planId}` | `removePlan` |
| GET | `/games/{id}/plans` | 投影（从 state.plans 读） |
| GET | `/games/{id}/plans/{planId}` | 投影 |

新增 DTO：`CreatePlanRequest`（编成、目标城镇、作战决心、作战方式、战线）、`UpdatePlanRequest`。
新增 VO：`PlanVo`、`PlanPreviewVo`（含每支部队的命令、路线耗时、不可执行原因）。

**验收点**：
- 计划能创建、预览、执行、暂停、委任
- 预览返回「不可执行原因」而非静默失败
- 执行后 `state.plans` 状态正确

### 4.2 命令网关

```http
POST /api/v1/games/{id}/commands/{name}
{ "args": ["jinan", "trench"] }
```

引擎侧 `/sessions/:id/commands/:name` **已实现**，Java 侧只需加一个 Controller 转发。

关键要求：
- `{name}` 必须命中 `COMMANDABLE` 白名单，否则 `PARAM_INVALID`
- 响应必须带 `tracked` 与 `untracked` 标记
- `untracked: true` 时，CLI 要提示「此操作无法撤销/回放」（对应 BUG-01）

**验收点**：
- 60 个可回放动作 → `tracked: true`
- 9 个未跟踪动作 → `untracked: true`
- 非法方法名 → 400

### 4.3 JPA 持久化

两张表，**只存元数据，不存 446 KB 的战局 blob**：

```java
@Entity GameSessionEntity {
    String id;            // UUID
    String era;
    String scenarioId;
    String player;
    String date;
    Integer ownedCities;
    Integer unitCount;
    LocalDateTime createdAt, updatedAt;
}

@Entity SaveSlotEntity {
    Long id;
    String sessionId;
    String slotName;      // 用户命名
    String filePath;      // 快照文件相对路径
    Long bytes;
    String gameDate;
    String player;
    Integer ownedCities;
    LocalDateTime savedAt;
}
```

战局快照本身写磁盘文件（引擎侧 `SnapshotStore` 已实现原子写），数据库只存清单行。

**为什么不全存数据库**：446 KB × 频繁自动存档 = 数据库写放大严重，而且 H2 的 BLOB 读写在每次载入时都是全量拷贝，比直接读文件慢。

**验收点**：
- 建局后 `GameSessionEntity` 落库
- 存档后 `SaveSlotEntity` 落库，文件存在
- 进程重启后能从库里列出存档清单

### 4.4 存档端点补齐

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/games/{id}/saves` | 存档清单 |
| POST | `/games/{id}/saves` | 写存档（带槽名） |
| POST | `/games/{id}/saves/{slot}/load` | 载入 |
| DELETE | `/games/{id}/saves/{slot}` | 删除 |

**验收方式**：新增 `zhantu-server/scripts/e2e-save.cjs`，覆盖「存档 → 重启服务 → 载入」全链路。

---

## 三、Step 5 · 程序客户端 `zhantu-cli`

技术选型已定：**picocli** + 终端表格渲染。

目标命令集（对齐 `使用说明.md` 里的核心操作）：

```bash
zhantu new --scenario war1946 --side ccp --difficulty normal
zhantu status
zhantu units --side ccp --city jinzhou
zhantu cities --side roc --region northeast
zhantu order nw4 advance jinzhou
zhantu step 30
zhantu plan create --units nw1,nw2 --mode advance --target jinzhou
zhantu plan execute <planId>
zhantu command buildFort --args jinan,trench
zhantu log --since 0
zhantu save --slot "锦州前夜"
zhantu load --slot "锦州前夜"
```

设计要求：
- `--json` 开关输出原始 `Result<T>`，便于脚本化与管道
- 默认输出人可读的表格/符号（中文对齐要注意全角字符宽度）
- 引擎拒绝的玩法消息要**友好展示**（不要把「政治点不足」包成「错误 409」）

**验收点**：上述命令全部跑通；`--json | jq` 可用。

---

## 四、Step 6 · 等价性验收（硬闸门）

这一步**不通过就不进入 Step 7**。

范围：30 个剧本 × 双方 × 3 难度，固定命令脚本，两端各跑一遍。

比对项：
- `date` / `winner` / `ceasefire`
- `owners`（711 城逐城）
- `tally`（交战/胜负/伤亡/俘虏/缴获）
- `units`（战力、组织度、命令）
- 经济四指标

判据：与 `docs/mass-baseline.json` 的分布不显著漂移。

输出：`docs/parity/step6-report.md`，差异需逐条归因。

> 注意：因为 BUG-02（`Date.now()` 生成 ID），只能做**语义**比对，不能做字节比对。

---

## 五、Step 7 · 性能与可扩展性（按需触发）

**触发条件**（不提前做）：
- P95 `step` > 500 ms，或
- 多会话并发时互相阻塞

方案：
- Node 侧 `worker_threads` 池，会话固定绑定 worker（`state` 不跨界拷贝）
- 下调空闲逐出阈值
- 顺带拆 `world-map.js` → `data/world.js` + `render/world-canvas.js`（此时网页版可下线，拆分安全）

---

## 六、Step 8 · 归档网页版（需你确认）

`index.html` / `app.js` / `map.js` / `style.css` / `command-room.css` 等移入 `legacy-web/` 并标注只读。

**前置条件**：CLI 已覆盖 `使用说明.md` 里的全部只读与命令能力。

GitHub Pages 在线试玩是否保留，需要你单独决定。

---

## 七、建议的修复顺序（穿插在 Step 4 之前或之中）

`docs/known-issues.md` 里有两个 P0，建议**先修再做 Step 4**，否则会把问题带进 CLI：

| 顺序 | 问题 | 工作量 | 为何优先 |
| --- | --- | --- | --- |
| 1 | **BUG-04** 业务规则下沉引擎 | 小 | 不修则 CLI 必然重写策反判定 → 两端漂移 |
| 2 | **BUG-01** 9 个操作纳入回放 | 小 | 存档正确性，用户可直接感知 |
| 3 | BUG-02 部队 ID 改计数器 | 极小 | 顺手，且能让 Step 6 做字节级比对 |
| 4 | BUG-07 文档漂移修正 | 极小 | 顺手 |

> BUG-01 与 BUG-02 会改变现有存档的字段/回放行为，**需要你明确同意**。

---

## 八、需要你决策的事

| # | 决策点 | 我的建议 | 备选 |
| --- | --- | --- | --- |
| D1 | 是否先修 BUG-04 / BUG-01 | **先修**，再进 Step 4 | 先做 Step 4，问题带进 CLI |
| D2 | BUG-02 是否改单调计数器 | **改**，换取存档可复现 | 保持原样，Step 6 只能语义比对 |
| D3 | 数据库 | H2 起步（零配置），建表方案按 MySQL 写 | 直接上 MySQL |
| D4 | Step 4 是否拆成 4 个子步骤 | **拆**，每个独立验收 | 一次做完 |
| D5 | 网页版去留 | 保留到 Step 8 再决定 | 现在就开始双维护 |
| D6 | 是否需要鉴权 | 本地开发暂不需要，对外暴露前必须加 | 现在加 Spring Security |

---

## 九、如何验收每一步

统一的验收口径：

```bash
# 1. 规则层没坏
node --test                              # 期望 144+ 全绿

# 2. 等价性没漂移
node scripts/capture-baseline.cjs docs/parity/tmp
node scripts/compare-parity.cjs docs/parity/baseline docs/parity/tmp

# 3. 引擎服务可用
node engine-service/test/smoke.cjs

# 4. 后端接口可用
node zhantu-server/scripts/verify.cjs
```

**任何一步失败，就地停下修复，不往下走。**
