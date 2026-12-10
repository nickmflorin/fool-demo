<!-- Generated from .rule-library/code-quality/testing/safety-standards.md by `yarn rules:build` — edit the library file, never this one. Rule body: ff0939f0e8ea -->

# Safety Standards in Tests

Every safety standard that governs source governs specs, unrelaxed: TypeScript at full strictness,
the no-type-assertions rule (`docs/wiki/practices/code-quality/typescript/type-coercion.md`), the
unsafe-type and promise-correctness lint families, the disable policy, and the coverage thresholds.
What the compiler lets callers pass is part of the behavior under test, and a cast manufactures a
caller that cannot exist.

A spec contains none of the following, exactly as source does:

Simulating an environment is not forcing an input. A spec that removes a global the types assume is
present (`vi.stubGlobal('BroadcastChannel', undefined)`, to exercise the guard that runs when a
browser lacks the API) changes the world the unit runs in, not the value handed to it.

- **Never write `as T`, `as any` or `as unknown as T`, including to build a mock or reach a private member.**
- **Never write a TypeScript suppression comment (`@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`), which `@typescript-eslint/ban-ts-comment` bans outright.**
- **Never disable a safety lint rule for a test file or block.**
- **A type-level expectation in a spec is written with Vitest's `expectTypeOf`**, such as `expectTypeOf<() => Order>().not.toExtend<Handler>()`, per `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`.

## An Exhaustiveness Guard Is Never Reached With a Contrived Value
- **Never reach a `never` guard by passing an out-of-union value.**
- **Pay for the guard's uncovered branch with an attributed `/* istanbul ignore next -- ... */` or a threshold miss, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.**

## The Only Relaxations
- **The only test-file relaxations are `@typescript-eslint/consistent-type-imports`, `require-await` and `unbound-method`.**
- **Adjust a relaxation in the shared ESLint config with the reasoning beside it, never in a disable comment.**
- **No safety rule is a test-file relaxation.**

Full rule: .rule-library/code-quality/testing/safety-standards.md
