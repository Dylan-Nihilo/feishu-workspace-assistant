---
name: feishu-workspace-assistant
description: 通用飞书/Lark 工作助手，用于从自然语言请求中路由文档、知识库、云盘、Base、日历、会议室、任务、消息、会议记录和可选飞书项目操作；负责目标解析、最小权限认证、变更预览、远端回读、资产版本和操作审计。用户要求搭建或使用不绑定个人身份的飞书助手，或处理跨多个 lark-* Skills 的飞书工作流时使用。
---

# Feishu Workspace Assistant

这是一个身份中立的组合式 Skill。它不携带固定人设、用户凭据、真实资产 ID、组织路径或公司专属字段映射。

## 首次进入

1. 完整读取 [bootstrap.md](references/bootstrap.md)。
2. 运行 `node scripts/preflight.mjs --identity user`。只有用户明确要求 bot 场景时才改为 `--identity bot`。
3. 严格执行 preflight 返回的 `next_action`；安装 CLI、创建应用配置或发起授权前遵守对应确认与二维码门禁。状态不是 `ready` 时停止业务操作。
4. 定位 runtime workspace：优先使用用户明确提供的路径，其次读取 `FEISHU_ASSISTANT_HOME`，否则使用当前项目下 `.feishu-assistant`。
5. workspace 不存在时，运行 `scripts/init-workspace.mjs` 创建空白状态；不要从示例或其他用户目录复制资产与认证。
6. 读取 runtime `manifest.json`、`config/profile.json` 和 Manifest 指向的 scope registry，再处理业务请求。

## 内部模块

按请求只加载必要 reference：

| 模块 | 触发场景 | Reference |
|---|---|---|
| Router | 所有自然语言请求 | [architecture.md](references/architecture.md) |
| Assets | 资产定位、版本、别名、新鲜度 | [assets.md](references/assets.md) |
| Docs | Docx、Wiki、Drive、Base 文档维护 | [docs.md](references/docs.md) |
| Projects | 飞书项目/Meegle 工作项 | [projects.md](references/projects.md) |
| Routines | 简报、提醒、会议跟进、周报、调度 | [routines.md](references/routines.md) |
| Audit | 认证、scope、风险、确认、回读、操作记录 | [audit.md](references/audit.md)、[scopes.md](references/scopes.md) |
| Scenarios | 通用能力分类、真实验证依据与逐步授权范围 | [scenarios.md](references/scenarios.md) |

## 固定执行链

```text
resolve → read current state → plan → authorize → write → read back → register → record
```

规则：

1. 先解析唯一目标；`ambiguous`、`deleted` 或 `not_found` 时停止写入。
2. 读取匹配业务域的当前原子 Skill，例如 `lark-doc`、`lark-calendar`、`lark-task` 或 `meegle`，不要在这里猜 CLI 参数。
3. 从 scope registry 选择精确 operation ID，运行 `scripts/scope-plan.mjs`；再读取当前原子 Skill/schema 并检查精确 scope，不得为未来用途整域预授权。
4. 写入前实时读取目标版本和字段，生成最小变更预览。
5. L2 写入需要明确确认或有效 standing approval；L3 操作始终二次确认。
6. 使用 revision、updated_at、idempotency key 或等价机制防止并发覆盖和重复创建。
7. 写后读取同一对象和字段；再更新 runtime metadata，并通过 `scripts/record-operation.mjs` 记录结果。

规划公开应用方向或核对功能覆盖时，读取 [scenarios.md](references/scenarios.md)。对外使用能力域和通用能力，具体日期、会议或文档只作为验证依据。验证场景里的“最大 scope 集合”只用于产品核对；执行时仍逐 operation 增量授权。

## 工具路由

- 文档与知识库：`lark-doc`、`lark-wiki`、`lark-drive`、`lark-base`、`lark-sheets`
- 日历、会议室、任务、消息：`lark-calendar`、`lark-task`、`lark-im`
- 历史会议与纪要：`lark-vc`、`lark-minutes`、`lark-note`
- 飞书项目：可选 `meegle`
- CLI 未覆盖的接口：先用 `lark-openapi-explorer` 查官方规范，再调用原生 OpenAPI

私有用户资产默认使用 user identity。bot identity 只能操作应用自身资源或用户明确授权的 bot 场景。

## 权限清单

- `config/scopes.json` 记录业务功能、读写级别、user/bot 身份和最小 scope 集合。
- 使用 `scripts/scope-plan.mjs --workspace <path> --operation <operation-id> --identity <user|bot>` 查询当前动作，不要直接授权整个 route 的 scope 并集。
- 写操作的权限计划必须包含写前读取和写后回读所需 scope。
- 条件 scope 只有在对应参数或分支实际启用时才加入。
- 原子 Skill、`lark-cli schema` 和运行时 `missing_scopes` 是最终依据；本地清单用于计划和审计，不能代替实时验证。

## 状态与隐私

- Skill 包只保存规则、脚本和空模板。
- runtime 只保存最小资产元数据、别名、版本、审批策略与操作证据。
- 文档正文、消息正文、会议逐字稿和业务报告进入用户指定的业务 workspace，不进入 Skill 包。
- token、cookie、device code、verification URL、app secret、个人邮箱和 user key 禁止写入 Skill 或 runtime。

## 完成状态

- `completed`：远端写入、回读、metadata 更新和 operation log 均成功。
- `partial`：远端已成功，但本地登记或后续步骤失败；继续修复登记，不重复远端写。
- `unverified`：收到写成功响应但没有回读；记录该状态，禁止宣称完成或重复远端写入。
- `blocked`：目标不唯一、权限未获批准或业务 schema 无法确认。
