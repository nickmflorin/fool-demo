<!-- Generated from .rule-library/code-quality/typescript/type-guards.md by `yarn rules:build` — edit the library file, never this one. Rule body: 242abc4b1ec7 -->

# Type Guards

Narrow a value whose type is not yet known with a **type guard** or an **assertion function**, never
with a type assertion (`as`) at the point of use. A non-null assertion (`value!`) is the same
mistake, and `docs/wiki/practices/code-quality/typescript/type-coercion.md` bans it.

## Guard Signature
- **Name it `isX`, matching the type it narrows to.**
- **Type the parameter `unknown` when the value's type is genuinely unknown (an API response, parsed JSON, a caught error, a form field).**
- **Type the parameter as the wider known type when narrowing within a union, so the guard cannot be called with something unrelated:**
- **A guard must be total: true for every member of `X`, false for everything else.**

## Derive Every Finite Union From Its Runtime Members
- **Declare the members once at runtime and derive the type from them, so the check reads the members rather than restating them.**
- **Prefer `enumGuard` to writing either predicate out, wherever it is reachable.**
- **Never declare the type and its members separately.**
- **Constrain a subset of a larger union with `as const satisfies readonly Parent[]`, so renaming a parent member fails to compile at the subset.**

## Cast the Value, Never the Reference
- **Put the assertion on the value being checked, never on the array being checked against.**
- **Put any assertion `Object.keys`, `Set.prototype.has`, `indexOf` or a `switch` over the members requires on the value.**

## Build the Guard With `enumGuard`
- **Never annotate the hoisted array.**
- **Add `@larder/lib` to the manifest of a module that needs a guard and import `@larder/lib/typeguards`, rather than declaring a copy.**
- **Write the hand-written forms only where the import genuinely cannot be added.**

## Object Shapes and Format Validation
- **Check discriminants and property presence rather than asserting a whole shape.**
- **Delegate non-trivial validation to a schema instead of hand-rolling it.**
- **Narrow a guard that validates a value's format rather than its type to a branded subtype.**

### A Brand and Its Trio Survive With No Caller
- **Keep a brand and the trio that establishes it (the guard, the assertion and the normalizer) with zero production callers.**
- **Delete an uncalled plain guard over a union that already exists (`isFilterableStatus` over `FilterableStatuses`), together with its spec.**

## Assertion Functions
- **Use an assertion function when the value must be of the type for execution to continue and the other branch is a bug.**
- **Use a guard when both branches are legitimate control flow.**
- **Give an arrow-form assertion function a named signature alias, or declare it as a `function`.**
- **Name it `assertX`, matching the type it asserts.**
- **Implement it in terms of the corresponding guard where one exists, so the check has one definition.**
- **Throw a `TypeError` (or a domain error) naming what was expected and reporting what was received.**
- **Where the value is needed as an expression rather than a narrowed binding, write a return-the-value wrapper instead of an inline assertion.**
- **Add a new assertion helper in `@larder/lib/typeguards` (`packages/library/src/typeguards/`), beside `assertNever` and `enumGuard`, rather than beside its first caller**, per `docs/wiki/practices/code-quality/reuse-before-creating.md`.
- **Never declare the brand a helper establishes beside the helper.**
- **Put a generic type with no runtime existence (`NonEmptyString`, `Exact`, `NoWidening`) in `@larder/lib/types` (`packages/library/src/types/`), and import it from that subpath in the guard.**
- **Hold `@larder/lib/types` to type aliases, interfaces and the ambient `declare const` a brand needs, and nothing else.**
- **Reach `@larder/lib/types` only with `import type` or `export type`.**

Full rule: .rule-library/code-quality/typescript/type-guards.md
