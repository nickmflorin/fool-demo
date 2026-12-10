---
description:
  'Loop as little as the result needs, in every form of looping (a method chain, a reduce, a for or
  while loop, any accumulation): walks over the same values are collapsed into one pass that
  produces every result, an intermediate array that only feeds the next call is folded into that
  call, and a question a pass can answer is never asked by a second pass'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['performance.compute', 'simplicity.economy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/iteration-passes.md -->

# Iteration Passes

Loop as little as the result needs. Work over one source is one pass: whenever code walks the same
values more than once, whether adjacent or a few lines apart, collapse the walks into one pass that
produces every result. Each extra traversal is one more thing a reader follows and one more place
the two can drift apart.

- **Every form of looping counts**: an array method or a chain of them, a `reduce`, a `for`,
  `for...of` or `while` loop, a recursion over the members, a spread or `Array.from` that copies a
  collection, and any other code that accumulates a result by walking values. The bullets and
  examples below name common cases and never bound the rule.
- **Before writing a loop, look for one already walking the same values, and do the work there.**
- **Two results built from one collection are accumulated in one pass.** Two loops or two
  `filter`/`map` chains that build two different things become a `reduce` into one object whose keys
  are the results, an `Object.groupBy` or a `flatMap` where the results are a partition or a
  flattening, or one `for...of` where the accumulation is genuinely imperative.
- **Two aggregates over one collection, such as a count and a total, are one `reduce`.**
- **A pass that maps a collection to a shape and a pass that then re-reads that shape to derive
  something are one pass where the derivation can run on the element.**

```typescript
// Correct: one pass derives each total from the order it meets.
const totals = orders.map(order => order.quantity * order.unitPrice);

// Disallowed: the first pass maps each order to a line, and the second re-reads each line only to
// derive the total the order already held.
const lines = orders.map(order => ({ quantity: order.quantity, unitPrice: order.unitPrice }));
const totals = lines.map(line => line.quantity * line.unitPrice);
```

- **Two passes stay only where the sources differ, where the second pass needs the first pass's
  finished result (a total, a sorted order, a lookup built from every element), where one pass can
  stop early (`find`, `some`, `every`) and the other cannot, or where the collection is a small
  fixed set, such as a handful of literal members, whose chain stays in whatever form reads best.**
  That list is complete.
- **A chain is read for an intermediate array that exists only to be consumed by the next call, and
  that array is folded into the call.**
- **A `filter` whose output only feeds a `map`, `flatMap`, `find`, `some`, `every` or `forEach` is
  folded into one call.**
  - **Feeding a `map` or a `flatMap`, the two become one `flatMap` that returns `[]` for a dropped
    element.**
  - **Feeding a `find`, `some` or `every`, the predicate carries the filter's condition.**
  - **Feeding a `forEach`, the callback tests the condition before acting.**
- **A spread into a new array only to run one method over it is the same throwaway array: call the
  method on the source, or iterate it directly.**
- **Two passes that build a collection and then test it are one where one pass can answer the
  question: a `Set` built only to ask whether any member matches is a `some`.**
- **A condition a loop cannot change is decided before the loop, per
  `docs/wiki/practices/code-quality/variable-economy.md`.**
- **Readability wins where folding hides a branch a reader needs.** Accumulating two results from
  the same elements is one job and is folded. Where the folded callback grows long or buries a
  condition, the per-element work is extracted to a named function the single pass calls, never
  split back into two passes.

```typescript
interface InvoiceSummary {
  overdueIds: string[];
  customerIds: string[];
}

// Correct: one pass accumulates both results.
const { overdueIds, customerIds } = invoices.reduce<InvoiceSummary>(
  (summary, invoice) => {
    if (invoice.dueAt < now) {
      summary.overdueIds.push(invoice.id);
    }
    summary.customerIds.push(invoice.customerId);
    return summary;
  },
  { overdueIds: [], customerIds: [] },
);

// Disallowed: two passes in sequence over the same invoices, each building one thing.
const overdueIds = invoices.filter(invoice => invoice.dueAt < now).map(invoice => invoice.id);
const customerIds = invoices.map(invoice => invoice.customerId);
```

```typescript
interface PaidTotals {
  readonly count: number;
  readonly total: number;
}

// Correct: one pass computes the count and the total.
const { count, total } = orders.reduce<PaidTotals>(
  (totals, order) =>
    order.paid ? { count: totals.count + 1, total: totals.total + order.amount } : totals,
  { count: 0, total: 0 },
);

// Disallowed: two passes over the same orders for two aggregates.
const count = orders.filter(order => order.paid).length;
const total = orders.filter(order => order.paid).reduce((sum, order) => sum + order.amount, 0);
```

```typescript
// Correct: one pass, and the dropped round contributes nothing.
const triggers = rounds.flatMap(round => (listed.has(round.id) ? triggersOf(round) : []));

// Disallowed: the filtered array exists only to be consumed by the flatMap.
const triggers = rounds.filter(round => listed.has(round.id)).flatMap(round => triggersOf(round));
```

```typescript
// Correct: the predicate carries the condition, and the pass stops at the first match.
const hasLiveItem = larder.some(item => item.active && item.roomId === roomId);

// Disallowed: a filtered array is built in full only to ask whether it is empty.
const hasLiveItem = larder.filter(item => item.active).some(item => item.roomId === roomId);
```

```typescript
// Correct: one pass answers whether any booking falls on a closed day.
const clashes = bookings.some(booking => closedDays.has(booking.day));

// Disallowed: the first pass builds a set the second pass only tests.
const bookedDays = new Set(bookings.map(booking => booking.day));
const clashes = [...bookedDays].some(day => closedDays.has(day));
```
