# Asset module

## Runtime model

The runtime `manifest.json` points to the catalogs, state files, and schemas. `catalogs/assets.jsonl` contains one JSON object per asset. Canonical fields:

| Field | Meaning |
|---|---|
| `asset_id` | Stable local identifier such as `lark:docx:<token>` |
| `type` | `docx`, `wiki`, `base`, `calendar`, `task`, `project`, or another explicit type |
| `title` | Last verified display title |
| `status` | Lifecycle state; `active`, `deleted`, and `unknown` are common portable values |
| `location` | Safe remote IDs, canonical URL, or navigation path |
| `version` | Revision, update time, schema hash, and live verification time |
| `routes` | Read/write adapter hints; never credentials or frozen CLI syntax |
| `relations` | Verified related asset IDs |
| `evidence` | Minimal provenance and verification references |
| `confidence` | `high`, `medium`, or `low` |
| `sensitivity` | `public`, `internal`, `private`, or `restricted` |

The resolver also reads legacy flat fields such as `remote_id`, `remote_url`, `remote_version`, and `last_verified` so existing generic runtimes can migrate without a flag day.

Do not store credentials, message bodies, transcripts, or full document bodies.

## Resolution

Use `scripts/resolve-asset.mjs --workspace <path> "<query>"`.

- `exact`: one exact ID, remote ID, title, URL, or approved alias match.
- `ambiguous`: more than one plausible candidate; show candidates and stop writes.
- `deleted`: one exact candidate is known to be deleted; retain historical identity and stop remote writes.
- `not_found`: no candidate; perform only targeted discovery allowed by current scopes.

Fuzzy matches are suggestions, not authorization to write. Add an alias only after the user confirms which asset it means.

## Freshness

- Authentication and current permissions are never considered cached facts.
- Calendar, tasks, messages, meeting status, and project status must be read live for each request.
- Document revisions and project schemas must be refreshed before writes.
- Stable IDs and verified relationships may be cached until a command fails or the asset moves.

## Registration

After a verified write, update only the affected asset metadata and version. If registration fails after the remote write succeeds, mark the operation `partial` and repair local state without repeating the remote change.
