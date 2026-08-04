import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const workspace = path.resolve(valueAfter("--workspace") || process.env.FEISHU_ASSISTANT_HOME || ".feishu-assistant");
const validateOnly = process.argv.includes("--validate-only");
const raw = await new Promise((resolve) => {
  let data = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => { data += chunk; });
  process.stdin.on("end", () => resolve(data));
});
const payload = JSON.parse(raw);

const required = [
  "asset_id",
  "operation",
  "result",
  "verified_at",
  "before_version",
  "after_version",
  "route",
  "evidence"
];
const missing = required.filter((field) => !(field in payload));
if (missing.length > 0) throw new Error(`missing required fields: ${missing.join(", ")}`);
if (!Array.isArray(payload.route) || payload.route.length === 0) {
  throw new Error("route must be a non-empty array");
}
if (!Array.isArray(payload.evidence) || payload.evidence.length === 0) {
  throw new Error("evidence must be a non-empty array");
}
if (typeof payload.asset_id !== "string" || payload.asset_id.trim() === "") {
  throw new Error("asset_id must be a non-empty string");
}
if (typeof payload.operation !== "string" || payload.operation.trim() === "") {
  throw new Error("operation must be a non-empty string");
}
if (typeof payload.verified_at !== "string" || Number.isNaN(Date.parse(payload.verified_at))) {
  throw new Error("verified_at must be an ISO date-time string");
}
if (payload.result === "unverified" && payload.after_version !== null) {
  throw new Error("unverified operations must use a null after_version");
}
if (["verified_success", "partial"].includes(payload.result) && payload.after_version === null) {
  throw new Error(`${payload.result} operations must include an after_version`);
}

const allowedResults = new Map([
  ["verified_success", "completed"],
  ["verified_failure", "blocked"],
  ["partial", "partial"],
  ["unverified", "unverified"]
]);
if (!allowedResults.has(payload.result)) {
  throw new Error(`invalid result: ${payload.result}`);
}

const forbiddenKey = /access[_-]?token|refresh[_-]?token|device[_-]?code|verification[_-]?(url|uri)|app[_-]?secret|cookie|password|private[_-]?key|user[_-]?key/i;
const forbiddenValues = [
  { label: "access-token shaped value", pattern: /\b(?:u|t)-[A-Za-z0-9_-]{20,}\b/ },
  { label: "app-id shaped value", pattern: /\bcli_[a-z0-9]{12,}\b/i },
  { label: "authorization value", pattern: /\bBearer\s+[A-Za-z0-9._~+/-]{16,}={0,2}\b/i },
  { label: "personal email address", pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { label: "authorization URL", pattern: /https?:\/\/\S*(?:oauth|device[_-]?code|verification[_-]?(?:url|uri))\S*/i }
];
function inspect(value, prefix = "") {
  if (typeof value === "string") {
    for (const rule of forbiddenValues) {
      if (rule.pattern.test(value)) throw new Error(`forbidden ${rule.label}: ${prefix || "payload"}`);
    }
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const current = prefix ? `${prefix}.${key}` : key;
    if (forbiddenKey.test(key)) throw new Error(`forbidden credential field: ${current}`);
    inspect(child, current);
  }
}
inspect(payload);

const entry = {
  ...payload,
  operation_id: payload.operation_id || `op_${crypto.randomUUID()}`,
  recorded_at: new Date().toISOString(),
  completion_status: allowedResults.get(payload.result)
};

if (!validateOnly) {
  const manifest = JSON.parse(fs.readFileSync(path.join(workspace, "manifest.json"), "utf8"));
  const operationPath = path.resolve(workspace, manifest.catalogs.operations);
  const relativeOperationPath = path.relative(workspace, operationPath);
  if (relativeOperationPath.startsWith("..") || path.isAbsolute(relativeOperationPath)) {
    throw new Error("operations catalog must stay inside the runtime workspace");
  }
  fs.appendFileSync(operationPath, `${JSON.stringify(entry)}\n`);
}

process.stdout.write(`${JSON.stringify({ ok: true, validate_only: validateOnly, entry }, null, 2)}\n`);
