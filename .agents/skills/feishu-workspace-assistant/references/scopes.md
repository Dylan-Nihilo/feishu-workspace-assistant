# Scope registry and authorization planning

## Purpose

`config/scopes.json` is the machine-readable mapping from user-facing operations to the minimum Feishu/Lark OAuth scopes needed by the complete assistant workflow. It includes write-before-read and write-after-readback scopes, not only the scope on the mutating endpoint.

The registry is a planning baseline, not permanent proof. Atomic Skills and `lark-cli schema` are versioned independently, so the current command metadata and a runtime `missing_scopes` response remain authoritative.

## Query the catalog

Show the current catalog counts:

```bash
node scripts/scope-plan.mjs --workspace <workspace-path> --summary
```

Plan one exact operation:

```bash
node scripts/scope-plan.mjs \
  --workspace <workspace-path> \
  --operation calendar.event.create \
  --identity user
```

List candidate operations for a route without granting anything:

```bash
node scripts/scope-plan.mjs \
  --workspace <workspace-path> \
  --route documents \
  --identity user
```

Route-level output is a discovery view. Do not authorize its combined scope set. Select an exact `operation.id`, rerun the planner, explain the resulting scopes, then check only that set.

Conditional scopes are excluded by default. Select only the condition that is actually true by its ID:

```bash
node scripts/scope-plan.mjs \
  --workspace <workspace-path> \
  --operation messages.send \
  --identity user \
  --condition upload_resources
```

## Authorization flow

1. Route the request and select an exact operation ID.
2. Run `scope-plan.mjs` for the chosen identity.
3. Read the matching atomic Skill or run the returned schema/help verification command.
4. Explain every requested scope, its purpose, and its read/write level.
5. Run the returned `auth check` command.
6. For user identity, start the returned exact-scope split flow after confirmation.
7. For bot identity, enable the exact app scopes in the developer console; never run user `auth login`.
8. Execute only after the live check succeeds.

Feishu authorization has two layers: the app must have the scope enabled, and a user token must also include the scope. An OAuth scope does not grant access to a specific document, calendar, chat, Base, or project; resource authority is checked separately.

## Registry maintenance

- Add an operation when the public assistant exposes a new user-facing capability.
- Prefer fine-grained scopes over broad domain scopes.
- For write operations, include the scopes required for current-state read and post-write readback.
- Put flag-dependent permissions in `conditional_scopes` with a precise condition.
- Use `scope_sets` when user and bot identities need different permissions.
- Use an empty scope list plus `authorization_note` for local, dynamic, or provider-specific authorization.
- Update `source_cli_version` after verifying entries against the installed CLI metadata.
- Never add tokens, app IDs, user IDs, authorization URLs, or organization-specific resource IDs.

`--domain all` and `--recommend` are prohibited in this Skill. A route or routine is never a valid reason to pre-authorize all of its possible scopes.
