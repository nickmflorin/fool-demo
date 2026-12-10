---
description:
  'An if chain or a switch over a finite type covers every member, with an annotated return first
  and a never guard only past its gate'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/finite-set-switch-default', 'eslint:larder/no-duplicate-switch-case-bodies']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Finite Dispatch Statements

<!-- illustrative-names: @larder/lib -->

<!-- illustrative-paths: packages/library/src/typeguards/assert-never.ts -->

This rule governs an `if` chain or a `switch` that dispatches over a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

A dispatch over a finite type never takes a catch-all form.

- **Never write an `if`/`else if` chain with no `else`, which falls off the end into an implicit
  `undefined`.**
- **Never write an `if`/`else if` chain ending in an unconditional `return`, or in an `else`
  producing a real value.** Both are catch-alls that absorb every member added later and compile
  silently.
- **Never write a `switch` whose `default` returns, renders or throws a real value.**

A `default` over a finite type exists only to prove exhaustiveness with a `never` assertion, and
never produces a real value.

- **List the labels of cases that share one body together and write the body once**, as
  `case 'active': case 'pending': return 'open';`, never the same body under each case, and leave a
  body that reads the switched object under its own label, because each label narrows it
  differently.

An `if`/`else if` chain is admissible only where neither a lookup record nor a `switch` can express
the dispatch, and only when it ends in `return assertNever(value)` (the helper under Approach 3).
The assertion is required rather than preferred, because only a `switch` covering the union earns
the compiler's check from its own cases.

## The Gate on the `never` Guard

- **Write a `default` only when the branch structure fails both questions below.**
- **Delete the `default` if every case can `return`, `throw` or `continue` and the function is
  annotated with a return type excluding `undefined`.** A `switch` in return position practically
  always qualifies.
- **Use a record where the dispatch can be one.** `Record<Union, T>` covers value mapping and
  `Record<Union, (…) => void>` covers side-effecting dispatch, so "the branches perform effects" is
  not a reason for a `default`.
- **Keep the `default` of a `switch` that pins an earlier guard clause, whatever the two questions
  answer**, because the guard is unpinned without it, per
  `.rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md`.

The two questions are whether each branch can exit on its own and whether the dispatch can be a
record.

What fails both is a `switch` embedded mid-flow that the surrounding code continues past: cases that
`break` rather than exit, mutating locals the rest of the function reads. A `void`, `ReactNode` or
`| undefined` return type defeats the ending-return check.

Every `never` guard is an uncoverable branch under the 100 percent coverage thresholds (lines,
functions, branches, statements), and a test cannot reach it without the type assertion
`docs/wiki/practices/code-quality/testing/safety-standards.md` refuses. It is paid for with an
attributed `/* istanbul ignore next -- … */` or a threshold miss.

## Approach 2: Annotate a Return Type That Excludes `undefined`

- **Move the conditional into its own function, annotate a return type excluding `undefined`, and
  dispatch with a `switch` carrying no `default`.**
- **An annotation of `string | undefined` reintroduces the fallthrough.**
- **When a member produces nothing, annotate `| null` and `return null` from that member's own
  `case`.** A `null` returned for members the function has no result for, whose work the caller then
  does behind a test of the `null`, is
  `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.
- **Never annotate `| undefined`, and never `return null` from a trailing branch.**

```typescript
type Status = 'active' | 'archived' | 'draft';

// Correct: the annotation excludes `undefined` and the `switch` covers the union, so adding a
// member fails here with "lacks ending return statement".
const getStatusLabel = (status: Status): string => {
  switch (status) {
    case 'active':
      return 'Active';
    case 'archived':
      return 'Archived';
    case 'draft':
      return 'Draft';
  }
};

// Disallowed: the trailing return is a catch-all, so adding 'deleted' to `Status` compiles and
// silently labels it 'Draft'.
const getStatusLabel = (status: Status): string => {
  if (status === 'active') {
    return 'Active';
  } else if (status === 'archived') {
    return 'Archived';
  }
  return 'Draft';
};

// Correct, and only where a `switch` cannot express the dispatch: the chain ends in the `never`
// assertion, so adding a member fails with "Argument of type '"deleted"' is not assignable to
// parameter of type 'never'".
const getStatusLabel = (status: Status): string => {
  if (status === 'active') {
    return 'Active';
  }
  if (status === 'archived') {
    return 'Archived';
  }
  if (status === 'draft') {
    return 'Draft';
  }
  return assertNever(status);
};
```

The diagnostic is a reachability check, so a trailing `return` and a catch-all `else` satisfy it
without checking anything, and only a `switch` earns the credit from covering the union. A chain of
`if`s with no terminus reports the error even when it covers every member, so it cannot be written.

- **Return the assertion and take no `else`, because `no-else-return` is `error` in
  `tooling/eslint/src/configs/base/core.mjs`.**
- **An inline `const _exhaustive: never = value` belongs only to a `void` switch (Approach 3, form
  2).**

The chain's redundant final condition draws `@typescript-eslint/no-unnecessary-condition`, which is
inherent to the form.

- **In React, a choice of what to render by a member is a record of components keyed by the union,
  never a function that switches on the member and returns a node**, per
  `.rule-library/code-quality/react/render-functions-are-components.md`.
- **A dispatch in a component that produces a value, such as a class list or a label, takes this
  approach, and its annotation excludes `undefined` even where the prop it feeds accepts
  `undefined`.**

```tsx
type Variant = 'error' | 'success' | 'warning';

// Disallowed: the annotation matches `className`, which accepts `undefined`, so adding a variant
// compiles and that variant's badge renders unstyled.
const badgeClassName = (variant: Variant): string | undefined => {
  if (variant === 'success') {
    return 'bg-green-100 text-green-900';
  } else if (variant === 'warning') {
    return 'bg-amber-100 text-amber-900';
  }
};

// Disallowed: `string` excludes `undefined`, but the trailing return is a catch-all, so an added
// variant is styled as an error rather than failing the build.
const badgeClassName = (variant: Variant): string => {
  if (variant === 'success') {
    return 'bg-green-100 text-green-900';
  } else if (variant === 'warning') {
    return 'bg-amber-100 text-amber-900';
  }
  return 'bg-red-100 text-red-900';
};

// Correct: `string` excludes `undefined` and the `switch` covers the union, so an added variant
// fails to compile.
const badgeClassName = (variant: Variant): string => {
  switch (variant) {
    case 'error':
      return 'bg-red-100 text-red-900';
    case 'success':
      return 'bg-green-100 text-green-900';
    case 'warning':
      return 'bg-amber-100 text-amber-900';
  }
};
```

## Approach 3: `switch` With a `never` Guard

- **Use this approach only where the gate is met.**

The common mistake is a guard on a `switch` that returns from every case:

```typescript
type Status = 'active' | 'archived' | 'draft';

// Disallowed: every case returns and the return type is annotated, so a missing member already
// fails to compile. The `default` buys nothing and costs an uncoverable branch.
const applyTransition = (status: Status, item: Item): Item => {
  switch (status) {
    case 'active':
      return activate(item);
    case 'archived':
      return archive(item);
    case 'draft':
      return reset(item);
    default:
      return assertNever(status);
  }
};

// Correct: the same switch with the `default` deleted; a new member still fails to compile.
const applyTransition = (status: Status, item: Item): Item => {
  switch (status) {
    case 'active':
      return activate(item);
    case 'archived':
      return archive(item);
    case 'draft':
      return reset(item);
  }
};
```

Once the gate is met, two forms are acceptable.

- **Reach for `assertNever` only after extraction has been tried and failed.**

1. **Use `assertNever` wherever the enclosing context can call it.** It proves exhaustiveness at
   compile time, throws on an unexpected runtime value, and its `never` return type satisfies the
   enclosing function's return type on that path.
   - A `switch` dispatching on one value is nearly always liftable into a function taking that value
     alone (Approach 2), and an accumulator does not meet the gate. What survives extraction is a
     `switch` whose cases mutate several locals the rest of the function reads.

   ```typescript
   type SessionEvent =
     | { readonly kind: 'created' }
     | { readonly kind: 'deleted' }
     | { readonly kind: 'renamed'; readonly to: string };

   // Disallowed: the accumulator makes the `default` look required, but the dispatch lifts into a
   // function taking one event.
   const summarize = (events: readonly SessionEvent[]): Summary => {
     const summary = createEmptySummary();
     for (const event of events) {
       switch (event.kind) {
         case 'created':
           summary.created += 1;
           break;
         case 'deleted':
           summary.deleted += 1;
           break;
         case 'renamed':
           summary.renames.push(event.to);
           break;
         default:
           assertNever(event);
       }
     }
     return summary;
   };

   // Correct: `applyEvent` handles one event and returns on every branch, so its `switch` needs no
   // `default`, and the loop holds the accumulation alone.
   const applyEvent = (summary: Summary, event: SessionEvent): Summary => {
     switch (event.kind) {
       case 'created':
         return { ...summary, created: summary.created + 1 };
       case 'deleted':
         return { ...summary, deleted: summary.deleted + 1 };
       case 'renamed':
         return { ...summary, renames: [...summary.renames, event.to] };
     }
   };

   const summarize = (events: readonly SessionEvent[]): Summary =>
     events.reduce(applyEvent, createEmptySummary());
   ```

2. **Use an inline `never` binding where the switch produces nothing and there is nothing to
   throw.** Available only in a function returning `void`.

   ```typescript
   const emit = (status: Status): void => {
     switch (status) {
       case 'active':
         emitActive();
         break;
       case 'archived':
         emitArchived();
         break;
       case 'draft':
         emitDraft();
         break;
       default: {
         const _exhaustive: never = status;
       }
     }
   };
   ```

   - **Brace the `default` that holds the inline `never` binding, and give the binding a leading
     underscore.** Lint enforces both: `no-case-declarations` is `error` in
     `tooling/eslint/src/configs/base/core.mjs`, and `varsIgnorePattern: '^_'` is set in
     `tooling/eslint/src/configs/base/typescript.mjs`.

- **Import `assertNever` from `@larder/lib/typeguards`
  (`packages/library/src/typeguards/assert-never.ts`) and never declare a copy.**

```typescript
import { assertNever } from '@larder/lib/typeguards';
```

- **A `default` never absorbs future members and never throws a generic error.**

```typescript
// Disallowed: absorbs every future member of `Status`.
default:
  return record;

// Disallowed: defers to runtime the check the compiler would have done for free.
default:
  throw new Error(`Unknown status: ${status}`);

// Correct, where the gate is met: `assertNever` gives the compile-time check and the runtime throw.
default:
  return assertNever(status);
```
