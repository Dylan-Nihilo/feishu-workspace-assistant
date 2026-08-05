import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const skillRoot = path.resolve(scriptDir, "..");
const projectRootCandidate = path.resolve(skillRoot, "../../..");
const packagePath = path.join(projectRootCandidate, "package.json");
const projectRoot = fs.existsSync(packagePath) && JSON.parse(fs.readFileSync(packagePath, "utf8")).name === "feishu-workspace-assistant"
  ? projectRootCandidate
  : skillRoot;
const templateRoot = path.join(skillRoot, "assets", "templates");
const errors = [];
const checks = [];

const requiredFiles = [
  "SKILL.md",
  "agents/openai.yaml",
  "references/bootstrap.md",
  "references/architecture.md",
  "references/assets.md",
  "references/audit.md",
  "references/docs.md",
  "references/projects.md",
  "references/routines.md",
  "references/scenarios.md",
  "references/scopes.md",
  "scripts/init-workspace.mjs",
  "scripts/preflight.mjs",
  "scripts/route-intent.mjs",
  "scripts/resolve-asset.mjs",
  "scripts/record-operation.mjs",
  "scripts/render-scenarios.mjs",
  "scripts/scope-plan.mjs",
  "assets/templates/asset-v1.schema.json",
  "assets/templates/operation-v1.schema.json",
  "assets/templates/profile.json",
  "assets/templates/manifest.json",
  "assets/templates/policies.json",
  "assets/templates/routing.json",
  "assets/templates/routing-cases.json",
  "assets/templates/scenarios.json",
  "assets/templates/scopes.json"
];

for (const relativePath of requiredFiles) {
  if (!fs.existsSync(path.join(skillRoot, relativePath))) errors.push(`missing required file: ${relativePath}`);
}
checks.push({ name: "required_files", value: requiredFiles.length });

const skillContent = fs.readFileSync(path.join(skillRoot, "SKILL.md"), "utf8");
if (!skillContent.startsWith("---\nname: feishu-workspace-assistant\n")) errors.push("invalid SKILL.md frontmatter name");
if (!/^description: .+/m.test(skillContent)) errors.push("missing SKILL.md description");
const skillLines = skillContent.split(/\r?\n/).length;
if (skillLines > 500) errors.push(`SKILL.md exceeds 500 lines: ${skillLines}`);
checks.push({ name: "skill_lines", value: skillLines });

for (const match of skillContent.matchAll(/\]\((references\/[^)]+)\)/g)) {
  if (!fs.existsSync(path.join(skillRoot, match[1]))) errors.push(`broken SKILL.md reference: ${match[1]}`);
}

function walk(directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if ([".git", "node_modules"].includes(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...walk(fullPath));
    else results.push(fullPath);
  }
  return results;
}

const textExtensions = new Set([".md", ".json", ".yaml", ".yml", ".mjs", ".js", ".gitignore"]);
const privacyRules = [
  { label: "personal macOS path", pattern: new RegExp("/" + "Users" + "/[^/\\s]+", "g") },
  { label: "source assistant identity", pattern: new RegExp("Dyl" + "an|N\\.O\\.V\\.A\\.", "g") },
  { label: "real Feishu app id", pattern: /\bcli_[a-z0-9]{12,}\b/gi },
  { label: "real Feishu object id", pattern: /\b(?:ou|omm|oc)_[a-f0-9]{20,}\b/gi },
  { label: "access-token shaped value", pattern: /\b(?:u|t)-[A-Za-z0-9_-]{20,}\b/g },
  { label: "email address", pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi }
];

for (const file of walk(projectRoot)) {
  if (file === scriptPath || !textExtensions.has(path.extname(file)) && path.basename(file) !== ".gitignore") continue;
  const content = fs.readFileSync(file, "utf8");
  for (const rule of privacyRules) {
    rule.pattern.lastIndex = 0;
    const match = rule.pattern.exec(content);
    if (match) errors.push(`${rule.label} in ${path.relative(projectRoot, file)}: ${match[0]}`);
  }
}
checks.push({ name: "privacy_scan", value: "completed" });

for (const templateName of [
  "profile.json",
  "manifest.json",
  "policies.json",
  "routing.json",
  "routing-cases.json",
  "scenarios.json",
  "scopes.json",
  "asset-v1.schema.json",
  "operation-v1.schema.json"
]) {
  try {
    JSON.parse(fs.readFileSync(path.join(templateRoot, templateName), "utf8"));
  } catch (error) {
    errors.push(`invalid template JSON ${templateName}: ${error.message}`);
  }
}

const preflightPath = path.join(scriptDir, "preflight.mjs");
const preflightModule = await import(`${pathToFileURL(preflightPath).href}?validate=${Date.now()}`);
if (preflightModule.classifyDoctor({ checks: [{ name: "config_file", status: "fail" }] }) !== "needs_config") {
  errors.push("preflight did not classify missing configuration");
}
if (preflightModule.classifyDoctor({ checks: [
  { name: "config_file", status: "pass" },
  { name: "app_resolved", status: "pass" }
] }) !== "configured") {
  errors.push("preflight did not classify configured CLI");
}
checks.push({ name: "preflight_config_states", value: "ok" });

const agentBindAction = preflightModule.configAction("bot", "openclaw");
if (agentBindAction.id !== "bind_lark_app"
  || agentBindAction.identity_policy !== "bot-only"
  || !agentBindAction.command_template.includes("config bind --source openclaw")) {
  errors.push("preflight did not preserve embedded Agent binding rules");
} else {
  checks.push({ name: "preflight_agent_binding", value: "ok" });
}

const readyAuth = {
  verified: true,
  identities: { user: { status: "ready", tokenStatus: "valid" } }
};
if (preflightModule.classifyAuthStatus(readyAuth, "user", 0) !== "ready") {
  errors.push("preflight did not classify ready auth");
}
if (preflightModule.classifyAuthStatus({ ...readyAuth, verified: false }, "user", 0) !== "auth_unverified") {
  errors.push("preflight did not preserve unverified auth uncertainty");
}
if (preflightModule.classifyAuthStatus({ verified: true, identities: { user: { status: "missing" } } }, "user", 0) !== "needs_auth") {
  errors.push("preflight did not classify missing user auth");
}
if (preflightModule.classifyAuthStatus({ error: { type: "network" } }, "user", 1) !== "auth_unverified") {
  errors.push("preflight treated a network failure as missing auth");
}
checks.push({ name: "preflight_auth_states", value: "ok" });

const scenarioCatalog = JSON.parse(fs.readFileSync(path.join(templateRoot, "scenarios.json"), "utf8"));
const scenarioCheckResult = spawnSync(
  process.execPath,
  [path.join(scriptDir, "render-scenarios.mjs"), "--check"],
  { encoding: "utf8" }
);
if (scenarioCheckResult.status !== 0) {
  errors.push(`scenario catalog check failed: ${scenarioCheckResult.stderr || scenarioCheckResult.stdout}`);
} else {
  const scenarioCheck = JSON.parse(scenarioCheckResult.stdout);
  checks.push({
    name: "scenario_catalog",
    value: {
      capabilities: scenarioCheck.capabilities,
      evidence_scenarios: scenarioCheck.scenarios
    }
  });
}

const publicReadme = fs.readFileSync(path.join(projectRoot, "README.md"), "utf8");
const publicCatalogStart = publicReadme.indexOf("<!-- capability-scope-matrix:start -->");
const publicCatalogEnd = publicReadme.indexOf("<!-- capability-scope-matrix:end -->");
const publicCatalog = publicCatalogStart >= 0 && publicCatalogEnd > publicCatalogStart
  ? publicReadme.slice(publicCatalogStart, publicCatalogEnd)
  : "";
const compactTableCount = (publicCatalog.match(/\| 能力 \| 能做什么 \| 所需 Scope \|/g) || []).length;
const collapsibleScopeCount = (publicCatalog.match(/<details><summary>(?:读取|写入|额外说明|无需 Feishu OAuth)/g) || []).length;
if (!publicCatalog
  || publicCatalog.includes("成熟度")
  || publicCatalog.includes("| 状态 |")
  || compactTableCount !== scenarioCatalog.categories.length
  || collapsibleScopeCount !== scenarioCatalog.capabilities.length) {
  errors.push("public README capability catalog is not using the compact grouped scope layout");
} else {
  checks.push({
    name: "readme_capability_layout",
    value: {
      grouped_tables: compactTableCount,
      collapsible_scope_rows: collapsibleScopeCount
    }
  });
}

const missingCliResult = spawnSync(
  process.execPath,
  [preflightPath, "--cli", path.join(os.tmpdir(), "missing-lark-cli-binary")],
  { encoding: "utf8" }
);
const missingCliOutput = missingCliResult.status === 0 ? JSON.parse(missingCliResult.stdout) : null;
if (missingCliResult.status !== 0
  || missingCliOutput?.status !== "missing_cli"
  || missingCliOutput?.next_action?.command !== "npx @larksuite/cli@latest install"
  || missingCliOutput?.next_action?.requires_confirmation !== true) {
  errors.push(`missing CLI guidance failed: ${missingCliResult.stderr || missingCliResult.stdout}`);
} else {
  checks.push({ name: "preflight_missing_cli_guidance", value: "ok" });
}

const temporaryWorkspace = fs.mkdtempSync(path.join(os.tmpdir(), "feishu-workspace-assistant-"));
try {
  const initResult = spawnSync(process.execPath, [path.join(scriptDir, "init-workspace.mjs"), "--target", temporaryWorkspace, "--owner-name", "Example User"], {
    encoding: "utf8"
  });
  if (initResult.status !== 0) errors.push(`workspace init failed: ${initResult.stderr || initResult.stdout}`);
  else {
    const expectedRuntimePaths = [
      "manifest.json",
      "config/profile.json",
      "config/policies.json",
      "config/routing.json",
      "config/scopes.json",
      "catalogs/assets.jsonl",
      "state/aliases.json",
      "state/open-questions.json",
      "state/capabilities.json",
      "operations/operations.jsonl",
      "schema/asset-v1.schema.json",
      "schema/operation-v1.schema.json",
      "context"
    ];
    for (const relativePath of expectedRuntimePaths) {
      if (!fs.existsSync(path.join(temporaryWorkspace, relativePath))) {
        errors.push(`workspace init missing: ${relativePath}`);
      }
    }
    const runtimeManifest = JSON.parse(fs.readFileSync(path.join(temporaryWorkspace, "manifest.json"), "utf8"));
    for (const [name, relativePath] of Object.entries(runtimeManifest.schemas || {})) {
      if (!fs.existsSync(path.join(temporaryWorkspace, relativePath))) {
        errors.push(`runtime schema missing for ${name}: ${relativePath}`);
      }
    }
    if (runtimeManifest.catalogs?.scope_registry !== "config/scopes.json") {
      errors.push("runtime manifest does not point to the scope registry");
    }
    checks.push({ name: "workspace_init", value: "ok" });
  }

  const scopePlanPath = path.join(scriptDir, "scope-plan.mjs");
  const scopeSummaryResult = spawnSync(
    process.execPath,
    [scopePlanPath, "--workspace", temporaryWorkspace, "--summary"],
    { encoding: "utf8" }
  );
  const scopeSummary = scopeSummaryResult.status === 0 ? JSON.parse(scopeSummaryResult.stdout) : null;
  if (scopeSummaryResult.status !== 0
    || scopeSummary?.summary?.routes !== 10
    || scopeSummary?.summary?.operations < 80
    || scopeSummary?.summary?.unique_total_scopes < 90) {
    errors.push(`scope registry summary failed: ${scopeSummaryResult.stderr || scopeSummaryResult.stdout}`);
  } else {
    checks.push({
      name: "scope_registry_summary",
      value: {
        routes: scopeSummary.summary.routes,
        operations: scopeSummary.summary.operations,
        unique_scopes: scopeSummary.summary.unique_total_scopes
      }
    });
  }

  const scopePlanResult = spawnSync(
    process.execPath,
    [scopePlanPath, "--workspace", temporaryWorkspace, "--operation", "calendar.event.create", "--identity", "user"],
    { encoding: "utf8" }
  );
  const scopePlan = scopePlanResult.status === 0 ? JSON.parse(scopePlanResult.stdout) : null;
  const expectedCalendarScopes = [
    "calendar:calendar.event:create",
    "calendar:calendar.event:read",
    "calendar:calendar.event:update"
  ];
  if (scopePlanResult.status !== 0
    || JSON.stringify(scopePlan?.recommended_scopes) !== JSON.stringify(expectedCalendarScopes)
    || scopePlan?.authorization?.type !== "user_oauth_incremental"
    || scopePlan?.authorization?.grant_command?.includes("--domain")) {
    errors.push(`exact scope planning failed: ${scopePlanResult.stderr || scopePlanResult.stdout}`);
  } else {
    checks.push({ name: "exact_scope_planning", value: "ok" });
  }

  const botScopePlanResult = spawnSync(
    process.execPath,
    [scopePlanPath, "--workspace", temporaryWorkspace, "--operation", "messages.send", "--identity", "bot"],
    { encoding: "utf8" }
  );
  const botScopePlan = botScopePlanResult.status === 0 ? JSON.parse(botScopePlanResult.stdout) : null;
  if (botScopePlanResult.status !== 0
    || botScopePlan?.authorization?.type !== "bot_app_scope"
    || botScopePlan?.authorization?.grant_command !== null
    || !botScopePlan?.recommended_scopes?.includes("im:message:send_as_bot")) {
    errors.push(`bot scope planning failed: ${botScopePlanResult.stderr || botScopePlanResult.stdout}`);
  } else {
    checks.push({ name: "bot_scope_planning", value: "ok" });
  }

  const offlineAccessPlanResult = spawnSync(
    process.execPath,
    [scopePlanPath, "--workspace", temporaryWorkspace, "--operation", "routines.offline_access", "--identity", "user"],
    { encoding: "utf8" }
  );
  const offlineAccessPlan = offlineAccessPlanResult.status === 0 ? JSON.parse(offlineAccessPlanResult.stdout) : null;
  if (offlineAccessPlanResult.status !== 0
    || JSON.stringify(offlineAccessPlan?.recommended_scopes) !== JSON.stringify(["offline_access"])
    || offlineAccessPlan?.authorization?.type !== "user_oauth_incremental") {
    errors.push(`offline access scope planning failed: ${offlineAccessPlanResult.stderr || offlineAccessPlanResult.stdout}`);
  } else {
    checks.push({ name: "offline_access_scope_planning", value: "ok" });
  }

  const routeScopePlanResult = spawnSync(
    process.execPath,
    [scopePlanPath, "--workspace", temporaryWorkspace, "--route", "documents", "--identity", "user"],
    { encoding: "utf8" }
  );
  const routeScopePlan = routeScopePlanResult.status === 0 ? JSON.parse(routeScopePlanResult.stdout) : null;
  if (routeScopePlanResult.status !== 0
    || routeScopePlan?.authorization?.type !== "select_exact_operation"
    || routeScopePlan?.authorization?.grant_command !== null
    || routeScopePlan?.recommended_scopes?.length !== 0
    || routeScopePlan?.candidate_scope_union?.length === 0) {
    errors.push(`route scope discovery was grantable: ${routeScopePlanResult.stderr || routeScopePlanResult.stdout}`);
  } else {
    checks.push({ name: "route_scope_no_broad_grant", value: "ok" });
  }

  const conditionalScopePlanResult = spawnSync(
    process.execPath,
    [
      scopePlanPath,
      "--workspace",
      temporaryWorkspace,
      "--operation",
      "messages.send",
      "--identity",
      "user",
      "--condition",
      "upload_resources"
    ],
    { encoding: "utf8" }
  );
  const conditionalScopePlan = conditionalScopePlanResult.status === 0
    ? JSON.parse(conditionalScopePlanResult.stdout)
    : null;
  if (conditionalScopePlanResult.status !== 0
    || !conditionalScopePlan?.recommended_scopes?.includes("im:resource")
    || conditionalScopePlan?.filters?.conditions?.length !== 1) {
    errors.push(`conditional scope planning failed: ${conditionalScopePlanResult.stderr || conditionalScopePlanResult.stdout}`);
  } else {
    checks.push({ name: "conditional_scope_planning", value: "ok" });
  }

  const routingCases = JSON.parse(fs.readFileSync(path.join(templateRoot, "routing-cases.json"), "utf8"));
  for (const testCase of routingCases) {
    const routeResult = spawnSync(process.execPath, [path.join(scriptDir, "route-intent.mjs"), "--workspace", temporaryWorkspace, testCase.input], {
      encoding: "utf8"
    });
    if (routeResult.status !== 0) {
      errors.push(`route failed for ${testCase.input}: ${routeResult.stderr || routeResult.stdout}`);
      continue;
    }
    const routed = JSON.parse(routeResult.stdout);
    if (routed.primary.id !== testCase.expected_primary) {
      errors.push(`route mismatch for ${testCase.input}: ${routed.primary.id} != ${testCase.expected_primary}`);
    }
    for (const moduleName of testCase.expected_modules || []) {
      if (!routed.composition?.modules?.includes(moduleName)) {
        errors.push(`route missing module for ${testCase.input}: ${moduleName}`);
      }
    }
    for (const skillName of testCase.expected_atomic_skills || []) {
      if (!routed.composition?.atomic_skills?.includes(skillName)) {
        errors.push(`route missing atomic skill for ${testCase.input}: ${skillName}`);
      }
    }
    if (routed.composition?.scope_planning?.required_before_remote_operation !== true
      || !Array.isArray(routed.composition?.scope_planning?.candidates)
      || routed.composition.scope_planning.candidates.length === 0) {
      errors.push(`route missing scope planning candidates for ${testCase.input}`);
    }
  }
  checks.push({ name: "routing_cases", value: routingCases.length });

  const runtimeScopeRegistry = JSON.parse(fs.readFileSync(path.join(temporaryWorkspace, "config", "scopes.json"), "utf8"));
  const operationById = new Map(runtimeScopeRegistry.operations.map((operation) => [operation.id, operation]));
  for (const scenario of scenarioCatalog.scenarios) {
    const routeResult = spawnSync(
      process.execPath,
      [path.join(scriptDir, "route-intent.mjs"), "--workspace", temporaryWorkspace, scenario.example_request],
      { encoding: "utf8" }
    );
    if (routeResult.status !== 0) {
      errors.push(`scenario route failed for ${scenario.id}: ${routeResult.stderr || routeResult.stdout}`);
      continue;
    }
    const routed = JSON.parse(routeResult.stdout);
    const matchedRoutes = new Set(routed.composition?.route_ids || []);
    const candidates = new Set((routed.composition?.scope_planning?.candidates || []).map((candidate) => candidate.id));
    if (routed.used_fallback) errors.push(`scenario route used fallback: ${scenario.id}`);
    for (const routeId of scenario.expected_routes) {
      if (!matchedRoutes.has(routeId)) errors.push(`scenario route missing ${routeId}: ${scenario.id}`);
    }
    for (const reference of scenario.operation_refs) {
      const operation = operationById.get(reference.id);
      if (operation && scenario.expected_routes.includes(operation.route) && !candidates.has(reference.id)) {
        errors.push(`scenario route missing operation candidate ${reference.id}: ${scenario.id}`);
      }
    }
  }
  checks.push({ name: "scenario_routing", value: scenarioCatalog.scenarios.length });

  const scenarioOperationIds = [...new Set(scenarioCatalog.scenarios
    .flatMap((scenario) => scenario.operation_refs.map((reference) => reference.id)))];
  for (const operationId of scenarioOperationIds) {
    const planResult = spawnSync(
      process.execPath,
      [scopePlanPath, "--workspace", temporaryWorkspace, "--operation", operationId, "--identity", scenarioCatalog.default_identity],
      { encoding: "utf8" }
    );
    if (planResult.status !== 0) {
      errors.push(`scenario scope planning failed for ${operationId}: ${planResult.stderr || planResult.stdout}`);
      continue;
    }
    const plan = JSON.parse(planResult.stdout);
    if (plan.operations?.length !== 1
      || plan.operations[0]?.id !== operationId
      || plan.authorization?.grant_command?.includes("--domain")) {
      errors.push(`scenario scope plan is not exact for ${operationId}`);
    }
  }
  checks.push({ name: "scenario_scope_planning", value: scenarioOperationIds.length });

  const exampleAsset = {
    asset_id: "lark:docx:example-document",
    type: "docx",
    title: "Example Document",
    status: "active",
    location: {
      obj_token: "example-document",
      url: "https://example.invalid/docx/example-document",
      lark_path: "Examples/Example Document"
    },
    version: {
      remote_revision: 1,
      live_verified_at: "2026-01-01T00:00:00Z"
    },
    routes: { read: "lark-doc", write: "lark-doc" },
    relations: [],
    evidence: [{ source: "validation", confidence: "high" }],
    confidence: "high",
    sensitivity: "internal"
  };
  fs.appendFileSync(path.join(temporaryWorkspace, "catalogs", "assets.jsonl"), `${JSON.stringify(exampleAsset)}\n`);
  fs.writeFileSync(
    path.join(temporaryWorkspace, "state", "aliases.json"),
    `${JSON.stringify({ version: "1.0.0", aliases: { "example": exampleAsset.asset_id } }, null, 2)}\n`
  );
  const resolveResult = spawnSync(process.execPath, [path.join(scriptDir, "resolve-asset.mjs"), "--workspace", temporaryWorkspace, "example"], {
    encoding: "utf8"
  });
  if (resolveResult.status !== 0) errors.push(`asset resolution failed: ${resolveResult.stderr || resolveResult.stdout}`);
  else if (JSON.parse(resolveResult.stdout).resolution !== "exact") errors.push("asset alias did not resolve exactly");
  else checks.push({ name: "asset_resolution", value: "ok" });

  const normalizedResolveResult = spawnSync(
    process.execPath,
    [path.join(scriptDir, "resolve-asset.mjs"), "--workspace", temporaryWorkspace, "Example-Document"],
    { encoding: "utf8" }
  );
  if (normalizedResolveResult.status !== 0 || JSON.parse(normalizedResolveResult.stdout).resolution !== "exact") {
    errors.push(`normalized asset resolution failed: ${normalizedResolveResult.stderr || normalizedResolveResult.stdout}`);
  } else {
    checks.push({ name: "asset_normalization", value: "ok" });
  }

  const legacyAsset = {
    asset_id: "lark:docx:legacy-document",
    type: "docx",
    title: "Legacy Document",
    remote_id: "legacy-document",
    remote_version: 4,
    last_verified: "2026-01-01T00:00:00Z",
    confidence: "medium"
  };
  fs.appendFileSync(path.join(temporaryWorkspace, "catalogs", "assets.jsonl"), `${JSON.stringify(legacyAsset)}\n`);
  const legacyResolveResult = spawnSync(
    process.execPath,
    [path.join(scriptDir, "resolve-asset.mjs"), "--workspace", temporaryWorkspace, "legacy-document"],
    { encoding: "utf8" }
  );
  const legacyResolved = legacyResolveResult.status === 0 ? JSON.parse(legacyResolveResult.stdout) : null;
  if (legacyResolveResult.status !== 0 || legacyResolved?.resolution !== "exact" || legacyResolved?.candidates?.[0]?.remote_version !== 4) {
    errors.push(`legacy asset resolution failed: ${legacyResolveResult.stderr || legacyResolveResult.stdout}`);
  } else {
    checks.push({ name: "legacy_asset_compatibility", value: "ok" });
  }

  const deletedAsset = {
    ...exampleAsset,
    asset_id: "lark:docx:deleted-document",
    title: "Deleted Document",
    status: "deleted",
    location: { obj_token: "deleted-document" },
    version: { remote_revision: null, live_verified_at: "2026-01-02T00:00:00Z" }
  };
  fs.appendFileSync(path.join(temporaryWorkspace, "catalogs", "assets.jsonl"), `${JSON.stringify(deletedAsset)}\n`);
  const deletedResolveResult = spawnSync(
    process.execPath,
    [path.join(scriptDir, "resolve-asset.mjs"), "--workspace", temporaryWorkspace, "deleted-document"],
    { encoding: "utf8" }
  );
  if (deletedResolveResult.status !== 0 || JSON.parse(deletedResolveResult.stdout).resolution !== "deleted") {
    errors.push(`deleted asset resolution failed: ${deletedResolveResult.stderr || deletedResolveResult.stdout}`);
  } else {
    checks.push({ name: "deleted_asset_guard", value: "ok" });
  }

  const operation = {
    asset_id: exampleAsset.asset_id,
    operation: "validate_example_update",
    result: "verified_success",
    verified_at: "2026-01-01T00:01:00Z",
    before_version: { revision: 1 },
    after_version: { revision: 2 },
    route: ["assets", "docs", "audit"],
    evidence: [{ type: "readback", reference: "example" }]
  };
  const recordResult = spawnSync(process.execPath, [path.join(scriptDir, "record-operation.mjs"), "--workspace", temporaryWorkspace], {
    input: JSON.stringify(operation),
    encoding: "utf8"
  });
  if (recordResult.status !== 0) errors.push(`operation recording failed: ${recordResult.stderr || recordResult.stdout}`);
  else {
    const lines = fs.readFileSync(path.join(temporaryWorkspace, "operations", "operations.jsonl"), "utf8").trim().split(/\r?\n/).filter(Boolean);
    if (lines.length !== 1) errors.push(`unexpected operation count: ${lines.length}`);
    else if (JSON.parse(lines[0]).completion_status !== "completed") errors.push("operation completion status was not derived");
    else checks.push({ name: "operation_recording", value: "ok" });
  }

  const unverifiedResult = spawnSync(
    process.execPath,
    [path.join(scriptDir, "record-operation.mjs"), "--workspace", temporaryWorkspace, "--validate-only"],
    {
      input: JSON.stringify({
        ...operation,
        result: "unverified",
        after_version: null,
        evidence: [{ type: "write_response", reference: "request-accepted" }]
      }),
      encoding: "utf8"
    }
  );
  if (unverifiedResult.status !== 0 || JSON.parse(unverifiedResult.stdout).entry.completion_status !== "unverified") {
    errors.push(`unverified operation validation failed: ${unverifiedResult.stderr || unverifiedResult.stdout}`);
  } else {
    checks.push({ name: "unverified_operation", value: "ok" });
  }

  const sensitiveValueResult = spawnSync(
    process.execPath,
    [path.join(scriptDir, "record-operation.mjs"), "--workspace", temporaryWorkspace, "--validate-only"],
    {
      input: JSON.stringify({
        ...operation,
        evidence: [{ type: "readback", reference: `t-${"a".repeat(24)}` }]
      }),
      encoding: "utf8"
    }
  );
  if (sensitiveValueResult.status === 0) errors.push("credential-shaped evidence value was accepted");
  else checks.push({ name: "operation_secret_guard", value: "ok" });
} finally {
  fs.rmSync(temporaryWorkspace, { recursive: true, force: true });
}

const result = {
  ok: errors.length === 0,
  skill: "feishu-workspace-assistant",
  checks,
  errors
};
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (!result.ok) process.exitCode = 1;
