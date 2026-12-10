# Extraction

Extraction is the move that answers a comment before it is written: when a value or a piece of logic
can be named and documented, extracting it is not the polite alternative to a comment; it is the
requirement. The explanation moves onto a declaration, where it is typed, reusable, and surfaced by
the editor at every use site.

## Sections

1. [Values](./values.md): A literal carrying an explanation, and the constant it becomes
2. [Functions](./functions.md): Logic carrying an explanation, from three lines in a body down to
   one statement in a handler
3. [Components](./components.md): Markup carrying an explanation, and why an element's reason
   belongs on a component rather than on a string
4. [Class Lists](./class-lists.md): The case that goes wrong in both directions, missed and
   over-applied alike, and the bar a class list has to clear to earn a name

## Content

[Comments and Deferred Work](../../comments.md) states the gate in language-neutral terms: an inline
comment is what remains after extraction has been attempted and failed. This module is where the
gate becomes concrete, because TypeScript and JavaScript are what supply the somewhere-better to put
the explanation.

The pages of this module are organized by **what the explanation is extracted into** (a value, a
function, a component) because that is the decision the writer is actually making once the gate has
closed. A new target gets a page beside them; a further case of a target already in the module is a
section inside its page.

### What Belongs Here

This page sets the gate itself, the test that decides it, the closed list of explanations that
survive it in a node file, and the two postures under which the rule is applied. Each target's
worked examples live on its own page.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether the resulting declaration then earns a block**: [Applications](../applications/index.md)
- **The general contract binding every comment in every file type**:
  [Comments and Deferred Work](../../comments.md)

## Naming Comes First, and Extraction Is the Second Rung

Extraction is not the first move. It is the second, and a page that opens on it reads as though
naming had already been tried when frequently it has not. The ladder this module climbs has three
rungs, in order, and each is reached only because the one above it failed:

1. **Name it.** Where a name can carry the meaning without becoming laborious to read, that is the
   end of it: no declaration, no block, no comment. A local whose name carries a fact the code
   cannot is, in [Variable Economy](../../../../variable-economy.md)'s words, documentation with a
   type attached.
2. **Extract and document it.** Where a name cannot carry the meaning (a constraint, a reason, a
   fact from outside the code), the explanation moves onto a declaration and becomes a doc. That is
   the rest of this page.
3. **Comment it.** A comment is written only where nothing can be named, which in a node file means
   the three exemptions _What Survives the Gate in a Node File_ lists and nothing else.

The first rung has the linter on its side: `jsdoc/informative-docs` reports, at `error`, a block
that restates the name it sits above, which is what a block on a well-named declaration becomes. So
a name that carries the meaning stands alone, and a block written above it anyway is a lint failure
rather than a matter of taste.

The ladder also settles a case the rest of this page leaves to inference. An extraction that
produces a declaration whose block would restate its own name has stopped one rung too low, and the
repair is a better name with no block rather than a better sentence.

## A Genuine Why Does Not Exempt Itself

The gate is applied before the question of whether the explanation is worth making, not after. That
ordering is the part that gets skipped, because an author who has just decided an explanation
matters reads that decision as settling the placement too.

The batching constraint below is real, business-level and non-obvious. It extracts anyway, because
it describes a value that can be named:

```typescript
// Disallowed: the constraint is real and non-obvious, yet nothing forces it inline — it describes a
// value, and a named value carries its own JSDoc.
// Batch at 10/s — upstream rate-limits.
await sendInBatches(reminders, 10);
```

```typescript
// Correct: the constraint moves onto a declaration, and every call site surfaces it on hover.
/**
 * Defines the number of reminder messages dispatched per second.
 *
 * The upstream messaging provider rate-limits at ten requests per second, and rejects the entire
 * batch that crosses the limit rather than the overflowing request alone.
 */
const ReminderDispatchRatePerSecond = 10;

await sendInBatches(reminders, ReminderDispatchRatePerSecond);
```

## Every Target Takes the Same Move

The gate closes the same way whatever the explanation is about, and the only thing that varies is
what the explanation is named. A literal becomes a constant, logic becomes a function, markup
becomes a component, and a class list becomes one or the other on terms of its own. Each subject an
explanation can have maps to one target:

| The explanation is about               | It becomes                      |
| -------------------------------------- | ------------------------------- |
| A literal (a threshold, a limit)       | [A constant](./values.md)       |
| Logic (a filter, a handler, a mapping) | [A function](./functions.md)    |
| Markup (an element or an arrangement)  | [A component](./components.md)  |
| One class inside a `className`         | [Class Lists](./class-lists.md) |

The rows are ordered by how obvious the extraction feels while writing, and that order is inverted
from how often it is skipped. Nobody argues with naming a magic number; the same explanation above a
`<div>` survives review routinely, and it is the same defect.

## The Test Is Whether an Explanation's Subject Can Be Named, Not Its Size

The test is not how large the thing being explained is. It is whether the explanation describes
something that could carry a name (a value, a function, a block of logic, a fragment of markup that
wants to be its own component). An explanation introducing the next few lines is a declaration
waiting to be extracted, unless it describes a relationship between statements that no single name
spans.

This holds even when the thing being named is trivial, and it applies to functions as readily as to
values: a one-line function that exists mainly to carry the explanation of why it is needed is a
good trade.

Stating the gate as a **gate** rather than as an alternative is what makes the threshold real,
because the two read very differently at the moment of writing. As an alternative it invites a
judgment call, made by an author who has just decided the explanation is worth making. That is
exactly the moment they are least able to weigh it. As a gate it asks a question with a checkable
answer: **what would I have to name for this not to be a comment?**

The gate takes an explanation that has already passed both tests a why is held to in
[Applications](../applications/index.md): that no code in the repository states it, and that a
reader would get something wrong without it. An explanation that fails either is deleted, never
extracted: extraction gives a why a home, and it does not turn a sentence into one. A constant or a
component created to carry trivia is the same defect as the comment was, with a declaration added.

## A Long Explanation Is a Design Signal

The gate asks whether the explanation can be named. A second question runs alongside it and is
answered by the same evidence: **if a piece of logic needs a detailed, thorough explanation to be
understood in place, it is too complex to be sitting in place at all.**

The length of the comment is measuring the complexity of the code beneath it. Extracting that logic
into a named function does three things at once, and only the first is about documentation:

- The explanation gets a declaration to live on, which is the gate's own concern.
- The logic gets a **name**, so the enclosing body reads as a sequence of intentions rather than a
  sequence of mechanisms.
- The logic gets a **seam**, so it can be tested on its own terms rather than only through whatever
  calls it.

The seam is the one worth arguing for, because it changes what the extraction buys. A paragraph
explaining a filter buried inside a component documents that filter for whoever reads the component;
the same filter as a named function can be given inputs and checked against expectations, and the
explanation becomes a claim a test can hold it to.

So a comment that is growing is a prompt to look at the code rather than at the prose. Two sentences
above a line means the line needs a name. Two paragraphs means the surrounding function is doing
more than one thing, and the fix is the split rather than the block.

## The Trade Runs One Way Only

The best outcome of this whole page is that nothing gets written. Robert C. Martin states it in a
clause in _Clean Code: A Handbook of Agile Software Craftsmanship_ (Prentice Hall, 2008, p. 55):
"the only truly good comment is the comment you found a way not to write." A reader who applies the
gate and ends up with a doc on a new declaration has done the right thing; a reader who applies it
and writes nothing at all has done better, and the four target pages describe the first outcome at
length without ever saying the second is preferable.

The preference for writing nothing points the same way as the design signal in _A Long Explanation
Is a Design Signal_. A long explanation means the code wants restructuring, and the restructuring's
best case is not a well-placed block but that the explanation stops being necessary.

What earns the extraction is the explanation, never the value. A trivial value with nothing to
explain is not a declaration waiting to happen; it is a literal, and it stays where it is.

The trigger for this whole page is a comment the author was already going to write. Where there is
no such comment, there is nothing to extract and nothing to name. Extraction performed for its own
sake produces a file of single-use constants that reads worse than the expressions they replaced,
and [Class Lists](./class-lists.md) is where that over-application does the most damage.

## What Survives the Gate in a Node File

In a file the TypeScript and JavaScript toolchain compiles (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`,
`.cjs`, `.mts`, `.cts`), **a comment is not written**, whether `//` or a non-JSDoc `/* */`. The gate
has somewhere to send every explanation, because these files have JSDoc and a declaration to hang it
on, so "a comment is a last resort" stops being a disposition and becomes a prohibition with a
closed list of exemptions.

The wider contract in [Comments and Deferred Work](../../comments.md) still governs a comment
written under an exemption: no content that goes stale, no external references, and the
100-character limit. And it is unchanged for every file type that has no JSDoc (a YAML workflow, a
Python module, a Dockerfile), where a comment remains a last resort rather than a banned form.

Three exemptions survive, nothing else does, and the list does not grow by analogy:

1. **A Pragma Directive**: a machine-readable instruction in comment syntax, read by a tool
2. **A Type Coercion's Safety**: the reason a coercion is sound, where the coercion cannot move into
   a named function
3. **A Test Case's Context**: what a test case stands in for, where no title or constant can carry
   it

### A Pragma Directive

A pragma directive is a machine-readable instruction that happens to use comment syntax. It explains
nothing to a human reader; it configures a tool, and deleting it changes what the tool does.

```typescript
// Disallowed: each directive is read by a tool, yet neither carries the reason its own contract
// requires, so a reader cannot tell what the suppression or the exclusion is sound on.
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
/* istanbul ignore next */
```

```typescript
// Correct: each is read by a tool, and each carries the reason its own contract requires.
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- the SDK types the payload as
   `any`, and the schema parse on the next line is what narrows it. */
/* istanbul ignore next -- the branch runs only when the provider returns a 5xx, which the suite
   cannot produce without a live account. */
```

Which pragmas exist, the form each takes, and the reason each must carry are
[Escape Hatches](../../../../guardrails/escape-hatches.md); this page only records that they are not
comments in the sense the ban reaches. A `cspell:` directive is a pragma on the same terms, and
[Spelling](../../../../guardrails/spelling.md) fixes its forms.

### A Type Coercion's Safety

A type coercion's safety is the one explanation that genuinely has nowhere to go: the coercion sits
inside an expression, and the type parameter it turns on is unresolved inside the body, so no
declaration in scope can carry the sentence.

**Try the extraction first.** Moving the coercion into a named function gives the explanation a
declaration, and the doc that lands there is surfaced at every call site rather than only to the
reader who scrolls to the coercion's line:

```typescript
type ParsedUnitlessSize<O extends { strict?: boolean }> = O extends { strict: false }
  ? null | number
  : number;

// Disallowed: the coercion needs none of the body's locals, so a helper could carry the explanation
// as a doc, and the inline comment reaches only the reader who scrolls to this return.
export const parseUnitlessSize = <O extends { strict?: boolean }>(
  value: string,
  opts?: O,
): ParsedUnitlessSize<O> => {
  if (opts?.strict !== false) {
    throw new TypeError(`The provided size, '${value}', is invalid!`);
  }
  /* Safe type coercion -- reaching this return means `strict` was passed as `false`, which
     resolves the conditional return type to `null | number`. `O` is still unresolved here, so the
     checker cannot make that connection on its own. */
  return null as ParsedUnitlessSize<O>;
};

// Preferred: the coercion becomes a named function, and the explanation becomes a doc on it.
/**
 * Narrows the non-strict parse result to the branch of {@link ParsedUnitlessSize} that `O` selects.
 *
 * A caller opting out of strict parsing is asking for the absent answer rather than an error, which
 * is a distinction the conditional type expresses and the compiler cannot check from inside a body
 * where `O` is still unresolved.
 */
const asNonStrictSize = <O extends { strict?: boolean }>(): ParsedUnitlessSize<O> =>
  null as ParsedUnitlessSize<O>;

export const parseUnitlessSize = <O extends { strict?: boolean }>(
  value: string,
  opts?: O,
): ParsedUnitlessSize<O> => {
  if (opts?.strict !== false) {
    throw new TypeError(`The provided size, '${value}', is invalid!`);
  }
  return asNonStrictSize<O>();
};
```

The inline form survives only where that extraction cannot be made, which is where the coercion
depends on locals the helper would have to be handed one by one and the helper's signature would
restate the body to no purpose. What that comment then says (the `--` separator every escape
carries, the claim the compiler cannot verify and a reader can) is the form
[Type Coercion](../../../../typescript/type-coercion.md) owns, and its inline `parseUnitlessSize`
example is the one to copy; this page does not restate it. That page also owns when a coercion is
legitimate at all, and nothing on this page makes an unjustified coercion acceptable because its
comment is well written.

### A Test Case's Context

A test case's context is a comment in a test file documenting the **case** rather than the code that
exercises it: what state the fixture represents, what real condition the case stands in for. It is
held to the strictest bar in this module: the context has to be something a reader cannot get from
the test's own title, its fixture or its assertions.

```typescript
// Disallowed: narrates the arrangement, which the three lines beneath it already show.
it('drops a moment whose speaker left the room', () => {
  // Build a sitting with two speakers and remove one of them.
  /* ... */
});
```

**Try the extraction first.** A fixture value whose choice carries the context is a value, and a
value has a name available: it becomes a constant with a doc, and every case that uses it meets the
explanation there rather than only the reader who scrolls to one case. The condition the case stands
in for is the title's job.

```typescript
// Disallowed: the value's choice is the constraint, yet the reason sits in a comment inside one
// case, so the next case choosing a departure gap never meets it.
it('drops a moment whose speaker left the room', () => {
  // The agent stamps a departure 400 ms after the last frame, so a gap inside that window is the
  // case operators hit.
  const sitting = buildSitting({ departureGapMs: 400 });
  /* ... */
});
```

```typescript
// Preferred: the value's choice is the constraint, so the constant carries it as a doc and every
// case using the value meets it.
/**
 * Defines the delay between a participant's last frame and the departure the capture agent stamps.
 *
 * The agent stamps a departure 400 ms after the last frame, so a fixture inside that window is the
 * case operators hit and a wider gap tests nothing.
 */
const DepartureStampDelayMs = 400;

it('drops a moment whose speaker left the room', () => {
  const sitting = buildSitting({ departureGapMs: DepartureStampDelayMs });
  /* ... */
});
```

A title carrying the behavior removes most of these before they are written, which is why
[External References](../../../../external-references.md) puts the weight on the title. In a spec
file the extraction always succeeds: the title or a constant carries whatever the comment was
reaching for, so [Comments in a Spec File](../../../../testing/comments.md) admits no comment there
at all. The inline form survives only outside a spec, in a shared fixture module whose arrangement
no single name spans.

**A doc in a test file is held to the same bar**, and the test-case exemption does not lower it.
Every threshold in [Applications](../applications/index.md) applies in a spec exactly as it applies
in source, and a test file offers two extra reasons to write less: a helper there is read by whoever
is already reading the suite, and a description of what a test does competes with the test, which is
the most literal statement of its own behavior that exists. In a spec file,
[Comments in a Spec File](../../../../testing/comments.md) fixes the outcome: a constant whose value
carries a constraint takes a doc, and `describe`, `it`, a test component, a fixture and a factory
take none: their titles and their bodies carry the behavior.

## Two Postures, One Rule

The ban on a comment in a node file is absolute for **code written into this repository now** (by a
person or by an agent). There is no discretionary band: a comment outside the three exemptions is
not written, and an agent that produces one has produced a defect rather than a judgment call.

**Code arriving on a pull request is read differently.** A comment there is strongly discouraged and
always flagged, and the flag carries the extraction that would replace it: the named declaration and
the doc it would hold, so the author sees the alternative rather than a prohibition. It is never
merge-blocking, and a review never requests changes over one. The reasoning is in
[Code Review](../../../../../workflow/code-review.md), under _A Comment in a Node File Is Flagged,
Never Blocked_: a style rule whose remedy the reviewer supplies with the finding is proposal-shaped
by design, and this rule is categorical about the reviewer's own code rather than about everyone's.
