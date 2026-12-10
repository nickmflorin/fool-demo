---
description: 'JSDoc on module-scope constants, schemas, class lists and the variables inside a body'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/values.md -->

# Values (code = `values`, path = `values`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This category files a binding that holds a value rather than a function: a module-scope constant, a
schema, a class list and a variable inside a body. A block adds only what the value means and why it
is what it is. A literal is a body with nothing to narrate, and a block describing how an expression
computes its result is the same defect as narrating a function.

Three kinds of declaration file elsewhere: an arrow function bound to a constant (`functions`), a
property of an object literal, which is an application only as a declaration object's member
(`record-types|data-shapes|members`, per `code-quality/style/commenting/jsdoc/content`), and a class
field (`classes|properties`).

## Constants (code = `constants`, path = `values|constants`)

A constant is a module-scope binding holding a value rather than a function. Both reaches share
their opening and their prohibition.

- **The definition vantage, `Defines`, applies at either reach and to every value on this page.**
- **At either reach, the literal in prose is never written: `Defines the number ten.` is the
  initializer restated, and a sentence describing how a computed initializer arrives at its value is
  the how.**

### Exposed Constants (code = `exposed`, path = `values|constants|exposed`)

- **The what threshold is `public-surface`.** A sentence naming the value is worth writing without
  waiting for the name to fail.
- **The why radius is `repository` (the outside constraint that fixed the value, or the failure a
  different value produced).** Not required, because the what stands alone here.
- Reader: someone at an import site who sees the name and the literal and cannot see this file
- **The opening is the definition vantage, `Defines`, as above.**
- **The block takes no tags.** `@type` is not written; the annotation or the inference is the type.
- **Never write the literal in prose, as above.**

```typescript
// Correct: the what opens it, and the why is a constraint imposed by a system outside the
// repository entirely.
/**
 * Defines the number of reminder messages dispatched per second.
 *
 * The upstream messaging provider rate-limits at ten requests per second, and rejects the entire
 * batch that crosses the limit rather than the overflowing request alone.
 */
export const ReminderDispatchRatePerSecond = 10;
```

```typescript
// Disallowed: the literal in prose, which an importer already sees on hover.
/**
 * Defines the number ten.
 */
export const ReminderDispatchRatePerSecond = 10;
```

### Internal Constants (code = `internal`, path = `values|constants|internal`)

- **The what threshold is `why-bound`.** The what is written only to open a why.
- **The why radius is `repository`, and it is the whole justification for the block.** A
  module-local constant with no why has none.
- Reader: someone reading this file, who has the name, the literal and every use of it
- **The opening is the definition vantage, `Defines`, as above.**
- **The block takes no tags.**
- **Never write the literal in prose, as above, nor a block whose only content is the what.**

```typescript
// Disallowed: a module-local constant documented with a what its name already carries, and no why.
/**
 * Defines the number of retries.
 */
const RetryCount = 3;
```

```typescript
// Correct: the same constant, where the value answers to something outside the repository.
/**
 * Defines the number of times a dispatch is retried before the batch is abandoned.
 *
 * The messaging provider treats a fourth attempt on one message as abuse and rate-limits the
 * account rather than the request.
 */
const RetryCount = 3;
```

## Schemas (code = `schemas`, path = `values|schemas`)

A schema constant (a Zod object or the equivalent) is a value that defines a type: the block goes on
the schema, once, and the type inferred from it is not an application.

- **The block goes on the schema, once, and the type inferred from it is not an application.**
- **Both schema reaches take the definition vantage, `Defines`, with the boundary in the sentence:
  as the form submits it, as the api returns it, as the file stores it.**
- **Neither schema reach writes the field list in prose: the fields are the initializer, directly
  below, and a field that needs a sentence takes a `.describe()` where the library supports it
  rather than a line in the block.**

### Exposed Schemas (code = `exposed`, path = `values|schemas|exposed`)

- **The what threshold is `public-surface`.** The sentence supplies the boundary the schema guards,
  which the field list does not show.
- **The why radius is `repository` (a rule the schema deliberately does not check and the product
  reason it does not, or a field shape an outside system dictates).**
- Reader: someone applying the schema or its inferred type from another module
- **The opening is the definition vantage, as above.**
- **The block takes no tags.**
- **Never write the field list in prose, as above.**

### Internal Schemas (code = `internal`, path = `values|schemas|internal`)

- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is the whole justification for the block.**
- Reader: someone reading this file, with the schema and its call site both in view
- **The opening is the definition vantage, as above.**
- **The block takes no tags.**
- **Never write the field list in prose, as above.**

```typescript
// Correct: the boundary the schema guards, and a product decision about what the user sees that the
// field list cannot carry.
/**
 * Defines an experience as the profile form submits it.
 *
 * The date range is deliberately not checked here: a start after an end is the one mistake a user
 * is corrected on beside the field itself, and a parse failure cannot be shown that way.
 */
export const ExperienceSchema = z.object({
  /* ... */
});

export type Experience = z.infer<typeof ExperienceSchema>;
```

```typescript
// Disallowed: the field list in prose, and a second block on the inferred type restating the first.
/**
 * Defines the experience schema with a title, an organization, a start date and an optional end.
 */
export const ExperienceSchema = z.object({
  /* ... */
});

/**
 * Defines the experience type inferred from the schema.
 */
export type Experience = z.infer<typeof ExperienceSchema>;
```

## Class Lists (code = `class-lists`, path = `values|class-lists`)

A class list is a constant holding Tailwind utilities. When one exists at all, and why a component
is preferred over it, is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`; this section
states what its block carries once it does.

- **The what threshold is `why-bound`.**
- **A class list stays in the markup by default, and the trigger for extracting it is never the
  list: it is an explanation that already had to be written.**
- **The constant exists to carry a why, so a block without one means the constant should not exist
  either.**
- **The one exception is not an application of this leaf: a group named for the name alone out of a
  list too long for `cn()` grouping to keep legible, which the class-lists page admits under _A Very
  Long List May Be Named by Group_ and which takes no block.** It is the only class-list constant
  that exists without one.
- **The why radius is `repository`, and it is what forced the extraction, held to the styling bar
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/components.md` fixes: the
  construction is genuinely nonstandard or complex (a token that resolves to the wrong value under a
  theme this repository does not own) or changing it without the reason would produce a critical
  defect: a control that cannot be reached, an interaction that fails silently.**
- **A visual regression is never a why.**
- Reader: someone reading the markup that consumes the constant, who cannot see why the utilities
  were chosen.
- **The constant exists only where there is no element to own: the utility applies to markup this
  file does not render, and a decision about an element this file renders belongs on a component
  that owns it.**
- **The opening is the definition vantage, `Defines`, naming the visual decision (the floor height,
  the tracking) rather than the utility.**
- **The block takes no tags.**
- **Never translate the utility into English.** `Defines a minimum height of two rem.` on
  `'min-h-8'` is the initializer in prose, and a block describing a whole list token by token is the
  same defect at length.

```tsx
// Correct: the constant holds only the utility being documented, the block carries a why that
// clears the bar — a tap that ends a recording through the overlay is an interaction failing
// silently — and `Dialog` is owned elsewhere, so there is no element in this file to own.
/**
 * Defines the stacking layer the discard confirmation is raised to while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay — so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialogLayer = 'z-[60]';
```

```tsx
// Disallowed: the utility in prose, on a constant that exists only because the block wanted a home.
/**
 * Defines the z-index of sixty applied to the dialog.
 */
const LiveSittingDialogLayer = 'z-[60]';
```

```tsx
// Disallowed: a visual regression is not a why. The resize follows a tap that has already landed,
// so it moves nothing a pointer is about to press; a reader who removed the width would see the
// panel jump, and seeing it is the whole cost.
/**
 * Defines the width the delete confirmation is pinned to.
 *
 * The dialog sizes to its content, and confirming swaps the one-line prompt for a two-line result,
 * so without a fixed width the panel jumps wider once the delete has gone through.
 */
const ConfirmDialogWidth = 'w-[28rem]';
```

- **A shift clears the bar only when it moves the target of an interaction still in progress: a
  floor height that stops a remove control sliding out from under the pointer, so the tap lands on
  another file's, prevents a silent misfire rather than a jump.**

## Local Variables (code = `local-variables`, path = `values|local-variables`)

A local variable is a `const` inside a function, a component or a method: the declaration that
extraction (`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`) produces
when an inline comment is turned into a name.

- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it is what forced the extraction.**
- **A local variable with a what and no why has no block, and has a name only where the name carries
  a fact the expression does not.**
- Reader: someone reading the body, who can see the expression and every use of the name
- **The opening is the definition vantage, `Defines`.**
- **The block takes no tags.**
- **Never write the expression in prose.** A sentence saying what it filters or maps is the how.

```typescript
// Disallowed: the what is the initializer, one line down.
/**
 * Defines the moments captured after the sitting started.
 */
const moments = allMoments.filter(moment => moment.occurredAt >= sitting.startedAt);
```

```typescript
// Correct: the why is a property of the data that the filter does not show.
/**
 * Defines the moments captured after the sitting started.
 *
 * The capture agent buffers speech before the item presses start, so a sitting's first stored
 * moment can predate `startedAt` by several seconds, and the transcript must not open on it.
 */
const moments = allMoments.filter(moment => moment.occurredAt >= sitting.startedAt);
```
