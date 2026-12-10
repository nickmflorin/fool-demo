---
description:
  'A function that decides keeps the combinations a reader holds small: sibling branches are
  mutually exclusive, a further fact is tested inside the branch it matters to, and each raw input
  is tested once per path'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.complexity', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/conditional-branching.md -->

# Exclusive Branch Paths

A whole function or method that decides anything is written as a top-down tree of simple, mutually
exclusive paths, whatever it decides with: an `if`, a `switch`, a lookup, a ternary or an early
return. The cost to minimize is the number of combinations of cases a reader holds in mind at one
line. Conditions tested side by side at one level multiply, because each combines with every other,
including combinations that can never happen. A condition tested inside a branch adds, because it
applies to that branch alone and the combinations the outer branch ruled out are never written.

## Nest Before Joining

- **Test a further fact inside the branch it matters to, at any number of levels, before joining
  conditions at one level.**
- **Never flatten a nested fork into joined tests to save an indentation level.** Indentation depth
  is not the cost, and the number of combinations is.

```text
Disallowed: three cases tested flat, so six joined tests each re-test the outer fact, and six
combinations are left for the reader to rule out by hand.
  A and 1, A and 2, B and 1, B and 3, C and 2, C and 4
  (never possible, and nothing in the code says so: A3, A4, B2, B4, C1, C3)

Correct: A, B and C fork once, and each branch tests its own two sub-cases, so the code is three
branches of two.
  A: 1, 2
  B: 1, 3
  C: 2, 4
```

## Branches at Each Level

- **Before writing the body, list the facts it decides on and order them as a tree**, forking first
  on the fact that splits the work the most.
- **Each level chooses between a few simple, mutually exclusive paths on one fact.** A later fact is
  tested only inside the branch that needs it.
- **Keep the number of combinations open at the top level as small as the tree allows**, so that
  code inside a branch reads only what that branch left open.
- **Never write a flat run of conditionals that each test a combination of facts**, where one of
  those facts has already forked the work.

## Sibling Branches Are Exclusive

The branching statements of one block partition the input, and a flat run of tests that overlap
breaks that partition.

- **The branching statements of one block are mutually exclusive, and every input takes exactly one
  of them.**
- **No operand appears in the tests of two sibling statements of one block where either test joins
  it with another operand (`&&`, `||`).** Fork on that operand once, and test every other fact
  inside the branch it applies to, in whichever nesting order the data makes exclusive.

```typescript
type Channel = 'courier' | 'email' | 'post' | 'sms';

declare const IsInstant: Record<Channel, boolean>;

// Disallowed: siblings test `address` joined with a channel, and one test reads a table, so the
// postal case with no address is left to a catch-all guard.
const deliver = (order: Order, address: Address | null): Receipt => {
  if (address === null && order.channel === 'email') {
    return skipped(order);
  }
  if (address === null && order.channel === 'courier') {
    return returnedToDepot(order);
  }
  if (address === null) {
    return awaitingAddress(order);
  }
  if (IsInstant[order.channel]) {
    return recorded(order, sendNow(order, address));
  }
  return recorded(order, queue(order, address));
};

// Correct: the function forks on the channel once, and each case tests `address` inside itself.
// `awaitingAddress` is a function because the `'sms'` and `'post'` cases share it, though they are
// not adjacent.
const awaitingAddress = (order: Order): Receipt => {
  requestAddress(order);
  return held(order);
};

const deliver = (order: Order, address: Address | null): Receipt => {
  switch (order.channel) {
    case 'email':
      if (address === null) {
        return skipped(order);
      }
      return recorded(order, sendNow(order, address));
    case 'sms':
      if (address === null) {
        return awaitingAddress(order);
      }
      return recorded(order, sendNow(order, address));
    case 'courier':
      if (address === null) {
        return returnedToDepot(order);
      }
      return recorded(order, queue(order, address));
    case 'post':
      if (address === null) {
        return awaitingAddress(order);
      }
      return recorded(order, queue(order, address));
  }
};
```

- **A run of exits that each test one operand alone is one chain, and is not that violation.**
  Arriving at a later test already means every earlier one failed.
- **On any one path through the function, the same test of an input, or its negation, occurs at most
  once.**

## A Value Standing In for a Case

- **A case stored as a value for a later test, in a local, a returned value, an argument or a field,
  is `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.**

## Functions a Branch Calls

- **Whether a branch's work moves into a function is
  `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s, and nesting
  inline is the default.**
- **What such a function takes and returns, and what its caller does with the result, is
  `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## The Listed Patterns Are Instances

- **Every pattern this rule lists is an instance of one defect, structure that makes cases multiply
  or overlap, and code that fits none of them is still held to the question of how many combinations
  a reader holds at a line and whether another structure holds fewer.**
- **A record keyed by a finite type is never the pivot**, per
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

## What Is Not a Violation

- **A guard clause that exits on an original condition (a parameter, a field, or the result of a
  call that is the first to learn it) is never a violation, however many such guards open the
  function.** A guard on an empty value that stands in for a case an earlier test knew is
  `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.
- **A value computed before a pivot that is real on every path, such as a loaded row, is never a
  violation.**

## Applying the Convention

- **New code conforms, and an existing function converts in a change that already edits it, never in
  a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**
