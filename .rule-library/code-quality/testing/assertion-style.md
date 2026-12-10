---
description:
  'toStrictEqual over toEqual always; one shape assertion via objectContaining/arrayContaining where
  the full value is not the subject; a matcher nested in an expected object is bound to unknown
  first'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by:
      - 'eslint:@typescript-eslint/no-unsafe-assignment'
      - 'eslint:vitest/prefer-strict-equal'
      - 'eslint:vitest/prefer-expect-assertions'
    covers: 'partial'
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.assertions']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/assertion-style.md -->

# Assertion Style

## toStrictEqual, Never toEqual

- **Assert deep equality with `toStrictEqual`, never `toEqual`.**
- **`toStrictEqual` stays the only deep-equality spelling when the expected value is a containment
  matcher.**
- **New and modified code in a workspace with a recorded `toEqual` backlog satisfies
  `vitest/prefer-strict-equal` as though it were an error.**

Assert deep equality with `toStrictEqual`, never `toEqual`: `toEqual` treats a property holding
`undefined` as absent, ignores array holes, and accepts a class instance where a plain literal is
expected.

```typescript
// Correct: fails if `result` grows an extra key, even one holding `undefined`.
expect(result).toStrictEqual({ status: 'processed' });

// Disallowed: passes for `{ status: 'processed', retriedAt: undefined }`.
expect(result).toEqual({ status: 'processed' });
```

`toStrictEqual` stays the only deep-equality spelling when the expected value is a containment
matcher: `toEqual(expect.arrayContaining([...]))` still fails `vitest/prefer-strict-equal`. The rule
sits at `error` in the shared config. Workspaces with a recorded `toEqual` backlog grandfather it,
and new and modified code satisfies it as though it were an error
(`docs/wiki/practices/code-quality/guardrails/eslint.md`).

## Assert the Shape Once, Not Field by Field

- **When only part of a value is the subject, make one assertion carrying exactly the fields under
  test, never a run of per-field `expect` lines.**
- **Use `expect.objectContaining` for a partial object and `expect.arrayContaining` for membership
  without order.**
- **Use the same shapes inside call assertions, keeping a mock expectation to the arguments that
  matter.**

When only part of a value is the subject, make one assertion carrying exactly the fields under test:
`expect.objectContaining` for a partial object, `expect.arrayContaining` for membership without
order. A run of per-field `expect` lines is disallowed.

```typescript
// Correct: one assertion, and a failure diffs every deviating field at once.
expect(result).toStrictEqual(
  expect.objectContaining({
    archetype: 'technical-coach',
    key: 'dr-ada-marsh',
    type: 'item',
  }),
);

// Disallowed: the first miss aborts the test, so drift surfaces one field per run.
expect(result?.key).toBe('dr-ada-marsh');
expect(result?.type).toBe('item');
expect(result?.archetype).toBe('technical-coach');
```

The same shapes nest inside call assertions, keeping a mock expectation to the arguments that
matter:

```typescript
expect(suggestions.create).toHaveBeenCalledWith(
  'user-1',
  expect.objectContaining({ type: 'dimension-fill' }),
);
```

## When the Full Value Is the Subject

- **Where a field outside the assertion is legitimate, use containment.**
- **Where an extra field is a defect, assert the full literal with `toStrictEqual` and no
  containment wrapper.** That covers a projection that must emit exactly one field set and a DTO
  assembled field by field.
- **A projection's spec pairs the full literal with a key-set assertion against the projection's
  declared key list.**

```typescript
// Correct: the full literal fails on any field the projection should not have emitted.
expect(toPublicItemCard(item)).toStrictEqual({
  displayName: 'Dr. Ada Marsh',
  headline: 'Technical coach',
});

// Disallowed: containment ignores a private field the projection leaks, so the leak passes.
expect(toPublicItemCard(item)).toStrictEqual(
  expect.objectContaining({
    displayName: 'Dr. Ada Marsh',
    headline: 'Technical coach',
  }),
);
```

## Bind a Nested Matcher to `unknown`

- An asymmetric matcher (`expect.any`, `expect.objectContaining`, `expect.arrayContaining`,
  `expect.stringContaining`) is typed `any`, so one written as a property value inside an object
  literal fails `@typescript-eslint/no-unsafe-assignment`.
- **Bind the matcher to a binding annotated `unknown`, and put the binding in the object.**
- **Declare the binding in the test that uses it, or once at module scope where several tests in a
  file expect the same matcher, named per
  `docs/wiki/practices/code-quality/style/variable-naming.md`.**
- **A matcher that is itself the expected value or an argument, as in
  `toStrictEqual(expect.objectContaining({ ... }))`, assigns nothing and needs no binding.**
- **A matcher nested in an object literal needs the binding, including one inside another matcher's
  object.**
- **Never cast the matcher or disable the rule to avoid the binding, per
  `docs/wiki/practices/code-quality/testing/safety-standards.md`.**
- **Workspaces with a recorded `no-unsafe-assignment` backlog grandfather the rule, and new and
  modified code satisfies it as though it were an error.**

```typescript
// Correct: the binding is annotated `unknown`, so no `any` is assigned into the expected object.
const anyRoomClosedError: unknown = expect.any(RoomClosedError);
expect(await joinRoom(closedRoom)).toStrictEqual({ error: anyRoomClosedError });

// Disallowed: `expect.any` is typed `any`, and the property assigns it into the object, which lint
// reports as "Unsafe assignment of an `any` value."
expect(await joinRoom(closedRoom)).toStrictEqual({ error: expect.any(RoomClosedError) });
```

## An Async Test Declares That It Asserts, Not How Many Times

- **Every `async` test body opens by declaring that assertions will run**, because
  `vitest/prefer-expect-assertions` sits at `error` in the shared config with
  `onlyFunctionsWithAsyncKeyword: true`.
- **Write `expect.hasAssertions()` unless the count is itself what the test is driving.** A count
  restates the body and fails the test on every edit that changes how many `expect` calls it holds.
- **Write `expect.assertions(n)` only where the number is the claim: a handler that must run exactly
  once per rejection, a callback that must fire for every item and for nothing else.**
- **The rule governs new and modified `async` tests.** The lint accepts either form, so counted
  declarations already in the tree are not reported, and one converts to `hasAssertions` when the
  test around it is edited, unless its count is the claim.

```typescript
// Correct: the test says that it asserted, and the body is free to change how.
it('rejects a session whose item is retired', async () => {
  expect.hasAssertions();
  await expect(service.open('retired-item')).rejects.toThrow(RetiredItemError);
});

// Disallowed: the count restates the body, and drifts the first time the body changes.
it('rejects a session whose item is retired', async () => {
  expect.assertions(1);
  await expect(service.open('retired-item')).rejects.toThrow(RetiredItemError);
});
```

```typescript
// Justified: the number is the claim. The handler runs once per failed reminder and never again.
it('reports each failed reminder exactly once', async () => {
  expect.assertions(2);
  await dispatch([failingReminder, failingReminder], {
    onFailure: error => expect(error).toBeInstanceOf(DispatchError),
  });
});

// Disallowed: the count is the claim, and a handler that fires once or three times still passes.
it('reports each failed reminder exactly once', async () => {
  expect.hasAssertions();
  await dispatch([failingReminder, failingReminder], {
    onFailure: error => expect(error).toBeInstanceOf(DispatchError),
  });
});
```
