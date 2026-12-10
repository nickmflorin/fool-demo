<!-- Rule-sync: 0ae09b2c7c2c -->

# Assertion Style

This page argues why deep equality is always `toStrictEqual`, why a value that is only partly the
subject gets one containment assertion rather than a run of per-field checks, and why a matcher
nested in an expected object is bound to `unknown` first.

## Content

An assertion pins behavior, and it pins exactly as much as the matcher checks. The first two
conventions on this page attack the same failure mode: an assertion that reads as stronger than it
is. `toEqual` reads as "these objects are equal" while ignoring three whole classes of difference,
and a stack of per-field `expect` lines reads as covering an object while checking a hand-picked
subset one abort at a time. The third governs how a matcher nested in an expected object is typed,
so that the lint rule against assigning an `any` accepts it. The fourth governs the declaration an
`async` test opens with, which says that assertions ran and stops short of counting them.

### What Belongs Here

This page sets which matchers a test body asserts with: the deep-equality spelling, containment
matchers, the boundary between partial and full-value assertions, how a matcher nested in an
expected object is typed, and the assertion-count declaration an `async` test opens with.

### What Does Not

Two neighboring subjects have pages of their own:

- **How spec files are divided, named and parameterized**: [Spec Structure](./spec-structure.md)
- **The type-safety bar test code is held to**: [Safety Standards in Tests](./safety-standards.md)

## toStrictEqual, Never toEqual

`toEqual` performs a deliberately forgiving comparison, and each thing it forgives is a real
regression class:

- **A property holding `undefined` counts as absent.** A serializer that starts emitting
  `retriedAt: undefined` (a key that will become `null` after a JSON round-trip) passes a `toEqual`
  against the old shape.
- **Array holes equal `undefined` entries.** A mapper that produces a sparse array instead of a
  dense one passes.
- **Class identity is ignored.** A function that starts returning a plain literal where it returned
  an entity instance, or the reverse, passes, though `instanceof` checks downstream now behave
  differently.

`toStrictEqual` fails all three, at the cost of nothing: a test whose expectation is genuinely met
passes under both matchers. The strict form is therefore the only spelling in use:

```typescript
// Correct: fails if `result` grows an extra key, even one holding `undefined`.
expect(result).toStrictEqual({ status: 'processed' });

// Disallowed: passes for `{ status: 'processed', retriedAt: undefined }`.
expect(result).toEqual({ status: 'processed' });
```

The strict spelling is enforced, not aspirational: `vitest/prefer-strict-equal` sits at `error` in
the shared config (`tooling/eslint/src/configs/base/vitest.mjs`). The suites predate the rule, so
the workspaces carry recorded grandfather backlogs in their `eslint.config.mjs` files. The size of
each backlog is the linter's to report rather than this page's: a count written here is wrong the
first time anyone fixes or adds a violation, which is why
[ESLint Configuration](../../monorepo/guardrails/eslint.md) records none beside the entry either.
Per [the ESLint discipline](../guardrails/eslint.md), new and modified code satisfies the rule as
though it were an error while the backlog burns down. The `toEqual` calls still in the tree are
tracked debt, not a style to mirror.

## Assert the Shape Once, Not Field by Field

When only part of a value is the subject, the house form is one assertion carrying exactly the
fields under test. The alternative, a run of per-field `expect` lines, is the shape this section
exists to retire. Such a run picks fields off one result one line at a time, an
`expect(result?.id).toBe('456')` followed by an `expect(result?.voiceLabel)` and on through every
field its author thought of, and it has two structural costs:

- **Failures surface one field per run.** The first miss aborts the test body, so when the result
  drifts in three fields, the developer discovers them across three test runs. A containment
  assertion diffs every deviating field in one failure report.
- **The covered subset is invisible.** A run of field picks reads as "the result is checked", but
  which fields are _not_ checked takes a careful diff against the type to see. One
  `objectContaining` literal is the checked subset, stated as data.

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

`expect.arrayContaining` is the same idea for collections: membership without asserting order or
completeness. A spec asserting that a GraphQL type declares a set of fields uses it to avoid
coupling the test to field order, and pairs it with a `not.toContain` for the field that must be
absent:

```typescript
expect(fieldNames).toStrictEqual(expect.arrayContaining(['itemId', 'scenarioKey']));
expect(fieldNames).not.toContain('internalNotes');
```

The shapes nest, which is where the assertion-count savings compound. A mock-call expectation names
only the arguments that matter, however deep they sit, so a suggestion payload passed to a mock is
asserted with nested `objectContaining` and `stringContaining`, in one `toHaveBeenCalledWith`:

```typescript
const dedupeKey: unknown = expect.stringContaining('user-1:domain-knowledge:');
expect(suggestions.create).toHaveBeenCalledWith(
  'user-1',
  expect.objectContaining({ dedupeKey, type: 'dimension-fill' }),
);
```

One spelling detail: `toStrictEqual` remains the deep-equality matcher even when the expected value
is a containment matcher. `toEqual(expect.arrayContaining([...]))` fails `prefer-strict-equal` like
any other `toEqual`, and keeping a single spelling means a reader never has to ask whether a
particular `toEqual` was a deliberate loosening.

## When the Full Value Is the Subject

Containment is for values that are only partly the subject; where the complete value is the behavior
under test, a containment matcher under-asserts, because an extra field is precisely the defect
being guarded against. The canonical case is a projection whose whole contract is that it funnels
exactly the catalog's public fields through unchanged: its spec asserts the full literal and pairs
it with a key-set assertion against the projection's declared key list, so a private field leaking
through fails on the shape before it fails anywhere else. Wrapping that expectation in
`objectContaining` would let the projection leak a private field without failing anything:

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

The boundary turns on one question: is a field outside the assertion legitimate? Where it is, the
assertion uses containment; where an extra field is a defect, it asserts the full literal with
`toStrictEqual`.

## A Nested Matcher Is Bound to `unknown` First

An asymmetric matcher (`expect.any`, `expect.objectContaining`, `expect.arrayContaining`,
`expect.stringContaining`) is typed `any`, because it has to stand in for a value of whatever type
the expectation holds at that position. The typing is harmless where the matcher is the whole
expected value or an argument, as every example above uses it. It becomes a lint error where the
matcher is a property inside an object literal, because the literal then assigns an `any` into a
property, and `@typescript-eslint/no-unsafe-assignment` reports that assignment. The fix is a
binding annotated `unknown`, which the rule accepts, and which costs the assertion nothing:

```typescript
// Correct: the binding is annotated `unknown`, so no `any` is assigned into the expected object.
const anyRoomClosedError: unknown = expect.any(RoomClosedError);
expect(await joinRoom(closedRoom)).toStrictEqual({ error: anyRoomClosedError });

// Disallowed: `expect.any` is typed `any`, and the property assigns it into the object, which lint
// reports as "Unsafe assignment of an `any` value."
expect(await joinRoom(closedRoom)).toStrictEqual({ error: expect.any(RoomClosedError) });
```

`unknown` accepts every value, `toStrictEqual` takes an expected value of any type, and the matcher
object is unchanged at run time, so the assertion checks exactly what it checked before the binding.
A test declares the binding beside the assertion that uses it. Where several tests in one file
expect the same matcher, one binding at module scope serves them all, named per
[Variable Naming](../style/variable-naming.md).

### The Alternatives This Rules Out

Four other ways of silencing the report each give something up:

- **A cast**, such as `expect.any(RoomClosedError) as unknown`: a type assertion is what
  [Safety Standards in Tests](./safety-standards.md) forbids in a spec, and it hides the `any` where
  the annotation never produced one to hide.
- **A disable comment**: the same page forbids disabling a safety rule for a test file or block.
- **Wrapping the whole expectation in `objectContaining`**: containment ignores a field the value
  should not carry, which [When the Full Value Is the Subject](#when-the-full-value-is-the-subject)
  rules out wherever an extra field is a defect.
- **Per-field assertions**: a run of `expect` lines is the shape
  [Assert the Shape Once, Not Field by Field](#assert-the-shape-once-not-field-by-field) retires.

### Where the Rule Is Enforced

The rule sits at `error` in the shared type-aware configuration, and workspaces with a recorded
backlog grandfather it in their `eslint.config.mjs` files, where it reports as a warning. Per
[the ESLint discipline](../guardrails/eslint.md), new and modified code satisfies it as though it
were an error. A nested matcher written in a grandfathered workspace is therefore bound to `unknown`
too, since the warning there is the same defect CI reports as a failure elsewhere.

## An Async Test Declares That It Asserts, Not How Many Times

`vitest/prefer-expect-assertions` sits at `error` in the shared config with
`onlyFunctionsWithAsyncKeyword: true`, so every `async` test body opens by declaring that assertions
will run. The declaration exists for a failure the runner cannot see on its own: a rejection before
the first `expect`, a promise never awaited, or a callback that never fires each lets an `async`
body reach its end passing having checked nothing.

Both `expect.hasAssertions()` and `expect.assertions(n)` satisfy the rule. Write `hasAssertions`
unless the count is itself what the test is driving.

A count is a second thing to keep in step with the body. `expect.assertions(3)` records how many
`expect` calls the body held on the day it was written, and the body changes for reasons that have
nothing to do with what it proves: three field checks fold into one containment assertion per the
section above, or a fourth check joins them. Each such edit fails the test on the count, and the
failure reads as a miscount rather than as the regression it is not. `hasAssertions` survives every
one of those edits and guards against the same empty-run failure.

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

`expect.assertions(n)` earns its place only where the number is the claim: a handler that must run
exactly once per rejection, a callback that must fire for every item and for nothing else. There a
change to the count is a change in behavior, which is what the test should catch.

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

This governs new and modified `async` tests. The lint accepts either form, so the counted
declarations already in the tree are neither reported nor precedent; rewrite one to `hasAssertions`
when the test around it is already being edited, and leave the rest to the change that touches them.
