# Project module

## Optional capability

Feishu Project/Meegle support is optional. Check whether the `meegle` Skill and CLI are installed and authenticated. If not, disable only this route.

## Schema-first workflow

1. Resolve the intended project space.
2. Verify current Meegle authentication.
3. Read the live work-item types, fields, roles, templates, and state transitions required by the request.
4. Map natural language to real `type_key` and `field_key` values.
5. If the mapping is not uniquely supported by the live schema, stop and ask for the smallest necessary clarification.
6. Preview target, type, template, fields, owner/state effects, and verification method.
7. Execute only after the audit gate.
8. Read the work item back and record its verified update time and schema version.

## No organization assumptions

Do not ship meanings such as “milestone equals version,” default project keys, template names, field names, workflow states, owners, or release conventions. These belong in the user's runtime configuration only after live discovery and explicit confirmation.

Runtime metadata may store project keys, schema hashes, work-item IDs, names, selected business fields, verified times, and operation IDs. It must not store user keys, private email addresses, or credentials.
