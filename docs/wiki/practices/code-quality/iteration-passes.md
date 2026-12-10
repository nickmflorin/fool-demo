<!-- Rule-sync: 45f0bfb48928 -->

# Iteration Passes

This page argues why work over one source is one pass, why two loops or chains over the same
collection are collapsed into one, why a `filter` feeding one other call is folded into it, and
where folding stops paying for itself.

## Content

An array method chain reads as a pipeline, and each stage is easy to write on its own: filter the
rounds that are listed, then collect their triggers. The cost of writing it that way is an
intermediate array per stage, built in full, walked once by the next stage and then discarded. The
rule asks a writer to read the chain for those arrays and fold each one into the call that consumes
it, so the collection is walked once for the result it produces.

The same cost appears across statements, and it is the larger one. Two loops, or two chains, over
the same collection each walk it in full, whether they sit side by side or a few lines apart.

### What Belongs Here

This page decides how many passes a chain or a loop makes over a collection, and when two passes are
written as one.

### What Does Not

Three neighboring subjects have pages of their own:

- **A condition a loop cannot change, decided before the loop**:
  [Variable Economy](./variable-economy.md)
- **A repeated lookup through a `Set` or a `Map` built once**: [Collections](./collections.md)
- **Function size, nesting and the other working-memory levers**: [Readability](./readability.md)

## Work Over One Source Is One Pass

Whenever code walks the same values more than once, the walks are collapsed into one pass that
produces every result. The statement is general on purpose, so that it decides a case no example
names: it reaches an array method or a chain of them, a `reduce`, a `for`, `for...of` or `while`
loop, a recursion over the members, a spread or `Array.from` that copies a collection, and any other
code that accumulates a result by walking values. A writer about to add a loop first looks for one
already walking the same values and does the work there. The rule therefore attaches to every script
write and has no construct detector, since no pattern over one write's text can name every form a
second walk takes.

Each extra traversal is one more thing a reader follows, and one more place the two can drift apart:
a condition added to one loop and forgotten in the other leaves two results that no longer describe
the same elements. A reader of one pass sees every result the collection yields in one place, and a
writer changes the iteration once. Performance follows as a second benefit, since the collection is
walked once, but simplicity is the reason the rule holds even for a short collection.

### Two Results From One Source Accumulate Together

Two passes that build two different things from the same collection become one pass that accumulates
both. The accumulation takes the form the results call for:

- **A `reduce` into one object** whose keys are the results, for results of unrelated shapes.
- **`Object.groupBy` or a `flatMap`** where the results are a partition or a flattening of the
  elements.
- **One `for...of`** where the accumulation is genuinely imperative and a `reduce` callback would
  hide it.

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

Two aggregate values are the same case in its smallest form. A count and a total computed by two
passes become one `reduce` whose accumulator holds both:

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

The `reduce` callback pushes into the array its call seeds, which
[Variable Economy](./variable-economy.md) admits, because the accumulator is the call's own value
and never a variable declared empty beside it.

### A Pass That Transforms and a Pass That Re-Reads

A collection mapped to a shape and then looped again to derive something from that shape is one pass
wherever the derivation can run on the element. The second pass exists only because the first
produced an array to loop over, and the element the first pass held was enough to derive the result:

```typescript
// Correct: one pass derives each total from the order it meets.
const totals = orders.map(order => order.quantity * order.unitPrice);

// Disallowed: the first pass maps each order to a line, and the second re-reads each line only to
// derive the total the order already held.
const lines = orders.map(order => ({ quantity: order.quantity, unitPrice: order.unitPrice }));
const totals = lines.map(line => line.quantity * line.unitPrice);
```

### Where Two Passes Stay

Two passes stay in four cases, and the list is complete:

- **The sources differ.** Two collections cannot be walked as one.
- **The second pass needs the first pass's finished result**, such as a total, a sorted order or a
  lookup built from every element. The second pass cannot begin until the first has met every
  element.
- **One pass can stop early and the other cannot.** `find`, `some` and `every` return at the first
  decisive element, and folding them into a pass that must visit every element gives up the early
  exit.
- **The collection is a small fixed set**, such as a handful of literal members. The whole set sits
  in view beside both passes, so a reader checks each pass against every member at a glance and sees
  at once whether the two still describe the same elements; the form that reads best wins there
  outright.

## An Intermediate Array Is a Pass and an Allocation

A `filter` followed by a `flatMap` walks the collection twice and allocates an array between the
walks that nothing else reads. The `flatMap` can drop an element itself by returning `[]` for it, so
the filter's condition moves into its callback and the intermediate array disappears:

```typescript
// Correct: one pass, and the dropped round contributes nothing.
const triggers = rounds.flatMap(round => (listed.has(round.id) ? triggersOf(round) : []));

// Disallowed: the filtered array exists only to be consumed by the flatMap.
const triggers = rounds.filter(round => listed.has(round.id)).flatMap(round => triggersOf(round));
```

A `filter` feeding a `map` folds the same way, since a `map` cannot drop an element: the two become
one `flatMap`. A `filter` feeding a `forEach` moves its condition into the callback, which tests it
before acting. The same holds for a `filter` feeding `find`, `some` or `every`, and there the fold
also lets the call stop early. `some` returns at the first match, but only once it is the call
walking the collection; behind a `filter`, the whole collection has been walked before `some`
starts:

```typescript
// Correct: the predicate carries the condition, and the pass stops at the first match.
const hasLiveItem = larder.some(item => item.active && item.roomId === roomId);

// Disallowed: a filtered array is built in full only to ask whether it is empty.
const hasLiveItem = larder.filter(item => item.active).some(item => item.roomId === roomId);
```

## A Question One Pass Can Answer Takes One Pass

The same waste appears without a chain: one pass builds a collection, and a second pass exists only
to test it. Where the test could have been asked of each element as the first pass met it, the
second pass and the collection between them are both overhead:

```typescript
// Correct: one pass answers whether any booking falls on a closed day.
const clashes = bookings.some(booking => closedDays.has(booking.day));

// Disallowed: the first pass builds a set the second pass only tests.
const bookedDays = new Set(bookings.map(booking => booking.day));
const clashes = [...bookedDays].some(day => closedDays.has(day));
```

The spread in the disallowed half is the same waste in a third form: an array copied out of a
collection only so one method can run over it, when the method could run on the source or the source
could be iterated directly. A set built once and read many times is a different case and earns its
pass, as [Collections](./collections.md) argues for a repeated lookup.

## Where Folding Stops

The rule is about passes that exist for no reader, never about compressing a chain at any price. Two
limits hold it back:

- **Readability wins where folding hides a branch a reader needs.** A filter named for its condition
  can say more than the same condition buried in a ternary inside a long callback. Accumulating two
  results from the same elements is one job, not two unrelated things, so it is folded, and where
  the folded callback grows long or buries a condition, the per-element work is extracted to a named
  function that the single pass calls, never split back into two passes.
- **A pass over a small fixed set is not folded for its own sake.** It is the fourth case under
  _Where Two Passes Stay_, where the form that reads best wins.

The default still leans toward the fold. In the common case the folded form is no harder to read
than the chain, and the reader no longer has to notice that the intermediate array is never used
again.
