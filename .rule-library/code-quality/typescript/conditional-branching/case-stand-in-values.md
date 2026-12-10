---
description:
  'A branch tests the original fact where the code first has it; a case an earlier test knew is
  never stored as a null, a flag, an empty value or a default for a later test to read back, in a
  local, a returned value, an argument or a field'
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

# Case Stand-In Values

A branch tests the fact that tells its cases apart, where the code first has that fact. A case an
earlier test already knew is never written into a value for a later test to read back.

## A Branch Tests the Original Fact

- **A branch tests the fact that tells the cases apart, where the code first has it, never a value
  computed from that fact that no longer names the case.** Where a function holds both the input
  that decided a case and an empty value that case produced, a test of the case reads the input.
- **Once a test has told the code which case it is in, that case's work is written inside that
  branch.** The case is never stored as a `null`, an `undefined`, a `false`, an empty string, an
  empty collection or a default for a later test to read back. A ternary that passes `null` or
  another empty value through to a lookup or a call, and an `if` that then tests the result, is such
  a stand-in, and so is a helper that returns an empty value only to be tested.
- **A stand-in is banned wherever it travels: a local, a returned value, an argument or a field.**
- **A stand-in is banned whatever else reads the value.** A value that is tested and then used on
  its real side is still a stand-in where its empty side exists only to be tested.
- **One empty value the code writes never stands for two causes, and two empty values it writes
  never tell two causes apart**, as a returned `null` beside `undefined` or `null` beside `true`
  does. Each cause is a named member of a union.

```typescript
// Disallowed: `carrier` is `null` for two causes, an order with no address and an address no
// carrier serves, and it is tested and then used. The later test reads `order.address` again to
// tell the two causes apart.
const quote = async (order: Order): Promise<Quote> => {
  const carrier = order.address === null ? null : await carriers.serving(order.address);
  if (carrier === null) {
    return order.address === null ? pickupQuote(order) : unserviceable(order);
  }
  return shippingQuote(order, carrier);
};

// Correct: each fact is tested where the code first has it, and each case's work sits in its
// branch. The lookup's miss is a fact of the data, tested once.
const quote = async (order: Order): Promise<Quote> => {
  if (order.address === null) {
    return pickupQuote(order);
  }
  const carrier = await carriers.serving(order.address);
  if (carrier === null) {
    return unserviceable(order);
  }
  return shippingQuote(order, carrier);
};
```

## Code That Stores a Case Is Rewritten

- **Code that stores a case for a later test is rewritten, never patched.** Find the test that
  produced the empty value and fork there, move the work that sat behind the later test into the
  branches, test each further fact inside the branch it matters to, and delete the later test. The
  rewrite reorders and re-nests the statements wherever the branches need it.

```typescript
// Disallowed: the flag becomes a hold or `null`, the hold becomes a standing hold or `null`, and
// the one decision is made last, by a test of what two transforms left.
type Hold = 'fraud' | 'stock';

const HoldOfFlag: Record<'review' | 'short', Hold> = { review: 'fraud', short: 'stock' };

// Returns null for a 'stock' hold once the order is restocked.
declare const standingHoldOf: (hold: Hold, order: Order) => Hold | null;

const ship = (order: Order): Shipment => {
  const hold = order.flag === null ? null : HoldOfFlag[order.flag];
  const standingHold = hold === null ? null : standingHoldOf(hold, order);
  if (standingHold !== null) {
    return refused(standingHold);
  }
  return dispatched(order);
};

// Correct: each level forks on one fact, and each path returns its whole result.
const ship = (order: Order): Shipment => {
  if (order.flag === null) {
    return dispatched(order);
  }
  switch (order.flag) {
    case 'review':
      return refused('fraud');
    case 'short': {
      if (order.isRestocked) {
        return dispatched(order);
      }
      return refused('stock');
    }
  }
};
```

- **Work the branches share after the rewrite is a function each of them calls**, per
  `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`.
- **Where the empty value came from a function, the rewrite crosses the call into that function**,
  per `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## No Folded Condition Local

A local that folds several inputs into one name hands a later condition a value that stands for
several causes.

- **No local has an initializer that joins two or more inputs (`&&`, `||`, `??`, a ternary) and
  every reader a condition.** Test the inputs at the branch, whatever the number of conditions that
  read the local.

```typescript
// Disallowed: `isHeld` folds two inputs, and two later conditions each decode it again.
const dispatch = (order: Order, carrier: Carrier | null): Dispatch => {
  const isHeld = carrier === null || order.isFlagged;
  if (isHeld && order.isPrepaid) {
    return refundQueued(order);
  }
  if (isHeld) {
    return held(order);
  }
  return shipped(order, carrier);
};

// Correct: each input is tested once, where its behavior happens, and the prepaid fact is tested
// inside the held case.
const dispatch = (order: Order, carrier: Carrier | null): Dispatch => {
  if (carrier === null || order.isFlagged) {
    if (order.isPrepaid) {
      return refundQueued(order);
    }
    return held(order);
  }
  return shipped(order, carrier);
};
```

- **A boolean derived from one input by a computation is still allowed.**
- **A local that is a real value on one path and `null`, `undefined` or `false` on the other, whose
  empty side a later test reads, stands in for a condition and is never written.** It is the
  stand-in that A Branch Tests the Original Fact bans, in the forms of a ternary, a `&&`, a `??` or
  a conditional `await`, as in `const x = a && b ? await f() : null; if (x === null)`. Test the
  original conditions where they are, and exit there.

## The Listed Forms Are Instances

- **Every form this rule lists is an instance of one defect: a case a test knew, written into a
  value that no longer names it and read back by a later test.** Code that fits none of the listed
  forms is still held to that question.

## What Is Not a Stand-In

- **A value that still names every case is not a stand-in: a union with one member per case, which a
  later `switch` dispatches over.** A function that decides and returns such a union has made the
  decision once, and a test of its result is a test of the original fact.
- **A derived value that is data, which every reader renders, stores or computes with and none tests
  to learn a case, is not a stand-in.**
- **An absence that is a fact of the data is not a stand-in: a lookup that found nothing, a filter
  that matched nothing, an optional field, a nullable column.** It has one meaning, it is tested
  once, where the code first has it, and the code branches there.
- **An input whose own type tells an absent value from an explicit `null` is data, not two
  stand-ins**, as an optional parameter that also accepts `null` is.

## Applying the Convention

- **New code conforms, and an existing function converts in a change that already edits it, never in
  a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A change that would add a case, a cause or a test to a stand-in converts the stand-in instead,
  with every function the value passes through**, because those are layers the change passes
  through, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**
