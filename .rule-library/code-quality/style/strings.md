---
description:
  'String conventions, including splitting an over-long string with + never a continuation'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  text: ['string']
enforcement:
  - type: 'tool'
    by: ['eslint:no-multi-str', 'eslint:@stylistic/max-len']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.consistency']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/strings.md -->

# Strings

## Quoting

- **String literals and JSX attributes use single quotes** (`.prettierrc.yaml`: `singleQuote`,
  `jsxSingleQuote`).
- **Prettier switches a literal to double quotes only to avoid escaping an inner quote, so the form
  is `"it's required"`, never `'it\'s required'`.**
- **Never hand-quote against the formatter; take Prettier's output.**

## An Apostrophe Is ASCII

- **A string literal carries the ASCII apostrophe, `'`, never the typographic `’`, and the literal
  then takes the double quotes Prettier chooses to avoid the escape.** No check reports a curly one.

```typescript
// Correct: ASCII, and Prettier chooses the double quotes.
const label = "The item's roster";

// Disallowed: invisible to lint, and invisible to a search for `item's`.
const label = 'The item’s roster';
```

## Interpolation

- **Build an interpolated string with a template literal, never by concatenating values with `+`.**
- **`+` has one job in this repository: splitting a long static literal across lines**, per _The
  100-Character Limit Applies to Strings_.

```typescript
// Correct: each value sits inside the text it belongs to.
const label = `${item.name} (${item.slug})`;

// Disallowed: a `+` chain joining values to quoted fragments.
const label = item.name + ' (' + item.slug + ')';
```

## The 100-Character Limit Applies to Strings

- **Wrap a literal that would push its line past 100 characters by hand, while it is written.** No
  formatter wraps a string literal, and `@stylistic/max-len` reports one at `error` without fixing
  it.
- **Split the literal across lines and join the segments with `+`.**
- **Never use a backslash line continuation.**
- **Pack each segment as close to 100 characters as it goes before breaking to the next.**
- **Keep the separating space at the end of a segment, before the closing quote**, so the words stay
  separated once the segments are concatenated.

```typescript
const message =
  'The experience could not be saved because the company that it is associated with is no ' +
  'longer present in the database.';
```

- **A template literal is subject to the same limit and cannot be split with `+` without losing its
  interpolation, so break the surrounding expression, extract the interpolated values into named
  constants above it, or pull the static prose into a named constant and interpolate that.**
- **A URL is left whole.** The line runs rather than splitting it across segments.

## Tailwind Class Lists

- **A `className` value is a string literal and obeys the same limit.**
- **Split a long class list with `cn()` (from `@ui/base/lib`, or from its own `lib/` inside
  `@ui/base`), one line per logical group.**
- **Never split a class list with `+` concatenation or a backslash continuation, and never let the
  line run long.**
- **A conditional class is an object entry keyed by the class string, in its own `cn()` argument,
  never `condition && 'classes'` and never interpolated into a group; several conditionals share one
  object.**
- **Group classes by what they apply to, in this order where each is present: layout and
  positioning, sizing and spacing, color and typography, interactive states (`hover:`,
  `focus-visible:`, `disabled:`), validity and `data-*` state variants, dark mode, then responsive
  prefixes.**

```tsx
// Correct: one argument per logical group, and the conditional is an object entry.
<button
  className={cn(
    'flex items-center gap-2 rounded-lg border border-border px-4 py-2',
    'text-sm font-medium text-muted-foreground',
    'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
    { 'ring-2 ring-primary': isSpeaking },
  )}
/>
```

```tsx
// Disallowed: `+` builds one opaque string, and a conditional class cannot join it.
<button
  className={
    'flex items-center gap-2 rounded-lg border border-border px-4 py-2 ' +
    'text-sm font-medium text-muted-foreground'
  }
/>

// Disallowed: `&&` leads with the condition and takes an argument per conditional.
<button className={cn('text-sm font-medium', isSpeaking && 'ring-2 ring-primary')} />
```

## Test Titles Are Strings

- **A `describe` or `it` title obeys the same limit and is split the same way.**
- **Put the title on its own argument lines rather than letting it overflow beside the opening
  parenthesis.**

```typescript
it(
  'returns the url with the query parameters appended when the url does not already ' +
    'contain a query string',
  () => {
    expect(addQueryParams('/larder', { page: 2 })).toBe('/larder?page=2');
  },
);
```

## Apply It While Writing

- **Wrap strings to fit while generating or editing the code, and again when preparing a pull
  request.**
