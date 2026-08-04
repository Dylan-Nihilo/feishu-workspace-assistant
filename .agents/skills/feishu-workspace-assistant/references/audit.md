# Audit module

## Auth guard

1. Verify the active identity with the provider's current auth command.
2. Select an exact operation ID from `config/scopes.json` and run `scripts/scope-plan.mjs` for the active identity.
3. Read the current atomic Skill or schema to verify the plan; the current command metadata and runtime `missing_scopes` response override the local registry.
4. Check only those scopes before the business command.
5. If missing, explain every scope, purpose, identity, and read/write level before starting authorization.
6. Never authorize a whole route, routine, or broad domain merely for convenience.

## Risk levels

| Level | Examples | Gate |
|---|---|---|
| L0 | Local manifest read, auth status | Automatic |
| L1 | Targeted remote reads | Automatic with minimal scope |
| L2 | Create or update one bounded object | Explicit confirmation or valid standing approval |
| L3 | Delete, permission, owner transfer, bulk change, publish, external send | Explicit second confirmation; no standing-approval bypass |

## Operation preview

Before a write, show:

- stable asset ID and remote target;
- identity and execution channel;
- before version;
- exact fields or blocks to change;
- impact scope and reversibility;
- concurrency or idempotency guard;
- readback command;
- runtime artifact location.

One confirmation covers only the listed targets and changes.

## Standing approvals

A standing approval must include an ID, requester, grant and expiry times, schedule or trigger, exact asset IDs, allowed actions and fields, maximum batch size, and constraints. It cannot authorize L3 operations.

## Verification and recording

After execution:

1. Read the same remote object and affected fields.
2. Capture the verified after version.
3. Compare expected and actual values.
4. Update the affected asset metadata.
5. Pipe a JSON payload to `scripts/record-operation.mjs`.

Required payload fields are `asset_id`, `operation`, `result`, `verified_at`, `before_version`, `after_version`, `route`, and `evidence`. `route` and `evidence` are non-empty arrays. Allowed results are `verified_success`, `verified_failure`, `partial`, and `unverified`; the recorder derives the corresponding completion status.

Use `unverified` with `after_version: null` when a write command was accepted but the remote object could not be read back. Record that uncertainty, then repair the readback and local registration without replaying the remote write.

The recorder rejects credential-like field names and credential-shaped values. Evidence should reference commands, revisions, IDs, hashes, or snapshot paths without embedding sensitive content.
