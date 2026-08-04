# Composition architecture

## Components

The public package exposes one installable Skill and six internal responsibilities:

| Component | Responsibility | Must not do |
|---|---|---|
| Router | Classify intent and select the workflow | Call remote write APIs directly |
| Assets | Resolve IDs, aliases, versions, relations, freshness | Treat cached metadata as current remote truth |
| Docs | Orchestrate document, Wiki, Drive, Base changes | Reimplement atomic API syntax |
| Projects | Discover and operate real Meegle schemas | Carry organization-specific type or field mappings |
| Routines | Compose reports, reminders, meetings and schedules | Create a second source of truth |
| Audit | Gate auth, risk, confirmation, readback and records | Approve its own high-risk changes |

The single-package form is deliberate: team members install one Skill, while references provide progressive disclosure and preserve responsibility boundaries.

## Routing

Use `scripts/route-intent.mjs` when deterministic routing is useful. The runtime `config/routing.json` returns all matching routes in priority order; the first is the primary route.

The returned `composition` merges modules and atomic Skills from every matched route. For example, a document deletion keeps the document adapters while adding the governance route and L3 audit gate. `primary` controls policy priority; it does not discard the target business domain.

Default route families:

- asset lookup
- documents and knowledge
- calendar and meeting rooms
- tasks and reminders
- Base and Sheets
- messages and groups
- meetings and minutes
- optional Meegle projects
- recurring workflows
- governance and high-risk changes

Natural-language routing is only a first step. Routing returns scope-operation candidates, but the caller must select one exact operation before authorization. A write still requires target resolution, current-state read, exact-scope auth, preview, confirmation, execution, readback, and audit.

## Adapter rule

The Skill composes installed atomic Skills. It does not freeze their CLI flags or API schemas. Before an operation, read the current atomic Skill and its required references. If a capability is unavailable, report the missing adapter and continue with unaffected domains.

## Truth hierarchy

1. Live remote readback for current state.
2. Verified runtime metadata for navigation and version hints.
3. Local drafts and reports as working artifacts.
4. Conversation memory only as a pointer, never as release or permission proof.
