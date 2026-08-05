# Feishu Workspace Assistant

> 一个可复用、身份中立的飞书 / Lark Agent Skill：把自然语言请求转换成可审计、最小权限、可回读验证的飞书操作。

![Version](https://img.shields.io/badge/version-0.5.0-2563eb)
![Node](https://img.shields.io/badge/Node.js-%3E%3D20-339933)
![Scope catalog](https://img.shields.io/badge/scope_operations-89-7c3aed)
![Tests](https://img.shields.io/badge/package_checks-automated-0f766e)

它不是另一个封装全部 OpenAPI 的巨型机器人。它是飞书工作流的控制面：负责意图路由、资产定位、精确 scope 规划、风险确认、原子 Skill 编排、远端回读、Manifest 登记和操作审计。远程飞书对象始终是事实来源。

<!-- capability-scope-matrix:start -->
## 能力、真实链路与 Scope

当前目录把 13 条匿名化真实链路归纳为 10 个通用能力。下表按默认 `user` identity 展示每项能力可能涉及的最大 scope 集合，用于产品核对；它不是授权包。实际执行仍先选定唯一 operation，再按当前分支逐项增量授权。

`写入 Scope` 已包含写前读取和写后回读所需权限；`Meegle`、本地 Manifest 与动态例程不使用同一套 Feishu OAuth 授权。OAuth scope 也不等于具体资源访问权。

| 能力域 / 通用能力 | 简介 | 状态 | 读取 Scope | 写入 Scope（含回读） | 独立认证 / 动态授权 |
|---|---|---|---|---|---|
| 研发协作<br>[研发上下文构建与项目定位](.agents/skills/feishu-workspace-assistant/references/scenarios.md#development-context) | 从需求文档、飞书项目工作项和关联 Wiki 恢复可追溯的开发上下文，登记到 Manifest 并定位代码仓或项目目录，让开发 Agent 从正确边界开始工作。<br>真实链路：[需求、项目、知识资产与代码位置的上下文重建](.agents/skills/feishu-workspace-assistant/references/scenarios.md#development-context-pack) | 成熟度：`partially-verified`<br>覆盖：`provider-dependent` | `docx:document:readonly`<br>`drive:drive.metadata:readonly`<br>`search:docs:read`<br>`wiki:node:retrieve`<br>`wiki:space:retrieve` | — | meegle 独立登录与资源权限<br>本地 Manifest，无 Feishu OAuth |
| 研发协作<br>[项目进展与研发协同](.agents/skills/feishu-workspace-assistant/references/scenarios.md#project-delivery) | 汇总项目状态、排期和风险，并把方案、估分、节点信息或交付证据同步回正确的工作项。<br>真实链路：[飞书项目进展汇总与节点字段更新](.agents/skills/feishu-workspace-assistant/references/scenarios.md#project-progress-sync) | 成熟度：`verified-write`<br>覆盖：`provider-dependent` | `docx:document:readonly` | — | meegle 独立登录与资源权限 |
| 会议协作<br>[会议与会议室管理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-management) | 创建或调整会议、查询并预订会议室、邀请参会人，并回读会议室和参会状态。<br>真实链路：[既有重复会议的会议室查询与预订](.agents/skills/feishu-workspace-assistant/references/scenarios.md#recurring-meeting-room-booking)<br>[群聊参会人邀请与重复邀请防护](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-group-attendees) | 成熟度：`verified-read`<br>`verified-write`<br>覆盖：`covered` | `calendar:calendar.event:read`<br>`calendar:calendar.free_busy:read`<br>`im:chat.members:read`<br>`im:chat:read` | `calendar:calendar.event:read`<br>`calendar:calendar.event:update` | — |
| 会议协作<br>[会议材料、纪要与行动跟进](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-follow-through) | 准备会议记录模板，整理决策和行动项，并把结论分别沉淀到文档、任务和项目中。<br>真实链路：[周会前自动补齐空白纪要模板](.agents/skills/feishu-workspace-assistant/references/scenarios.md#weekly-meeting-template)<br>[会后纪要、行动项与项目同步](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-follow-up) | 成熟度：`partially-verified`<br>`verified-write`<br>覆盖：`covered`<br>`partial` | `calendar:calendar.event:read`<br>`docx:document:readonly`<br>`minutes:minutes.search:read`<br>`minutes:minutes:readonly`<br>`vc:meeting.meetingevent:read`<br>`vc:meeting.search:read`<br>`vc:note:read`<br>`wiki:node:retrieve`<br>`wiki:space:retrieve` | `docx:document:readonly`<br>`docx:document:write_only`<br>`task:task:read`<br>`task:task:write` | meegle 独立登录与资源权限 |
| 文档与知识<br>[文档创建、编辑与归档](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-lifecycle) | 创建报告或方案，精确维护目标内容，并把产物归档到正确的云盘或知识库位置。<br>真实链路：[长文档局部更新与媒体定位](.agents/skills/feishu-workspace-assistant/references/scenarios.md#precise-document-maintenance)<br>[生成周报并归档到固定 Wiki 目录](.agents/skills/feishu-workspace-assistant/references/scenarios.md#weekly-report-wiki-archive) | 成熟度：`verified-write`<br>覆盖：`covered` | `docx:document:readonly`<br>`drive:drive.metadata:readonly`<br>`wiki:node:retrieve`<br>`wiki:space:retrieve` | `docs:document.media:upload`<br>`docx:document:create`<br>`docx:document:readonly`<br>`docx:document:write_only`<br>`wiki:node:move`<br>`wiki:node:read`<br>`wiki:node:retrieve`<br>`wiki:space:read` | — |
| 文档与知识<br>[知识库组织与资产关联](.agents/skills/feishu-workspace-assistant/references/scenarios.md#knowledge-assets) | 整理知识库结构、修复导航，并登记文档、项目和上下游资料之间的稳定关系。<br>真实链路：[知识库树重构、历史归档与导航修复](.agents/skills/feishu-workspace-assistant/references/scenarios.md#wiki-structure-archive)<br>[需求、项目、知识资产与代码位置的上下文重建](.agents/skills/feishu-workspace-assistant/references/scenarios.md#development-context-pack) | 成熟度：`partially-verified`<br>`verified-write`<br>覆盖：`covered`<br>`provider-dependent` | `docx:document:readonly`<br>`drive:drive.metadata:readonly`<br>`search:docs:read`<br>`wiki:node:retrieve`<br>`wiki:space:retrieve` | `docx:document:readonly`<br>`docx:document:write_only`<br>`wiki:node:create`<br>`wiki:node:move`<br>`wiki:node:read`<br>`wiki:node:retrieve`<br>`wiki:space:read` | meegle 独立登录与资源权限<br>本地 Manifest，无 Feishu OAuth |
| 文档与知识<br>[文档权限与协作治理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-governance) | 检查文档的真实访问和分享状态，在明确影响后执行最小权限修复并回读验证。<br>真实链路：[文档权限体检与最小修复](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-permission-preflight) | 成熟度：`partially-verified`<br>覆盖：`covered` | `docs:permission.setting:read`<br>`docx:document:readonly`<br>`drive:drive.metadata:readonly` | `docs:permission.setting:read`<br>`docs:permission.setting:write_only` | — |
| 数据与个人效率<br>[多维表格与业务台账管理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#base-ledgers) | 按实时 Schema 创建或同步 Base 台账，对新增、更新和治理动作分别规划并验证。<br>真实链路：[按实时 Schema 创建或同步 Base 台账](.agents/skills/feishu-workspace-assistant/references/scenarios.md#base-schema-sync) | 成熟度：`verified-write`<br>覆盖：`covered` | `base:app:read`<br>`base:field:read`<br>`base:record:read`<br>`base:table:read` | `base:app:create`<br>`base:app:read`<br>`base:field:create`<br>`base:field:read`<br>`base:field:update`<br>`base:record:create`<br>`base:record:read`<br>`base:record:update`<br>`base:table:create`<br>`base:table:read`<br>`base:table:update` | — |
| 数据与个人效率<br>[工作简报与智能提醒](.agents/skills/feishu-workspace-assistant/references/scenarios.md#briefs-reminders) | 汇总日程、任务和项目事项生成个人或团队简报，只在满足条件时提醒，避免重复通知。<br>真实链路：[个人工作简报与到期提醒](.agents/skills/feishu-workspace-assistant/references/scenarios.md#daily-work-brief) | 成熟度：`design-validated`<br>覆盖：`partial` | `calendar:calendar.event:read`<br>`task:task:read` | `im:message`<br>`im:message.send_as_user` | meegle 独立登录与资源权限<br>按实际子 operation 动态规划，禁止整域授权 |
| 自动化与持续运行<br>[定时与无人值守工作流](.agents/skills/feishu-workspace-assistant/references/scenarios.md#unattended-routines) | 让预订、简报、提醒等已获授权的工作流脱离个人电脑持续运行，并具备幂等、补偿和凭据安全机制。<br>真实链路：[不依赖本机的云端会议室补订](.agents/skills/feishu-workspace-assistant/references/scenarios.md#cloud-room-booking)<br>[个人工作简报与到期提醒](.agents/skills/feishu-workspace-assistant/references/scenarios.md#daily-work-brief) | 成熟度：`design-validated`<br>覆盖：`partial` | `calendar:calendar.event:read`<br>`calendar:calendar.free_busy:read`<br>`task:task:read` | `calendar:calendar.event:read`<br>`calendar:calendar.event:update`<br>`im:message`<br>`im:message.send_as_user` | `offline_access`（仅对应无人值守授权）<br>meegle 独立登录与资源权限<br>按实际子 operation 动态规划，禁止整域授权 |

成熟度含义：`verified-write` 已真实写入并回读；`verified-read` 已真实读取或完成去重判断；`partially-verified` 仅验证关键子链；`design-validated` 只验证过真实需求与方案。`partial` 和 `provider-dependent` 都表示仍有运行器、跨域闭环或独立认证边界。

### 真实链路覆盖

| 真实链路 | 对应通用能力 | 能解决什么问题 | 成熟度 | 当前覆盖 |
|---|---|---|---|---|
| [既有重复会议的会议室查询与预订](.agents/skills/feishu-workspace-assistant/references/scenarios.md#recurring-meeting-room-booking) | [会议与会议室管理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-management) | 在飞书允许预订的窗口内，为某一次重复会议列出候选会议室，用户选择后只修改该次实例，并以会议室 RSVP 作为最终成功证据。 | `verified-write` | `covered` |
| [群聊参会人邀请与重复邀请防护](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-group-attendees) | [会议与会议室管理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-management) | 把项目群作为日程参会人，或在需要时展开成员；先检查群是否已经在参会人列表，避免重复通知。 | `verified-read` | `covered` |
| [周会前自动补齐空白纪要模板](.agents/skills/feishu-workspace-assistant/references/scenarios.md#weekly-meeting-template) | [会议材料、纪要与行动跟进](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-follow-through) | 在既有周会 Wiki/Docx 中按原有表格结构插入本周会议行，确保会议开始前已有可记录的固定位置。 | `verified-write` | `covered` |
| [不依赖本机的云端会议室补订](.agents/skills/feishu-workspace-assistant/references/scenarios.md#cloud-room-booking) | [定时与无人值守工作流](.agents/skills/feishu-workspace-assistant/references/scenarios.md#unattended-routines) | 当会议室只能提前有限天数预订时，由云端 runner 扫描未来窗口并补订，避免本机关机或断网导致漏约。 | `design-validated` | `partial` |
| [长文档局部更新与媒体定位](.agents/skills/feishu-workspace-assistant/references/scenarios.md#precise-document-maintenance) | [文档创建、编辑与归档](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-lifecycle) | 在长篇技术方案或分享材料中只更新目标章节、标题或图片位置，保留其他内容与结构。 | `verified-write` | `covered` |
| [生成周报并归档到固定 Wiki 目录](.agents/skills/feishu-workspace-assistant/references/scenarios.md#weekly-report-wiki-archive) | [文档创建、编辑与归档](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-lifecycle) | 把已验证的数据报告按固定模板生成 Docx，并确保它真正成为目标 Wiki 目录下的可导航节点。 | `verified-write` | `covered` |
| [知识库树重构、历史归档与导航修复](.agents/skills/feishu-workspace-assistant/references/scenarios.md#wiki-structure-archive) | [知识库组织与资产关联](.agents/skills/feishu-workspace-assistant/references/scenarios.md#knowledge-assets) | 把当前架构、历史版本和导航关系整理成稳定的 Wiki 树，同时保留历史正文和可追溯入口。 | `verified-write` | `covered` |
| [按实时 Schema 创建或同步 Base 台账](.agents/skills/feishu-workspace-assistant/references/scenarios.md#base-schema-sync) | [多维表格与业务台账管理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#base-ledgers) | 创建团队登记表，或按稳定业务键 upsert 记录；字段名称和类型始终以目标 Base 的实时 Schema 为准。 | `verified-write` | `covered` |
| [飞书项目进展汇总与节点字段更新](.agents/skills/feishu-workspace-assistant/references/scenarios.md#project-progress-sync) | [项目进展与研发协同](.agents/skills/feishu-workspace-assistant/references/scenarios.md#project-delivery) | 实时汇总个人待办、项目状态、排期和风险，并把技术方案链接、节点排期或估分写回正确工作项。 | `verified-write` | `provider-dependent` |
| [需求、项目、知识资产与代码位置的上下文重建](.agents/skills/feishu-workspace-assistant/references/scenarios.md#development-context-pack) | [研发上下文构建与项目定位](.agents/skills/feishu-workspace-assistant/references/scenarios.md#development-context)<br>[知识库组织与资产关联](.agents/skills/feishu-workspace-assistant/references/scenarios.md#knowledge-assets) | 以需求为入口，读取飞书项目详情和关联知识资产，把安全的身份、版本、关系与代码位置登记到 Manifest，形成开发 Agent 可消费的 Context Pack。 | `partially-verified` | `provider-dependent` |
| [会后纪要、行动项与项目同步](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-follow-up) | [会议材料、纪要与行动跟进](.agents/skills/feishu-workspace-assistant/references/scenarios.md#meeting-follow-through) | 从历史会议、妙记或会议纪要提取决策和行动项，把长期结论写入文档，把执行事项写成任务，并关联到项目工作项。 | `partially-verified` | `partial` |
| [个人工作简报与到期提醒](.agents/skills/feishu-workspace-assistant/references/scenarios.md#daily-work-brief) | [工作简报与智能提醒](.agents/skills/feishu-workspace-assistant/references/scenarios.md#briefs-reminders)<br>[定时与无人值守工作流](.agents/skills/feishu-workspace-assistant/references/scenarios.md#unattended-routines) | 按时汇总今日日程、到期任务和阻塞项目事项；没有变化时不重复创建，外发消息单独受控。 | `design-validated` | `partial` |
| [文档权限体检与最小修复](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-permission-preflight) | [文档权限与协作治理](.agents/skills/feishu-workspace-assistant/references/scenarios.md#document-governance) | 在更新、发布或跨团队协作前检查目标文档的真实可访问性和公共分享设置，先输出报告，再单独批准权限变更。 | `partially-verified` | `covered` |

<!-- capability-scope-matrix:end -->

## Context Pack：让后续 Agent 从正确位置继续

研发上下文能力把飞书协作信息变成开发 Agent 可消费、可刷新、可追溯的工作包：

```text
需求文档 / 工作项
  → 飞书项目详情与当前节点
  → 关联 Wiki、Docx、规范和会议材料
  → Manifest 资产身份、版本与关系
  → 已确认的代码仓和项目目录
  → Context Pack
  → 开发 Agent 在正确项目中恢复上下文
```

`Context Pack` 至少包含目标、范围、验收条件、项目状态、关联规范、代码位置、当前基线、未决问题和来源时间。Manifest 只保存导航元数据、版本与关系，不复制需求正文；代码位置只能来自用户提供或已确认的 workspace 映射，存在歧义时停止。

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

当前包提供 1 个公共 Skill、10 个业务/治理路由、5 个能力域、10 个通用能力、13 条真实验证依据、89 个机器可读的权限操作配置、109 个去重后的静态与条件 scope，以及 8 个本地控制脚本。

`109` 表示权限清单的覆盖范围，不代表安装时会申请 109 个权限。每个场景只按当前精确操作增量申请所需 scope。删除、权限调整、owner 转移、批量修改、发布和外部发送还需要额外的风险确认；scope 只是技术前提，不能替代资源级权限和用户授权。

## 快速开始

### 0. 在新机器拉取并验证发行包

```bash
git clone <repository-url>
cd feishu-workspace-assistant

# 测试 PR、分支或 tag 时切换到对应版本；测试默认分支可省略
git switch <branch-or-tag>

node --version
npm test
```

当前仓库没有第三方 npm 运行时依赖，因此包级自检不需要先执行 `npm install`。`npm test` 只验证本地 Skill、模板、路由、场景、Scope Planner、Manifest 和审计约束，不读取飞书凭据，也不会发起远端写入。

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

### 5. 核对真实场景与授权范围

能力目录不是手写的第二份 scope 表。它会把通用能力关联到匿名化验证场景，再从 `scopes.json` 解析每条验证场景引用的 operation ID 和当前 user identity 授权范围：

```bash
node .agents/skills/feishu-workspace-assistant/scripts/render-scenarios.mjs --check
```

需要重新生成文档时运行 `--write`。场景里的最大 scope 集合只用于功能核对，执行时仍按单个 operation 增量授权。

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
│   ├── scenarios.md
│   └── scopes.md
├── scripts/
│   ├── init-workspace.mjs
│   ├── preflight.mjs
│   ├── record-operation.mjs
│   ├── render-scenarios.mjs
│   ├── resolve-asset.mjs
│   ├── route-intent.mjs
│   ├── scope-plan.mjs
│   └── validate-package.mjs
└── assets/templates/
    ├── manifest.json
    ├── scopes.json
    ├── routing.json
    ├── policies.json
    ├── scenarios.json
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
- 10 个通用能力、13 条真实验证依据与 operation/scope registry 的一致性；
- scope registry 结构、统计和精确权限计划；
- 资产解析与旧格式兼容；
- 审计记录、`partial` / `unverified` 语义和敏感值拦截。

## 兼容与发布说明

- Node.js `>=20`。
- `lark-cli` 和当前原子 Skills 是执行期依赖。
- Meegle 是可选能力。
- 当前 npm package 标记为 `private`，尚未发布到 npm。
- 当前仓库未附带 License；公开可见不等于已经授予复用许可。
