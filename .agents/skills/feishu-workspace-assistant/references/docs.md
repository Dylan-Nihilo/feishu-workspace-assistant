# Document module

## Route selection

- Docx content: `lark-doc`
- Wiki nodes and spaces: `lark-wiki`, then the underlying document Skill when editing content
- Drive files and folders: `lark-drive`
- Base and Sheets: `lark-base` or `lark-sheets`
- Unsupported native API: `lark-openapi-explorer`

Read the current atomic Skill before calling its commands.

## Updating an existing document

1. Resolve one stable asset and canonical remote target.
2. Verify user/bot identity and exact read/write scopes.
3. Fetch only the required section plus the latest revision.
4. Write a draft under runtime `drafts/` when the change is non-trivial.
5. Produce a minimal block- or field-level diff.
6. Pass the preview through the audit gate.
7. Prefer precise replace, insert, or block operations over full overwrite.
8. Include the latest revision or equivalent concurrency guard.
9. Read back the affected section and new revision.
10. Update asset metadata and record the operation.

## Creating a document

Create only when the user explicitly asks. Confirm title, parent location, owner behavior, and destination before writing. Register the new token, URL, revision, and relationship only after remote readback.

## Content boundary

Snapshots, drafts, and reports belong in the user's runtime or an explicitly configured business workspace. The distributable Skill never includes them. Avoid retaining full private content when a targeted snippet, block ID, revision, or checksum is sufficient.
