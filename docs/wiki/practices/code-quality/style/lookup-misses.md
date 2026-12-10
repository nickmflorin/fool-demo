<!-- Rule-sync: d0e3b48fe066 -->

# Lookup Misses

This page argues why a missed id lookup in a cross-reference always throws or logs, and never
silently disappears. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside
it.

## Content

Cross-referencing two collections by id (resolving a roster's item ids against a loaded item map,
joining sessions to their rooms) is where the quietest bugs in a data path live. A miss in that join
has a property almost no other failure has: it produces no error, no `undefined` in the output and
no wrong value. It produces only _less_. The list is shorter, the count is smaller, and everything
downstream renders a perfectly plausible result built on incomplete data. The distance between cause
and symptom is maximal, because by the time anyone notices "sometimes an entry is missing," the code
that dropped it has left no trace that it did.

The rule is that a miss is never silently dropped. Every miss either **throws** or is **logged with
the dropped ids** before an explicit fallback. Choosing between the two is a judgment about the
data's contract.

### What Belongs Here

This page sets what a miss means when one collection is cross-referenced against another by id, and
which responses to a miss are sanctioned.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the element type of an index access is derived**:
  [Indexed Access](../typescript/indexed-access.md)
- **How untrusted finite inputs are validated before dispatch**:
  [Exhaustiveness](../typescript/exhaustiveness.md)

## The Three Tiers

The response is decided by the strength of the guarantee behind the ids:

| The ids are...                                                       | On a miss                                 |
| -------------------------------------------------------------------- | ----------------------------------------- |
| Guaranteed present (same source, referential integrity, seeded data) | Throw, naming the missing id              |
| A soft reference (caches, eventual consistency, optional relations)  | Warn with the dropped ids, then fall back |
| Expected to miss (the absence is the normal case, not a signal)      | Fall back silently                        |

When the contract is unclear, throw. A thrown miss announces itself in the first run that hits it; a
logged drop relies on someone reading the log before trusting the output, and an unlogged drop
relies on luck.

### Guaranteed Ids Throw on a Miss

An invariant id set (both sides written by the same seed, a foreign key the database enforces) makes
a miss a defect, and defects should fail at the first run that hits them:

```typescript
const larder = roster.itemIds.map(id => {
  const item = itemsById.get(id);
  if (item === undefined) {
    throw new Error(`Roster references item "${id}", which is not in the loaded set.`);
  }
  return item;
});
```

### A Soft Reference Logs the Ids It Drops

A soft reference (data that may legitimately lag, an entity that can outlive its parent) makes a
miss an expected state, and the sanctioned response is a _visible_ drop: log which ids were dropped,
then fall back explicitly, so the shorter list is a documented event rather than a mystery:

```typescript
const missing = sessionRoomIds.filter(id => !roomsById.has(id));
if (missing.length > 0) {
  logger.warn(`Dropping ${missing.length} session(s) whose room is gone`, { missing });
}
const rooms = sessionRoomIds.flatMap(id => roomsById.get(id) ?? []);
```

### A Silent Fallback Has to Be Earned

The silent fallback exists because the second tier has a failure mode of its own: a warning logged
on a miss that happens thousands of times a day is noise, and noise trains readers to filter the
channel where the real drops appear. Where absence is the ordinary case (an optional enrichment most
records legitimately lack), logging it is worse than not logging it.

The cost is that a silent fallback is textually identical to the defect this page is about. Nothing
distinguishes a considered `?? null` from a careless one, so the reasoning is documented on the
declaration that takes the fallback. That declaration is a local variable.
[Applications](./commenting/jsdoc/applications/index.md) files it at `values|local-variables`, the
taxonomy entry for a variable inside a body, and such a variable carries a JSDoc block only for a
why from outside the code. The why for a silent fallback is a fact about the data in production:

```typescript
/**
 * Defines the item's barcode, or null where none has been captured.
 *
 * A miss is the normal case: only an item who has completed a capture sitting has a barcode,
 * and the card renders without one.
 */
const barcode = barcodesByItemId.get(item.id) ?? null;
```

Reach for this tier only when the absence is genuinely routine and carries no information. "This
warning is noisy" is evidence for it; "I do not want to handle this" is not.

## The Canonical Defect

The shape to watch for is a lookup mapped over a list with the misses filtered away:

```typescript
// Disallowed: the type guard is correct and the code is still wrong; a missing item silently
// shrinks the roster.
const larder = roster.itemIds
  .map(id => itemsById.get(id))
  .filter((item): item is Item => item !== undefined);
```

What makes this shape treacherous is that it is _type-perfect_. The guard narrows correctly, the
compiler is satisfied, and the result is a clean `Item[]`: the type system cannot see that the
length changed, because length was never part of the type. The filter exists for exactly one reason,
to discard misses, and it discards them without recording that it did. A trailing `.filter(Boolean)`
after a lookup map is the same shape with a weaker guard.

Seeing that filter in a cross-reference is the signal to stop and decide which tier applies. If the
ids are invariant, the filter is hiding a defect that should throw. If the reference is soft, the
drop deserves the log line: the filter version and the logged version cost within a line or two of
each other, and only one of them can be debugged.
