---
description:
  'Tests never relax the safety standards that govern source: no type assertions, no unsafe casts,
  no disabled safety rules in specs'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:@typescript-eslint/no-explicit-any']
    covers: 'partial'
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/safety-standards.md -->

# Safety Standards in Tests

Every safety standard that governs source governs specs, unrelaxed: TypeScript at full strictness,
the no-type-assertions rule (`docs/wiki/practices/code-quality/typescript/type-coercion.md`), the
unsafe-type and promise-correctness lint families, the disable policy, and the coverage thresholds.
What the compiler lets callers pass is part of the behavior under test, and a cast manufactures a
caller that cannot exist.

A spec contains none of the following, exactly as source does:

- **Never write `as T`, `as any` or `as unknown as T`, including to build a mock or reach a private
  member.**
- **Never write a TypeScript suppression comment (`@ts-expect-error`, `@ts-ignore` or
  `@ts-nocheck`), which `@typescript-eslint/ban-ts-comment` bans outright.**
- **Never disable a safety lint rule for a test file or block.**

```typescript
// Disallowed: the double assertion silences the structural mismatch the compiler reported.
const config = { get: vi.fn() } as unknown as ConfigService;

// Correct: substitute at the DI seam, which accepts the stub without a cast.
const moduleRef = await Test.createTestingModule({
  providers: [PersonaService, { provide: ConfigService, useValue: { get: vi.fn() } }],
}).compile();
```

- **A type-level expectation in a spec is written with Vitest's `expectTypeOf`**, such as
  `expectTypeOf<() => Order>().not.toExtend<Handler>()`, per
  `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`.

Simulating an environment is not forcing an input. A spec that removes a global the types assume is
present (`vi.stubGlobal('BroadcastChannel', undefined)`, to exercise the guard that runs when a
browser lacks the API) changes the world the unit runs in, not the value handed to it.

## An Exhaustiveness Guard Is Never Reached With a Contrived Value

- **Never reach a `never` guard by passing an out-of-union value.**
- **Pay for the guard's uncovered branch with an attributed `/* istanbul ignore next -- ... */` or a
  threshold miss, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.**

Reaching a `never` guard by passing an out-of-union value requires a type assertion. The guard's
uncovered branch is paid for with an attributed `/* istanbul ignore next -- ... */` or a threshold
miss (`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`).

```typescript
// Disallowed: 'archived' is not an ItemStatus; the assertion exists only to defeat the union.
expect(() => statusLabel('archived' as ItemStatus)).toThrow();

// Correct: the spec covers every member of the union, and the guard carries an attributed ignore in
// the source.
expect(statusLabel('active')).toBe('Active');
expect(statusLabel('paused')).toBe('Paused');
```

## The Only Relaxations

- **The only test-file relaxations are `@typescript-eslint/consistent-type-imports`, `require-await`
  and `unbound-method`.**
- **Adjust a relaxation in the shared ESLint config with the reasoning beside it, never in a disable
  comment.**
- **No safety rule is a test-file relaxation.**

The only test-file relaxations are rules whose rationale does not hold in a test context:
`@typescript-eslint/consistent-type-imports`, `require-await` and `unbound-method`. They are
adjusted in the shared ESLint config with the reasoning beside them
(`tooling/eslint/src/configs/base/vitest.mjs`), never in a disable comment. No safety rule is among
them.
