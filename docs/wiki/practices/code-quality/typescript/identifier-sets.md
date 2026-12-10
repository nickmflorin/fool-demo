<!-- Rule-sync: e898556f234f -->

# Identifier Sets and Their Models

This page sets how a finite set of identifiers is declared, what its values are, and where every
other property of a member lives.

## Content

An identifier set is a finite set of named values that code chooses between: the kinds of manifest a
workspace can carry, the sizes a button takes, the stages of a pipeline. Most such sets today are a
`const` array with a union type derived from it. That form solves the drift between a type and its
members, which [Type Guards](./type-guards.md) argues, and leaves three problems unsolved. A use
writes the bare string, so nothing finds every place that names a member. A member's other
properties land in parallel records that nothing joins. And a label tends to become the value, so
rewording a label renames an identifier.

This page answers all three with one shape: the set is read by member, each value is a slug, and one
model record keyed by the set holds everything else a member has.

### What Belongs Here

This page decides which form declares a set, what a value may be, how a member's other properties
are stored and read, and when a consumer writes a string instead of the set. It does not reach a
test file.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a guard over a set is built, and why the type derives from the runtime members**:
  [Type Guards](./type-guards.md)
- **What to do with a value once it narrows to the set**: [Exhaustiveness](./exhaustiveness.md)
- **That a declaration exists once and everything else derives from it**:
  [One Declaration Per Fact](../single-source-of-truth.md)

## The Form a Set Takes

A string `enum` is the default, because it gives a consumer a name to import, a type that is the
set, and a member that is found by reference. Two conditions move a set off it.

1. **A file Node runs directly** cannot declare an `enum`. Node strips types at load and refuses
   syntax that emits code, so the tooling's `.mts` files declare a frozen object `as const`, with
   the type derived under the same name. The frozen object is the same shape read the same way, so
   `ManifestType.Node` is written identically in both forms.
2. **A set whose order is part of the data** is a `readonly` array `as const`. The stages of a
   pipeline are a sequence, and an array is the one form whose order is a stated fact rather than an
   accident of declaration.

One more set may be an array: a subset of a parent set that code iterates or guards on, constrained
`as const satisfies readonly Parent[]` as [Type Guards](./type-guards.md) sets out. Every other
unordered set is never an array, even where code only tests membership with `includes`, because the
array is then a second declaration beside the union derived from it. Before writing `as const` on an
array of names, state why the order is data or which parent set the array is a subset of, and where
there is neither, declare the `enum` or the frozen object.

The requirement is stated in bold on the rule, and the examples on the neighboring rules use an
ordered set, because a writer is shown a rule's bold requirements and copies the nearest example.
The sorter that orders object keys alphabetizes a frozen object's keys, so the order of
`Object.values` follows the key names and not the order they were written in. A set whose order is
read anywhere, such as an error message that lists the members, a generated table or a report, is
therefore an array, even when no one thinks of its order as part of the data.

An enum the api's GraphQL schema carries is the one exception to declaring a set by hand. The
contract package generates it as a string `enum` with its guard, assertion and member list, and a
consumer imports it, as [Generated Enums](../../architecture/data-exchange/generated-enums.md) sets
out.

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

How a prop is typed from a set is [Enum Props](../react/enum-props.md).

## Each Value Is the Slug of Its Key

A value is an identifier: it points at one member, it is unique, and a consumer can pivot on it in a
URL, a query or a stored row. A label is wording, and wording changes for reasons that have nothing
to do with identity. When the label is the value, rewording `'Not installed'` renames the identifier
in every stored row and every query that holds it. So the value carries no spaces, no capitals and
no wording a reader would be shown, and the label moves to the model.

One case is exempt. A set whose values another system owns keeps those spellings, because the value
is that system's identifier and not this repository's: a harness's event names, ESLint rule ids,
yarn script names, environment variable names, OS error codes and a GraphQL schema's enum names.
Renaming one to a slug breaks the system that reads it, so the set holds the spelling that system
uses, and any label still moves to the model. A generated enum is the case in the list: its values
are the schema's names.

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

A member often has more than an identity: a file name, a label, a color. Each such property written
as a record of its own gives a set with one parallel record per property, and adding a member means
editing each of them with nothing to say which one was missed. One record keyed by the set holds
every property together, and `satisfies Record<Set, { ... }>` makes a missing member a compile error
at the record. A new property is a new field of the same record.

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

A property whose value is a component or an element, such as an icon, is the one property the model
does not hold. The model is data any module may read, and a component in it hands every reader a
lookup to index and render; the icon's record sits unexported in the file of the component that
renders the member, as [Component Files and Folders](../code-organization/component-files.md)
argues.

## The Model Has Derived Types and an Accessor

The record carries literal types, and the derived types and the accessor keep them. `Manifest<T>`
and `ManifestFileName<T>` read the record with a type parameter that defaults to the whole set, so
the form with no argument is the union over every member and the form given a member is that
member's exact type. The accessor is generic on the same parameter, so a caller that passes a member
receives that member's field with its literal type and not the widest type the field could hold.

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

The rule governs a set declared now and a set a change already edits. An array that declares an
unordered set converts in the change that edits it, never as a side effect of unrelated work, per
[Change Scope](../../workflow/change-scope.md). How a set, its list, its model and the model's
derived types are named is [Naming Sets, Lists and Models](../style/set-naming.md).
