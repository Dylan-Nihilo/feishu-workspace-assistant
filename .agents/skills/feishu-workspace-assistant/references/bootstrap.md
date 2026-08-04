# Bootstrap and portability

## Prerequisites

- Node.js 20 or later with npm/npx is required for the bundled scripts and guided installation.
- `lark-cli` is required for Feishu/Lark operations, but it does not need to be preinstalled.
- The atomic `lark-*` Skills required by the active request must be available.
- `meegle` is optional. If it is absent, disable the project route instead of blocking unrelated domains.

## First-run preflight

Run before initializing runtime state or handling a remote request:

```bash
node scripts/preflight.mjs --identity user
```

Use `--identity bot` only when the user explicitly requested a bot-owned resource or bot execution. The script returns sanitized JSON and never prints app configuration, tokens, user identifiers, scopes, device codes, or authorization URLs.

| Status | Required action |
|---|---|
| `missing_cli` | Explain that the official CLI and atomic Skills will be installed. Obtain confirmation, then run `npx @larksuite/cli@latest install` without an interactive TTY. Rerun preflight. |
| `cli_unhealthy` | Run the returned diagnostic or reinstall action; do not continue to auth. |
| `needs_config` | Outside embedded Agent workspaces, start `lark-cli config init --new` in the background after confirmation and forward its opaque URL plus QR code. In OpenClaw/Hermes/Lark Channel, use the returned `config bind` template and confirm the identity policy instead. |
| `needs_auth` | Determine the active request's exact scope, then use the returned split-flow command template. Do not use `--domain all` or `--recommend`. |
| `auth_unverified` | Check connectivity and retry live verification. Do not assume reauthorization is required. |
| `ready` | Continue to target resolution and exact-scope checking. |

Installation is an external machine change and requires user confirmation. The official installer must run non-interactively in Agent workflows so it installs the CLI and `lark-*` Skills without starting its broad interactive authorization step.

## Runtime workspace

The distributable Skill and per-user state are separate. Resolve the state directory in this order:

1. A path explicitly supplied by the user.
2. `FEISHU_ASSISTANT_HOME`.
3. `.feishu-assistant` under the current project.

Initialize a new empty workspace from the Skill directory:

```bash
node scripts/init-workspace.mjs --target <workspace-path> --owner-name "<display-name>"
```

The initializer refuses to overwrite a non-empty target. Never initialize `/`, a home directory, or the Skill package directory itself.

The initialized workspace includes empty asset and operation catalogs, JSON schemas, capability verification metadata, policies, routing, aliases, open questions, and artifact directories. It never imports another user's runtime state.

## Per-user authentication

Authentication is never copied from the Skill author or another user.

1. Read the installed `lark-shared` Skill. The guided installer installs the atomic Skills when they are absent.
2. Run `lark-cli auth status --json --verify`.
3. Select the exact operation ID from the runtime scope registry and run `scripts/scope-plan.mjs`.
4. Read the current atomic Skill or schema and reconcile it with the planned scopes; runtime `missing_scopes` is authoritative.
5. Explain every scope and its read/write level before starting authorization.
6. Use the split authorization flow when interactive authorization is needed.
7. Keep tokens in the CLI credential store. Runtime files may record capability names and verification timestamps, but never credentials.

For cloud runners, use the platform secret store and a documented refresh-token rotation strategy. Do not commit encrypted or plaintext credentials to the Skill repository.

## Team distribution

Share the Skill package, not a populated runtime workspace. Each teammate should:

1. Install or clone the same Skill version.
2. Initialize a separate runtime workspace.
3. Authenticate with their own Feishu/Lark identity.
4. Discover and register only assets they are allowed to access.
5. Define their own standing approvals.

This prevents asset IDs, aliases, approvals, and OAuth state from crossing user boundaries.
