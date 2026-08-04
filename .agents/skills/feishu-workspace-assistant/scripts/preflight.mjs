import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const identity = valueAfter("--identity") || "user";
const cliCommand = valueAfter("--cli") || "lark-cli";
if (!new Set(["user", "bot"]).has(identity)) {
  throw new Error("identity must be user or bot");
}

const stableEnv = {
  ...process.env,
  LARKSUITE_CLI_NO_UPDATE_NOTIFIER: "1",
  LARKSUITE_CLI_NO_SKILLS_NOTIFIER: "1"
};

function run(command, args, timeout = 15_000) {
  return spawnSync(command, args, {
    encoding: "utf8",
    env: stableEnv,
    timeout,
    windowsHide: true,
    maxBuffer: 1024 * 1024
  });
}

function parseJson(result) {
  for (const raw of [result.stdout, result.stderr]) {
    if (!raw || !raw.trim()) continue;
    try {
      return JSON.parse(raw);
    } catch {
      // Ignore non-JSON CLI text. Raw output is never forwarded by preflight.
    }
  }
  return null;
}

function checkMap(doctor) {
  return new Map((doctor?.checks || []).map((check) => [
    check.name || check.id || check.check,
    check.status || (check.ok === true ? "pass" : check.ok === false ? "fail" : "unknown")
  ]));
}

export function classifyDoctor(doctor) {
  const checks = checkMap(doctor);
  if (checks.get("config_file") === "fail" || checks.get("app_resolved") === "fail") {
    return "needs_config";
  }
  if (checks.get("config_file") === "pass" && checks.get("app_resolved") === "pass") {
    return "configured";
  }
  return doctor?.error?.type === "config" ? "needs_config" : "unknown";
}

export function classifyAuthStatus(auth, requestedIdentity, exitCode = 0) {
  if (auth?.error?.type === "config" || auth?.error?.subtype === "not_configured") {
    return "needs_config";
  }
  if (["network", "transport", "timeout"].includes(auth?.error?.type)) {
    return "auth_unverified";
  }

  const state = auth?.identities?.[requestedIdentity];
  const ready = state?.status === "ready";
  const tokenValid = !state?.tokenStatus || state.tokenStatus === "valid";
  if (exitCode === 0 && ready && tokenValid && auth?.verified === true) {
    return "ready";
  }
  if (exitCode === 0 && ready && tokenValid) {
    return "auth_unverified";
  }
  return "needs_auth";
}

function installAction(npxAvailable) {
  if (!npxAvailable) {
    return {
      id: "install_node_npm",
      requires_confirmation: true,
      instruction: "Install Node.js 20 or later with npm/npx, then rerun preflight.",
      reference: "https://nodejs.org/"
    };
  }
  return {
    id: "install_lark_cli",
    requires_confirmation: true,
    command: "npx @larksuite/cli@latest install",
    execution_mode: "non_interactive",
    installs: ["lark-cli", "atomic lark-* Skills"],
    verify_command: "lark-cli --version",
    instruction: "Run without an interactive TTY so installation cannot start broad authorization. Rerun preflight after installation."
  };
}

function detectedAgentSource() {
  if (process.env.OPENCLAW_HOME) return "openclaw";
  if (process.env.HERMES_HOME) return "hermes";
  if (process.env.LARK_CHANNEL) return "lark-channel";
  return null;
}

export function configAction(requestedIdentity, source = detectedAgentSource()) {
  if (source) {
    return {
      id: "bind_lark_app",
      requires_confirmation: true,
      command_template: `lark-cli config bind --source ${source}${source === "openclaw" ? " --app-id \"<app-id>\"" : ""} --identity ${requestedIdentity === "user" ? "user-default" : "bot-only"}`,
      identity_policy: requestedIdentity === "user" ? "user-default" : "bot-only",
      user_action_required: true,
      instruction: "Confirm both the app binding and identity policy. Default to bot-only if the user is unsure; do not force config init inside an Agent workspace."
    };
  }
  return {
    id: "configure_lark_app",
    requires_confirmation: true,
    command: "lark-cli config init --new",
    execution_mode: "background",
    user_action_required: true,
    requires_qrcode: true,
    instruction: "Forward the opaque verification URL and its QR code to the user. Do not persist the URL or any device code."
  };
}

function authAction(requestedIdentity) {
  if (requestedIdentity === "bot") {
    return {
      id: "verify_bot_configuration",
      requires_confirmation: false,
      instruction: "Bot identity is not ready. Inspect the exact command's bot scopes and current app configuration; do not run user auth login."
    };
  }
  return {
    id: "authorize_exact_scope",
    requires_confirmation: true,
    scope_plan_command_template: "node scripts/scope-plan.mjs --workspace <path> --operation <operation-id> --identity user",
    command_template: "lark-cli auth login --scope \"<exact-scope>\" --no-wait --json",
    execution_mode: "split_flow",
    user_action_required: true,
    requires_qrcode: true,
    instruction: "Determine the active request's exact scope first. Never replace it with --domain all or --recommend."
  };
}

export function runPreflight() {
  const versionResult = run(cliCommand, ["--version"]);
  const npxAvailable = run("npx", ["--version"]).status === 0;
  if (versionResult.error?.code === "ENOENT") {
    return {
      ok: false,
      status: "missing_cli",
      identity,
      cli: { installed: false },
      next_action: installAction(npxAvailable)
    };
  }
  if (versionResult.status !== 0) {
    return {
      ok: false,
      status: "cli_unhealthy",
      identity,
      cli: { installed: true, healthy: false },
      next_action: installAction(npxAvailable)
    };
  }

  const versionMatch = `${versionResult.stdout || ""} ${versionResult.stderr || ""}`.match(/v?(\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)/);
  const cli = {
    installed: true,
    healthy: true,
    version: versionMatch?.[1] || "unknown"
  };

  const doctorResult = run(cliCommand, ["doctor", "--offline"]);
  const doctor = parseJson(doctorResult);
  const doctorState = classifyDoctor(doctor);
  if (doctorState === "needs_config") {
    return {
      ok: false,
      status: "needs_config",
      identity,
      cli,
      next_action: configAction(identity)
    };
  }
  if (doctorState !== "configured") {
    return {
      ok: false,
      status: "cli_unhealthy",
      identity,
      cli,
      next_action: {
        id: "run_lark_doctor",
        requires_confirmation: false,
        command: "lark-cli doctor --offline",
        instruction: "Inspect the local CLI health result without printing configuration secrets."
      }
    };
  }

  const authResult = run(cliCommand, ["auth", "status", "--json", "--verify"], 20_000);
  const auth = parseJson(authResult);
  const authState = classifyAuthStatus(auth, identity, authResult.status);
  if (authState === "needs_config") {
    return { ok: false, status: authState, identity, cli, next_action: configAction(identity) };
  }
  if (authState === "needs_auth") {
    return { ok: false, status: authState, identity, cli, next_action: authAction(identity) };
  }
  if (authState === "auth_unverified") {
    return {
      ok: false,
      status: authState,
      identity,
      cli,
      next_action: {
        id: "retry_auth_verification",
        requires_confirmation: false,
        command: "lark-cli auth status --json --verify",
        instruction: "The local identity may exist, but live verification did not succeed. Check connectivity and retry; do not assume reauthorization is required."
      }
    };
  }

  return {
    ok: true,
    status: "ready",
    identity,
    cli,
    capabilities: {
      app_configured: true,
      identity_ready: true,
      auth_live_verified: true
    },
    next_action: {
      id: "resolve_request_scope",
      scope_plan_command_template: `node scripts/scope-plan.mjs --workspace <path> --operation <operation-id> --identity ${identity}`,
      instruction: "Continue with target resolution, select one exact operation ID, and check only its planned scopes before the remote command."
    }
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  process.stdout.write(`${JSON.stringify(runPreflight(), null, 2)}\n`);
}
