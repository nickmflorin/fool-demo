---
description:
  'The shape of a JSDoc block and of the bare block that is not one: delimiters, the closed tag
  vocabulary and its order, type annotations, and the wrap no formatter performs'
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
  - type: 'tool'
    by:
      - 'eslint:jsdoc/require-description'
      - 'eslint:jsdoc/multiline-blocks'
      - 'eslint:jsdoc/tag-lines'
      - 'eslint:jsdoc/sort-tags'
      - 'eslint:jsdoc/check-tag-names'
      - 'eslint:@stylistic/max-len'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md -->

# Format

Two multi-line block shapes exist in TypeScript and JavaScript, and they are deliberately opposites.
A block whose delimiters sit alone is a **doc**; a block whose text hugs its delimiters is a
**comment**. Whether a block should exist is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; what its prose says
is `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`.

## The Bare-Block Shape

- **A multi-line block that is not JSDoc uses the bare-block shape: no aligned `*` prefix, text
  opening beside the `/*`, continuation lines indented three spaces so they align with that text,
  and `*/` closing the last line of text.**
- **The `*/` gets a line of its own only when appending it would breach 100 characters.**

```typescript
/* Correct: the text opens beside the opening delimiter, the continuation lines align with it, and
   the closing delimiter ends the final line of text. */
```

```typescript
/*
Disallowed: both delimiters occupy lines of their own even though the text fits beside the opener
and the closer fits at the end of the line above.
*/
```

## The JSDoc Shape

```typescript
/**
 * Constructs the email address for a new user on signup.
 *
 * The address is provisioned before the user's first login, because the welcome sequence begins
 * sending to it as soon as signup completes.
 *
 * @param {string} firstName The user's first name.
 * @param {string} lastName The user's last name.
 *
 * @throws {ValidationError} If the email domain is not recognized.
 *
 * @returns {string} The constructed email address.
 */
```

The `jsdoc/*` rules in `tooling/eslint/src/configs/base/jsdoc.mjs` enforce this shape and never
require a block to exist. The item the linter cannot check, the all-parameters-or-none consistency
rule, binds as convention.

1. **A block is always multi-line:
   `/**`alone on its line, an aligned`_`on each line,`_/` alone on its line, and a single-line block (`/**
   The user's name. \*/`) is disallowed.** Text never shares a line with a delimiter. The one
   exception is an inline `/** @type {T} */` cast. `jsdoc/multiline-blocks` reports a single-line
   block at `error` through `noSingleLineBlocks`, and its `singleLineTags: ['type']` exempts the
   cast.
2. **The description lives in the body, never behind a `@description` tag, and it begins with a
   capital and ends with `.`, `?`, `!` or a backtick, and so does every tag description.**
3. **One blank line before the first tag.**
4. **Tag order is `@see`, `@type` and `@typedef`, `@template`, `@param`, `@property`, `@example`,
   `@throws`, `@returns`, `@deprecated`, with a blank line between the groups, none between
   consecutive `@param` tags, and one between consecutive `@example` tags.**
5. **No hyphen sits between a tag's name and its description.**
6. **A brace-wrapped `{Type}` goes on every `@param`, `@property` and `@returns` written, exactly as
   `@throws` names its error type.**
7. **A tag description that does not fit starts below its tag, indented two spaces, rather than
   beside it.**

- **The tag vocabulary is closed: that sequence plus `@default` is the working set, and the 56-tag
  legacy vocabulary (`@author`, `@since`, `@todo`, `@summary`, `@private` and the rest) is disabled
  wholesale through `jsdoc/check-tag-names`.**

### A Tag Description That Does Not Fit Starts Below the Tag

- **A description that fits stays on the tag line.**
- **A description that does not fit starts on the next line, indented two spaces past the `*`, with
  every continuation line holding that indent, and it never opens beside the tag and spills.**
- **A `@property` tag behaves as a `@param` tag does.** Each tag keeps a different amount on the tag
  line.
- **A `@param` tag keeps the type and the parameter name on the tag line.**

The `@param` form:

```typescript
/* Disallowed: the description opens beside the tag and spills onto a second line. */
/**
 * @param {string} firstName The user's first name, normalized to lowercase before the local
 *   part of the address is assembled.
 */
```

```typescript
// Correct: the tag line ends at the parameter name, and the description is indented two spaces
// beneath it. The second parameter fits, so it stays on its tag line.
/**
 * @param {string} firstName
 *   The user's first name, normalized to lowercase before the local part of the address is
 *   assembled.
 * @param {string} domain The email domain the address is created under.
 */
```

- **A `@returns` tag keeps the type on the tag line, and nothing else; a `@throws` tag keeps the
  error type on the same terms.**

The `@returns` and `@throws` form:

```typescript
// Disallowed: each description opens beside the tag and wraps under itself.
/**
 * @returns {string} The constructed address, lowercased throughout, because the provider treats
 *   the local part as case-sensitive and the domain as not.
 *
 * @throws {ValidationError} If the domain is not one the mail provider has verified, which it
 *   reports at send time rather than when the address is constructed.
 */
```

```typescript
// Correct: the tag line ends at the type.
/**
 * @returns {string}
 *   The constructed address, lowercased throughout, because the provider treats the local part as
 *   case-sensitive and the domain as not.
 *
 * @throws {ValidationError}
 *   If the domain is not one the mail provider has verified, which it reports at send time rather
 *   than when the address is constructed.
 */
```

- **A `@deprecated` tag keeps nothing on the tag line, since it carries neither a type nor a name.**

The `@deprecated` form:

```typescript
// Disallowed: the replacement opens beside the tag and wraps under itself.
/**
 * @deprecated Use {@link buildSignupAddress} instead, which normalizes the domain before the
 *   address is assembled.
 */
```

```typescript
// Correct: the tag sits alone on its line and the description begins beneath it.
/**
 * @deprecated
 *   Use {@link buildSignupAddress} instead, which normalizes the domain before the address is
 *   assembled.
 */
```

### An Optional Parameter Is Bracketed

- **A parameter the signature marks optional is bracketed (`[options]`) and its type is written
  without the `| undefined` the signature implies.**
- **A parameter with a default carries it inside the brackets, `[casing='title']`, the one place a
  default appears on a function; a member's default is `@default`.**
- **A signature that gains a `?` gains brackets in the same edit.** Nothing reports a missing pair.

```typescript
// Correct: the optional parameter is bracketed, and its default is written inside the brackets.
/**
 * Formats a person's name for display.
 *
 * @param {string} firstName The person's first name.
 * @param {string} lastName The person's last name.
 * @param {FormatNameOptions} [options] Options overriding the default formatting.
 * @param {'title' | 'upper' | 'lower'} [casing='title'] The casing the result is written in.
 */
```

```typescript
// Disallowed: nothing says the parameter is optional, and the type restates what brackets carry.
/**
 * @param {FormatNameOptions} options Options overriding the default formatting.
 * @param {FormatNameOptions | undefined} [options] Options overriding the default formatting.
 */
```

### The `@template` Tag Documents a Type Parameter

- **A generic declaration's type parameters take `@template`, one tag per parameter, after the
  description and before `@param`.**
- **The tag takes no brace-wrapped type, and the constraint lives in the signature's `extends`
  clause.**
- **Write a tag for a parameter whose intent the name and the constraint leave open, and omit it
  where they do not; if one type parameter is documented, all of them are.**
- **A tag that only expands the name (`@template T The type T.`) is the informative-docs failure in
  tag form and comes out.**
- **A type parameter is never named in body prose instead of a tag.**

```typescript
// Correct: the type parameter is documented ahead of the value parameter written in terms of it.
/**
 * Returns the first item of an array, or undefined when the array is empty.
 *
 * @template T The type of the items in the array.
 *
 * @param {T[]} items The array to take the first item from.
 *
 * @returns {T | undefined} The first item, or undefined when the array is empty.
 */
export const firstOf = <T>(items: T[]): T | undefined => items[0];
```

```typescript
// Disallowed: the tag restates the name and the constraint, and only one of two parameters is
// documented.
/**
 * Maps a record's values through a projection.
 *
 * @template TKey A key type extending string.
 */
export const mapValues = <TKey extends string, TValue>(/* ... */) => {
  /* ... */
};
```

### The Type Annotation Is a Deliberate Reversal

The brace-wrapped type on a tag (item 6 of the shape) reverses the TypeScript-first default.
`jsdoc/require-param-type`, `jsdoc/require-property-type` and `jsdoc/require-returns-type` reject a
bare tag at `error`.

- **Updating the annotation is part of changing the signature.**

### One `@example` per Example, Separated by a Blank Line

- **A block showing more than one usage carries one `@example` tag per example, never one tag
  holding several samples, and consecutive `@example` tags are separated by a blank line.** That is
  the one place two tags of the same name are separated.

```typescript
// Correct: each example is its own tag, and the blank line marks where one sample ends.
/**
 * Formats a session duration for the summary card.
 *
 * @example
 * formatDuration(90_000);
 * // => '1m 30s'
 *
 * @example
 * formatDuration(0);
 * // => '0s'
 *
 * @returns {string} The duration in minutes and seconds, with an omitted unit when it is zero.
 */
```

```typescript
// Disallowed: two samples under one tag, packed against the next tag.
/**
 * Formats a session duration for the summary card.
 *
 * @example
 * formatDuration(90_000);
 * // => '1m 30s'
 * formatDuration(0);
 * // => '0s'
 * @returns {string} The duration in minutes and seconds, with an omitted unit when it is zero.
 */
```

`jsdoc/tag-lines` enforces the blank line (`tags: { example: { count: 1, lines: 'always' } }` and
`applyToEndTag: false`, so a closing example is not followed by a blank line before `*/`), and
`jsdoc/sort-tags` carries `tagExceptions: { example: 1 }` so the two agree. Splitting one tag's
samples into several tags binds as convention.

### Tags Are Not Required, Only Consistent

- **Include a tag where it adds something the signature does not; omit it where it would only
  restate the signature.**
- **If one parameter is documented, all of them are.**

```typescript
// Disallowed: the text shares both delimiters (`jsdoc/multiline-blocks`).
/** The number of reminder messages dispatched per second. */
const ReminderDispatchRatePerSecond = 10;

/* Disallowed: the description hides behind a tag (`jsdoc/require-description`), the parameter
   carries a hyphen (`jsdoc/require-hyphen-before-param-description`), and `@returns` precedes
   `@param` (`jsdoc/sort-tags`). */
/**
 * @description Constructs the local part of a signup address.
 * @returns {string} The local part.
 * @param {string} firstName - The user's first name.
 */
export const buildLocalPart = (firstName: string): string => firstName.toLowerCase();
```

```typescript
// Correct: description in the body, no hyphen, tags in sequence, delimiters on their own lines.
/**
 * Constructs the local part of a signup address.
 *
 * @param {string} firstName The user's first name.
 *
 * @returns {string} The local part, lowercased.
 */
export const buildLocalPart = (firstName: string): string => firstName.toLowerCase();
```

## No Markup Inside a Block

- **`<p>`, `<b>`, `<pre>` and an HTML-escaped code sample are all disallowed.**
- **A blank line separates paragraphs, an `@example` tag carries a sample, backticks mark a literal,
  and `{@link}` marks a construct.**

A numbered list or a table is not markup: both are markdown-shaped text, and
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` fixes when one is written.

```typescript
// Disallowed: markup for a renderer nobody reads the block through.
/**
 * Encodes the captured audio for transport.
 * <p>The payload is chunked, so a caller <b>must</b> await every chunk.</p>
 * <pre>await encodeAudio(samples)</pre>
 */
```

```typescript
// Correct: a blank line for the paragraph and an @example for the sample.
/**
 * Encodes the captured audio for transport.
 *
 * The payload is chunked, so a caller awaits every chunk rather than the first.
 *
 * @example
 *   await encodeAudio(samples);
 */
```

## Line Length

- **A doc respects the 100-character limit a comment does, packed close to it before wrapping rather
  than wrapped early.** No formatter wraps a doc, so this is a manual edit made while writing it,
  and again when preparing a pull request.

```typescript
// Disallowed: the paragraph wraps at fifty characters, so a block that fits in two lines takes four.
/**
 * Defines how long a roster request waits before
 * it is abandoned, in milliseconds, measured from
 * the moment the request is sent to the provider
 * rather than from when the loader starts.
 */

// Correct: each line is packed close to the limit before the wrap.
/**
 * Defines how long a roster request waits before it is abandoned, in milliseconds, measured from
 * the moment the request is sent to the provider rather than from when the loader starts.
 */
```

## Applying the Convention

- **Write a block multi-line from the start.**
- **The single-line ban binds every block: the backlog is cleared, and no workspace is exempted.**
- The rule's fixer expands a single-line block that slips through into the multi-line shape.
