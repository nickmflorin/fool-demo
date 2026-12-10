<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/union-subset-types.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9f75d8b74c88 -->

# Union Subset Types

This rule governs a type that names a subset of a union, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

The form for runtime members, an array constrained with `as const satisfies readonly Parent[]`, and
the ban on declaring the type and the array apart are
`docs/wiki/practices/code-quality/typescript/type-guards.md`.

- **List a type-only subset with `Subset`, or remove members with `Exclude`.**
- **A subset named by listing members is `Subset`, never `Extract` or a bare literal union.**
- **A tooling workspace imports `Subset` from `@tooling/lib/types`, and every other workspace from `@larder/lib/types`, because a tooling package imports no product workspace.**
- **`Extract` stays correct for a subset selected by shape or pattern, which lists no member: `Extract<Event, { type: 'open' }>`.**
- **Where the subset is iterated, rendered, or checked by a guard, derive the type from the array.**
- **`Subset` does not redeem a separate declaration of the type and the array.**
- **A parent union with runtime members of its own is declared the same way, per `docs/wiki/practices/code-quality/typescript/type-guards.md`.**
- **Invert an existing hand-written parent into an array only as a deliberate change made on its own, never as a cleanup.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/union-subset-types.md
