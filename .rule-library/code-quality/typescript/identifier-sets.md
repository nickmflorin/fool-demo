---
description:
  'A finite set of identifiers is a string enum, or a frozen object where Node strips types; its
  values are slugs, and every other property of a member lives in one model record keyed by the set'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.typing', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/identifier-sets.md -->

# Identifier Sets and Their Models

An **identifier set** is a finite set of named values that code chooses between, such as the kinds
of manifest a workspace can carry. Its **model** is the one record that links each member to its
other properties.

- **Declare the set once, in the form the table under _The Form a Set Takes_ picks, and read it by
  member everywhere (`ManifestType.Node`), never by its string.**
- **Make each value the slug of its key.**
- **Make every other property of a member a field of the model, never a second set and never a
  record of its own.**

## The Form a Set Takes

Pick the form from the first row that applies:

| The set                                                        | Declare it as                                     |
| -------------------------------------------------------------- | ------------------------------------------------- |
| Has members whose order is part of the data, such as stages    | A `readonly` array `as const`                     |
| Is a subset of a parent set that code iterates or guards on    | A `readonly` array `as const satisfies` it        |
| Lives in a file Node runs directly, which strips types at load | A frozen object `as const`, with the type derived |
| Is imported by consumers that switch over or compare its value | A string `enum`, imported by the consumer         |
| Is anything else                                               | A string `enum`                                   |

- **A set whose members' order is part of the data, such as stages, is a `readonly` array
  `as const`.**
- **A set imported by consumers that switch over or compare its value is a string `enum`, imported
  by the consumer.**
- **A set imported by consumers only to state an input or a prop is a string `enum`, with the input
  typed as `` `${Set}` ``.**
- **Any other set is a string `enum`.**
- **Node refuses an `enum`, which emits code, so a file Node runs directly (the tooling's `.mts`
  files) declares the frozen object.**
- **An array declares a set only where position matters, or where the set is a subset of a parent
  set that code iterates or guards on, constrained `as const satisfies readonly Parent[]`.**
- **Every other unordered set is never an array with a union derived from it, even where code only
  tests membership with `includes`.** It is an `enum`, or a frozen object where Node strips types.
- **Before writing `as const` on an array of names, or `(typeof Names)[number]`, state why the order
  is data or which parent set the array is a subset of. With neither, declare the `enum` or the
  frozen object.**
- **A frozen object serves any row an `enum` cannot, and its derived type shares the object's
  name.**
- **An enum the schema carries is generated as a string `enum` with its guard, assertion and member
  list, per `.rule-library/architecture/data-exchange/generated-enums.md`, and is imported rather
  than declared.**
- **A set whose order is read anywhere (a message that lists the members, a generated table, a
  report) is an array.** The key sorter alphabetizes a frozen object's keys, so `Object.values`
  order follows the keys.

```typescript
// Correct: the set is read by member, and the enum is the type.
export enum ManifestType {
  Docker = 'docker',
  Go = 'go',
  Node = 'node',
  Python = 'python',
}

// Disallowed: the array and the union are two declarations, and every use writes the bare string.
export const ManifestTypes = ['docker', 'go', 'node', 'python'] as const;
export type ManifestType = (typeof ManifestTypes)[number];
```

```typescript
// Correct: a file Node runs directly cannot declare an enum, so the frozen object carries the set.
export const ManifestType = Object.freeze({
  Docker: 'docker',
  Go: 'go',
  Node: 'node',
  Python: 'python',
} as const);

export type ManifestType = (typeof ManifestType)[keyof typeof ManifestType];

// Disallowed: Node refuses the syntax at load with ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX.
export enum ManifestType {
  Docker = 'docker',
  Go = 'go',
  Node = 'node',
  Python = 'python',
}
```

```typescript
// Correct: the order of the stages is the data, so the array declares them.
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'] as const;

export type PipelineStage = (typeof PipelineStages)[number];

// Disallowed: nothing in an enum says its declaration order is a contract, so a reader who sorts
// the members breaks the pipeline without an error.
export enum PipelineStage {
  Bootstrap = 'bootstrap',
  Sample = 'sample',
  Merge = 'merge',
  Train = 'train',
}
```

How a prop is typed from a set is `docs/wiki/practices/code-quality/react/enum-props.md`.

## Each Value Is the Slug of Its Key

A value identifies one member and can be pivoted on: it is unique and carries no spaces, no capitals
and no wording a reader would be shown. `Docker` holds `'docker'` and `NotInstalled` holds
`'not-installed'`. A set whose values are labels is never written, as an `enum` or as a frozen
object.

- **A value is unique and carries no spaces, no capitals and no wording a reader would be shown.**
- **A set whose values are labels is never written, as an `enum` or as a frozen object.**
- **A set whose values another system owns keeps those spellings: a harness's event names, ESLint
  rule ids, yarn script names, environment variable names, OS error codes and a GraphQL schema's
  enum names.** Renaming one breaks the system that reads it, so the set holds the spelling that
  system uses, and a generated enum's values are the schema's names.

```typescript
// Correct: the values are slugs, and the label is a field of the model below.
export enum ManifestType {
  Docker = 'docker',
  NotInstalled = 'not-installed',
}

// Disallowed: the values are labels, so a rename of the wording renames the identifier.
export enum ManifestTypeLabel {
  Docker = 'Docker',
  NotInstalled = 'Not installed',
}
```

## Every Other Property Is a Field of One Model

Where a member has a file name, a label or any other property, one record keyed by the set holds
them together, `as const satisfies Record<Set, { ... }>`. A new property is a new field of that
record.

- **Hold every other property of a member in one record keyed by the set,
  `as const satisfies Record<Set, { ... }>`.**
- **Add a new property as a new field of that record.**
- **A property whose value is a component or an element, such as an icon, is never a field of the
  model.** It sits in an unexported record in the file of the component that renders the member, per
  `.rule-library/code-quality/code-organization/component-files.md`.

```typescript
// Correct: one record, one entry per member, and the label is a field beside the file name.
export const Manifests = {
  [ManifestType.Docker]: { fileName: 'Dockerfile', label: 'Docker' },
  [ManifestType.Go]: { fileName: 'go.mod', label: 'Go' },
  [ManifestType.Node]: { fileName: 'package.json', label: 'Node' },
  [ManifestType.Python]: { fileName: 'requirements.txt', label: 'Python' },
} as const satisfies Record<ManifestType, { readonly fileName: string; readonly label: string }>;

// Disallowed: one record per property, so a new member must be added to each and nothing joins them.
export const ManifestFileNames = {
  [ManifestType.Docker]: 'Dockerfile',
  [ManifestType.Go]: 'go.mod',
  [ManifestType.Node]: 'package.json',
  [ManifestType.Python]: 'requirements.txt',
} as const satisfies Record<ManifestType, string>;

export const ManifestLabels = {
  [ManifestType.Docker]: 'Docker',
  [ManifestType.Go]: 'Go',
  [ManifestType.Node]: 'Node',
  [ManifestType.Python]: 'Python',
} as const satisfies Record<ManifestType, string>;
```

## The Model Has Derived Types and an Accessor

- **Derive the model's type and each field's type from the record, with a type parameter that
  defaults to the whole set: `Manifest<T>` and `ManifestFileName<T>`.**
- **Read a field through one accessor generic on that parameter, so a caller that passes a member
  receives the narrow type of that member's field.**

```typescript
// Correct: the accessor is generic, so getManifestFileName(ManifestType.Go) is typed 'go.mod'.
export type Manifest<T extends ManifestType = ManifestType> = (typeof Manifests)[T];

export type ManifestFileName<T extends ManifestType = ManifestType> =
  (typeof Manifests)[T]['fileName'];

export const getManifestFileName = <T extends ManifestType>(type: T): ManifestFileName<T> =>
  Manifests[type].fileName;

// Disallowed: the return type widens every file name to string, which the record already knew.
export const getManifestFileName = (type: ManifestType): string => Manifests[type].fileName;
```

## Applying the Convention

- **This governs a set declared now and a set a change already edits, per
  `docs/wiki/practices/workflow/change-scope.md`.**
- **An array that declares an unordered set converts in the change that edits it, never in a
  sweep.**
- How a set, its list, its model and the model's derived types are named is
  `docs/wiki/practices/code-quality/style/set-naming.md`.
- What to do with a value once it narrows to the set is
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`, and how a guard over a set is
  built is `docs/wiki/practices/code-quality/typescript/type-guards.md`.
