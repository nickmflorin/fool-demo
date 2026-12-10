<!-- Rule-sync: 76f05e3d51ce -->

# Strings

This page sets how strings are written, quoted and split.

## Content

Most of this page is downstream of one mechanical fact: **no formatter breaks a string literal.**
Prettier will move the expression around a string, indent it, and re-quote it, but the quoted text
itself is opaque to it: breaking it would change the value. So while `@stylistic/max-len` reports an
over-long string line at `error`, no formatter can fix it: the person writing the string does the
wrapping, as the string is written and again when the change is prepared for a pull request, or the
string stays unwrapped.

Because no formatter breaks a string, a long string is the one place where formatting discipline
cannot be delegated to a tool. Quoting is settled by the formatter, and the only job there is to
stop fighting it. Interpolation is not: no fixer turns a `+` chain into a template literal, so the
form is written that way to begin with.

### What Belongs Here

This page sets how a string literal is quoted, which apostrophe it carries, how a value is
interpolated into it, and how a literal that exceeds the line limit is split, test titles and
Tailwind class lists included.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a comment is worded**: [Comments and Deferred Work](./commenting/comments.md)
- **The width parameter itself**: [Prettier](../../monorepo/guardrails/prettier.md)

## Quoting Is the Formatter's Job

`.prettierrc.yaml` sets `singleQuote: true` and `jsxSingleQuote: true`, so literals and JSX
attributes are single-quoted. Prettier switches a literal to double quotes when doing so avoids an
escape (`"it's required"` rather than `'it\'s required'`), because the escaped form is harder to
read for no gain.

There is nothing to decide about quoting. Write the string, run Prettier, take its output.

## An Apostrophe Is ASCII

One character the formatter never touches is the apostrophe itself. A string literal carries the
ASCII `'`, never the typographic `’`, and the literal then takes the double quotes Prettier chooses
to avoid the escape, as in `"The item's roster"`.

The curly form is the one that survives every check. It needs no escape inside single quotes, so
Prettier leaves the quoting alone and no lint rule reports it, and it reads correctly on screen.
What it breaks is search: a reader who sees `item's` in the interface and greps the source for it
finds nothing, because the source spells the word with a different character. That is the same
argument [Prose Style](../../documentation/prose-style.md) makes for documentation, applied to the
one place a curly apostrophe is most likely to arrive: pasted from a design document into a label.

```typescript
// Correct: ASCII, and Prettier chooses the double quotes.
const label = "The item's roster";

// Disallowed: typographically nicer, invisible to lint, and invisible to a search for `item's`.
const label = 'The item’s roster';
```

## Interpolation Uses a Template Literal

A value joined to a string is interpolated into a template literal:

```typescript
// Correct: each value sits inside the text it belongs to.
const label = `${item.name} (${item.slug})`;

// Disallowed: the `+` chain interleaves values and quoted fragments, so the text reads in pieces.
const label = item.name + ' (' + item.slug + ')';
```

`+` has one job in this repository (splitting a long static literal across lines), and joining a
value to a string is not it. A `+` chain that interleaves values and quoted fragments is a template
literal written the long way, and it reads worse at every length.

## Splitting a Long Literal

A 140-character string lands as a 140-character line, where `@stylistic/max-len` reports it at
`error` but nothing downstream wraps it. When a literal would push its line past 100 characters,
split it and join the segments with `+`:

```typescript
const message =
  'The experience could not be saved because the company that it is associated with is no ' +
  'longer present in the database.';
```

Three details make the `message` split correct rather than merely short enough:

1. **Each segment is packed** close to the limit before the break. Wrapping early produces a ragged
   block that churns on the next edit.
2. **The separating space ends the segment**, sitting before the closing quote. A space at the start
   of the next segment works identically but is invisible in a diff; ending the segment with it is
   the form to write, and forgetting it entirely silently concatenates two words.
3. **The join is `+`, never a backslash continuation.** A trailing backslash is invisible at the end
   of a line, folds the next line's indentation into the string value, and breaks outright if
   trailing whitespace ever lands after it.

A template literal cannot be split with `+` without losing its interpolation, so the writer breaks
the surrounding expression, extracts the interpolated values into named constants, or pulls the
static prose into a named constant and interpolates that.

A URL is left whole and allowed to overrun. Split across segments it stops being clickable and stops
being greppable, which costs more than the long line does.

## Test Titles Are Strings Too

A `describe` or `it` title is a string literal and obeys the same limit. When it needs splitting,
the title moves onto its own argument lines rather than overflowing beside the opening parenthesis:

```typescript
it(
  'returns the url with the query parameters appended when the url does not already ' +
    'contain a query string',
  () => {
    expect(addQueryParams('/larder', { page: 2 })).toBe('/larder?page=2');
  },
);
```

A test title is where over-long strings accumulate fastest, because a good test name is a sentence
and sentences run long.

## Tailwind Class Lists

A `className` value is the longest string literal most components carry, and like every other
literal, nothing wraps it: Prettier moves the surrounding JSX but never breaks quoted text, so an
overrun class list stays overrun until a human splits it. The split is done with `cn()` (from
`@ui/base/lib`, or from its own `lib/` inside `@ui/base`), one line per logical group:

```tsx
<button
  className={cn(
    'flex items-center gap-2 rounded-lg border border-border px-4 py-2',
    'text-sm font-medium text-muted-foreground',
    'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
    { 'ring-2 ring-primary': isSpeaking },
  )}
/>
```

The groups appear in this order, wherever each is present:

1. Layout and positioning
2. Sizing and spacing
3. Color and typography
4. Interactive states (`hover:`, `focus-visible:`, `disabled:`)
5. Validity and `data-*` state variants
6. Dark mode
7. Responsive prefixes

Few components carry all seven; the order is what keeps two components that carry four of them
looking alike.

Grouping by concern is what makes the split worth more than line length. A reader looking for why
the button highlights while the item speaks scans four short lines and stops at the state group; in
a single packed literal the same answer hides mid-string. The diff improves for the same reason:
adding a focus ring touches the interaction line alone, instead of rewrapping one long string and
showing the whole list as changed.

`cn()` is also why `+` concatenation is the wrong split even though it satisfies the line limit: a
`+` chain produces one opaque string that a conditional class cannot join, so the first
state-dependent class forces a rewrite. A conditional gets its own `cn()` argument from the start
and composes with the static groups without touching them.

The conditional is written as an object entry keyed by the class string
(`{ 'ring-2 ring-primary': isSpeaking }`) and never as `isSpeaking && 'ring-2 ring-primary'`, though
`cn()` accepts both. Two things separate them. The object form puts the class first, which is where
a reader scanning a class list looks; the `&&` form puts the condition first and the class after it,
so the one line in the list that starts with an identifier is the one that has to be read twice. And
several conditionals share one object, where the `&&` form repeats an argument per condition.

```tsx
// Correct: each class leads its entry, and both conditionals share one object.
<button
  className={cn('text-sm font-medium text-muted-foreground', {
    'ring-2 ring-primary': isSpeaking,
    'opacity-50': isMuted,
  })}
/>
```

```tsx
// Disallowed: each condition leads its class, and every conditional takes an argument of its own.
<button
  className={cn(
    'text-sm font-medium text-muted-foreground',
    isSpeaking && 'ring-2 ring-primary',
    isMuted && 'opacity-50',
  )}
/>
```
