<!-- Rule-sync: 7ad5d0ecb076 -->

# Format

Two multi-line block shapes exist in TypeScript and JavaScript, and they are deliberately opposites.
A block whose delimiters sit alone is a **doc**; a block whose text hugs its delimiters is a
**comment**. The shapes carry the distinction that [Commenting](../index.md) draws in words, and
they carry it visually: which artifact a reader is looking at is settled at a glance, without
reading one word of it.

## Content

This page fixes everything mechanical about a block: the delimiters, the tag vocabulary and its
order, the type annotations, and how a long line wraps.

### What Belongs Here

This page sets the shape of a JSDoc block and the shape of the bare block that is not one, the
closed tag set and its ordering, and the line-length obligation no formatter discharges.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether the block should exist**: [Applications](./applications/index.md)
- **What its prose says**: [What a Block Says](./content.md)

## The Bare-Block Shape

A multi-line block that is **not** JSDoc uses the bare-block shape: no aligned `*` prefix, text
opening beside the `/*`, continuation lines indented three spaces so they align with that text, and
`*/` closing the last line of text. The `*/` gets a line of its own only when appending it would
breach 100 characters.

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

Every JSDoc block takes one shape: its description, a blank line, and its tags in groups, as this
block shows in full:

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

This shape is the one the `jsdoc/*` rules in `tooling/eslint/src/configs/base/jsdoc.mjs` enforce,
and the split of labor there is deliberate: no rule ever requires a block to exist (presence stays
the judgment call [Applications](./applications/index.md) argues), while a block that does exist is
linted against this format. The items the linter cannot check, such as the all-parameters-or-none
consistency rule, bind as convention.

The shape has seven parts:

1. **Always multi-line.** `/**` alone on its line, an aligned `*` on each line, `*/` alone on its
   line. Text never shares a line with a delimiter, and a single-line block
   (`/** The user's name. */`) is disallowed. The one exception is an inline `/** @type {T} */`
   cast. `jsdoc/multiline-blocks` reports a single-line block at `error` through
   `noSingleLineBlocks`, and its `singleLineTags: ['type']` exempts the cast.
2. **The description lives in the body**, never behind a `@description` tag. It begins with a
   capital and ends with `.`, `?`, `!` or a backtick, and so does every tag description.
3. **One blank line before the first tag.**
4. **Tag order is `@see`, `@type` and `@typedef`, `@template`, `@param`, `@property`, `@example`,
   `@throws`, `@returns`, `@deprecated`**, with a blank line between the groups, none between
   consecutive `@param` tags, and one between consecutive `@example` tags. The vocabulary is closed:
   that sequence plus `@default` is the working set, and the 56-tag legacy vocabulary (`@author`,
   `@since`, `@todo`, `@summary`, `@private` and the rest) is disabled wholesale through
   `jsdoc/check-tag-names`, so a block cannot accrete tag soup. `@see` leads because a citation
   qualifies the description it follows; [`@template`](#the-template-tag-documents-a-type-parameter)
   sits between the declaration-level tags and the value parameters that use it.
5. **No hyphen** between a tag's name and its description.
6. **A brace-wrapped `{Type}` on every `@param`, `@property` and `@returns` written**, exactly as
   `@throws` names its error type.
7. **A tag description that does not fit starts below its tag**, indented two spaces, rather than
   beside it. The section _A Tag Description That Does Not Fit Starts Below the Tag_ works this
   through for each tag it applies to.

Four of the seven parts are written wrong more often than the rest. Each has a rule behind it rather
than a preference, and the linter reports all four:

```typescript
// Disallowed: the text shares both delimiters, which `jsdoc/multiline-blocks` rejects with
// `noSingleLineBlocks`.
/** The number of reminder messages dispatched per second. */
const ReminderDispatchRatePerSecond = 10;

/* Disallowed: the description hides behind a tag, which `jsdoc/require-description` rejects with
   `descriptionStyle: 'body'`; the parameter carries a hyphen, which
   `jsdoc/require-hyphen-before-param-description` rejects at `'never'`; and `@returns` precedes
   `@param`, which `jsdoc/sort-tags` reorders. */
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

### A Tag Description That Does Not Fit Starts Below the Tag

The 100-character limit reaches a tag description exactly as it reaches every other line, and no
formatter breaks one. What the limit forces is not a decision about where to break the line but
about **where to start it**.

A description that fits stays on the tag line, and most do. One that does not starts on the next
line, indented two spaces past the `*`, with every continuation line holding that indent. What is
never written is a description that opens beside the tag and spills onto a second line: the first
fragment is then aligned to the tag and the rest is aligned to nothing, and the two have to be
re-flowed by hand every time either the tag or the sentence changes.

Six tags in the closed vocabulary carry a description long enough to reach the limit. `@property`
behaves exactly as `@param` does, and `@template` keeps the parameter name on the tag line and
starts a description that does not fit beneath it, on the terms
[its own section](#the-template-tag-documents-a-type-parameter) shows. The other four each keep a
different amount of material on the tag line:

1. **The `@param` Tag** keeps the type and the parameter name
2. **The `@returns` Tag** keeps the type
3. **The `@throws` Tag** keeps the error type
4. **The `@deprecated` Tag** keeps nothing

#### The `@param` Tag

The `@param` tag keeps the type and the parameter name on the tag line.

```typescript
/* Disallowed: the description opens beside the tag and spills, leaving `The user's first name,`
   aligned to the tag and the rest aligned to nothing. */
/**
 * @param {string} firstName The user's first name, normalized to lowercase before the local
 *   part of the address is assembled.
 */
```

```typescript
// Correct: the tag line ends at the parameter name, and the whole description is indented two
// spaces beneath it. The second parameter fits, so it stays on its tag line.
/**
 * @param {string} firstName
 *   The user's first name, normalized to lowercase before the local part of the address is
 *   assembled.
 * @param {string} domain The email domain the address is created under.
 */
```

#### The `@returns` Tag

The `@returns` tag keeps the type on the tag line, and nothing else.

```typescript
// Disallowed: the description opens beside the type and wraps under itself.
/**
 * @returns {string} The constructed address, lowercased throughout, because the provider treats
 *   the local part as case-sensitive and the domain as not.
 */
```

```typescript
// Correct: the tag line ends at the type.
/**
 * @returns {string}
 *   The constructed address, lowercased throughout, because the provider treats the local part as
 *   case-sensitive and the domain as not.
 */
```

#### The `@throws` Tag

The `@throws` tag keeps the error type on the tag line, on the same terms as `@returns`.

```typescript
// Disallowed: the condition opens beside the error type and wraps under itself.
/**
 * @throws {ValidationError} If the domain is not one the mail provider has verified, which it
 *   reports at send time rather than when the address is constructed.
 */
```

```typescript
// Correct: the tag line ends at the error type.
/**
 * @throws {ValidationError}
 *   If the domain is not one the mail provider has verified, which it reports at send time rather
 *   than when the address is constructed.
 */
```

#### The `@deprecated` Tag

The `@deprecated` tag keeps nothing on the tag line, since it carries neither a type nor a name.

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

A parameter the signature marks optional is bracketed in the block (`[options]`), and the brackets
are the only thing that says so, because the tag's type is written without the `| undefined` the
signature implies. A parameter with a default carries it inside the brackets, `[casing='title']`,
which is the one place a default appears on a function; a member's default is `@default`, which is a
different tag for a different application.

```typescript
// Correct: the optional parameter is bracketed, the required ones are not, and the default is
// written where the signature applies it.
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
// Disallowed: nothing in the block says the parameter is optional, and the type restates the
// optionality the brackets exist to carry.
/**
 * @param {FormatNameOptions} options Options overriding the default formatting.
 * @param {FormatNameOptions | undefined} [options] Options overriding the default formatting.
 */
```

The brackets are documentation rather than enforcement (nothing in the configuration reports a
missing pair), so a signature that gains a `?` is a signature whose block gains brackets in the same
edit.

### The `@template` Tag Documents a Type Parameter

A generic declaration's type parameters are documented with `@template`, one tag per parameter, and
the tags sit **after the description and before `@param`**: a type parameter is declared before the
value parameters that reference it, and the block reads in the order the signature does.

```typescript
// Correct: the type parameter is documented where the signature declares it, ahead of the value
// parameter whose type is written in terms of it.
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
// Disallowed: the type parameter is documented after the value parameter whose type is written in
// terms of it, so the block reads in a different order from the signature.
/**
 * Returns the first item of an array, or undefined when the array is empty.
 *
 * @param {T[]} items The array to take the first item from.
 *
 * @template T The type of the items in the array.
 *
 * @returns {T | undefined} The first item, or undefined when the array is empty.
 */
export const firstOf = <T>(items: T[]): T | undefined => items[0];
```

`@template` takes no brace-wrapped type, because the parameter **is** the type; the constraint lives
in the signature's `extends` clause and is not restated. A tag whose description only expands the
name (`@template T The type T.`) is the failure `jsdoc/informative-docs` reports, a description
restating its name, in tag form, and it comes out.

Write a tag for a parameter whose intent the name and the constraint leave open, and omit it where
they do not. Consistency is per block, as with `@param`: if one type parameter is documented, all of
them are.

```typescript
// Correct: each type parameter takes a tag, and each tag says what the name and the constraint
// leave open.
/**
 * Maps a record's values through a projection.
 *
 * @template TKey The keys of the record, which the result carries over unchanged.
 * @template TValue The type the projection produces for each value.
 */
export const mapValues = <TKey extends string, TValue>(/* ... */) => {
  /* ... */
};
```

```typescript
// Disallowed: the first tag restates the name and the constraint, and only one of two parameters
// is documented.
/**
 * Maps a record's values through a projection.
 *
 * @template TKey A key type extending string.
 */
export const mapValues = <TKey extends string, TValue>(/* ... */) => {
  /* ... */
};
```

A type parameter that needs explaining takes a `@template` tag, never a mention in the body prose.

### The Type Annotation Is a Deliberate Reversal

The brace-wrapped type on a tag (item 6 of the shape) reverses the TypeScript-first default, where
`jsdoc/no-types` forbids the annotation on the argument that the signature is the type and a second
copy silently drifts. This repository weighs that objection and decides the other way: a block is
read in two places (editor hover and agent context) that the signature's inference does not reach
identically, and an explicit brace-wrapped type is unambiguous in both.

The drift risk is contained rather than ignored. `jsdoc/require-param-type`,
`jsdoc/require-property-type` and `jsdoc/require-returns-type` reject a bare tag at `error`, so the
annotation cannot quietly disappear, and updating it is part of changing the signature.

### One `@example` per Example, Separated by a Blank Line

A block showing more than one usage carries one `@example` tag per example, never one tag holding
several samples, and consecutive `@example` tags are separated by a blank line. That is the one
place two tags of the same name are separated. `@param` tags pack together because each is a single
line that begins with a tag, so the eye finds the boundary on its own; an example ends in a line of
code, and without the separator the next `@example` begins on the very next line, so the last line
of one sample reads as part of the next.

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

// Disallowed: two samples under one tag, packed against the next, so the reader has to work out
// where the first ends and whether `formatDuration(0)` belongs to it.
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

`jsdoc/tag-lines` enforces the blank line: the shared configuration sets
`tags: { example: { count: 1, lines: 'always' } }`, which requires exactly one blank line after
every `@example`, and `applyToEndTag: false`, which keeps `endLines: 0` in force for the block's
final tag so a closing example is not followed by a blank line before `*/`. `jsdoc/sort-tags` would
otherwise report that same blank line as whitespace inside one tag group, so it carries
`tagExceptions: { example: 1 }`, which is what lets the two rules agree. Splitting one tag's several
samples into several tags is not something the linter can see, and binds as convention.

### Tags Are Not Required, Only Consistent

Include a tag where it adds something the signature does not; omit it where it would only restate
the signature. The rule is consistency within a block: if one parameter is documented, all of them
are.

```typescript
// Correct: both parameters are documented, so the block says something about each argument.
/**
 * Constructs the local part of a signup address.
 *
 * @param {string} firstName The user's first name, which leads the local part.
 * @param {string} lastName The user's last name, which follows the first after a dot.
 *
 * @returns {string} The local part, lowercased.
 */
export const buildLocalPart = (firstName: string, lastName: string): string => {
  /* ... */
};
```

```typescript
// Disallowed: `firstName` is documented and `lastName` is not, so the block reads as complete while
// one argument goes unexplained.
/**
 * Constructs the local part of a signup address.
 *
 * @param {string} firstName The user's first name, which leads the local part.
 *
 * @returns {string} The local part, lowercased.
 */
export const buildLocalPart = (firstName: string, lastName: string): string => {
  /* ... */
};
```

## No Markup Inside a Block

A block is read in the editor far more often than in anything that renders it, so HTML inside one
makes it harder to read in the place it is read most. `<p>`, `<b>`, `<pre>` and an HTML-escaped code
sample are all disallowed.

The JSDoc shape already has an answer for each of those four forms. A blank line separates
paragraphs, an `@example` tag carries a sample, backticks mark a literal, and `{@link}` marks a
construct. Whatever renders a block into a documentation site adds its own tags, and doing that job
by hand in the source taxes every reader who never visits the site to pay for the one who does.

A numbered list or a table inside a block is not markup in this sense. Both are markdown-shaped
text, read as text wherever the block is read, and the ban here is on HTML rather than on structure;
when a block carries a discrete set as a list or a table, and in what shape, is
[What a Block Says](./content.md).

```typescript
// Disallowed: markup for a renderer nobody in this repository reads the block through, in the one
// place the block is read constantly.
/**
 * Encodes the captured audio for transport.
 * <p>The payload is chunked, so a caller <b>must</b> await every chunk.</p>
 * <pre>await encodeAudio(samples)</pre>
 */
```

```typescript
// Correct: a blank line for the paragraph, an @example for the sample, and emphasis carried by the
// sentence rather than by a tag.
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

A doc respects the 100-character limit [Comments and Deferred Work](../comments.md#line-length) sets
for a comment, packed close to it before wrapping rather than wrapped early. No formatter wraps a
doc: Prettier leaves a block's text as it was typed, so the wrap is a manual edit made while writing
it, and again when preparing a pull request. The limit is stated here rather than only on the
comments page because a doc is shaped on this page, and a write whose only prose is a doc is held on
this page and not on the comments page.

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

Every requirement on this page governs new blocks and deliberate rewrites. The single-line ban is
the exception, because it binds every block in the repository: `jsdoc/multiline-blocks` reports a
single-line block at `error` through `noSingleLineBlocks`, with `singleLineTags: ['type']` exempting
the inline `@type` cast. The backlog the one-line form had built up across every workspace is
cleared, and no workspace is exempted, so no legacy surface remains for an author to work around.

Write a block multi-line from the start. The rule's fixer expands a single-line block that slips
through into the multi-line shape, which makes it a net for a missed block rather than the way a
block is written.
