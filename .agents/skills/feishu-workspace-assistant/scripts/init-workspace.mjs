import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(scriptDir, "..");
const templateRoot = path.join(skillRoot, "assets", "templates");

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const requestedTarget = valueAfter("--target") || process.env.FEISHU_ASSISTANT_HOME || ".feishu-assistant";
const ownerName = valueAfter("--owner-name") || "";
const language = valueAfter("--language") || "zh-CN";
const target = path.resolve(process.cwd(), requestedTarget);
const filesystemRoot = path.parse(target).root;
const userHome = os.homedir();

if (target === filesystemRoot || target === userHome || target === skillRoot) {
  throw new Error(`unsafe workspace target: ${target}`);
}

if (fs.existsSync(target) && fs.readdirSync(target).length > 0) {
  throw new Error(`workspace target is not empty: ${target}`);
}

const directories = [
  "config",
  "catalogs",
  "state",
  "operations",
  "drafts",
  "reports",
  "snapshots",
  "context",
  "schema"
];

for (const directory of directories) {
  fs.mkdirSync(path.join(target, directory), { recursive: true });
}

function readTemplate(name) {
  return JSON.parse(fs.readFileSync(path.join(templateRoot, name), "utf8"));
}

function writeJson(relativePath, value) {
  fs.writeFileSync(path.join(target, relativePath), `${JSON.stringify(value, null, 2)}\n`, { flag: "wx" });
}

const generatedAt = new Date().toISOString();
const manifest = readTemplate("manifest.json");
manifest.generated_at = generatedAt;

const profile = readTemplate("profile.json");
profile.owner_display_name = ownerName;
profile.language = language;

writeJson("manifest.json", manifest);
writeJson("config/profile.json", profile);
writeJson("config/policies.json", readTemplate("policies.json"));
writeJson("config/routing.json", readTemplate("routing.json"));
writeJson("config/scopes.json", readTemplate("scopes.json"));
writeJson("state/aliases.json", { version: "1.0.0", aliases: {} });
writeJson("state/open-questions.json", { version: "1.0.0", items: [] });
writeJson("state/capabilities.json", { version: "1.0.0", verified: [] });
writeJson("schema/asset-v1.schema.json", readTemplate("asset-v1.schema.json"));
writeJson("schema/operation-v1.schema.json", readTemplate("operation-v1.schema.json"));
fs.writeFileSync(path.join(target, "catalogs", "assets.jsonl"), "", { flag: "wx" });
fs.writeFileSync(path.join(target, "operations", "operations.jsonl"), "", { flag: "wx" });
fs.writeFileSync(
  path.join(target, ".gitignore"),
  [".env", ".env.*", "auth/", "secrets/", "*.token", "*.cookie", "*.log", ""].join("\n"),
  { flag: "wx" }
);

process.stdout.write(`${JSON.stringify({
  ok: true,
  workspace: target,
  generated_at: generatedAt,
  files: [
    "manifest.json",
    "config/profile.json",
    "config/policies.json",
    "config/routing.json",
    "config/scopes.json",
    "catalogs/assets.jsonl",
    "state/aliases.json",
    "state/open-questions.json",
    "state/capabilities.json",
    "schema/asset-v1.schema.json",
    "schema/operation-v1.schema.json",
    "operations/operations.jsonl"
  ]
}, null, 2)}\n`);
