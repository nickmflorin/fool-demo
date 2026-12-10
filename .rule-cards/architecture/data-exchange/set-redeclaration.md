<!-- Generated from .rule-library/architecture/data-exchange/set-redeclaration.md by `yarn rules:build` — edit the library file, never this one. Rule body: c30931666419 -->

# Set Redeclaration

A set is declared once, and no workspace declares it again. Where a set's one declaration sits is
`docs/wiki/practices/architecture/data-exchange/generated-enums.md`.

## What Counts as a Redeclaration
- **No workspace redeclares a set.**
- **A subset is declared from the members, the one form in which another declaration lists a set's members**: `[X.A, X.B] as const satisfies readonly X[]`.
- **A display label, an icon or a sort order is a field of a record keyed by the set (`Record<X, …>`), never a second set**, per `docs/wiki/practices/code-quality/typescript/identifier-sets.md`.
- **An icon's record holds components, so it sits unexported in the file of the component that renders the member**, per `.rule-library/code-quality/code-organization/component-files.md`.

## Applying the Convention
- **An existing redeclaration converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/architecture/data-exchange/set-redeclaration.md
