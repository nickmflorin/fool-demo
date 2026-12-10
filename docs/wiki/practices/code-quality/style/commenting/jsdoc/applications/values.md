<!-- Rule-sync: 96375bb84f0d -->

# Values (code = `values`, path = `values`)

This category files every binding that holds a value rather than a function: a module-scope
constant, a schema, a class list and a variable inside a body. What unites them is that the
initializer is on the same line or the next, so the reader can always see what the value is. What a
block can add is what the value means, and why it is what it is.

A value's initializer is a body of sorts. A literal is a body with nothing to narrate; an expression
is one whose mechanism is visible, and a block describing how the expression computes its result is
the same defect as narrating a function.

Three neighboring declarations are filed elsewhere or nowhere: an arrow function bound to a constant
at `functions`, a class field at `classes|properties`, and a property of an object literal nowhere,
unless a typed factory turns it into a named member, where it is filed at
`record-types|data-shapes|members` as [What a Block Says](../content.md) sets out.

Every leaf on this page states the thresholds and the vantage [Applications](./index.md) defines:
the trigger that earns a standalone what (`public-surface` or `why-bound`), the radius a why must
clear (`repository`), and the position the reader meets the declaration from, which decides how its
block opens. The same page defines reach, which splits a leaf into `exposed` and `internal` children
where whether the declaration is exported moves its thresholds.

## Constants (code = `constants`, path = `values|constants`)

A constant is a module-scope binding holding a value rather than a function. The two reaches divide
sharply: an exported constant is met by someone who cannot see this file, and a module-local one by
someone already in it, for whom a sentence naming the value buys nothing the initializer does not
already give.

The two reaches share their opening and their prohibition. The **definition** vantage applies at
either reach, `Defines`, because a constant is a declaration that fixes something (a quantity, a
limit, a token) rather than a member read off an instance, which is what separates it from a member
and why it takes a verb where a member takes a noun phrase. The same holds for every value on this
page: a schema fixes a shape, and a local names a step of a computation, and each is a declaration
that defines something rather than a member somebody reads. And at either reach, the literal in
prose is never written: `Defines the number ten.` is the initializer restated, and a sentence
describing how a computed initializer arrives at its value is the how.

### Exposed Constants (code = `exposed`, path = `values|constants|exposed`)

- **What**: `public-surface`. An importer sees the name and, on hover, the literal, and nothing
  saying what either is for, so a sentence naming the value is worth writing without waiting for the
  name to fail.
- **Why**: `repository` (the outside constraint that fixed the value, or the failure a different
  value produced). Not required, because the what stands alone here.
- **Reader**: someone at an import site who sees the name and the literal and cannot see this file
- **Opening**: the **definition** vantage, `Defines`, as above
- **Tags**: none. `@type` is not written; the annotation or the inference is the type.
- **Never**: the literal in prose, as above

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

- **What**: `why-bound`. The reader is already in the file with the initializer in front of them, so
  a sentence naming the value restates what they can see. The what is written only to open a why.
- **Why**: `repository`, and it is the whole justification for the block. A module-local constant
  with no why has none.
- **Reader**: someone reading this file, who has the name, the literal and every use of it
- **Opening**: the **definition** vantage, `Defines`, as above
- **Tags**: none
- **Never**: the literal in prose, as above; and a block whose only content is the what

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

An exposed and an internal schema both take the **definition** vantage, `Defines`, with the boundary
in the sentence: as the form submits it, as the api returns it, as the file stores it. Neither
writes the field list in prose: the fields are the initializer, directly below, and a field that
needs a sentence takes a `.describe()` where the library supports it rather than a line in the
block.

### Exposed Schemas (code = `exposed`, path = `values|schemas|exposed`)

- **What**: `public-surface`. Someone applying the schema, or the type inferred from it, sees the
  field list on hover and not the boundary it guards, which is what the sentence supplies.
- **Why**: `repository` (a rule the schema deliberately does not check and the product reason it
  does not, or a field shape an outside system dictates)
- **Reader**: someone applying the schema or its inferred type from another module
- **Opening**: the **definition** vantage, as above
- **Tags**: none
- **Never**: the field list in prose, as above

### Internal Schemas (code = `internal`, path = `values|schemas|internal`)

- **What**: `why-bound`. A schema parsed in the file that declares it is read by someone who can see
  both the fields and the parse site.
- **Why**: `repository`, and it is the whole justification for the block.
- **Reader**: someone reading this file, with the schema and its call site both in view
- **Opening**: the **definition** vantage, as above
- **Tags**: none
- **Never**: the field list in prose, as above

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

A class list is a constant holding Tailwind utilities. The argument for when one exists at all (and
why a component is preferred over it) is [Class Lists](../extraction/class-lists.md); this section
states what its block carries once it does.

- **What**: `why-bound`, and this leaf is where that value does the most work. A class list stays in
  the markup by default, and the trigger for extracting it is never the list: it is an explanation
  that already had to be written. The constant exists to carry a why, so a block without one means
  the constant should not exist either. The one exception falls outside this leaf: a group named for
  the name alone out of a list too long for `cn()` grouping to keep legible, which
  [Class Lists](../extraction/class-lists.md) admits under _A Very Long List May Be Named by Group_
  and which takes no block. It is the only class-list constant that exists without one.
- **Why**: `repository`, and it is what forced the extraction, held to the styling bar
  [Components](./components.md) fixes: the construction is genuinely nonstandard or complex (a token
  that resolves to the wrong value under a theme this repository does not own) or changing it
  without the reason would produce a critical defect: a control that cannot be reached, an
  interaction that fails silently. Never a visual regression.
- **Reader**: someone reading the markup that consumes the constant, who can see the utilities on
  hover and cannot see why they were chosen. The constant exists only where there is no element to
  own (the utility applies to markup this file does not render), since a decision about an element
  this file renders belongs on a component that owns it.
- **Opening**: the **definition** vantage, `Defines`, naming the visual decision (the floor height,
  the tracking) rather than the utility
- **Tags**: none
- **Never**: the utility translated into English. `Defines a minimum height of two rem.` on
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

This page keeps the `ConfirmDialogWidth` example as the disallowed form because it is the shape that
recurs: a true sentence, a real consequence, and a consequence that is only visual. A reader who
removed the width would see the panel resize, and seeing it is the whole cost: nothing fails,
nothing is unreachable, nothing is recorded that should not have been.

What separates it from a layout shift that does clear the bar is timing. The delete has gone through
before the panel moves, so the resize moves nothing a pointer is committed to. The file tile's floor
height in [Class Lists](../extraction/class-lists.md) is the opposite case: its shift happens while
the upload is still running, under a remove control a user is reaching for, so the tap lands on
another file's control. That is an interaction failing silently, which clears the bar as a critical
defect rather than falling short of it as a jump.

## Local Variables (code = `local-variables`, path = `values|local-variables`)

A local variable is a `const` inside a function, a component or a method: the declaration that
[Extraction](../extraction/index.md) produces when an inline comment is turned into a name.

- **What**: `why-bound`. The initializer is on the same line and the reader is inside the body, so a
  sentence naming the value restates what is in front of them.
- **Why**: `repository`, and it is what forced the extraction. A local variable with a what and no
  why has no block, and has a name only where the name carries a fact the expression does not;
  naming it is [Extraction](../extraction/index.md)'s first rung.
- **Reader**: someone reading the body, who can see the expression and every use of the name
- **Opening**: the **definition** vantage, `Defines`; a local names a step of the computation, which
  is a thing defined rather than a member read.
- **Tags**: none
- **Never**: the expression in prose. The expression is one line down, and a sentence saying what it
  filters or maps is the how.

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
