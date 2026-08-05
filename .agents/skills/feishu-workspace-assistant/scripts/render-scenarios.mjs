import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");
const templatesDir = path.join(skillRoot, "assets", "templates");
const scenariosPath = path.join(templatesDir, "scenarios.json");
const scopesPath = path.join(templatesDir, "scopes.json");
const outputPath = path.join(skillRoot, "references", "scenarios.md");
const repositoryRoot = path.resolve(skillRoot, "../../..");
const readmePath = path.join(repositoryRoot, "README.md");
const readmeStartMarker = "<!-- capability-scope-matrix:start -->";
const readmeEndMarker = "<!-- capability-scope-matrix:end -->";

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function unique(values) {
  return [...new Set(values)].sort();
}

function escapeCell(value) {
  return String(value).replaceAll("|", "\\|").replaceAll("\n", "<br>");
}

function validateCatalog(catalog, registry) {
  if (catalog?.schema_version !== "1.1.0"
    || !Array.isArray(catalog.categories)
    || !Array.isArray(catalog.capabilities)
    || !Array.isArray(catalog.scenarios)) {
    throw new Error("invalid scenario catalog");
  }
  if (catalog.catalog_version !== registry.catalog_version) {
    throw new Error(`scenario/scope catalog version mismatch: ${catalog.catalog_version} != ${registry.catalog_version}`);
  }
  const operationById = new Map(registry.operations.map((operation) => [operation.id, operation]));
  const scenarioIds = new Set();
  for (const scenario of catalog.scenarios) {
    for (const field of ["id", "title", "maturity", "coverage", "value", "example_request", "real_experience"]) {
      if (!scenario[field]) throw new Error(`scenario ${scenario.id || "<unknown>"} missing ${field}`);
    }
    if (scenarioIds.has(scenario.id)) throw new Error(`duplicate scenario id: ${scenario.id}`);
    scenarioIds.add(scenario.id);
    if (!catalog.maturity_levels?.[scenario.maturity]) throw new Error(`unknown maturity: ${scenario.maturity}`);
    if (!catalog.coverage_levels?.[scenario.coverage]) throw new Error(`unknown coverage: ${scenario.coverage}`);
    if (!Array.isArray(scenario.workflow) || scenario.workflow.length === 0) throw new Error(`scenario ${scenario.id} missing workflow`);
    if (!Array.isArray(scenario.operation_refs) || scenario.operation_refs.length === 0) throw new Error(`scenario ${scenario.id} missing operation_refs`);
    if (!Array.isArray(scenario.boundaries) || scenario.boundaries.length === 0) throw new Error(`scenario ${scenario.id} missing boundaries`);
    if (!Array.isArray(scenario.expected_routes) || scenario.expected_routes.length === 0) throw new Error(`scenario ${scenario.id} missing expected_routes`);
    const seenOperations = new Set();
    for (const reference of scenario.operation_refs) {
      if (!reference.id || !reference.when) throw new Error(`invalid operation reference in ${scenario.id}`);
      if (!operationById.has(reference.id)) throw new Error(`unknown operation ${reference.id} in ${scenario.id}`);
      if (seenOperations.has(reference.id)) throw new Error(`duplicate operation ${reference.id} in ${scenario.id}`);
      seenOperations.add(reference.id);
    }
  }

  const categoryIds = new Set();
  for (const category of catalog.categories) {
    for (const field of ["id", "title", "description"]) {
      if (!category[field]) throw new Error(`category ${category.id || "<unknown>"} missing ${field}`);
    }
    if (categoryIds.has(category.id)) throw new Error(`duplicate category id: ${category.id}`);
    categoryIds.add(category.id);
  }

  const capabilityIds = new Set();
  const referencedScenarios = new Set();
  for (const capability of catalog.capabilities) {
    for (const field of ["id", "category", "title", "value", "example_request"]) {
      if (!capability[field]) throw new Error(`capability ${capability.id || "<unknown>"} missing ${field}`);
    }
    if (capabilityIds.has(capability.id)) throw new Error(`duplicate capability id: ${capability.id}`);
    capabilityIds.add(capability.id);
    if (!categoryIds.has(capability.category)) throw new Error(`unknown category ${capability.category} in ${capability.id}`);
    if (!Array.isArray(capability.scenario_refs) || capability.scenario_refs.length === 0) {
      throw new Error(`capability ${capability.id} missing scenario_refs`);
    }
    const localRefs = new Set();
    for (const scenarioId of capability.scenario_refs) {
      if (!scenarioIds.has(scenarioId)) throw new Error(`unknown scenario ${scenarioId} in ${capability.id}`);
      if (localRefs.has(scenarioId)) throw new Error(`duplicate scenario ${scenarioId} in ${capability.id}`);
      localRefs.add(scenarioId);
      referencedScenarios.add(scenarioId);
    }
    if (capability.deliverables && !Array.isArray(capability.deliverables)) {
      throw new Error(`capability ${capability.id} deliverables must be an array`);
    }
  }
  for (const scenarioId of scenarioIds) {
    if (!referencedScenarios.has(scenarioId)) throw new Error(`scenario ${scenarioId} is not attached to a capability`);
  }
  return operationById;
}

function scopesFor(operation, identity) {
  return operation.scope_sets?.[identity] || operation.scopes || [];
}

function scopeCell(scopes) {
  return scopes.length > 0 ? scopes.map((scope) => `\`${scope}\``).join("<br>") : "—";
}

function renderReadmeCatalog(catalog, registry) {
  const operationById = validateCatalog(catalog, registry);
  const identity = catalog.default_identity || "user";
  const scenarioById = new Map(catalog.scenarios.map((scenario) => [scenario.id, scenario]));
  const categoryById = new Map(catalog.categories.map((category) => [category.id, category]));
  const capabilityByScenario = new Map();

  for (const capability of catalog.capabilities) {
    for (const scenarioId of capability.scenario_refs) {
      const owners = capabilityByScenario.get(scenarioId) || [];
      owners.push(capability);
      capabilityByScenario.set(scenarioId, owners);
    }
  }

  const lines = [
    readmeStartMarker,
    "## 能力、真实链路与 Scope",
    "",
    `当前目录把 ${catalog.scenarios.length} 条匿名化真实链路归纳为 ${catalog.capabilities.length} 个通用能力。下表按默认 \`${identity}\` identity 展示每项能力可能涉及的最大 scope 集合，用于产品核对；它不是授权包。实际执行仍先选定唯一 operation，再按当前分支逐项增量授权。`,
    "",
    "`写入 Scope` 已包含写前读取和写后回读所需权限；`Meegle`、本地 Manifest 与动态例程不使用同一套 Feishu OAuth 授权。OAuth scope 也不等于具体资源访问权。",
    "",
    "| 能力域 / 通用能力 | 简介 | 状态 | 读取 Scope | 写入 Scope（含回读） | 独立认证 / 动态授权 |",
    "|---|---|---|---|---|---|"
  ];

  for (const capability of catalog.capabilities) {
    const category = categoryById.get(capability.category);
    const evidence = capability.scenario_refs.map((scenarioId) => scenarioById.get(scenarioId));
    const operations = [...new Map(evidence
      .flatMap((scenario) => scenario.operation_refs)
      .map((reference) => [reference.id, operationById.get(reference.id)])).values()];
    const readScopes = unique(operations
      .filter((operation) => operation.access === "read")
      .flatMap((operation) => scopesFor(operation, identity)));
    const writeScopes = unique(operations
      .filter((operation) => operation.access === "write" || operation.access === "high-risk-write")
      .flatMap((operation) => scopesFor(operation, identity)));
    const specialAuthorization = unique(operations.flatMap((operation) => {
      if (operation.access === "provider-auth") return [`${operation.adapter} 独立登录与资源权限`];
      if (operation.access === "local") return ["本地 Manifest，无 Feishu OAuth"];
      if (operation.access === "dynamic") return ["按实际子 operation 动态规划，禁止整域授权"];
      if (operation.access === "auth") {
        const scopes = scopesFor(operation, identity);
        return scopes.length > 0
          ? scopes.map((scope) => `\`${scope}\`（仅对应无人值守授权）`)
          : [operation.authorization_note || `${operation.adapter} 独立认证`];
      }
      return [];
    }));
    const maturity = unique(evidence.map((scenario) => scenario.maturity)).map((item) => `\`${item}\``).join("<br>");
    const coverage = unique(evidence.map((scenario) => scenario.coverage)).map((item) => `\`${item}\``).join("<br>");
    const scenarioLinks = evidence
      .map((scenario) => `[${scenario.title}](.agents/skills/feishu-workspace-assistant/references/scenarios.md#${scenario.id})`)
      .join("<br>");
    const capabilityLink = `.agents/skills/feishu-workspace-assistant/references/scenarios.md#${capability.id}`;
    const specialCell = specialAuthorization.length > 0 ? specialAuthorization.join("<br>") : "—";

    lines.push(`| ${escapeCell(category.title)}<br>[${escapeCell(capability.title)}](${capabilityLink}) | ${escapeCell(capability.value)}<br>真实链路：${escapeCell(scenarioLinks)} | 成熟度：${maturity}<br>覆盖：${coverage} | ${scopeCell(readScopes)} | ${scopeCell(writeScopes)} | ${escapeCell(specialCell)} |`);
  }

  lines.push(
    "",
    "成熟度含义：`verified-write` 已真实写入并回读；`verified-read` 已真实读取或完成去重判断；`partially-verified` 仅验证关键子链；`design-validated` 只验证过真实需求与方案。`partial` 和 `provider-dependent` 都表示仍有运行器、跨域闭环或独立认证边界。",
    "",
    "### 真实链路覆盖",
    "",
    "| 真实链路 | 对应通用能力 | 能解决什么问题 | 成熟度 | 当前覆盖 |",
    "|---|---|---|---|---|"
  );

  for (const scenario of catalog.scenarios) {
    const capabilities = capabilityByScenario.get(scenario.id) || [];
    const capabilityLinks = capabilities
      .map((capability) => `[${capability.title}](.agents/skills/feishu-workspace-assistant/references/scenarios.md#${capability.id})`)
      .join("<br>");
    lines.push(`| [${escapeCell(scenario.title)}](.agents/skills/feishu-workspace-assistant/references/scenarios.md#${scenario.id}) | ${escapeCell(capabilityLinks)} | ${escapeCell(scenario.value)} | \`${scenario.maturity}\` | \`${scenario.coverage}\` |`);
  }

  lines.push("", readmeEndMarker);
  return `${lines.join("\n")}\n`;
}

function replaceReadmeCatalog(current, rendered) {
  const start = current.indexOf(readmeStartMarker);
  const end = current.indexOf(readmeEndMarker);
  if (start < 0 || end < 0 || end < start) {
    throw new Error("README capability/scope matrix markers are missing or invalid");
  }
  const afterEnd = end + readmeEndMarker.length;
  return `${current.slice(0, start)}${rendered.trimEnd()}${current.slice(afterEnd)}`;
}

function renderMarkdown(catalog, registry) {
  const operationById = validateCatalog(catalog, registry);
  const identity = catalog.default_identity || "user";
  const scenarioById = new Map(catalog.scenarios.map((scenario) => [scenario.id, scenario]));
  const lines = [
    "<!-- Generated by scripts/render-scenarios.mjs. Edit assets/templates/scenarios.json or scopes.json instead. -->",
    "# 通用能力、真实验证与授权范围",
    "",
    `本目录把 ${catalog.scenarios.length} 条匿名化真实经历归纳为 ${catalog.capabilities.length} 个通用能力，分属 ${catalog.categories.length} 个能力域。具体经历用于证明能力边界，不作为狭窄的产品功能名称。目录版本为 \`${catalog.catalog_version}\`，scope registry 基于 \`lark-cli ${registry.source_cli_version}\`。`,
    "",
    "> 表中的 scope 是当前 operation registry 的最小规划基线。执行前仍必须读取当前原子 Skill 或 `lark-cli schema`，并以运行时 `missing_scopes` 为准。OAuth scope 不等于具体文档、日历、群聊、Base 或项目的资源权限。",
    "",
    "## 能力地图",
    "",
    "对外描述使用稳定、可组合的通用能力；某个日期、某次重复会议或某份文档只出现在后面的验证依据中。",
    ""
  ];

  catalog.categories.forEach((category, categoryIndex) => {
    const capabilities = catalog.capabilities.filter((capability) => capability.category === category.id);
    lines.push(
      `### ${categoryIndex + 1}. ${category.title}`,
      "",
      category.description,
      "",
      "| 通用能力 | 能解决什么问题 | 可以直接这样说 | 验证基础 |",
      "|---|---|---|---|"
    );
    for (const capability of capabilities) {
      const evidence = capability.scenario_refs.map((scenarioId) => scenarioById.get(scenarioId));
      const maturity = unique(evidence.map((scenario) => catalog.maturity_levels[scenario.maturity])).join("；");
      lines.push(`| [${escapeCell(capability.title)}](#${capability.id}) | ${escapeCell(capability.value)} | ${escapeCell(capability.example_request)} | ${escapeCell(maturity)} |`);
    }
    lines.push("");
  });

  catalog.categories.forEach((category, categoryIndex) => {
    const capabilities = catalog.capabilities.filter((capability) => capability.category === category.id);
    lines.push(`## ${categoryIndex + 1}. ${category.title}`, "");
    capabilities.forEach((capability, capabilityIndex) => {
      const evidence = capability.scenario_refs.map((scenarioId) => scenarioById.get(scenarioId));
      const maturity = unique(evidence.map((scenario) => catalog.maturity_levels[scenario.maturity])).join("；");
      const coverage = unique(evidence.map((scenario) => catalog.coverage_levels[scenario.coverage])).join("；");
      lines.push(
        `<a id="${capability.id}"></a>`,
        `### ${categoryIndex + 1}.${capabilityIndex + 1} ${capability.title}`,
        "",
        `> ${capability.example_request}`,
        "",
        capability.value,
        "",
        `- 验证基础：${maturity}`,
        `- 当前覆盖：${coverage}`,
        `- 匿名化依据：${evidence.map((scenario) => `[${scenario.title}](#${scenario.id})`).join("、")}`
      );
      if (capability.deliverables?.length) {
        lines.push("", "**核心交付：**", "", ...capability.deliverables.map((item) => `- ${item}`));
      }
      lines.push("");
    });
  });

  lines.push(
    "## 成熟度说明",
    "",
    ...Object.entries(catalog.maturity_levels).map(([id, label]) => `- \`${id}\`：${label}`),
    "",
    "`partially-verified` 与 `design-validated` 不应在 README、演示或发布说明中描述为端到端已完成。",
    ""
  );

  lines.push("## 匿名化验证依据与授权范围", "", "以下内容保留具体工作流，只用于证明通用能力如何落地、需要哪些权限以及完成边界。", "");

  catalog.scenarios.forEach((scenario, index) => {
    const operationRows = scenario.operation_refs.map((reference) => {
      const operation = operationById.get(reference.id);
      const supported = operation.identities.includes(identity);
      const scopes = supported ? scopesFor(operation, identity) : [];
      const scopeText = scopes.length > 0
        ? scopes.map((scope) => `\`${scope}\``).join("<br>")
        : operation.authorization_note || `不支持 ${identity} identity`;
      return { reference, operation, supported, scopes, scopeText };
    });
    const potentialScopes = unique(operationRows.flatMap((row) => row.scopes));
    const providerNotes = unique(operationRows
      .map((row) => row.operation.authorization_note)
      .filter(Boolean));

    lines.push(
      `<a id="${scenario.id}"></a>`,
      `### 验证依据 ${index + 1}：${scenario.title}`,
      "",
      `- 真实成熟度：\`${scenario.maturity}\` — ${catalog.maturity_levels[scenario.maturity]}`,
      `- 当前覆盖：\`${scenario.coverage}\` — ${catalog.coverage_levels[scenario.coverage]}`,
      "",
      `> ${scenario.example_request}`,
      "",
      `**用户价值：** ${scenario.value}`,
      "",
      `**真实经历：** ${scenario.real_experience}`,
      "",
      "**执行链：**",
      "",
      ...scenario.workflow.map((step, stepIndex) => `${stepIndex + 1}. ${step}`),
      "",
      "**授权范围：**",
      "",
      `默认 identity：\`${identity}\`。每一步只申请该行 operation 的 scopes；“场景最大集合”仅用于产品核对，禁止一次性整组授权。`,
      "",
      "| Operation | 触发条件 | 访问级别 | Adapter | Scopes / 独立认证 |",
      "|---|---|---|---|---|",
      ...operationRows.map(({ reference, operation, scopeText }) => `| \`${operation.id}\` | ${escapeCell(reference.when)} | \`${operation.access}\` | \`${operation.adapter}\` | ${escapeCell(scopeText)} |`),
      "",
      `场景最大 scope 集合：${potentialScopes.length > 0 ? potentialScopes.map((scope) => `\`${scope}\``).join("、") : "无 lark-cli OAuth scope；按 provider/local 认证说明执行。"}`
    );

    if (providerNotes.length > 0) {
      lines.push("", "独立认证说明：", "", ...providerNotes.map((note) => `- ${note}`));
    }

    lines.push("", "**边界：**", "", ...scenario.boundaries.map((boundary) => `- ${boundary}`), "");
  });

  lines.push(
    "## 如何核对功能",
    "",
    "1. 先在本页找到目标场景和本次实际会触发的 operation。",
    "2. 运行 `scripts/scope-plan.mjs --operation <operation-id> --identity <user|bot>`，不要按 route 授权。",
    "3. 执行返回的 `verify_command`，用当前原子 Skill/schema 复核 scope 与参数。",
    "4. 检查当前身份对具体资源的访问权，再按风险等级确认写入。",
    "5. 写后回读同一对象，并将结果记录为 `completed`、`partial`、`unverified` 或 `blocked`。"
  );

  return `${lines.join("\n")}\n`;
}

const catalog = readJson(scenariosPath);
const registry = readJson(scopesPath);
const rendered = renderMarkdown(catalog, registry);
const renderedReadmeCatalog = renderReadmeCatalog(catalog, registry);

if (process.argv.includes("--check")) {
  const current = fs.existsSync(outputPath) ? fs.readFileSync(outputPath, "utf8") : null;
  const currentReadme = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, "utf8") : null;
  if (current !== rendered || !currentReadme?.includes(renderedReadmeCatalog.trimEnd())) {
    process.stderr.write("generated scenario documentation is stale; run render-scenarios.mjs --write\n");
    process.exitCode = 1;
  } else {
    process.stdout.write(`${JSON.stringify({ ok: true, capabilities: catalog.capabilities.length, scenarios: catalog.scenarios.length, outputs: [path.relative(process.cwd(), outputPath), path.relative(process.cwd(), readmePath)] }, null, 2)}\n`);
  }
} else if (process.argv.includes("--write")) {
  fs.writeFileSync(outputPath, rendered);
  const currentReadme = fs.readFileSync(readmePath, "utf8");
  fs.writeFileSync(readmePath, replaceReadmeCatalog(currentReadme, renderedReadmeCatalog));
  process.stdout.write(`${JSON.stringify({ ok: true, capabilities: catalog.capabilities.length, scenarios: catalog.scenarios.length, outputs: [path.relative(process.cwd(), outputPath), path.relative(process.cwd(), readmePath)] }, null, 2)}\n`);
} else {
  process.stdout.write(rendered);
}

export { renderMarkdown, renderReadmeCatalog, validateCatalog };
