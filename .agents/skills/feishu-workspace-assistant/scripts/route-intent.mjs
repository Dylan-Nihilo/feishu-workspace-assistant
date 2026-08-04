import fs from "node:fs";
import path from "node:path";

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const workspace = path.resolve(valueAfter("--workspace") || process.env.FEISHU_ASSISTANT_HOME || ".feishu-assistant");
const consumed = new Set();
for (const flag of ["--workspace"]) {
  const index = process.argv.indexOf(flag);
  if (index >= 0) {
    consumed.add(index);
    consumed.add(index + 1);
  }
}
const query = process.argv.slice(2).filter((_, index) => !consumed.has(index + 2)).join(" ").trim();
if (!query) throw new Error("missing intent text");

const routingPath = path.join(workspace, "config", "routing.json");
const routing = JSON.parse(fs.readFileSync(routingPath, "utf8"));
const scopesPath = path.join(workspace, "config", "scopes.json");
const scopeRegistry = fs.existsSync(scopesPath)
  ? JSON.parse(fs.readFileSync(scopesPath, "utf8"))
  : { operations: [] };
const normalized = query.toLocaleLowerCase();
const matches = routing.rules
  .filter((rule) => rule.keywords.some((keyword) => normalized.includes(String(keyword).toLocaleLowerCase())))
  .sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id));

const primary = matches[0] || routing.fallback;
const selectedRoutes = matches.length > 0 ? matches : [routing.fallback];
const moduleOrder = ["router", "assets", "docs", "projects", "routines", "audit"];
const moduleRank = (moduleName) => {
  const index = moduleOrder.indexOf(moduleName);
  return index === -1 ? moduleOrder.length : index;
};
const modules = [...new Set(selectedRoutes.flatMap((route) => route.modules || []))]
  .sort((left, right) => moduleRank(left) - moduleRank(right));
const atomicSkills = [...new Set(selectedRoutes.flatMap((route) => route.atomic_skills || []))];
const selectedRouteIds = selectedRoutes.map((route) => route.id);
const scopeCandidates = scopeRegistry.operations
  .filter((operation) => selectedRouteIds.includes(operation.route))
  .map((operation) => ({
    id: operation.id,
    label: operation.label,
    access: operation.access,
    adapter: operation.adapter,
    identities: operation.identities
  }));
const composition = {
  route_ids: selectedRouteIds,
  modules,
  atomic_skills: atomicSkills,
  optional_atomic_skills: [...new Set(selectedRoutes
    .filter((route) => route.optional)
    .flatMap((route) => route.atomic_skills || []))],
  risk_level: matches.some((route) => route.id === "governance") ? "L3" : "dynamic",
  stages: [
    "resolve",
    "read_current_state",
    "plan",
    "authorize",
    "write",
    "read_back",
    "register",
    "record"
  ],
  scope_planning: {
    required_before_remote_operation: true,
    exact_operation_selection_required: true,
    candidates: scopeCandidates,
    command_template: "node scripts/scope-plan.mjs --workspace <path> --operation <operation-id> --identity <user|bot>",
    instruction: "Select only the exact operation needed. Never authorize the union of an entire route for convenience."
  }
};
process.stdout.write(`${JSON.stringify({
  ok: true,
  query,
  primary,
  matches,
  composition,
  used_fallback: matches.length === 0
}, null, 2)}\n`);
