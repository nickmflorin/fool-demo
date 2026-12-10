---
description:
  'A try wraps the one statement expected to fail, and the handling lives apart from the flow it
  protects'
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/error-handling/try-scope.md -->

# Try Scope

Two kinds of failure reach a `catch`: an **expected** failure is one the code's contract admits (the
record is not there, the upstream refused, the input did not validate), and an **unexpected**
failure is a defect that should throw with the highest visibility available. A `catch` receives both
as `unknown`, and the shape of the handling decides whether the defect stays visible
(`docs/wiki/practices/code-quality/error-handling/index.md`).

A `try` block wraps the one statement expected to fail, and the handling of that failure lives apart
from the flow it protects.

Three neighboring subjects have pages of their own:

- What the `catch` does with the error it received:
  `docs/wiki/practices/code-quality/error-handling/surfacing.md`
- What class is thrown: `docs/wiki/practices/code-quality/error-handling/custom-errors.md`
- Returning the failure instead of catching it at every call site:
  `docs/wiki/practices/code-quality/error-handling/result-pattern.md`

## One Expected Failure per `try`

- **Several statements share one `try` only when they are one operation with one failure mode (the
  writes of a transaction, a stream opened and read to its end), and even then the block holds the
  operation and nothing that merely follows it.**
- **The `let` a narrow inline `try` needs is the signal that the block wants to be a function of its
  own.**

```typescript
// Disallowed: four statements, one of which is expected to fail. A defect in `toSummary` (a renamed
// field, a null the type did not admit) is caught here and reported as a fetch failure.
try {
  const response = await roster.fetchItem(itemId);
  const summary = toSummary(response);
  cache.set(itemId, summary);
  return summary;
} catch (error) {
  logger.warn(`Item ${itemId} could not be fetched`, { error });
  return null;
}
```

```typescript
// Correct: the `try` holds the statement that is expected to fail and nothing else. A defect in the
// lines beneath it throws as the defect it is.
let response: ItemResponse;
try {
  response = await roster.fetchItem(itemId);
} catch (error) {
  logger.warn(`Item ${itemId} could not be fetched`, { error });
  return null;
}
const summary = toSummary(response);
cache.set(itemId, summary);
return summary;
```

## Several Expected Failures Are Several Blocks

- **Two calls that can each fail for their own reason are two `try` blocks, or two functions, never
  one block over both.**

```typescript
// Disallowed: two upstreams, one handler, and a log line that names neither.
try {
  const item = await roster.fetchItem(itemId);
  const availability = await calendar.fetchAvailability(item.calendarId);
  return { availability, item };
} catch (error) {
  logger.warn('Item detail could not be loaded', { error });
  return null;
}
```

```typescript
// Correct: each failure is caught where it happens and handled for what it is.
const item = await fetchItemOrNull(itemId);
if (item === null) {
  return null;
}
const availability = await fetchAvailabilityOrEmpty(item.calendarId);
return { availability, item };
```

## The Handler Lives Apart From the Flow

- **The main flow reads as the algorithm, and each expected failure is handled in a function whose
  name says what it does on failure.**
- **`return await` inside the `try` is required: a returned promise that is not awaited leaves the
  block before it settles, so the `catch` never sees the rejection.**

```typescript
/**
 * Fetches an item from the roster, or null when the roster does not have one under that id.
 *
 * The roster reports a retired item as absent rather than as retired, so a null here covers both
 * and the caller renders the same empty state for each.
 */
const fetchItemOrNull = async (itemId: string): Promise<ItemResponse | null> => {
  try {
    return await roster.fetchItem(itemId);
  } catch (error) {
    logger.warn(`Item ${itemId} could not be fetched`, { error });
    return null;
  }
};

const loadItemSummary = async (itemId: string): Promise<ItemSummary | null> => {
  const response = await fetchItemOrNull(itemId);
  if (response === null) {
    return null;
  }
  const summary = toSummary(response);
  cache.set(itemId, summary);
  return summary;
};
```

- A `| null` return says that the call failed and not why.
- **Where the caller needs the reason, the function returns a result
  (`docs/wiki/practices/code-quality/error-handling/result-pattern.md`), and the `catch` selects
  which expected error to return rather than collapsing them into one absence.**

## Write the `try` First

A `try` is a transaction scope: whatever the block was in the middle of when it aborted, the `catch`
and the `finally` leave the program in a state the caller can continue from.

- **Write the `try` before the logic inside it, so "what has to be undone if this aborts?" is
  answered before there is anything to undo.**
- **Release a lock taken, a spinner shown or a temporary file created inside the block in `finally`,
  which runs on both paths.**

```typescript
// Correct: the lock is released whether the sync completes or aborts, and the `try` holds only the
// work that can fail.
await lock.acquire(rosterId);
try {
  await syncRoster(rosterId);
} finally {
  await lock.release(rosterId);
}

// Disallowed: the lock is released only when the sync completes, so a sync that aborts leaves the
// roster locked for every caller after it.
await lock.acquire(rosterId);
await syncRoster(rosterId);
await lock.release(rosterId);
```
