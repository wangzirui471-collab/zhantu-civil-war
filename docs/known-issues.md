# 已知问题清单

> 最后核对：2026-12-01
> 说明：分为「原项目既有缺陷」与「本次重构引入的问题」两类。前者**均未修改**（按约定只标注），后者已修复或标注。

---

## 一、原项目既有缺陷（未修改，仅标注）

### BUG-01 · 时间线回放会丢失 9 个操作的后果

**严重度**：高（影响存档正确性）
**状态**：✅ 已修复（Step 4 前置修复）
**位置**：`engine-service/src/core/timeline.js`、`engine-service/src/protocol/whitelist.js`

已将原遗漏的 9 个方法（`upgradeCivilMIO`、`designCivilEquipment`、`buildCivilRadar`、`relocateCivilIndustry`、`suppressCivilResistance`、`civilNavalThreeLineBattle`、`endPrepEarly`、`declareSandboxWar`、`continueSandboxMode`）全部纳入 `timeline.js` 的 `actions` 与 `usesData` 集合；`whitelist.js` 仍保留 `UNTRACKED` 自动兜底检测，并已在 `tests/bugfixes.test.cjs` 覆盖分支回放验证。

---

### BUG-02 · 部队 ID 用 `Date.now()` 生成，存在碰撞风险

**严重度**：中（低概率数据损坏 + 破坏可复现性）
**状态**：✅ 已修复（Step 4 前置修复）
**位置**：`engine-service/src/core/engine.js`（`deployDirectForceCivil`、`guerrillaOperation`、`fieldLogisticsAction`）

已改为 `state.nextUnitSeq = (state.nextUnitSeq || 0) + 1` 单调计数器，消除同毫秒碰撞并恢复确定性（`tests/bugfixes.test.cjs` 已覆盖）。

---

### BUG-03 · 战报时间戳破坏存档确定性

**严重度**：低
**状态**：✅ 已修复（Step 4 前置修复）
**位置**：`engine-service/src/core/engine.js`（`artilleryFire`）

炮击战报的 `at` 字段已改为 `state.date`，保证回放确定性。

---

### BUG-04 · `app.js` 里藏着业务规则，无法被测试

**严重度**：高（影响可维护性，是本次重构要解决的核心问题）
**状态**：✅ 已修复（Step 4 前置修复）

`ownedCityCount`、`evaluateDefectTier`、`validateSave` 已全部下沉至 `engine-service/src/core/engine.js` 并导出，归入 `whitelist.js` 的 `READONLY_QUERIES`；`app.js` 已改为直接调用 `Engine.*`，`session-host.js` 导入存档复用 `Engine.validateSave`；`tests/bugfixes.test.cjs` 已补全单元测试。

---

### BUG-05 · 同名全局函数靠加载顺序生效

**严重度**：中
**状态**：已标注，未修复
**位置**：`map.js:281`、`unified-theaters.js:137` 调用 `globalThis.applyWorldCitiesExt`

`applyWorldCitiesExt` 只在 `world-cities-ext.js` 定义，被另外两个文件以 `typeof === 'function'` 守卫后调用。**加载顺序错则静默跳过**，不报错，只是数据没被应用。

**现状**：`engine-service/src/core/index.js` 已用显式 `require` 顺序固定了这一依赖。但网页版仍依赖 `index.html` 的 script 顺序。

---

### BUG-06 · `world-map.js` 混合数据与渲染

**严重度**：中（影响体积与模块边界）
**状态**：已标注，未拆分
**位置**：`engine-service/src/data/world.js`（3293 行 / 183 KB）

一个文件里塞了三种东西：
- L5–324：纯数据（七大洲、河流、国家）
- L325、L2667：二战 / 朝鲜的**游戏构造器**
- L1733–2666、L3000+：Canvas 渲染

引擎侧只需要前两段，却把整个 183 KB（含全部渲染代码）拖了进来。真正需要拆，但拆分会改变 `globalThis.CivilWarWorld` 的组成，网页版 `map.js` 依赖它——**留到网页版可以下线时再做**（原计划的 Step 7）。

---

### BUG-07 · 文档与实际数据不符

**严重度**：低
**状态**：✅ 已修复（`README.md` 已更新为 711 城及新目录结构）

---

## 二、本次重构引入的问题

### FIXED-01 · `q` 变量暂时性死区导致 5 个端点 500

**状态**：✅ 已修复
**发现方式**：Step 3 的 e2e 测试（13 项失败）

`main.js` 里 `const q = query(url)` 原本声明在 `catalog` 分支之后，新加的目录端点提前引用它，触发 TDZ：

```
Cannot access 'q' before initialization
```

5 个目录端点（cities/units/leaders/groups/events/checkpoints）全部 500。

**修复**：把 `const q = query(url)` 提到 `catalog` 分支开头。

**教训**：JavaScript 的 `const` 是块级 + TDZ，不像 `var` 会提升。新增分支时要注意声明位置。

---

### FIXED-02 · 端口参数被 Windows shell 拆散

**状态**：✅ 已修复
**发现方式**：verify.cjs 等不到 18080 端口，但日志显示服务已启动

```
mvn spring-boot:run -Dspring-boot.run.jvmArguments="-Dfile.encoding=UTF-8 -Dserver.port=18080"
```

`jvmArguments` 里带空格，Windows shell 把它拆成多个参数，导致 `-Dserver.port` 失效，服务仍跑在 8080。

**修复**：改用环境变量 `ZHANTU_PORT` 传入（`application.yml` 里是 `${ZHANTU_PORT:8080}`）。

---

### FIXED-03 · `test/` 目录被 `node --test` 误当单元测试

**状态**：✅ 已修复

`node --test` 的默认发现规则会把 `test/` 下所有文件当测试执行。`zhantu-server/test/e2e.cjs` 需要服务在运行，直接跑必然失败，污染了统一的测试闸门。

**修复**：`zhantu-server/test/` 改名为 `zhantu-server/scripts/`。

---

### FIXED-04 · `SessionHost` 解构 `Engine` 得到 `undefined`

**状态**：✅ 已修复
**发现方式**：引擎冒烟测试 1 项失败

```js
preview(id, unitId) {
  const { Engine, data, state } = this.get(id);  // ✗ Engine 不在 session 上
  return Engine.previewOrders(data, state, unitId);
}
```

`Engine` 是 `SessionHost` 的实例属性（`this.Engine`），不在 session 对象上，解构出来是 `undefined`。

**修复**：改为 `this.Engine.previewOrders(...)`。

---

### FIXED-05 · `LIFECYCLE` 混入非引擎方法

**状态**：✅ 已修复

`metadata` 是引擎 API 上的**静态属性**（不是方法），却被放进了 `LIFECYCLE` 集合，导致白名单三类划分的完整性断言报「85 !== 84」。

**修复**：移出 `metadata`，并注明它不是引擎方法。

---

### FIXED-06 · `GameService` 文件在多次编辑中被破坏

**状态**：✅ 已修复
**发现方式**：编译报「找不到符号」+ 类结尾错位

一次 `edit_file` 替换删掉了 `list()` 和 `destroy()` 两个方法，导致 `}` 提前闭合、后面跟着孤立的方法定义。

**修复**：整文件重写。

**教训**：多方法文件的编辑应使用足够长的 `old_string` 锚点，或直接重写整个文件。

---

### FIXED-07 · 调试命令产生垃圾文件

**状态**：✅ 已清理

早前一条 PowerShell 命令把 stderr 重定向到未定义变量，在仓库根目录生成了一个名为 `$null` 的 684 字节文件；另有 `engine-service/data/`（4 个 665 KB 快照）等运行时产物。

**修复**：全部删除，并在 `.gitignore` 补齐规则。

---

## 三、当前风险（非 Bug，但需注意）

| 风险 | 等级 | 说明 | 缓解 |
| --- | --- | --- | --- |
| Node 成为新部署依赖 | 中 | 需要 Node ≥ 20 | `engine-service` 零第三方依赖，`node` 单文件即可起 |
| 双进程调试链路变长 | 中 | Java + Node 两层 | 引擎侧随机端口可 `curl` 单测；`/health` 可用 |
| 无鉴权 | 中 | 目前任何客户端都能建局/删局 | 本地开发无妨；对外暴露前需加认证 |
| 会话全在内存 | 低 | 进程重启即丢失，但命名存档槽已接 JPA + 磁盘快照持久化（Step 4） | 支持重启后查清单并按原会话 ID 恢复 |
| H2 持久化 | 已启用 | `game_sessions` 与 `save_slots` 仅存元数据，快照原子写盘 | 建表字段兼容 MySQL，按需切换数据源即可 |
| BUG-04 导致两端规则漂移 | ✅ 已消除 | 三个规则函数已下沉到 `engine.js` 并导出 | 网页版与后端共用同一份实现 |
| 网页版与 CLI 双维护 | 中 | 两套表现层 | 计划 Step 8 归档网页版 |

---

## 四、修复优先级建议

| 优先级 | 问题 | 理由 |
| --- | --- | --- |
| **P0** | BUG-04（业务规则下沉引擎） | 不修则两端必然漂移，是重构的核心目标 |
| **P0** | BUG-01（9 个操作未纳入回放） | 影响存档正确性，用户可感知 |
| P1 | BUG-02（部队 ID 碰撞） | 低概率但后果严重，修复成本极低 |
| P1 | BUG-05（加载顺序隐式依赖） | 网页版下线后自然消失 |
| P2 | BUG-03（战报时间戳） | 只影响可复现性 |
| P2 | BUG-06（world-map 拆分） | 等网页版可下线再做 |
| P3 | BUG-07（文档漂移） | 顺手修正即可 |

> BUG-01 与 BUG-02 的修复**都会改变既有存档的字段或回放行为**，需要你明确同意后才能动。
