---
description:
  'Extraction into a named constant: a literal carrying an explanation becomes exactly the value the
  explanation is about, and a literal with nothing to explain stays where it is'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/values.md -->

# Values

This rule applies extraction to a named constant, the target for an explanation about a literal, a
threshold, limit, duration or key. The gate is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`; whether the constant
then earns a block is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

## The Constant Holds What the Explanation Is About

- **The constant holds exactly the value the explanation is about.** The test is substitution: read
  the block, then the value, and check that the value is what the block describes.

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

## A Comparison Hides Its Literal Better Than an Assignment Does

- **A number in a condition is named anyway.** It most often keeps its comment, because there is no
  assignment to attach a name to.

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

- **The trigger is an explanation that already had to be written.** A value with nothing to explain
  stays where it is, because extraction for its own sake produces a file of single-use constants
  that reads worse than the expressions they replaced.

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
