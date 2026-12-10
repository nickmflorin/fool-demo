<!-- Rule-sync: d820ddbbf217 -->

# Format

This page fixes the shape of a stylesheet doc and of the comment that is not one: the delimiter each
takes in CSS and in SCSS, the SassDoc tag set, and the wrap no formatter performs.

## Content

A node file tells a doc from a comment by shape, and a stylesheet can do the same, but only if the
shape is chosen deliberately, because nothing in a stylesheet reads either one. This page fixes the
shape so the delimiter carries the distinction on its own, and each language writes the two with
these delimiters:

| Language      | A doc              | A comment | Never written                  |
| ------------- | ------------------ | --------- | ------------------------------ |
| CSS           | `/** */`, guttered | `/* */`   | `/*! */`                       |
| SCSS and Sass | `///`              | `//`      | `/* */`, `/** */` and `/*! */` |

### What Belongs Here

This page fixes the delimiters, the block shapes, the SassDoc tags and their order, where a doc or a
comment sits, and the line length.

### What Does Not

Three neighboring subjects have pages of their own:

- **Whether a position takes a doc or a comment**: [Stylesheet Applications](./applications.md)
- **What either may say**: [What a Stylesheet Doc Says](./content.md)
- **The JSDoc shape itself**: [Format](../jsdoc/format.md), in the JSDoc module

## CSS Has One Syntax and Two Shapes

CSS has a single comment syntax, `/* */`, and the two artifacts have to be told apart inside it. The
node corpus already has the answer, because TypeScript faces the same problem: a JSDoc block and a
bare block are both `/* */` to the compiler, and they are told apart by shape. A doc takes the JSDoc
shape (`/**` alone, a `*` gutter, `*/` alone) and a comment takes the bare-block shape, with its
text hugging both delimiters.

```css
/**
 * Defines the opacity each translucent step of a status tone is drawn at.
 */
:root {
  /* A focus ring is drawn at this step, and a ring has to hold 3:1 against the page. */
  --alpha-muted: 0.3;
  --alpha-subtle: 0.12;
}
```

The doc carries no tags. JSDoc's tags earn their place because a linter checks them and an editor
renders them, and neither happens in a CSS file, so `@see` there would be decoration nothing
follows. A reference is a backticked name inside a sentence instead.

A comment that runs past one line keeps hugging its delimiters, in the bare-block shape the JSDoc
module's [Format](../jsdoc/format.md) fixes for TypeScript. Its continuation lines are indented
three spaces, the width of `/* `, so they align with the text of the first line, and `*/` closes the
last line of text; the closer takes a line of its own only when appending it would breach 100
characters. Each detail keeps the delimiter's distinction intact. A closer alone on its line is the
doc's habit, so a comment that borrows it is half one shape and half the other, and a continuation
that falls back to the opener's column breaks one paragraph of text into two ragged ones.

```css
/* Correct: the continuation aligns with the text above it, and the closer ends the last line. */
.dark {
  /* A red lifted this far at its own hue reads as pink rather than as an error, so the strong step
     turns toward orange as it lightens. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

```css
/* Disallowed: the continuation falls back to the opener's column, and the closer takes a line the
   text above had room for. */
.dark {
  /* A red lifted this far at its own hue reads as pink rather than as an error, so the strong step
  turns toward orange as it lightens.
  */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

The shape follows the position rather than the author's sense of importance. A comment above one
declaration that is written in the guttered shape claims to be a doc, and the position admits none.
[Applications](./applications.md) settles which positions take which.

```css
/* Disallowed: the guttered shape above one declaration, which is a comment's position. */
.dark {
  /**
   * A red lifted this far at its own hue reads as pink rather than as an error.
   */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

## SCSS Chooses by Behavior

In SCSS and Sass the choice between forms is not a matter of shape, because the forms behave
differently. Sass drops `//` and `///` when it compiles, and it emits `/* */` into the compiled
stylesheet in every output style but `compressed`, where `/*!` survives as well. A `/* */` in a
source file therefore carries commentary about the source into the file the browser downloads, where
nobody reading it has the source beside it.

So SCSS writes `///` for a doc and `//` for a comment, and neither `/* */` form at all. `///` is
SassDoc's form, which is why the doc takes it: it is the one convention the Sass ecosystem already
reads as documentation, and adopting it costs nothing if SassDoc is never installed.

```scss
/// Clamps a size between its phone and desktop values across the fluid range.
///
/// @param {Length} $min The size at the narrowest supported viewport.
/// @param {Length} $max The size at the widest supported viewport.
///
/// @return {Length} A `clamp()` expression that never leaves the two bounds.
@function fluid-size($min, $max) {
  // ...
}
```

The tag set is closed (`@see`, `@param`, `@content`, `@return`, in that order) for the reason the
JSDoc vocabulary is closed: an open vocabulary is how a block fills with tags that restate the
signature. A mixin or a function that documents one parameter documents all of them, and each
`@param` and `@return` carries a brace-wrapped type, so a reader never has to guess whether an
undocumented parameter was an omission or a decision.

The spacing is the JSDoc block's as well, so one habit serves both languages. One blank `///` line
separates the description from the first tag, and one separates each tag group from the next, so the
description ends where the contract begins and a reader scanning for `@return` finds it opening a
group. A tag description that does not fit beside its tag starts on the next line, indented two
spaces, and every continuation line holds that indent. The tag line then keeps the type and the name
a reader scans the block for, and the description reads as one aligned column rather than opening
beside the tag and wrapping back under it.

```scss
// Correct: blank lines close the description and each tag group, and the description that does not
// fit starts below its tag.
/// Clamps a size between its phone and desktop values across the fluid range.
///
/// @param {Length} $min
///   The size at the narrowest supported viewport, below which the size stops shrinking however
///   narrow the screen gets.
/// @param {Length} $max The size at the widest supported viewport.
///
/// @return {Length} A `clamp()` expression that never leaves the two bounds.
@function fluid-size($min, $max) {
  // ...
}
```

```scss
// Disallowed: the tags are packed against the description, and the long description opens beside
// its tag and spills back under it.
/// Clamps a size between its phone and desktop values across the fluid range.
/// @param {Length} $min The size at the narrowest supported viewport, below which the size stops
///   shrinking however narrow the screen gets.
/// @param {Length} $max The size at the widest supported viewport.
/// @return {Length} A `clamp()` expression that never leaves the two bounds.
@function fluid-size($min, $max) {
  // ...
}
```

`/*!` is never written in either language. It marks a comment a minifier must keep, which is what a
license header needs, and [Commenting](../index.md) records why this repository carries none.

## Where a Doc or a Comment Sits

A doc or a comment sits on its own line, directly above what it is about, with a space after the
opener. A comment trailing a declaration on the same line is the form that breaks first under a
reformat and is read last by someone scanning the block.

The exception is a comment a program reads, which keeps the position the program reads it from. The
hex value trailing a colour token is the one such comment in this repository: the design-token
generator copies it into the design export from the end of the declaration's line, and moving it
above the line would drop it from the export without a word.

```css
:root {
  --gold: oklch(0.7665 0.1387 91.06); /* #D4AF37 */
}
```

## Line Length

A doc is held to the 100-character limit [Format](../jsdoc/format.md#line-length) sets for a JSDoc
block, packed close to it before wrapping and wrapped by hand, since nothing formats a stylesheet's
prose either.

## Nothing Checks the Shape

ESLint does not parse a stylesheet here (`**/*.css` is listed in
`tooling/eslint/src/configs/base/ignores.mjs`), no stylesheet linter is configured, and no SassDoc
tooling is installed. The shape is a convention, and review is the only thing that holds it.
