# 编码规范

> 适用范围：`engine-service/`（Node）与 `zhantu-server/`（Java）
> 原则：**规则不重写、契约不破坏、命名不含糊、失败要可读**

---

## 一、全局铁律

### 1.1 引擎是唯一真相

**任何玩法规则只能存在于 `engine-service/src/core/engine.js` 里。**

- ❌ 禁止在 Java 侧计算战力、判定胜负、推算补给
- ❌ 禁止在投影层（`projection.js`）里做业务判断
- ❌ 禁止在 CLI 里重新实现规则（这正是 BUG-04 的成因）
- ✅ Java 只做：参数整形、调用桥接、结果投影、持久化

**检验方法**：如果一个函数里出现了「战斗力」「组织度」「政治点」这类概念的**运算**，它就不该在 Java 侧。

### 1.2 等价性优先于整洁

重构期间，「行为等价」压倒「代码好看」。

- 搬家时**逐行保留**，包括看起来多余的判断、奇怪的常量、注释掉的历史
- 想清理？先记录到 `docs/known-issues.md`，取得确认后再改
- 每次改动后必须跑 `node --test` 与 `compare-parity.cjs`

### 1.3 存档格式是外部契约

```json
{ "format": "civil-war-map", "version": 1, "state": {...}, "timeline": {...} }
```

用户手里已有这种文件。**只能加字段，不能改名、不能删、不能改语义。**

---

## 二、Node 侧（`engine-service/`）

### 2.1 模块组织

```
engine-service/
├── bin/          启动入口，只负责调 start()
├── src/
│   ├── core/     引擎与时间线（搬家来的，尽量不动）
│   ├── data/     纯数据集（无副作用）
│   ├── host/     会话与快照的生命周期
│   ├── protocol/ 白名单、协议约定
│   ├── view/     只读投影
│   └── main.js   HTTP 门面
└── test/         冒烟测试
```

**分层规则**：`view` 可以读 `core`；`core` 绝不能读 `view`。`host` 可以调 `core` 与 `view`。

### 2.2 模块格式

- CommonJS（`require` / `module.exports`），不用 ESM
  - 原因：搬家来的引擎文件是 IIFE + `globalThis` 的老式写法，混用 ESM 复杂度超过收益
- 每个文件顶部加 `'use strict';`
- **零第三方依赖**（当前 `package.json` 无 dependencies，保持这样）

### 2.3 命名

| 类型 | 规范 | 示例 |
| --- | --- | --- |
| 文件 | kebab-case | `session-host.js`、`snapshot-store.js` |
| 函数 | camelCase，动词开头 | `createSession`、`evictIdle` |
| 常量 | UPPER_SNAKE | `COMMANDS`、`KNOWN_UNTRACKED` |
| 类 | PascalCase | `SessionHost`、`SnapshotStore` |
| 布尔值 | `is*` / `has*` / `can*` | `isRunning`、`hasSession` |

### 2.4 函数长度

- 单个函数 **≤ 50 行**
- 超过就拆。`engine.js` 里的 `advanceOrders`（554 行）是历史遗留，**不要作为参照**

### 2.5 错误处理

引擎内部返回 `{ ok: false, error: '中文说明' }`，**不要抛异常**（`timeline.js` 依赖这个语义决定是否记录命令）。

宿主层（`host/`、`main.js`）可以抛 `SessionError`，由 HTTP 层转成：

```json
{ "ok": false, "code": "ENGINE_REJECTED", "error": "政治点不足" }
```

**错误消息必须是中文、面向玩家**。「政治点不足」不是技术错误，是玩法反馈。

### 2.6 注释

只写「为什么」，不写「是什么」。

```js
// ✅ 好：解释非显然的原因
// 接近 localStorage 5MB 配额时直接只备份自动档：否则每次失败都要把整份存档重新序列化一遍。

// ❌ 差：复述代码
// 遍历 units 数组
for (const unit of state.units) {
```

搬家来的老代码里的注释**保留原样**，不重写。

---

## 三、Java 侧（`zhantu-server/`）

### 3.1 分层

```
api/controller  →  service/  →  bridge/  →  Node 引擎
     ↓                ↓
   dto/ vo/        repository/ (Step 4+)
```

| 层 | 可以做 | 绝对禁止 |
| --- | --- | --- |
| `api` | 参数校验、调 Service、包 `Result` | 业务判断、直接碰引擎原始 JSON |
| `service` | 编排、整形、事务边界 | 拼 SQL、渲染文本、写 HTTP 细节 |
| `bridge` | 进程生命周期、RPC、超时重试 | 业务判断 |
| `repository` | 元数据 CRUD | 存 446 KB 战局 blob |
| `domain/entity` | 表映射 | 映射引擎的 84 个方法 |

### 3.2 DTO / VO / Entity

**三者严格分开，禁止混用。**

| 类型 | 用途 | 位置 | 特征 |
| --- | --- | --- | --- |
| **DTO** | 请求入参 | `api/dto/` | 带 `@NotNull` / `@Min` 等校验注解；**可变或 record 均可，但字段必校验** |
| **VO** | 响应出参 | `api/vo/` | 字段固定、扁平、`record`；带 `@Schema` |
| **Entity** | 数据库表 | `domain/entity/` | `@Entity`；**绝不出现在 Controller 签名里** |

命名：`XxxRequest` / `XxxResponse` / `XxxVo` / `XxxEntity`。

**例外**：引擎投影的字段是动态的（随玩法演进增加），这类用 `Map<String, Object>` 承载，不硬造 VO。判断标准：

- 字段稳定、客户端要强绑定 → **VO**
- 字段随引擎演进 → **Map**

`GameSummaryVo` 属于前者（19 个字段都是契约）；`/catalog/cities` 的分页项属于后者。

### 3.3 统一返回

```java
public record Result<T>(int code, String message, T data, long timestamp)
```

- 成功：`code = 0`，`Result.ok(data)`
- 失败：`code != 0`，对应 `ErrorCode` 枚举
- **例外**：导出存档**不包** `Result`，直接回字节流（否则变二次编码字符串）

### 3.4 错误码

号段按 HTTP 语义分组，见 `ErrorCode.java`：

| 号段 | 含义 |
| --- | --- |
| 0 | 成功 |
| 400xx | 参数问题 |
| 404xx | 资源不存在 |
| 409xx | 引擎拒绝（玩法层面不合法） |
| 503xx / 504xx | 引擎不可用 / 超时 |
| 500xx | 未预期 |

**新增错误码必须加进枚举**，禁止硬编码数字。

### 3.5 异常处理

- Service 层抛 `BusinessException(ErrorCode, 中文消息)`
- 禁止在 Controller 里 `try-catch`（交给 `@RestControllerAdvice`）
- 禁止 `catch (Exception e) {}` 吞掉异常
- 引擎的 `{ok:false,error}` 由 `EngineBridge` 翻译成 `BusinessException`，**消息原样保留**

### 3.6 配置

**禁止硬编码。** 所有可变项进 `application.yml`，用 `${ENV:default}` 支持环境变量覆盖。

```yaml
zhantu:
  engine:
    command: ${ZHANTU_ENGINE_CMD:node}
    call-timeout-ms: ${ZHANTU_ENGINE_CALL_TIMEOUT:60000}
```

已验证的硬编码陷阱：`-Dspring-boot.run.jvmArguments="-Dserver.port=8080"` 在 Windows 会被 shell 拆散。**端口用环境变量传**。

### 3.7 命名

| 类型 | 规范 | 示例 |
| --- | --- | --- |
| 包 | 全小写 | `com.zhantu.bridge` |
| 类 | PascalCase | `EngineProcess` |
| 方法 | camelCase，动词开头 | `ensureStarted`、`summaryVo` |
| 常量 | UPPER_SNAKE | `READY_PREFIX` |
| 布尔方法 | `is*` / `has*` / `can*` | `isRunning` |

### 3.8 注释与文档

- 类的 Javadoc 写**职责边界**，不是字段清单
- 公开 API 方法加 `@Operation(summary=...)`
- **不写** `@param` / `@return` 的废话（如「@param id 会话 id」）

---

## 四、前后端契约

### 4.1 接口版本

路径前缀 `/api/v1/`。破坏性变更才升版本。

### 4.2 分页

统一信封：

```json
{ "page": 0, "size": 50, "total": 711, "totalPages": 15, "items": [...] }
```

参数：`page`（从 0 开始）、`size`（默认 50，上限 500）。

### 4.3 日期与编码

- 日期一律 `yyyy-MM-dd` 字符串（**不用** `Date` / `LocalDateTime` 传给前端）
- 时间戳用毫秒 `long`
- 全链路 UTF-8（Java 侧三处已锁定：编译、报告、surefire）

### 4.4 中文错误消息

引擎与后端的错误消息**直接面向玩家**，CLI 应原样展示。

| 场景 | 消息 |
| --- | --- |
| 政治点不够 | 「发动阵前政治攻势/广播劝降需要 15 政治点。」 |
| 运输船不足 | 「运输船不足，无法渡海投送。」 |
| 命令不可达 | 「目标已由本方控制，请使用调动。」 |

**不要**把这些改写成「操作失败」「参数错误」。

### 4.5 `untracked` 标记

引擎有 9 个操作会改战局但**无法撤销/回放**（BUG-01）。命令响应必须带：

```json
{ "tracked": false, "untracked": true }
```

CLI 收到 `untracked: true` 时应提示：「此操作无法撤销或回放」。

---

## 五、测试规范

### 5.1 测试放在哪

| 测试类型 | 位置 | 命令 |
| --- | --- | --- |
| 引擎 / 规则单元测试 | `tests/*.test.cjs` | `node --test` |
| 引擎服务端点测试 | `tests/engine-service.test.cjs` | `node --test` |
| 引擎独立冒烟 | `engine-service/test/smoke.cjs` | 单独跑 |
| 后端端到端 | `zhantu-server/scripts/e2e.cjs` | 由 verify 调起 |
| 后端完整验收 | `zhantu-server/scripts/verify.cjs` | 单独跑 |

**关键约束**：需要外部服务的测试**不能**放在 `test/` 或 `tests/` 下——`node --test` 会自动发现并直接执行，必然失败（这是 FIXED-03 的教训）。放 `scripts/`。

### 5.2 等价性测试

改了引擎或数据后**必须**跑：

```bash
node scripts/capture-baseline.cjs docs/parity/thismine
node scripts/compare-parity.cjs docs/parity/baseline docs/parity/thismine
```

比对的是**语义指纹**（日期、胜负、711 城归属、部队属性、经济、战绩），不是字节——因为 BUG-02 让字节不可复现。

### 5.3 断言风格

- 一条断言只验一件事
- 失败信息要能定位问题：`'城镇总数=' + total` 而不是 `'assert failed'`
- 用真实数据量断言（711 城、125 部队、30 剧本），不写 `> 0` 了事

---

## 六、Git 规范

### 6.1 提交信息

```
<type>(<scope>): <中文描述>

fix(ai): 部队不再只看同城 4 支就算战力
feat(api): 补齐静态目录接口
refactor(engine): 抽离引擎服务
```

`type`：`feat` / `fix` / `refactor` / `test` / `docs` / `chore`

### 6.2 搬家用 `git mv`

迁移文件必须用 `git mv`，保留历史。**禁止**「删除 + 新建」。

### 6.3 不提交的东西

已在 `.gitignore`：

```
engine-service/data/       # 运行时快照
zhantu-server/target/      # Java 构建产物
zhantu-server/data/        # H2 数据库
*.tmp
```

---

## 七、本项目的特殊约定

### 7.1 不要「优化」历史代码

`engine.js` 里有些写法看起来可以简化（局部变量命名、重复判断、超长函数）。**不要动。**

理由：每一处改动都可能改变数值结果，而验证成本极高（421–1078 支部队的状态比对）。

### 7.2 数据即事实

- README 说 406 城，代码是 711 城 → **以代码为准**
- 不确定某个数字，跑一下：

```bash
node -e "console.log(require('./engine-service/src/core').Data.cities.length)"
```

### 7.3 中文与全角字符

CLI 表格对齐要处理全角字符（一个汉字占 2 个字符宽度）。用 `string-width` 类逻辑，不要用 `.length`。

### 7.4 发现 Bug 的处理流程

1. **不要**顺手修
2. 记录到 `docs/known-issues.md`，写清：位置（文件:行号）、根因、复现、影响、建议修复
3. 如果该 Bug 影响你当前的工作，在代码里加一行注释指向 `known-issues.md`
4. 取得确认后再修

---

## 八、提交前检查清单

```
□ node --test 全绿
□ 改了引擎/数据 → compare-parity 零差异
□ 改了后端 → zhantu-server/scripts/verify.cjs 全绿
□ 没有新增硬编码（端口、路径、常量）
□ 没有吞异常
□ 错误消息是中文且面向玩家
□ 没有动 engine.js 的业务逻辑
□ 新文件符合命名规范
□ .gitignore 覆盖了新的运行时产物
```
