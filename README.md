# Feishu Workspace Assistant

> 一个可复用、身份中立的飞书 / Lark Agent Skill：把自然语言请求转换成可审计、最小权限、可回读验证的飞书操作。

![Version](https://img.shields.io/badge/version-0.4.0-2563eb)
![Node](https://img.shields.io/badge/Node.js-%3E%3D20-339933)
![Scope catalog](https://img.shields.io/badge/scope_operations-88-7c3aed)
![Tests](https://img.shields.io/badge/package_checks-automated-0f766e)

它不是另一个封装全部 OpenAPI 的巨型机器人。它是飞书工作流的控制面：负责意图路由、资产定位、精确 scope 规划、风险确认、原子 Skill 编排、远端回读、Manifest 登记和操作审计。远程飞书对象始终是事实来源。

## 核心能力

| 能力 | 解决的问题 |
|---|---|
| 首次安装引导 | 检测 `lark-cli`、应用配置和登录状态，按步骤引导安装、配置与最小授权 |
| 意图路由 | 将自然语言请求分发到文档、日历、任务、Base、消息、会议、项目等业务域 |
| 本地 Manifest | 为后续 Agent 保存安全的资产导航、版本、关系、能力和审计入口，避免每次从零搜索 |
| 精确 Scope Planner | 将业务动作映射为 user/bot 身份下的最小 scope 集合，并生成检查与增量授权命令 |
| 资产解析 | 通过稳定 ID、远程 ID、URL、标题和已确认 alias 找到唯一目标；歧义时停止写入 |
| 安全写入闭环 | 写前读取、最小 diff、风险确认、并发保护、写后回读、登记和审计 |
| 跨域例程 | 组合日报、周报、提醒、会议跟进、会议室预订和定时任务，不创建第二份业务事实 |
| 可选飞书项目 | 通过 Meegle 动态发现项目 schema；缺少 Meegle 不影响其他飞书能力 |

当前包提供：

- 1 个公共 Skill、6 个内部职责模块；
- 10 个业务/治理路由；
- 88 个机器可读的权限操作配置；
- 107 个去重后的静态与条件 scope；
- 13 个原子能力适配方向；
- 7 个本地控制脚本。

`107` 表示清单覆盖范围，不代表安装时会申请 107 个权限。每次只能按当前精确操作增量申请所需 scope。

## 常用功能与最小权限

下表展示完整助手闭环的常见权限组合。写操作不仅包含写接口权限，还包含写前读取和写后回读所需权限。

| 常用功能 | Operation ID | 最小 scope / 授权方式 |
|---|---|---|
| 读取 Docx | `docx.read` | `docx:document:readonly` |
| 更新并回读 Docx | `docx.update` | `docx:document:readonly` + `docx:document:write_only` |
| 搜索文档 / Wiki / 表格 | `documents.search` | `search:docs:read`，user identity |
| 定位 Wiki 空间和节点 | `wiki.read` | `wiki:space:retrieve` + `wiki:node:retrieve` |
| 上传 Drive 文件 | `drive.upload` | `drive:file:upload` + `drive:drive.metadata:readonly` |
| 搜索和读取日程 | `calendar.event.read` | `calendar:calendar.event:read` |
| 创建日程并添加参会人 | `calendar.event.create` | event `create` + `update` + `read` |
| 查询忙闲 | `calendar.freebusy.read` | `calendar:calendar.free_busy:read` |
| 创建或更新任务 | `task.write` | `task:task:write` + `task:task:read` |
| 查询 Base 记录 | `base.record.read` | `base:record:read` |
| 更新并回读 Base 记录 | `base.record.update` | `base:record:update` + `base:record:read` |
| 更新并回读电子表格 | `sheets.write` | `sheets:spreadsheet:write_only` + `sheets:spreadsheet:read` |
| 读取消息 | `messages.read` | user/bot 使用不同消息读取 scope，默认反应富化另需 reactions read |
| 发送消息 | `messages.send` | user：`im:message.send_as_user` + `im:message`；bot：`im:message:send_as_bot` |
| 查询历史会议 | `meetings.search` | `vc:meeting.search:read`，user identity |
| 读取妙记 | `minutes.read` | `minutes:minutes:readonly` |
| 更新妙记并回读 | `minutes.update` | `minutes:minutes:update` + `minutes:minutes:readonly` |
| 查询本地资产清单 | `assets.local` | 无远程 scope |
| 操作飞书项目 | `projects.meegle` | 使用 Meegle 自己的登录和项目权限，不使用 lark-cli OAuth scope |

删除、权限调整、owner 转移、批量修改、发布和外部发送属于高风险操作，scope 只是技术前提，不能替代用户确认和资源级权限。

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
