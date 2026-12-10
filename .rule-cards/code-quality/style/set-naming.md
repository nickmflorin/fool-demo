<!-- Generated from .rule-library/code-quality/style/set-naming.md by `yarn rules:build` — edit the library file, never this one. Rule body: 38384e32be2c -->

# Naming Sets, Lists and Models

This rule sets how a finite set of members, a list of them and a record keyed by them are named, in
every language that imports and exports code. Casing stays each language's own: this rule governs
the number and the parts of a name. How specific a name is, is set by
`docs/wiki/practices/code-quality/code-organization/name-specificity.md`, and which form declares a
TypeScript set is set by `docs/wiki/practices/code-quality/typescript/identifier-sets.md`.

## A Name Follows How a Reader Reaches a Member
- **A list, array or tuple of members is plural, and the type of one member is singular, derived from the list.**
- **A type whose members are read by name, an enum or a frozen object, is singular, and the type of one member is the same singular name.**
- **A record keyed by the members of a set, holding their entries, is plural, and the type of one entry is singular, derived from the record.**
- **An enum or a frozen object read by member is singular.**
- **A list of a set's members is plural, derived from the set (`Object.values` in TypeScript, `list(DocsPage)` in Python, an iterator over the variants in Rust) and never declared a second time.**
- **A type whose values are one member is singular, whatever form declares the members.**

## A Model and Its Parts Are Named From the Set
- **The record is the plural of the entry**: `Manifests` for the entries of `ManifestType`.
- **The entry type is the singular, generic on the set**: `Manifest<T extends ManifestType>`.
- **A field's type is the entry's name followed by the field**: `ManifestFileName<T>` and `ManifestLabel<T>`.
- **The accessor is `get` followed by the field's type name**: `getManifestFileName`.
- **A set is never named for a property**: a set whose values are labels, `ManifestTypeLabel`, is never declared, because the label is a field of the model.

## Applying the Convention
- **An existing name converts in a change that already edits its declaration**, per `docs/wiki/practices/workflow/change-scope.md`, and that change repoints every importer.

Full rule: .rule-library/code-quality/style/set-naming.md
