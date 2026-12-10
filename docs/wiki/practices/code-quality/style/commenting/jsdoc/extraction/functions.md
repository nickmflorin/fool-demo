<!-- Rule-sync: d83e5a58e1b5 -->

# Functions

A **named function** is the extraction target for an explanation that introduces a piece of logic,
whether that logic is three lines inside a body or one statement inside a handler. This page does
not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

## Content

Extraction into a function is the extraction missed most often, because a comment above a few lines
reads as ordinary explanation rather than as a missing declaration. Nobody would accept the same
sentence attached to a magic number, and the only difference is that the number has an obvious name
and the logic has to be given one.

### What Belongs Here

This page sets what logic that carries an explanation becomes: how the function is named, where it
lives, and how small it may be.

### What Does Not

Three neighboring subjects have pages of their own:

- **A literal that carries an explanation, which becomes a constant**: [Values](./values.md)
- **Markup, which becomes a component**: [Components](./components.md)
- **Whether the extracted function then earns a block**: [Applications](../applications/index.md)

## The Explanation Names the Function

A comment introducing the next few lines is a function description written where nothing can reuse
it. Extracting the logic gives that sentence a declaration, and the name it forces is a better
summary than the comment was.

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

Two declarations came out of one comment, and that is the ordinary result rather than an unusually
thorough one. The sentence was doing two jobs (naming an operation and justifying a number), and
each half had a different home waiting for it: the number took a constant and a doc, and the
operation took a name. Naming is the first rung of
[the extraction ladder](./index.md#naming-comes-first-and-extraction-is-the-second-rung), which
tries a name before a documented declaration and a documented declaration before a comment, and a
name is all that a helper with no why of its own carries.

## One Statement Is Enough to Extract

The case that looks too small to bother with is the one where the rule pays most, because the
comment above a single statement is the hardest to argue with while writing and the easiest to
strand. A handler assigning to a DOM property is the recurring instance:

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

The extracted function is one line, and that is not an argument against it. Extraction trades inline
code for a named declaration, and [that trade](./index.md#the-trade-runs-one-way-only) runs on the
explanation rather than on the volume of code being named: a one-line function existing mainly to
carry the reason it is needed is a good trade, because the reason is what a future reader needs and
the line is what they can already see.

## Naming It Is Part of the Extraction

An extraction that produces `handleChange` or `processTurns` has moved the code and lost the
explanation, which is worse than the comment it replaced: the comment at least said something. The
name carries the **intent**, and the doc carries the **why**.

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

The test is the call site. Read the line that calls it, with the block hidden, and ask whether a
reader knows what just happened. `clearFileInput(event)` answers that; `setValueToEmpty(event)`
sends them to the definition to find out.

## Where the Extracted Function Lives

An extracted function is module-local by default, declared in the same file directly above its first
use. Exporting it is a separate decision answered by whether anything else needs it, and an
extraction performed to satisfy this page never justifies widening the surface on its own.

A module-local function is `functions|plain|internal` in the taxonomy
[Applications](../applications/index.md) files every declaration under, which puts it at the
`why-bound` threshold, where a block is written only for a why: the block on it exists because a why
exists, which is exactly the why that forced the extraction. That is the mechanism this page relies
on: the explanation and the declaration arrive together, and neither is written without the other.
