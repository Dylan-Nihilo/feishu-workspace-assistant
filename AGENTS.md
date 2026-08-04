# Feishu Workspace Assistant

## Purpose

This repository contains a reusable Feishu/Lark assistant Skill. It is a control plane for routing, authorization checks, change planning, verification, and audit. Remote Feishu/Lark objects remain the source of truth.

## Required behavior

- Read `.agents/skills/feishu-workspace-assistant/SKILL.md` before handling a Feishu/Lark request.
- Use the user's language and preferred form of address. Do not impose a bundled persona.
- Resolve the target before writing. If multiple assets match, return candidates instead of guessing.
- Verify the active identity and the exact scopes required by the current operation.
- Read the live remote state before every write and read it back afterward.
- Treat deletion, permission changes, ownership transfers, bulk changes, publishing, and external sends as high-risk operations.
- Keep credentials in the CLI or platform secret store. Never persist tokens, cookies, device codes, verification URLs, app secrets, personal email addresses, or user keys in this repository or its runtime workspace.

## Repository boundary

- The Skill package contains instructions, reusable scripts, references, and empty templates only.
- User-specific profiles, asset catalogs, aliases, operation logs, drafts, and reports belong in a separately initialized runtime workspace.
- Do not commit a populated runtime workspace into this repository.
- Do not vendor remote document bodies, message bodies, meeting transcripts, or organization-specific schemas.

## Completion standard

A remote write is complete only after the target is read back and the verified outcome is recorded. A successful write without readback is `unverified`; a successful remote write with failed local registration is `partial`.
