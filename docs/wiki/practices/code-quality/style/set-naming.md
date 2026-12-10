<!-- Rule-sync: 38384e32be2c -->

# Naming Sets, Lists and Models

This page sets how a finite set of members, a list of them and a record keyed by them are named, in
every language that imports and exports code.

## Content

A name tells a reader how to reach what it names. `DocsPageId.Overview` reads as one page id because
the container is singular, and `DocsPageIds.Overview` reads as a list indexed by a word, which no
list is. So the number of a name is a claim about access, and a set, a list and a record keyed by a
set each make a different one.

How specific a name is belongs to [Name Specificity](../code-organization/name-specificity.md), and
which form declares a TypeScript set belongs to
[Identifier Sets and Their Models](../typescript/identifier-sets.md). This page keeps the number of
the name and the parts of a model's names.

### What Belongs Here

This page decides when a name is singular and when it is plural, which name a derived type takes,
and how a model and its derived types are named from the set they describe. Casing stays each
language's own, so the page never decides whether a name is `DocsPage`, `DOCS_PAGES` or
`docs_pages`.

### What Does Not

Two neighboring subjects have pages of their own:

- **How specific an exposed name is**: [Name Specificity](../code-organization/name-specificity.md)
- **How a module-scope constant is cased**: [Variable Naming](./variable-naming.md)

## A Name Follows How a Reader Reaches a Member

Three declarations are named by how a member is reached:

1. **A list, array or tuple**: plural, reached by iteration or a membership test, with a singular
   type for one member
2. **A type whose members are read by name**: singular, reached as `DocsPageId.Overview`, with the
   same singular name for the type of one member
3. **A record keyed by the members of a set**: plural, reached as `Manifests[ManifestType.Go]`, with
   a singular type for one entry

A list is iterated and searched, and nothing on it is reached by a member name, so its name is
plural and the type of one element is singular. An enum or a frozen object is the opposite case, and
reads as one only when the container's name is singular. In TypeScript the type derived from a
frozen object takes the object's name, as an enum's type already does, so one name serves the
members and their union. Where a list of the members is wanted, it is derived from the set and named
in the plural, rather than declared a second time.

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

The singular name holds where the language has no frozen object. A Rust `enum` is `DocsPage`, read
as `DocsPage::Overview` and never `DocsPages`, and a Go type whose constants are its members is
`DocsPage`.

## A Model and Its Parts Are Named From the Set

A model is the record keyed by a set that holds each member's other properties. Every name in it
derives from the set's subject, so a reader who knows the set can predict the rest:

1. **The record**: the plural of the entry, `Manifests` for the entries of `ManifestType`
2. **The entry type**: the singular, generic on the set, `Manifest<T extends ManifestType>`
3. **A field's type**: the entry's name followed by the field, `ManifestFileName<T>` and
   `ManifestLabel<T>`
4. **The accessor**: `get` followed by the field's type name, `getManifestLabel`

A set is never named for one of its properties. `ManifestTypeLabel` would be a second set whose
values are the labels, and a label is a field of the model, so no second set exists to name.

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

Nothing lints a set's number, so the Claude review holds it. An existing name converts in a change
that already edits its declaration, per [Change Scope](../../workflow/change-scope.md), and that
change repoints every importer.
