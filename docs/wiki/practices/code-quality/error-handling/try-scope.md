<!-- Rule-sync: a1e1728daa6d -->

# Try Scope

A `try` block wraps the one statement expected to fail, and the handling of that failure lives apart
from the flow it protects.

## Content

Two kinds of failure reach a `catch`, and every page in [Error Handling](./index.md) follows from
keeping them apart. An **expected** failure is one the code's contract admits: the record is not
there, the upstream refused, the input did not validate. An **unexpected** failure is a defect that
should throw with the highest visibility available. A `catch` receives both as `unknown`, and the
shape of the handling decides whether the defect stays visible or disappears into the handling
written for the expected case.

A `try` block states that everything inside it may abort, and the `catch` beneath it states what
happens when it does. Both statements are only as precise as the block is narrow. A `try` wrapping
ten statements says that any of them may fail and that one handler is right for all of them, and
neither is true: one statement is the expected failure, the other nine can fail only through a
defect, and the handler written for the first now catches defects in the rest and treats them as the
expected case. That is how a renamed field becomes "the upstream was unavailable" in a log line, and
how a defect that should have thrown on the first run instead ships.

### What Belongs Here

This page sets how far a `try` extends, how many failures one block may cover, and where the handler
sits relative to the flow it protects. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **What the `catch` does with the error it received**: [Surfacing](./surfacing.md)
- **What class is thrown**: [Custom Errors](./custom-errors.md)
- **Returning the failure instead of catching it at every call site**:
  [The Result Pattern](./result-pattern.md)

## One Expected Failure per `try`

```typescript
// Disallowed: four statements, one of which is expected to fail. A defect in `toSummary` (a
// renamed field, a null the type did not admit) is caught here and reported as a fetch failure.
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

The `let` is the cost of a narrow `try` written inline, and it is the signal that the block wants to
be a function of its own, as
[The Handler Lives Apart From the Flow](#the-handler-lives-apart-from-the-flow) shows. Several
statements may share one `try` only when they are one operation with one failure mode (the writes of
a transaction, a stream opened and read to its end), and even there the block holds the operation
and nothing that merely follows it.

## Several Expected Failures Are Several Blocks

Two calls that can each fail for their own reason are two `try` blocks, or two functions, never one
block over both. One block reports the second call's failure as the first's, handles it with the
first's handler, and leaves the reader unable to tell from the log which upstream was the problem.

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
let item: ItemResponse;
try {
  item = await roster.fetchItem(itemId);
} catch (error) {
  logger.warn(`Item ${itemId} could not be fetched`, { error });
  return null;
}
let availability: AvailabilitySlot[];
try {
  availability = await calendar.fetchAvailability(item.calendarId);
} catch (error) {
  logger.warn(`The calendar for item ${itemId} could not be read, showing no availability`, {
    error,
  });
  availability = [];
}
return { availability, item };
```

The rewrite also shows that the two failures were never the same case: a missing item ends the
operation, and an unavailable calendar degrades it to an empty availability. One `catch` had to pick
one answer for both.

## The Handler Lives Apart From the Flow

The main flow reads as the algorithm, and each expected failure is handled in a function whose name
says what it does on failure. That separation is the one Robert C. Martin's _Clean Code_ (Prentice
Hall, 2008), chapter 7, draws between the logic and its error handling, and it is what makes a
narrow `try` cost nothing: the function boundary takes the place of the `let`.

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

`return await` inside the `try` is deliberate and required: a returned promise that is not awaited
leaves the block before it settles, so the `catch` never sees the rejection.

A `| null` return says that the call failed and not why. Where the caller needs the reason (where it
would render a different state for a retired item than for an unavailable roster), the function
returns a [result](./result-pattern.md) instead, and the `catch` selects which expected error to
return rather than collapsing them into one absence.

## Write the `try` First

A `try` is a transaction scope: whatever the block was in the middle of when it aborted, the `catch`
and the `finally` leave the program in a state the caller can continue from. Writing the `try`
before the logic inside it is what makes that scope explicit: the question "what has to be undone if
this aborts?" is answered before there is anything to undo, and a lock taken, a spinner shown or a
temporary file created inside the block is released in `finally`, which runs on both paths.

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
