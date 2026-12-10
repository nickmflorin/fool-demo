---
description:
  'Extraction into a named function: logic carrying an explanation becomes a function whose name
  says the intent and whose doc says the why, down to a single statement in a handler'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/functions.md -->

# Functions

This rule applies extraction to a named function, the target for an explanation that introduces a
piece of logic, whether three lines inside a body or one statement inside a handler. The gate is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`.

## The Explanation Names the Function

- **Extract the logic that a comment introduces into a named function.** A comment introducing the
  next few lines is a function description written where nothing can reuse it. Extracting the logic
  gives the sentence a declaration, and the name it forces is a better summary than the comment was.

```tsx
// Disallowed: the comment names the operation and states the threshold's reason, which is a
// function's description and a constant's description written where neither can be reused.
const SessionSummary: FC<SessionSummaryProps> = ({ turns }) => {
  // A turn counts as engaged when the subject holds the floor for more than three seconds, which
  // filters out the acknowledgements the transcript records as turns of their own.
  const engaged = turns.filter(turn => turn.speaker === 'subject' && turn.durationMs > 3_000);

  return <MetricTile label='Engaged turns' value={engaged.length} />;
};
```

```tsx
// Correct: the operation and the threshold each become a declaration. The why belongs to the
// number, so the constant carries the doc; the function's name says what it does, and a
// module-local helper with no why of its own carries no block.
/**
 * Defines how long the subject must hold the floor for a turn to count as engaged, in milliseconds.
 *
 * The transcript records an acknowledgement — "mm-hm", "right" — as a turn of its own, and counting
 * those reports engagement the sitting did not have.
 */
const EngagedTurnFloorMs = 3_000;

const selectEngagedTurns = (turns: SessionTurn[]): SessionTurn[] =>
  turns.filter(turn => turn.speaker === 'subject' && turn.durationMs > EngagedTurnFloorMs);

const SessionSummary: FC<SessionSummaryProps> = ({ turns }) => (
  <MetricTile label='Engaged turns' value={selectEngagedTurns(turns).length} />
);
```

One comment ordinarily yields two declarations: the number takes a constant and a doc, and the
operation takes a name. A name is all a helper with no why of its own carries, and it is the first
rung of the extraction ladder that the gate sets out: a name before a documented declaration, and a
documented declaration before a comment.

## One Statement Is Enough to Extract

- **A single statement under a comment is extracted too.** The comment above a single statement is
  the easiest to strand. A handler assigning to a DOM property is the recurring instance:

```tsx
// Disallowed: the assignment is opaque and the comment is the only thing explaining it, so the
// explanation is stranded inside a handler nothing else can reach.
<input
  onChange={event => {
    onFilesSelected(Array.from(event.currentTarget.files ?? []));
    /* Cleared so that picking the same file again after a failure re-fires `change`. */
    event.currentTarget.value = '';
  }}
/>
```

```tsx
// Correct: the statement becomes a named function whose name says the intent and whose doc says the
// reason, and the handler reads as two operations rather than one operation and a puzzle.
/**
 * Clears the value of a file input so the same file can be selected again.
 *
 * A file input fires `change` only when the selection differs from the last one, so a user retrying
 * the same file after an upload failure would otherwise get no event at all.
 *
 * @param {ChangeEvent<HTMLInputElement>} event The change event whose input is reset.
 */
const clearFileInput = (event: ChangeEvent<HTMLInputElement>): void => {
  event.currentTarget.value = '';
};

<input
  onChange={event => {
    onFilesSelected(Array.from(event.currentTarget.files ?? []));
    clearFileInput(event);
  }}
/>;
```

- **A one-line function is no argument against extraction.** The trade runs on the explanation, not
  on the volume of code being named.

## Naming It Is Part of the Extraction

An extraction that produces `handleChange` or `processTurns` has moved the code and lost the
explanation, which is worse than the comment it replaced.

- **The name carries the intent and the doc carries the why.** The test is the call site: read the
  line that calls it, with the block hidden, and ask whether a reader knows what just happened.

```typescript
// Disallowed: the name says the mechanism, so the reader learns nothing the call site did not
// already show, and the block has to carry the whole explanation alone.
const setValueToEmpty = (event: ChangeEvent<HTMLInputElement>): void => {
  event.currentTarget.value = '';
};
```

```typescript
// Correct: the name says what the call accomplishes, so the call site reads without the block.
const clearFileInput = (event: ChangeEvent<HTMLInputElement>): void => {
  event.currentTarget.value = '';
};
```

## Where the Extracted Function Lives

- **An extracted function is module-local by default, declared in the same file directly above its
  first use.**
- **An extraction performed to satisfy this rule never widens the surface on its own.** Exporting it
  is a separate decision answered by whether anything else needs it.

A module-local function is `functions|plain|internal` in the taxonomy of
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`, at `why-bound`: its
block exists because the why that forced the extraction exists.
