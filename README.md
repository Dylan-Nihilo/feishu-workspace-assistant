# Feishu Workspace Assistant

一个可复用、无个人身份绑定的飞书/Lark 助手 Skill。它保留组合式助手的核心架构，同时把认证、资产、路径、审批和业务规则迁移到每位使用者自己的 runtime workspace。

## 设计结论

通用版采用“单个安装入口 + 六个内部模块”：

```mermaid
flowchart LR
  U[用户请求] --> R[Router]
  R --> A[Assets]
  A --> D[Docs]
  A --> P[Projects]
  R --> T[Routines]
  D --> G[Audit]
  P --> G
  T --> G
  G --> L[Lark / Meegle atomic Skills]
  L --> V[Remote readback]
  V --> S[Runtime metadata and operation log]
```

用户只需安装 `feishu-workspace-assistant` 一个 Skill。Router、Assets、Docs、Projects、Routines、Audit 作为包内 references 按需加载，避免六个公共 Skill 名称污染全局触发空间。

## 与个人定制版的边界

| 关注点 | 通用版做法 |
|---|---|
| 人设与称呼 | 不内置，跟随宿主 Agent 与用户偏好 |
| 认证 | 每位用户通过自己的 `lark-cli`/Meegle 登录；Skill 不保存凭据 |
| 资产清单 | 初始化为空，由用户自己的 runtime workspace 管理 |
| 路径 | 无绝对路径；所有状态通过 `--workspace` 或 `FEISHU_ASSISTANT_HOME` 定位 |
| 飞书项目 schema | 每次写入前实时发现，不携带公司专属 type/field 映射 |
| 自动化 | 调度器中立；本机、GitHub Actions 或其他云端 runner 均可，但凭据进入平台 secret store |
| 原子能力 | 复用现有 `lark-*` 与可选 `meegle` Skill，不复制底层 API 说明 |

## 项目结构

```text
.agents/skills/feishu-workspace-assistant/
├── SKILL.md
├── agents/openai.yaml
├── references/
├── scripts/
└── assets/templates/
```

运行时目录不属于发行包，初始化后包含：

```text
<workspace>/
├── manifest.json
├── config/{profile,policies,routing}.json
├── catalogs/assets.jsonl
├── state/{aliases,open-questions,capabilities}.json
├── schema/{asset-v1,operation-v1}.schema.json
├── operations/operations.jsonl
├── drafts/
├── reports/
├── snapshots/
└── context/
```

## 与个人定制版的对齐契约

通用版保持与成熟个人版相同的执行语义，但不复制其数据：

- Router 合并同一请求命中的业务域和治理域；高风险操作保留目标域 adapter，不会退化成只有 Audit 的空路由。
- Assets 使用统一 schema，支持稳定 ID、状态、位置、版本、路由、关系和证据；旧的扁平字段仍可被 resolver 读取。
- Audit 记录 `completed`、`partial`、`unverified` 和 `blocked` 语义；未完成远端回读的写操作也必须留下可追踪记录。
- 个人简称、真实资产、项目字段映射、standing approvals 和 OAuth 状态只存在于各自 runtime workspace。

## 初始化

```bash
node .agents/skills/feishu-workspace-assistant/scripts/preflight.mjs \
  --identity user

node .agents/skills/feishu-workspace-assistant/scripts/init-workspace.mjs \
  --target .feishu-assistant \
  --owner-name "Your Name"
```

Preflight 会区分 CLI 未安装、应用未配置、身份未登录、在线验证失败和已就绪。安装、应用创建和授权分别执行；授权只针对当前任务的精确 scope。runtime workspace 与 CLI 凭据必须分别管理，前者只保存非敏感资产元数据，后者负责 token。

## 验证

```bash
npm test
```

验证会检查 Skill 结构、路由案例、初始化结果、审计记录格式，以及个人路径、身份和疑似凭据泄漏。

## 发布前边界

- 先确定内部共享还是公开发布，再选择许可证；当前未预设法律授权。
- 发布物只包含 Skill 包、空模板和测试，不包含任何已登录配置或真实资产。
- 依赖能力应明确声明为 optional/required；缺少 Meegle 时仍可使用文档、日历、任务、Base 和消息能力。
