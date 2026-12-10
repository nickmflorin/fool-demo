---
description:
  'A module-scope constant bound to one member of an enum or a frozen object is never declared; the
  member is written where it is used'
paths:
  - '**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['simplicity.indirection']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/enum-aliases.md -->

# No Constant That Renames One Member

A module-scope `const` whose value is a single member of an enum or a frozen object is not declared.
Write the member itself, `WorkspaceSubtype.Tooling`, at every use.

- **The rule reaches an enum member (`Enum.Member`) and a member of a frozen object read by name.**
- **It does not reach a constant bound to a member of a namespace import, such as a component a UI
  library exports.**
- **A constant that computes something from a member, or combines several members, is not a
  rename.**

```typescript
// Disallowed: each constant renames one member, so a reader resolves a second name for one value.
const ToolingSubtype = WorkspaceSubtype.Tooling;
const SuiteDirectory = SourceRoot.Tests;

export const isToolingSuite = (workspace: WorkspaceManifest, directory: string): boolean =>
  workspace.subtype === ToolingSubtype && directory === SuiteDirectory;

// Correct: the members are written where they are compared, so the enum is visible at the use.
export const isToolingSuite = (workspace: WorkspaceManifest, directory: string): boolean =>
  workspace.subtype === WorkspaceSubtype.Tooling && directory === SourceRoot.Tests;
```

```typescript
// Correct: a constant that combines members is a new fact, so it carries its own name.
const DocsSubtypes = [WorkspaceSubtype.Tooling, WorkspaceSubtype.Ui];

// Disallowed: a rename of one member, which the combined form above is not.
const ToolingSubtype = WorkspaceSubtype.Tooling;
```

## Applying the Convention

- **This governs a constant declared now and one a change already edits**, per
  `docs/wiki/practices/workflow/change-scope.md`.
- **The lint rule `larder/no-member-alias` reports a module-scope constant that only renames a
  member chain**, `ts.TypeFlags.Object` through a namespace import included, and leaves out a
  snapshot of a global or of an object the file mutates, the `default` export, and a constant the
  module exports.
- How a set is declared and named is
  `docs/wiki/practices/code-quality/typescript/identifier-sets.md` and
  `docs/wiki/practices/code-quality/style/set-naming.md`.
