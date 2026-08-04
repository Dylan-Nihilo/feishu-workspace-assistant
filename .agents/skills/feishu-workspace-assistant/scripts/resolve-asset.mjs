import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
let workspaceArg;
let limit = 10;
const queryParts = [];
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--workspace") {
    workspaceArg = args[index + 1];
    index += 1;
  } else if (args[index] === "--limit") {
    limit = Number(args[index + 1]);
    index += 1;
  } else {
    queryParts.push(args[index]);
  }
}

if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
  throw new Error("limit must be an integer between 1 and 100");
}

const workspace = path.resolve(workspaceArg || process.env.FEISHU_ASSISTANT_HOME || ".feishu-assistant");
const query = queryParts.join(" ").trim();
if (!query) throw new Error("missing asset query");

function resolveInsideWorkspace(relativePath, label) {
  const resolved = path.resolve(workspace, relativePath);
  const relative = path.relative(workspace, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`${label} must stay inside the runtime workspace`);
  }
  return resolved;
}

const manifest = JSON.parse(fs.readFileSync(path.join(workspace, "manifest.json"), "utf8"));
const catalogPath = resolveInsideWorkspace(manifest.catalogs.assets, "assets catalog");
const aliasesPath = resolveInsideWorkspace(manifest.catalogs.aliases, "aliases catalog");
const aliasDocument = fs.existsSync(aliasesPath) ? JSON.parse(fs.readFileSync(aliasesPath, "utf8")) : {};
const records = fs.readFileSync(catalogPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new Error(`invalid asset catalog JSON at line ${index + 1}: ${error.message}`);
    }
  });

const normalize = (value) => String(value || "")
  .normalize("NFKC")
  .toLocaleLowerCase()
  .replace(/[\s\p{P}\p{S}]+/gu, "");

const aliases = new Map();
for (const [alias, assetId] of Object.entries(aliasDocument.aliases || {})) {
  aliases.set(normalize(alias), assetId);
}
for (const group of [aliasDocument.documents, aliasDocument.projects]) {
  for (const entry of group || []) {
    for (const alias of entry.aliases || [entry.alias]) {
      if (alias) aliases.set(normalize(alias), entry.asset_id);
    }
  }
}

const needle = normalize(query);
const urlTokenMatch = query.match(/\/(?:wiki|docx|base|sheets?|file)\/([A-Za-z0-9]+)/i);
const queryToken = normalize(urlTokenMatch?.[1] || query);
const aliasTarget = aliases.get(needle);

function valuesOf(asset) {
  const location = asset.location || {};
  return {
    type: asset.type || asset.asset_type,
    title: String(asset.title || ""),
    urls: [asset.remote_url, location.url].filter(Boolean),
    remoteIds: [
      asset.remote_id,
      location.obj_token,
      location.node_token,
      location.document_id,
      location.project_key,
      location.work_item_id
    ].filter(Boolean),
    paths: [location.lark_path, location.path].filter(Boolean),
    remoteVersion: asset.remote_version
      ?? asset.version?.remote_revision
      ?? asset.version?.updated_at
      ?? asset.version?.schema_version
      ?? asset.version,
    lastVerified: asset.last_verified
      ?? asset.version?.live_verified_at
      ?? asset.version?.verified_at,
    confidence: asset.confidence ?? asset.evidence?.[0]?.confidence
  };
}

const scored = records.map((asset) => {
  const values = valuesOf(asset);
  const title = normalize(values.title);
  const urls = values.urls.map(normalize);
  const remoteIds = values.remoteIds.map(normalize);
  const paths = values.paths.map(normalize);
  let score = 0;
  let reason = "";

  if (aliasTarget && asset.asset_id === aliasTarget) {
    [score, reason] = [1030, "exact_alias"];
  } else if (normalize(asset.asset_id) === needle) {
    [score, reason] = [1020, "exact_asset_id"];
  } else if (urls.includes(needle)) {
    [score, reason] = [1010, "exact_url"];
  } else if (remoteIds.includes(queryToken)) {
    [score, reason] = [1000, "exact_remote_id"];
  } else if (title && title === needle) {
    [score, reason] = [950, "exact_title"];
  } else if (title && title.includes(needle)) {
    [score, reason] = [700 + Math.round((needle.length / title.length) * 100), "title_contains_query"];
  } else if (title.length >= 4 && needle.includes(title)) {
    [score, reason] = [650, "query_contains_title"];
  } else if (paths.some((entry) => entry.includes(needle))) {
    [score, reason] = [550, "path_contains_query"];
  }

  return { asset, values, score, reason };
}).filter((entry) => entry.score > 0)
  .sort((left, right) => right.score - left.score || left.values.title.localeCompare(right.values.title));

const candidates = scored.slice(0, limit);
const uniqueExact = candidates.length > 0
  && candidates[0].score >= 925
  && (candidates.length === 1 || candidates[0].score > candidates[1].score);
const resolution = candidates.length === 0
  ? "not_found"
  : uniqueExact && candidates[0].asset.status === "deleted"
    ? "deleted"
    : uniqueExact
      ? "exact"
      : "ambiguous";

process.stdout.write(`${JSON.stringify({
  query,
  resolution,
  candidates: candidates.map(({ asset, values, score, reason }) => ({
    asset_id: asset.asset_id,
    type: values.type,
    title: values.title,
    status: asset.status || "unknown",
    remote_version: values.remoteVersion,
    last_verified: values.lastVerified,
    confidence: values.confidence,
    score,
    reason
  }))
}, null, 2)}\n`);
