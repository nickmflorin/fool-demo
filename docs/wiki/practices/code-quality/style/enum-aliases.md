<!-- Rule-sync: f7e0e28cda7d -->

# No Constant That Renames One Member

This page sets that a module-scope constant never exists only to give one enum member a second name.

## Content

A constant bound to a single enum member adds a name and nothing else. A reader who meets the
constant has to resolve it to learn which enum and which member it stands for, a lookup that the
member written in place answers outright. The second name also drifts: it can be reused for a
different purpose, imported where the enum is the real subject, or left behind when the enum member
is renamed.

### What Belongs Here

This page decides that an enum member, or a member of a frozen object read by name, is written where
it is used and not through a constant of its own. It does not reach a test file.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a set is declared and what a member holds**:
  [Identifier Sets and Their Models](../typescript/identifier-sets.md)
- **How a set, a list and a model are named**: [Naming Sets, Lists and Models](./set-naming.md)

## The Member Is Written Where It Is Used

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

The rule reaches only a rename. A constant that combines several members, or computes something from
one, states a new fact and carries a name for it. A constant bound to a member of a namespace
import, such as a component a UI library exports, is outside the rule because no enum is involved.

```typescript
// Correct: a constant that combines members is a new fact, so it carries its own name.
const DocsSubtypes = [WorkspaceSubtype.Tooling, WorkspaceSubtype.Ui];

// Disallowed: a rename of one member, which the combined form above is not.
const ToolingSubtype = WorkspaceSubtype.Tooling;
```

## Applying the Convention

The rule governs a constant declared now and one a change already edits, per
[Change Scope](../../workflow/change-scope.md). The lint rule `larder/no-member-alias` reports a
module-scope constant that only renames a member chain, `ts.TypeFlags.Object` through a namespace
import included, and leaves out a snapshot of a global or of an object the file mutates, the
`default` export, and a constant the module exports.
