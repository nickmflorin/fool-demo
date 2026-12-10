---
description:
  'Every await, promise, loop, query and repeated read a change adds, ruled on for whether the work
  it does is the work its result needs'
paths:
  - '**/*.<js-ts>'
select:
  content:
    - '\b(await|async)\b'
    - '\bPromise\.'
    - '\.then\('
    - '\.(find|findOne|findBy|findOneBy|findAndCount|count|query|save|insert|update|upsert|delete)\w*\('
    - '\b(createQueryBuilder|fetch|readFile|readFileSync)\('
    - '\bimport\('
    - '\b(for|while)\s*\('
    - '\.(forEach|map|flatMap|reduce|filter|some|every)\('
    - '\bJSON\.parse\('
    - '\bnew RegExp\('
    - '\.(sort|toSorted)\('
    - '\bstructuredClone\('
    - '\brequire\('
    - '\.(arrayBuffer|text)\('
    - '\bBuffer\.concat\('
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance']
    severity:
      - when:
          - '**/*.ts'
          - '**/*.tsx'
          - '**/*.mts'
          - '**/*.cts'
          - '**/*.js'
          - '**/*.jsx'
          - '**/*.mjs'
          - '**/*.cjs'
        min: 'fix'
        max: 'blocking'
      - when:
          - '**/*.test.ts'
          - '**/*.test.mts'
          - '**/*.test.cts'
          - '**/*.test.tsx'
          - '**/*.spec.ts'
          - '**/*.spec.mts'
          - '**/*.spec.cts'
          - '**/*.spec.tsx'
          - '**/*.test.js'
          - '**/*.test.mjs'
          - '**/*.spec.js'
          - '**/*.spec.mjs'
        min: 'fix'
        max: 'fix'
    grounded-in:
      - 'docs/wiki/practices/code-quality/async-concurrency.md'
      - 'docs/wiki/practices/code-quality/collections.md'
      - 'docs/wiki/practices/code-quality/iteration-passes.md'
      - 'docs/wiki/practices/workflow/code-review.md'
---

# Performance Is Reviewed as Correctness

This lens asks one question of the diff: whether the work it does is the work the result needs. A
round trip paid twice, a query issued once per item, or a payload held whole in memory is a cost
every request pays, and a cost that grows with real data is a defect that has not surfaced yet. The
lens checks every `await`, promise, asynchronous loop, query and repeated read the diff adds or
changes.

## The Rows It Rules On

Each row names what to look for and the form that replaces it:

| Look for                                                                                | The form that replaces it                                                                                   |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Independent operations awaited in sequence, consecutively or inside a loop              | One `Promise.all` (over a `map`, bounded where the list is large), or each started before the first `await` |
| A query, API call or read issued once per item of a set, the N+1 shape for a query      | One request over the whole set, such as an `In(ids)` filter, its rows grouped in memory                     |
| The same value fetched twice in one request: a row, an API response, a parsed file      | One fetch, handed to every consumer that needs it                                                           |
| A combinator whose failure behavior does not match what the result needs                | The combinator the table below names for that need                                                          |
| An `await` on a call whose result is unused and whose completion is not needed          | `void` with its rejection handled, never a bare floating promise                                            |
| An unbounded fan-out over a list the code does not control                              | A concurrency cap, at or below the pool size for queries, since the excess only queues                      |
| Work started before a cheap synchronous check that could have skipped it                | The check first, and the work only on the path that needs it                                                |
| A whole payload or file loaded into memory or into a response                           | A stream, or a reference such as a signed URL                                                               |
| A query that selects every column where the code reads a few                            | A `select` of the columns the code reads                                                                    |
| A new filter or sort column on a large table with no index behind it                    | An index, added in the same change                                                                          |
| Work repeated on every call: a recomputation, a re-parse, a module import on a hot path | The work hoisted to module scope, or cached                                                                 |

The combinator follows from what one failure means for the result:

| The result needs                                | The combinator       |
| ----------------------------------------------- | -------------------- |
| Every operation, so one failure fails the whole | `Promise.all`        |
| Whatever succeeded, with each failure reported  | `Promise.allSettled` |
| A timeout, or the first answer of any kind      | `Promise.race`       |
| The first success among redundant sources       | `Promise.any`        |

The N+1 shape is the row most often missed, because each query is cheap alone:

```typescript
// Disallowed: one query per customer, so a page of 200 orders pays 200 round trips.
const customers = await Promise.all(customerIds.map(id => db.customers.findOneBy({ id })));

// Correct: one query over the whole set, whatever its length.
const customers = await db.customers.findBy({ id: In(customerIds) });
```

A call whose completion the caller does not need is released, and its rejection still has a handler:

```typescript
// Disallowed: the response waits on an analytics write it never reads.
await recordEvent('order-placed');

// Disallowed: the promise floats with no handler, so a failed write ends the server process.
recordEvent('order-placed');

// Correct: the write is released, and its failure is reported rather than thrown into nothing.
void recordEvent('order-placed').catch((error: unknown) => logger.warn('Recording failed', error));
```

## A New Kind of Cost Is a New Row

- A cost the table does not name is added to it as a row, with what to look for and the form that
  replaces it.
- It never becomes a lens of its own: every performance finding asks the same question of a
  different construct, and one table keeps them in one sweep.

## What Is Not a Finding

- **An ordering the code requires**: the cases where sequential awaits are correct are
  `docs/wiki/practices/code-quality/async-concurrency.md`, under "Where Sequential Awaits Are
  Correct", and a site that matches one of them is ruled `Correct`.
- **A cost on a path that runs once**, at startup or in a script.
- **A micro-optimization with no measurable cost**, such as a loop rewritten to save an allocation
  that runs a handful of times per request.

## A Finding Names the Cost

A finding states what the code does, how often or how large the cost is (per request, per item, per
page load), the form that removes it, and the rule it falls under where one covers it.

```text
Disallowed: a cost is gestured at, and nothing says how large it is or what replaces it.
  "[🟠 fix] This could be slow with lots of orders."

Correct: the shape, its scale, the fix and the rule.
  "[🟠 fix] `customersFor` issues one customer query per order, so the order list pays a
   round trip per order on every load, 200 for a full page. One `findBy` over `In(customerIds)`,
   grouped in memory, makes it one query. The sequential form is none of the cases
   async-concurrency allows."
```

Cite the rule a finding falls under where one covers it. A finding no rule lists needs none: this
lens is its authority, stated as a requirement at the rung its cost earns.

## The Table Is Built Before Any Row Is Ruled On

The table has one row per `await`, promise, loop, query or repeated read the diff adds or changes,
recording what it does, how often it runs, and the verdict:

```text
| Site                       | What it does                       | How often           | Verdict                   |
| -------------------------- | ---------------------------------- | ------------------- | ------------------------- |
| customersFor, map          | One customer query per order       | Per item, per load  | One query over `In(ids)`  |
| loader, Promise.all        | Order and customer read together   | Per request         | Correct                   |
| writeEvents, await in loop | Events written in arrival order    | Per batch           | Correct: order required   |
```

The rows whose verdict is not `Correct` reach the review. Where every row is `Correct`, the body's
closing table carries one row, `Performance ✅`, with the count of sites read.

## Rating

| The finding                                                                     | Rung       |
| ------------------------------------------------------------------------------- | ---------- |
| A cost incurred per request or per item on a production path                    | `fix`      |
| A cost that can exhaust a pool, time out a request or fail under real data size | `blocking` |
