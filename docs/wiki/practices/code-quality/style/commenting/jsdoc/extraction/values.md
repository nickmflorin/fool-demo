<!-- Rule-sync: 25b676a525cb -->

# Values

A **named constant** is the extraction target for an explanation about a literal (a threshold, a
limit, a duration, a key). It is the simplest extraction there is, and the one every other target is
measured against.

## Content

A magic number with a comment above it is the case nobody argues with, which makes it the useful
baseline: the same reasoning applies to logic and to markup, and those are only harder because the
name is less obvious.

### What Belongs Here

This page sets what a literal carrying an explanation becomes: what the constant holds, where it
lives, and how much of an expression comes with it.

### What Does Not

Three neighboring subjects have pages of their own:

- **Logic, which becomes a function**: [Functions](./functions.md)
- **A class list, which has its own bar**: [Class Lists](./class-lists.md)
- **Whether the constant then earns a block**: [Applications](../applications/index.md)

## The Constant Holds What the Explanation Is About

An extraction that pulls out more than the sentence describes leaves the block and the declaration
disagreeing about their subject. The reader is told something specific and handed a value with
several parts, and nothing says which part the sentence meant.

```typescript
// Disallowed: the block explains the retry ceiling and the constant holds the whole options object,
// so three unrelated settings moved behind a name that documents one of them.
/**
 * Defines the dispatch options.
 *
 * Three attempts is the ceiling because the provider treats a fourth on one message as abuse.
 */
const DispatchOptions = { batchSize: 10, retries: 3, timeoutMs: 5_000 };
```

```typescript
// Correct: the constant is exactly what the sentence is about, and the rest stays where it is read.
/**
 * Defines the number of times a dispatch is retried before the batch is abandoned.
 *
 * The messaging provider treats a fourth attempt on one message as abuse and rate-limits the
 * account rather than the request.
 */
const DispatchRetryCeiling = 3;

const options = { batchSize: 10, retries: DispatchRetryCeiling, timeoutMs: 5_000 };
```

The test is substitution: read the block, then read the value, and check that the value is what the
block describes. That test is the same one [Class Lists](./class-lists.md) applies to a class
string, and it fails in the same way for the same reason.

## A Comparison Hides Its Literal Better Than an Assignment Does

A number sitting in a condition is the form that most often keeps its comment, because there is no
assignment to attach a name to and inserting one feels like a detour.

```typescript
// Disallowed: the reason lives above a condition, where nothing else can reach it and the next
// caller writing the same comparison will not find it.
// A sitting under a minute is a mis-start rather than a session, and is not billed.
if (sitting.durationMs < 60_000) {
  return null;
}
```

```typescript
// Correct: the threshold is named, the reason travels with it, and the condition states the rule.
/**
 * Defines the shortest sitting that counts as a session rather than a mis-start.
 *
 * An item who opens a room and closes it immediately is not billed, which the plan's terms promise
 * and which nothing in the duration itself indicates.
 */
const BillableSittingFloorMs = 60_000;

if (sitting.durationMs < BillableSittingFloorMs) {
  return null;
}
```

## The Value Is Not the Trigger

Nothing on this page says a literal should be named because it is a literal. The trigger is an
explanation that already had to be written, and a value with nothing to explain stays where it is.

```typescript
// Disallowed: the constant carries no explanation, so it is an indirection the reader follows to
// find a number they could have read in place.
const MaxRetries = 3;

retry(task, MaxRetries);
```

```typescript
// Correct: the literal has nothing to explain, so it stays where it is read.
retry(task, 3);
```

Extraction performed for its own sake produces a file of single-use constants that reads worse than
the expressions they replaced. Extraction trades an inline literal for a named declaration, and
[that trade runs one way only](./index.md#the-trade-runs-one-way-only): the explanation earns the
declaration, and the value never does. [Class Lists](./class-lists.md) is where the over-application
does the most damage.
