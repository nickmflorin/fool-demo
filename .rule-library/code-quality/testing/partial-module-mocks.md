---
description: 'A vi.mock of a shared module spreads the real one and overrides only what it replaces'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.setup']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/partial-module-mocks.md -->

# Partial Module Mocks

A `vi.mock` call in a spec file replaces its module for every importer the test loads, the
components the test renders and the functions it calls included.

## A Shared Module Is Mocked in Part

- **Every `vi.mock` factory is a partial mock**, because no check can tell which modules other code
  the test renders or calls also imports, or will import later.
- **The factory of a partial mock takes `importOriginal`, spreads the real module as
  `...(await importOriginal<typeof import('<module>')>())`, and overrides only the members the test
  replaces.**
- **Never replace a module wholesale with a factory that returns only the members the test needs.**
  Every member the factory leaves out is `undefined` to every importer, so a component the spec
  renders breaks the spec as soon as it imports another member of that module.
- **A module only the unit under test imports, whose real code must never load (an SDK that opens
  connections on import), is the one exception.** Its wholesale factory carries an inline disable of
  `larder/no-wholesale-module-mocks` with a `-- ` reason, per
  `docs/wiki/practices/code-quality/guardrails/escape-hatches.md`, because `importOriginal()` would
  run the real module.

The mocked module exports more than the member the test replaces, and a component the spec renders
imports one of the others:

```tsx
// packages/ui/src/feedback/index.tsx
export const toast = (message: string): void => {
  /* ... */
};

export const InlineMessage: FC<{ readonly text: string }> = ({ text }) => <p>{text}</p>;
```

```typescript
// apps/web/src/orders/tests/order-form.spec.tsx
// Correct: the real module is spread, so `InlineMessage` stays real for every importer.
vi.mock('@app/ui/feedback', async importOriginal => ({
  ...(await importOriginal<typeof import('@app/ui/feedback')>()),
  toast: vi.fn(),
}));

// Disallowed: the factory returns only `toast`, so `InlineMessage` is undefined to its importers.
vi.mock('@app/ui/feedback', () => ({
  toast: vi.fn(),
}));
```

## What Enforces the Rule

- **The ESLint rule `larder/no-wholesale-module-mocks` reports a `vi.mock` factory that returns an
  object literal with no spread.**
- **A workspace whose specs still carry such a factory grandfathers the rule at the workspace level,
  per `docs/wiki/practices/code-quality/guardrails/eslint.md`, and removes the entry when its last
  factory is converted.**
- **The ESLint rule reports nothing for a factory that returns a call or a variable, and it never
  reports `vi.doMock` or a `vi.mock` with no factory.**
