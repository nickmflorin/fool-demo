<!-- Rule-sync: d09973d07fc8 -->

# Partial Module Mocks

This page argues why a spec that mocks a module other code also imports keeps the real module and
overrides only the members it replaces.

## Content

A `vi.mock` call does not replace a module for the unit under test alone. Vitest hoists the call
above the spec's imports and swaps the module in its registry, so every importer the test loads
receives the factory's return value: the unit under test, every component it renders, and every
function those call in turn. The members a factory declares are therefore the whole module, as far
as that test run knows.

### What Belongs Here

This page sets how the factory of a `vi.mock` call is written, and the one case where a wholesale
factory is allowed.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a component under test is wrapped and rendered**: [Spec Structure](./spec-structure.md)
- **What a unit test may reach past its code, and why mocking comes first**:
  [Unit Test Scope](../../testing/unit-test-scope.md)

## A Wholesale Mock Breaks Specs It Never Names

A factory that returns only the members the test needs leaves every other export of the module
`undefined`. The spec passes on the day it is written, because nothing it renders reads those
members yet. The failure arrives from a change to a different file: a component the spec renders
starts importing another member of the mocked module, the import resolves to `undefined`, and the
render throws.

The examples on this page mock a feedback module that exports a `toast` function and an
`InlineMessage` component:

```tsx
// packages/ui/src/feedback/index.tsx
export const toast = (message: string): void => {
  /* ... */
};

export const InlineMessage: FC<{ readonly text: string }> = ({ text }) => <p>{text}</p>;
```

A spec for an order form mocks the module to assert on `toast`. Once the order form starts rendering
`InlineMessage`, a wholesale mock hands it `undefined`, and React reports the render as an invalid
element type:

```text
Error: Element type is invalid: expected a string (for built-in components) or a class/function
(for composite components) but got: undefined.
```

The spec that fails never mentioned `InlineMessage`, and the change that broke it touched no spec at
all. Every other spec carrying the same factory fails with it, so the author of the shared component
debugs a set of unrelated suites whose only common cause is a mock none of them states.

## The Partial Mock Keeps the Rest of the Module Real

A partial mock spreads the real module and overrides only the members the test replaces, so every
member the test does not name keeps its real implementation:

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

The spread costs one line, and it makes the mock state exactly what the test changes. A shared
component that starts importing another member of the module gets the real member, so its change
reaches only the specs that assert on it. The type argument to `importOriginal` keeps the spread
typed, so an override whose shape no longer matches the real member is a type error at the mock
rather than a failure inside a render.

## What Enforces the Rule

The write gate holds a spec writer on this rule whenever the write carries a `vi.mock` call, so the
requirement is in front of the author at the moment the mock is written. The ESLint rule
`larder/no-wholesale-module-mocks` then reports a factory that returns an object literal with no
spread, and it catches a mock the gate never saw, such as one written by hand outside an agent
session.

Specs written before the rule carry factories that it would report, so each workspace whose specs
still do grandfathers the rule at the workspace level, per [ESLint](../guardrails/eslint.md). A
grandfathered rule reports as a warning, and the workspace removes its entry when the last factory
is converted. A factory that returns a call or a variable is never reported, because the rule does
not guess at a value it cannot read, and neither is `vi.doMock` or a `vi.mock` call with no factory.

### A Module Only the Unit Imports

The lint rule reports every object-literal factory, because it cannot know which modules other code
the test loads also imports, or will import later. That makes the rule over-report for a module only
the unit under test imports and whose real code must never load, such as an SDK that opens
connections on import: the spread form is no route there, because `importOriginal()` runs the real
module. The escape is a wholesale factory with an inline disable of
`larder/no-wholesale-module-mocks` carrying a reason, per
[Escape Hatches](../guardrails/escape-hatches.md), so the exception is stated where it is made and a
reviewer can read why.
