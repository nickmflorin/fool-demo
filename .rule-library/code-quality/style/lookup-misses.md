---
description:
  'A missed id lookup in a cross-reference is never silently dropped: throw on invariant ids, warn
  with the dropped ids on soft references'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/lookup-misses.md -->

# Lookup Misses

When code cross-references one collection against another by id (`Map.get`, `find`, keyed record
access), a miss is never silently dropped. Every miss either throws or is logged with the dropped
ids before an explicit fallback. Which one depends on the strength of the guarantee behind the ids:

| The ids are...                                                       | On a miss                                 |
| -------------------------------------------------------------------- | ----------------------------------------- |
| Guaranteed present (same source, referential integrity, seeded data) | Throw, naming the missing id              |
| A soft reference (caches, eventual consistency, optional relations)  | Warn with the dropped ids, then fall back |
| Expected to miss (the absence is the normal case, not a signal)      | Fall back silently                        |

- **A miss on ids guaranteed present (same source, referential integrity, seeded data) throws,
  naming the missing id.**
- **A miss on a soft reference (caches, eventual consistency, optional relations) warns with the
  dropped ids, then falls back.**
- **A miss that is expected (the absence is the normal case, not a signal) falls back silently.**

The third row has to be earned. It covers a lookup whose misses carry no information, such as an
optional enrichment most records legitimately lack. The reasoning is documented on the declaration
that takes the fallback. That declaration is a local at `values|local-variables` in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`, and its why here is
a fact about the data in production:

```typescript
// Correct: the block states why a miss is routine.
/**
 * Defines the item's barcode, or null where none has been captured.
 *
 * A miss is the normal case: only an item who has completed a capture sitting has a barcode,
 * and the card renders without one.
 */
const barcode = barcodesByItemId.get(item.id) ?? null;

// Disallowed: the fallback is textually identical to the defect, and nothing says it is considered.
const barcode = barcodesByItemId.get(item.id) ?? null;
```

The disallowed shape is the silent shrink (a lookup mapped over a list with the misses filtered
away):

```typescript
// Disallowed: the type guard is correct and the code is still wrong: a missing item silently
// shrinks the roster.
const larder = roster.itemIds
  .map(id => itemsById.get(id))
  .filter((item): item is Item => item !== undefined);
```

```typescript
// Correct: the roster's ids are an invariant (every id was written by the same seed that wrote the
// larder), so a miss is a defect and throws, naming what broke.
const larder = roster.itemIds.map(id => {
  const item = itemsById.get(id);
  if (item === undefined) {
    throw new Error(`Roster references item "${id}", which is not in the loaded set.`);
  }
  return item;
});
```

```typescript
// Correct: the reference is soft (sessions may outlive their rooms), so the drop is deliberate,
// logged with the ids it dropped, and visible to whoever debugs the shorter list.
const missing = sessionRoomIds.filter(id => !roomsById.has(id));
if (missing.length > 0) {
  logger.warn(`Dropping ${missing.length} session(s) whose room is gone`, { missing });
}
const rooms = sessionRoomIds.flatMap(id => roomsById.get(id) ?? []);

// Disallowed: the reference is soft and the drop is silent, so whoever debugs the shorter list has
// no record that sessions were dropped or which ones.
const rooms = sessionRoomIds.flatMap(id => roomsById.get(id) ?? []);
```

A trailing `.filter(Boolean)` or `is`-guard filter directly after a lookup map is the silent shrink:
it discards misses without a trace. On seeing one in a cross-reference, decide which row of the
guarantee-to-response table applies and write that instead.

The chosen row follows the data's contract, never convenience. When the guarantee is unclear, throw.
