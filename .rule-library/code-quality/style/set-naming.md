---
description:
  'A set read by member (an enum, a frozen object) is singular and its type shares its name; a list
  or a record keyed by the set is plural; a model and its derived types are named from the set, in
  every language'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>', '**/tests/**']
  anticipates: ['**/*.py', '**/*.rs', '**/*.cpp', '**/*.h']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/set-naming.md -->

# Naming Sets, Lists and Models

This rule sets how a finite set of members, a list of them and a record keyed by them are named, in
every language that imports and exports code. Casing stays each language's own: this rule governs
the number and the parts of a name. How specific a name is, is set by
`docs/wiki/practices/code-quality/code-organization/name-specificity.md`, and which form declares a
TypeScript set is set by `docs/wiki/practices/code-quality/typescript/identifier-sets.md`.

## A Name Follows How a Reader Reaches a Member

| Declaration                                                   | Name     | Reached as                   | Type of one member              |
| ------------------------------------------------------------- | -------- | ---------------------------- | ------------------------------- |
| A list, array or tuple of members                             | Plural   | Iteration, a membership test | Singular, derived from the list |
| A type whose members are read by name: an enum, frozen object | Singular | `DocsPageId.Overview`        | The same singular name          |
| A record keyed by the members of a set, holding their entries | Plural   | `Manifests[ManifestType.Go]` | Singular, derived from it       |

- **A list, array or tuple of members is plural, and the type of one member is singular, derived
  from the list.**
- **A type whose members are read by name, an enum or a frozen object, is singular, and the type of
  one member is the same singular name.**
- **A record keyed by the members of a set, holding their entries, is plural, and the type of one
  entry is singular, derived from the record.**
- A list is iterated and searched, and nothing on it is reached by a member name.
- **An enum or a frozen object read by member is singular.** In TypeScript the type derived from a
  frozen object takes the object's name, as an enum's type does, so one name serves the members and
  their union.
- **A list of a set's members is plural, derived from the set (`Object.values` in TypeScript,
  `list(DocsPage)` in Python, an iterator over the variants in Rust) and never declared a second
  time.**
- **A type whose values are one member is singular, whatever form declares the members.** A Rust
  `enum` is `DocsPage`, read as `DocsPage::Overview`, never `DocsPages`, and a Go type whose
  constants are its members is `DocsPage`.

```typescript
// Correct: the array is plural, and its element type singular.
export const CheckTriggers = ['after-edit', 'at-stop', 'at-commit'] as const;
export type CheckTrigger = (typeof CheckTriggers)[number];

// Disallowed: a plural type, whose every value is one trigger.
export type CheckTriggers = (typeof CheckTriggers)[number];
```

```typescript
// Correct: the object is singular, the type shares its name, and the list is plural.
export const DocsPageId = Object.freeze({ Overview: 'overview', Layout: 'layout' } as const);
export type DocsPageId = (typeof DocsPageId)[keyof typeof DocsPageId];
export const DocsPageIds = Object.values(DocsPageId);

// Disallowed: the plural object reads as a list at every member access, `DocsPageIds.Overview`.
export const DocsPageIds = Object.freeze({ Overview: 'overview', Layout: 'layout' } as const);
export type DocsPageId = (typeof DocsPageIds)[keyof typeof DocsPageIds];
```

```python
# Correct: the enum is singular, read as DocsPage.OVERVIEW, and the list of its members is plural.
class DocsPage(Enum):
    OVERVIEW = "overview"
    LAYOUT = "layout"

DOCS_PAGES = list(DocsPage)

# Disallowed: a plural enum reads as a list at every member access, DocsPages.OVERVIEW.
class DocsPages(Enum):
    OVERVIEW = "overview"
```

## A Model and Its Parts Are Named From the Set

A model is the record keyed by a set that holds each member's other properties, per
`docs/wiki/practices/code-quality/typescript/identifier-sets.md`. Its names derive from the set's
subject:

- **The record is the plural of the entry**: `Manifests` for the entries of `ManifestType`.
- **The entry type is the singular, generic on the set**: `Manifest<T extends ManifestType>`.
- **A field's type is the entry's name followed by the field**: `ManifestFileName<T>` and
  `ManifestLabel<T>`.
- **The accessor is `get` followed by the field's type name**: `getManifestFileName`.
- **A set is never named for a property**: a set whose values are labels, `ManifestTypeLabel`, is
  never declared, because the label is a field of the model.

```typescript
// Correct: the names are derived from the set, one pattern for every field.
export const Manifests = {
  /* one entry per ManifestType */
} as const satisfies Record<ManifestType, { readonly fileName: string; readonly label: string }>;
export type Manifest<T extends ManifestType = ManifestType> = (typeof Manifests)[T];
export type ManifestLabel<T extends ManifestType = ManifestType> = (typeof Manifests)[T]['label'];
export const getManifestLabel = <T extends ManifestType>(type: T): ManifestLabel<T> =>
  Manifests[type].label;

// Disallowed: the second property restarts the pattern under another stem, so nothing connects
// `Manifest2Label` to the set it describes.
export type Manifest2Label<T extends ManifestType = ManifestType> = (typeof Manifests2)[T]['label'];
export const getManifest2Label = <T extends ManifestType>(type: T): Manifest2Label<T> =>
  Manifests2[type].label;
```

## Applying the Convention

- **An existing name converts in a change that already edits its declaration**, per
  `docs/wiki/practices/workflow/change-scope.md`, and that change repoints every importer.
- How a module-scope constant is cased is
  `docs/wiki/practices/code-quality/style/variable-naming.md`.
- Nothing lints a set's number, so the Claude review holds it.
