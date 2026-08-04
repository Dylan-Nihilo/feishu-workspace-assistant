# Feishu Workspace Assistant

> 一个可复用、身份中立的飞书 / Lark Agent Skill：把自然语言请求转换成可审计、最小权限、可回读验证的飞书操作。

![Version](https://img.shields.io/badge/version-0.4.0-2563eb)
![Node](https://img.shields.io/badge/Node.js-%3E%3D20-339933)
![Scope catalog](https://img.shields.io/badge/scope_operations-88-7c3aed)
![Tests](https://img.shields.io/badge/package_checks-automated-0f766e)

它不是另一个封装全部 OpenAPI 的巨型机器人。它是飞书工作流的控制面：负责意图路由、资产定位、精确 scope 规划、风险确认、原子 Skill 编排、远端回读、Manifest 登记和操作审计。远程飞书对象始终是事实来源。

## 典型场景

### 1. 查询未来日期的空闲会议室，列出候选后预定

> “帮我查 3 天后下午 2 点到 4 点、能坐 8 人的空闲会议室。先列 5 个候选，我选好后再预定。”

```text
明确日期、时区、人数和时间范围
  → 实时查询会议室与忙闲状态
  → 按容量和可用时间生成候选
  → 等待用户选择
  → 创建日程并邀请会议室
  → 回读日程与会议室 RSVP
```

Skill 首先只执行读取，不会看到一个空闲房间就擅自下单。候选结果会保留足够的选择信息：

| 候选 | 空闲时间 | 容量 | 当前结论 |
|---|---|---:|---|
| A-301 | 14:00–15:00 | 8 | 完全匹配 |
| B-602 | 15:00–16:00 | 10 | 完全匹配 |
| C-205 | 14:30–16:00 | 12 | 时间部分匹配 |

用户选定后，Skill 才展示写入预览并创建日程。完成标准不是“接口返回成功”，而是再次读取日程，确认时间、参会人、会议室和 RSVP 状态；未确认成功时标记为 `unverified`，不会重复预定。

涉及的精确权限操作：查询使用 `calendar.room.find`，预定使用 `calendar.event.create`。只查询时不会申请创建日程权限。

### 2. 开会结束后，自动整理纪要和行动项

> “整理今天的需求评审会议：把结论更新到项目文档，行动项建成任务，有明确需求项的同步到飞书项目。”

Skill 会把这句话拆成一条跨域工作流：

1. 从日历和历史会议中定位唯一会议。
2. 读取妙记、会议纪要或可用转写，区分事实、决策和待确认问题。
3. 生成文档变更草稿，只修改目标章节。
4. 将负责人和截止日期写入飞书任务，而不是埋在纪要正文里。
5. 实时读取 Meegle schema，再映射工作项字段和状态；映射不唯一时停止询问。
6. 分别回读文档、任务和工作项，记录每个结果。

最终交付是一组可追踪产物，而不是一段孤立摘要：更新后的决策文档、行动任务、关联工作项，以及仍需人工确认的问题。

### 3. 生成周报，并更新到固定知识库位置

> “汇总本周完成的任务、项目进展和关键文档变更，按团队模板生成周报，更新到周报知识库；先不要发群。”

Skill 会从各自的事实来源取数：负责人和截止日期来自任务，交付状态来自项目工作项，长文本结论来自文档。随后按用户 workspace 中的模板生成草稿，定位 Wiki 节点和底层 Docx，读取最新 revision，只更新本周对应区块。

“更新周报”和“发送群消息”是两个独立动作。用户明确说“先不要发群”时，消息路由不会执行；即使随后要求发送，也会单独展示接收群和消息摘要，因为外部发送属于高风险操作。

### 4. 精确修改长文档，而不是整篇覆盖

> “把支付方案文档里的‘灰度策略’一节改成新的三阶段方案，其他内容不要动。”

Skill 会先通过 Manifest、URL、标题或 alias 解析唯一文档，再读取目录和目标章节的 block ID、内容与最新 revision。写入前展示局部 diff，确认后使用精确 replace/insert/block 操作，最后只回读受影响章节和新 revision。

如果同时存在多个同名文档，结果会是候选列表而不是猜一个继续写；如果写入成功但回读失败，状态会保留为 `unverified`，不会为了“看起来完成”再写一次。

### 5. 按实时 Schema 同步 Base 数据

> “把本周需求状态同步到项目 Base：已存在的按需求编号更新，不存在的新增，先给我看会改哪些记录。”

Skill 不会假设“状态”“负责人”“版本”等字段在每个组织里都有相同名字。它会先读取目标 Base、表、字段和必要的视图信息，生成 create/update 计划，列出匹配键、目标记录、字段 diff 和无法映射的值。确认后执行 upsert，并逐条或分批回读结果。

删除字段、记录、视图或角色不会混在普通同步里静默执行；这些操作进入治理路由并要求单独确认。

### 6. 每天给出个人工作简报，不复制一套业务状态

> “工作日上午 9 点给我一份今日简报：日程、到期任务、阻塞中的项目事项；没有变化就不要重复创建。”

调度器只负责按时唤醒。Skill 每次实时读取日历、任务和可选项目事项，用 idempotency key、已有目标检查和并发锁避免重复产物。业务状态仍留在飞书日历、任务和项目中，本地 runtime 只保存最小化的幂等、审计和资产导航信息。

无人值守写入需要有边界清晰、带有效期的 standing approval；超出资产、动作、字段或批次范围时会停止并通知，不会临场发挥。

## 更多可以直接这样说

| 目标 | 示例请求 | Skill 的关键行为 |
|---|---|---|
| 找到正确资产 | “周报模板在哪里？给我当前版本和关联知识库节点。” | 解析 Manifest 和远程对象；只把缓存当导航，版本实时验证 |
| 检查权限风险 | “检查这份文档是否允许外部访问，先给报告，不要修改。” | 读取公共访问和协作设置；不触发写权限 |
| 收紧文档权限 | “把刚才报告里的外部分享关闭。” | 展示精确目标与影响，L3 二次确认，修改后回读 |
| 整理云盘 | “盘点这个目录里的临时文件和重复文件，先给整理方案。” | 先只读发现；移动、删除和覆盖分别确认 |
| 跟进项目事项 | “把评审结论同步到对应需求，只更新当前节点的方案链接。” | 实时读取 Meegle schema，只修改确认字段并回读 |
| 提醒负责人 | “明天下午 5 点前还没完成的任务，提醒对应负责人。” | 任务是截止状态来源；消息外发单独受控 |

## 为什么这些场景可控

| 机制 | 作用 |
|---|---|
| 首次安装引导 | 检测 `lark-cli`、应用配置和登录状态，按步骤引导安装、配置与最小授权 |
| 意图路由 | 同一请求可组合文档、日历、任务、项目等业务域，并叠加治理规则 |
| 本地 Manifest | 为后续 Agent 保存安全的资产导航、版本、关系、能力和审计入口 |
| 精确 Scope Planner | 根据当前场景中的具体动作规划 user/bot 最小 scope，不预授权整个业务域 |
| 资产解析 | 通过稳定 ID、URL、标题和已确认 alias 找唯一目标；歧义时停止写入 |
| 安全写入闭环 | 写前读取、最小 diff、风险确认、并发保护、写后回读、登记和审计 |
| 跨域例程 | 组合日报、周报、提醒、会议跟进和会议室预订，但不创建第二份业务事实 |

当前包提供 1 个公共 Skill、10 个业务/治理路由、88 个机器可读的权限操作配置、107 个去重后的静态与条件 scope，以及 7 个本地控制脚本。

`107` 表示权限清单的覆盖范围，不代表安装时会申请 107 个权限。每个场景只按当前精确操作增量申请所需 scope。删除、权限调整、owner 转移、批量修改、发布和外部发送还需要额外的风险确认；scope 只是技术前提，不能替代资源级权限和用户授权。

## 快速开始

### 1. 安装依赖

需要 Node.js 20 或更高版本。若从未安装 `lark-cli`，Skill 会在用户确认后引导执行官方安装器：

```bash
npx @larksuite/cli@latest install
```

安装使用非交互模式，避免安装过程直接触发宽泛授权。应用配置、用户授权和业务操作分开进行。

### 2. 运行环境预检

```bash
node .agents/skills/feishu-workspace-assistant/scripts/preflight.mjs \
  --identity user
```

Preflight 会返回以下状态之一：

| 状态 | 下一步 |
|---|---|
| `missing_cli` | 确认后安装官方 CLI 和原子 `lark-*` Skills |
| `cli_unhealthy` | 修复 CLI 环境，不继续授权 |
| `needs_config` | 配置或绑定飞书应用，并展示授权链接与二维码 |
| `needs_auth` | 先选择精确 operation，再启动 exact-scope split flow |
| `auth_unverified` | 检查网络并重新验证，不直接假定需要重登 |
| `ready` | 继续目标解析和精确 scope 检查 |

### 3. 初始化本地 Agent Workspace

```bash
node .agents/skills/feishu-workspace-assistant/scripts/init-workspace.mjs \
  --target .feishu-assistant \
  --owner-name "Your Name"
```

初始化器只创建空白、安全的本地状态，不导入作者或其他用户的资产、审批和认证。

### 4. 查询当前功能所需 Scope

统计权限清单：

```bash
node .agents/skills/feishu-workspace-assistant/scripts/scope-plan.mjs \
  --workspace .feishu-assistant \
  --summary
```

规划一个精确操作：

```bash
node .agents/skills/feishu-workspace-assistant/scripts/scope-plan.mjs \
  --workspace .feishu-assistant \
  --operation calendar.event.create \
  --identity user
```

输出包含：

- 当前 operation 的读写级别和适配器；
- user/bot 对应的最小 scope 集合；
- 条件 scope 及其触发条件；
- `lark-cli auth check` 检查命令；
- user exact-scope 增量授权命令，或 bot 开发者后台配置说明；
- 当前原子 Skill/schema 的复核命令。

按 route 查询仅用于查看候选操作：

```bash
node .agents/skills/feishu-workspace-assistant/scripts/scope-plan.mjs \
  --workspace .feishu-assistant \
  --route documents \
  --identity user
```

不要直接授权整个 route 输出的 scope 并集。先选择唯一 `operation.id`，再生成精确计划。

## Manifest：给后续 Agent 的本地入口

运行时 Manifest 不保存完整文档正文，而是指向安全的资产目录、别名、能力状态、权限清单、schema 和操作日志：

```text
<workspace>/
├── manifest.json
├── config/
│   ├── profile.json
│   ├── policies.json
│   ├── routing.json
│   └── scopes.json
├── catalogs/assets.jsonl
├── state/
│   ├── aliases.json
│   ├── capabilities.json
│   └── open-questions.json
├── schema/
├── operations/operations.jsonl
├── drafts/
├── reports/
├── snapshots/
└── context/
```

后续 Agent 先读取 `manifest.json` 和 `config/profile.json`，再通过 Manifest 找到：

- 已知资产和最近验证版本；
- 资产 URL、远程 ID、关系和适配器提示；
- 已确认 alias 和待澄清问题；
- 权限 operation 与最小 scope；
- 历史写操作及其回读证据；
- 草稿、报告、snapshot 和上下文产物。

资产查询示例：

```bash
node .agents/skills/feishu-workspace-assistant/scripts/resolve-asset.mjs \
  --workspace .feishu-assistant \
  "Weekly Report"
```

解析结果严格区分 `exact`、`ambiguous`、`deleted` 和 `not_found`。模糊候选不能直接成为写入目标。

## 意图路由

```bash
node .agents/skills/feishu-workspace-assistant/scripts/route-intent.mjs \
  --workspace .feishu-assistant \
  "更新项目周报并发送到群聊"
```

路由会合并多个业务域，输出：

- primary route 和所有命中 route；
- Router、Assets、Docs、Projects、Routines、Audit 模块组合；
- 所需原子 Skill；
- 风险等级；
- scope operation 候选；
- 固定执行阶段。

默认覆盖 10 个路由：

| 路由 | 主要能力 |
|---|---|
| `documents` | Docx、Wiki、Drive、文档搜索与媒体 |
| `calendar` | 日程、忙闲、参会人、会议室 |
| `tasks` | 任务、清单、分组、自定义字段、提醒 |
| `base` | Base、记录、字段、视图、表单、仪表盘、workflow、Sheets |
| `messages` | 群聊、成员、消息、反应和资源 |
| `meetings` | VC、录制、妙记、会议纪要和转写 |
| `projects` | 可选 Meegle 项目和工作项 |
| `routines` | 日报、周报、提醒、会议跟进和调度 |
| `assets` | Manifest、资产目录、版本、别名和关系 |
| `governance` | 删除、权限、owner、批量、发布和外部发送 |

## 安全执行闭环

```mermaid
flowchart LR
  R[Resolve target] --> C[Read current state]
  C --> P[Plan minimal diff]
  P --> A[Authorize exact scopes]
  A --> W[Write]
  W --> B[Read back]
  B --> M[Register manifest metadata]
  M --> O[Record operation]
```

固定顺序：

```text
resolve → read current state → plan → authorize → write → read back → register → record
```

完成状态：

| 状态 | 含义 |
|---|---|
| `completed` | 远端写入、回读、metadata 和 operation log 全部成功 |
| `partial` | 远端成功，但本地登记或后续步骤失败；只修复本地，不重放远端写入 |
| `unverified` | 写请求已接受但无法回读；不得宣称完成或重复写入 |
| `blocked` | 目标不唯一、权限未批准、资源不可访问或 schema 无法确认 |

风险分级：

| 等级 | 示例 | 门禁 |
|---|---|---|
| L0 | 本地 Manifest、认证状态 | 自动 |
| L1 | 有范围的远程读取 | 最小权限自动执行 |
| L2 | 单对象创建或更新 | 明确确认或有效 standing approval |
| L3 | 删除、权限、owner、批量、发布、外发 | 必须二次确认，standing approval 不可绕过 |

## 架构

```mermaid
flowchart TB
  U[User request] --> R[Router]
  R --> A[Assets]
  R --> D[Docs]
  R --> P[Projects]
  R --> T[Routines]
  A --> G[Audit + Scope Planner]
  D --> G
  P --> G
  T --> G
  G --> L[lark-* / Meegle atomic Skills]
  L --> V[Remote readback]
  V --> M[Manifest + operation log]
```

| 内部职责 | 作用 | 明确边界 |
|---|---|---|
| Router | 意图分类与工作流选择 | 不直接调用远程写 API |
| Assets | ID、alias、版本、关系和新鲜度 | 不把缓存当作实时事实 |
| Docs | 编排 Docx、Wiki、Drive、Base | 不复制原子 API 参数说明 |
| Projects | 动态发现 Meegle schema | 不携带组织专属字段映射 |
| Routines | 组合报告、提醒、会议与调度 | 不建立第二份业务数据库 |
| Audit | scope、风险、确认、回读和审计 | 不自行批准高风险操作 |

## 项目结构

```text
.agents/skills/feishu-workspace-assistant/
├── SKILL.md
├── agents/openai.yaml
├── references/
│   ├── architecture.md
│   ├── assets.md
│   ├── audit.md
│   ├── bootstrap.md
│   ├── docs.md
│   ├── projects.md
│   ├── routines.md
│   └── scopes.md
├── scripts/
│   ├── init-workspace.mjs
│   ├── preflight.mjs
│   ├── record-operation.mjs
│   ├── resolve-asset.mjs
│   ├── route-intent.mjs
│   ├── scope-plan.mjs
│   └── validate-package.mjs
└── assets/templates/
    ├── manifest.json
    ├── scopes.json
    ├── routing.json
    ├── policies.json
    └── schemas...
```

## 隐私与分发边界

- Skill 包只包含规则、脚本、references 和空模板。
- 每位用户初始化独立 runtime workspace，并使用自己的飞书身份认证。
- token、Cookie、device code、verification URL、App Secret、个人邮箱和 user key 禁止写入 Skill 或 runtime。
- 文档正文、消息正文和会议逐字稿不进入发行包。
- OAuth scope 不等于资源访问权；仍需验证当前身份对具体文档、日历、群聊、Base 或项目的权限。
- `--domain all` 和 `--recommend` 在本 Skill 中被禁止。
- 团队应共享 Skill 包，不共享已填充的 runtime workspace。

## 验证

```bash
npm test
```

验证覆盖：

- Skill 和模板完整性；
- 隐私与疑似凭据扫描；
- CLI 安装、配置、认证状态引导；
- runtime workspace 初始化；
- 意图路由与 scope operation 候选；
- scope registry 结构、统计和精确权限计划；
- 资产解析与旧格式兼容；
- 审计记录、`partial` / `unverified` 语义和敏感值拦截。

## 兼容与发布说明

- Node.js `>=20`。
- `lark-cli` 和当前原子 Skills 是执行期依赖。
- Meegle 是可选能力。
- 当前 npm package 标记为 `private`，尚未发布到 npm。
- 当前仓库未附带 License；公开可见不等于已经授予复用许可。
