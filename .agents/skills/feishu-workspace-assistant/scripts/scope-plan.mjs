import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");

function valuesAfter(flag) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== flag) continue;
    const value = process.argv[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    values.push(...value.split(",").map((item) => item.trim()).filter(Boolean));
  }
  return values;
}

function valueAfter(flag) {
  return valuesAfter(flag)[0];
}

function unique(values) {
  return [...new Set(values)].sort();
}

const workspace = path.resolve(valueAfter("--workspace") || process.env.FEISHU_ASSISTANT_HOME || ".feishu-assistant");
const explicitRegistry = valueAfter("--registry");
const runtimeRegistry = path.join(workspace, "config", "scopes.json");
const registryPath = explicitRegistry
  ? path.resolve(explicitRegistry)
  : fs.existsSync(runtimeRegistry)
    ? runtimeRegistry
    : path.join(skillRoot, "assets", "templates", "scopes.json");
const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));

function validateRegistry(value) {
  if (!value || value.schema_version !== "1.0.0" || !Array.isArray(value.operations)) {
    throw new Error("invalid scope registry");
  }
  const ids = new Set();
  for (const operation of value.operations) {
    if (!operation.id || !operation.route || !operation.label || !operation.access || !operation.adapter) {
      throw new Error(`invalid scope operation: ${JSON.stringify(operation)}`);
    }
    if (ids.has(operation.id)) throw new Error(`duplicate scope operation id: ${operation.id}`);
    ids.add(operation.id);
    if (!Array.isArray(operation.identities) || operation.identities.length === 0) {
      throw new Error(`missing identities for scope operation: ${operation.id}`);
    }
    if (!Array.isArray(operation.scopes) && !operation.scope_sets) {
      throw new Error(`missing scopes for scope operation: ${operation.id}`);
    }
    for (const scope of [
      ...(operation.scopes || []),
      ...Object.values(operation.scope_sets || {}).flat(),
      ...(operation.conditional_scopes || []).flatMap((entry) => entry.scopes || [])
    ]) {
      if (typeof scope !== "string" || (!scope.includes(":") && scope !== "offline_access")) {
        throw new Error(`invalid scope in ${operation.id}: ${scope}`);
      }
    }
    const conditionIds = new Set();
    for (const condition of operation.conditional_scopes || []) {
      if (!condition.id || !condition.when || !Array.isArray(condition.scopes) || condition.scopes.length === 0) {
        throw new Error(`invalid conditional scope in ${operation.id}`);
      }
      if (conditionIds.has(condition.id)) {
        throw new Error(`duplicate conditional scope id in ${operation.id}: ${condition.id}`);
      }
      conditionIds.add(condition.id);
    }
  }
}

validateRegistry(registry);

function scopesFor(operation, identity) {
  return operation.scope_sets?.[identity] || operation.scopes || [];
}

function registrySummary() {
  const staticScopes = unique(registry.operations.flatMap((operation) => [
    ...(operation.scopes || []),
    ...Object.values(operation.scope_sets || {}).flat()
  ]));
  const conditionalScopes = unique(registry.operations.flatMap((operation) =>
    (operation.conditional_scopes || []).flatMap((entry) => entry.scopes || [])));
  const routeNames = unique(registry.operations.map((operation) => operation.route));
  const accessNames = unique(registry.operations.map((operation) => operation.access));
  const byRoute = Object.fromEntries(routeNames.map((route) => {
    const operations = registry.operations.filter((operation) => operation.route === route);
    return [route, {
      operations: operations.length,
      unique_scopes: unique(operations.flatMap((operation) => [
        ...(operation.scopes || []),
        ...Object.values(operation.scope_sets || {}).flat(),
        ...(operation.conditional_scopes || []).flatMap((entry) => entry.scopes || [])
      ])).length
    }];
  }));
  const byAccess = Object.fromEntries(accessNames.map((access) => [
    access,
    registry.operations.filter((operation) => operation.access === access).length
  ]));
  return {
    routes: routeNames.length,
    operations: registry.operations.length,
    unique_static_scopes: staticScopes.length,
    unique_conditional_scopes: conditionalScopes.length,
    unique_total_scopes: unique([...staticScopes, ...conditionalScopes]).length,
    by_route: byRoute,
    by_access: byAccess
  };
}

const requestedRoutes = valuesAfter("--route");
const requestedOperations = valuesAfter("--operation");
const requestedAccess = valuesAfter("--access");
const requestedConditions = valuesAfter("--condition");
const identity = valueAfter("--identity") || "user";
if (process.argv.includes("--include-conditional")) {
  throw new Error("--include-conditional is too broad; select exact condition IDs with --condition");
}
const summaryOnly = process.argv.includes("--summary") || (
  requestedRoutes.length === 0 && requestedOperations.length === 0 && requestedAccess.length === 0
);

if (!new Set(["user", "bot"]).has(identity)) throw new Error("identity must be user or bot");

const summary = registrySummary();
if (summaryOnly) {
  process.stdout.write(`${JSON.stringify({
    ok: true,
    registry: path.relative(process.cwd(), registryPath) || path.basename(registryPath),
    schema_version: registry.schema_version,
    catalog_version: registry.catalog_version,
    source_cli_version: registry.source_cli_version,
    summary,
    policy: registry.grant_policy
  }, null, 2)}\n`);
  process.exit(0);
}

const knownRoutes = new Set(registry.operations.map((operation) => operation.route));
const knownOperations = new Set(registry.operations.map((operation) => operation.id));
const knownAccess = new Set(registry.operations.map((operation) => operation.access));
for (const route of requestedRoutes) {
  if (!knownRoutes.has(route)) throw new Error(`unknown route: ${route}`);
}
for (const operation of requestedOperations) {
  if (!knownOperations.has(operation)) throw new Error(`unknown operation: ${operation}`);
}
for (const access of requestedAccess) {
  if (!knownAccess.has(access)) throw new Error(`unknown access level: ${access}`);
}

const matched = registry.operations.filter((operation) => {
  if (requestedRoutes.length > 0 && !requestedRoutes.includes(operation.route)) return false;
  if (requestedOperations.length > 0 && !requestedOperations.includes(operation.id)) return false;
  if (requestedAccess.length > 0 && !requestedAccess.includes(operation.access)) return false;
  return true;
});
const supported = matched.filter((operation) => operation.identities.includes(identity));
const unsupported = matched.filter((operation) => !operation.identities.includes(identity));
const staticScopes = unique(supported.flatMap((operation) => scopesFor(operation, identity)));
const conditional = supported.flatMap((operation) => (operation.conditional_scopes || []).map((entry) => ({
  operation_id: operation.id,
  id: entry.id,
  when: entry.when,
  scopes: entry.scopes
})));
if (requestedConditions.length > 0 && requestedOperations.length === 0) {
  throw new Error("--condition requires an explicit --operation");
}
const knownConditions = new Set(conditional.map((entry) => entry.id));
for (const condition of requestedConditions) {
  if (!knownConditions.has(condition)) throw new Error(`unknown condition for selected operation: ${condition}`);
}
const selectedConditionalScopes = unique(conditional
  .filter((entry) => requestedConditions.includes(entry.id))
  .flatMap((entry) => entry.scopes));
const candidateScopeUnion = unique([...staticScopes, ...selectedConditionalScopes]);
const exactOperationSelection = requestedOperations.length > 0;
const recommendedScopes = exactOperationSelection ? candidateScopeUnion : [];
const dynamic = supported.filter((operation) => ["dynamic", "provider-auth", "local"].includes(operation.access));
const quotedScopes = recommendedScopes.join(" ");

const authorization = !exactOperationSelection
  ? {
      type: "select_exact_operation",
      check_command: null,
      grant_command: null,
      instruction: "Route and access queries are discovery views. Select one or more explicit operation IDs before checking or granting scopes."
    }
  : recommendedScopes.length === 0
  ? {
      type: dynamic.length > 0 ? "operation-specific" : "none",
      instruction: dynamic.map((operation) => operation.authorization_note).filter(Boolean)
    }
  : identity === "user"
    ? {
        type: "user_oauth_incremental",
        check_command: `lark-cli auth check --scope "${quotedScopes}" --json`,
        grant_command: `lark-cli auth login --scope "${quotedScopes}" --no-wait --json`,
        requires_confirmation: true,
        requires_qrcode: true
      }
    : {
        type: "bot_app_scope",
        check_command: `lark-cli auth check --scope "${quotedScopes}" --json`,
        grant_command: null,
        requires_confirmation: true,
        instruction: "Enable only these app scopes in the developer console, then verify again. Do not run user auth login."
      };

process.stdout.write(`${JSON.stringify({
  ok: true,
  registry: path.relative(process.cwd(), registryPath) || path.basename(registryPath),
  catalog_version: registry.catalog_version,
  source_cli_version: registry.source_cli_version,
  identity,
  filters: {
    routes: requestedRoutes,
    operations: requestedOperations,
    access: requestedAccess,
    conditions: requestedConditions
  },
  operations: supported.map((operation) => ({
    id: operation.id,
    route: operation.route,
    label: operation.label,
    access: operation.access,
    adapter: operation.adapter,
    scopes: scopesFor(operation, identity),
    conditional_scopes: operation.conditional_scopes || [],
    authorization_note: operation.authorization_note || null,
    verify_command: operation.verify_command
  })),
  unsupported_identity: unsupported.map((operation) => ({
    id: operation.id,
    supported_identities: operation.identities
  })),
  recommended_scopes: recommendedScopes,
  candidate_scope_union: exactOperationSelection ? [] : candidateScopeUnion,
  conditional_scopes: conditional,
  authorization,
  runtime_authority: {
    required: true,
    instruction: "Before authorization and execution, read the current atomic Skill or lark-cli schema. A runtime missing_scopes response overrides this catalog."
  }
}, null, 2)}\n`);
