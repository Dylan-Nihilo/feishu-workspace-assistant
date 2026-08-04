# Routine module

## Source-of-truth rule

- Responsible person and deadline: task system.
- Occupied time, attendees, and rooms: calendar.
- Delivery state: project work item.
- Long-form decisions and narrative: document.
- Scheduler: wake-up mechanism only; it must not become a second business-state database.

## Common compositions

| Routine | Composition |
|---|---|
| Daily brief | Calendar + tasks + optional project items |
| Reminder | Task or calendar + scheduler + audit |
| Meeting follow-up | Calendar/VC/minutes/note + docs + tasks/projects |
| Weekly report | Verified task/project/document facts + a user-configured report template |
| Room booking | Calendar room search + deterministic room policy + standing approval + readback |

## Automation portability

The workflow must be runner-neutral. Local schedulers, Codex automations, GitHub Actions, or another managed runner may invoke the same bounded routine. Persist business state in Feishu/Lark; persist only idempotency, audit, and minimal metadata in runtime.

Every unattended write requires a valid standing approval that names the exact assets, actions, fields, schedule, expiry, maximum batch size, selection policy, and failure behavior. If a decision falls outside that policy, stop and notify instead of improvising.

For delayed or duplicated schedulers, use catch-up windows, idempotency keys, existing-target checks, and a concurrency lock. Verify asynchronous operations, such as room RSVP, before marking success.
