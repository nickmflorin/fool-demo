---
applyTo: 'apps/**/*.css,apps/**/*.scss,apps/**/*.sass,clis/**/*.css,clis/**/*.scss,clis/**/*.sass,demo/**/*.css,demo/**/*.scss,demo/**/*.sass,packages/**/*.css,packages/**/*.scss,packages/**/*.sass,services/**/*.css,services/**/*.scss,services/**/*.sass,tooling/**/*.css,tooling/**/*.scss,tooling/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'The shape of a stylesheet doc and of the comment that is not one: the delimiter each takes in CSS
  and in SCSS, the SassDoc tag set, and the wrap no formatter performs'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/format.md by `yarn rules:build` — edit the library file, never this one -->

# Format

A stylesheet has a doc and a comment, as a node file does, and the delimiter says which one a reader
is looking at. Where each attaches is
`docs/wiki/practices/code-quality/style/commenting/stylesheets/applications.md`; what a doc says is
`docs/wiki/practices/code-quality/style/commenting/stylesheets/content.md`.

| Language      | A doc              | A comment | Never written                  |
| ------------- | ------------------ | --------- | ------------------------------ |
| CSS           | `/** */`, guttered | `/* */`   | `/*! */`                       |
| SCSS and Sass | `///`              | `//`      | `/* */`, `/** */` and `/*! */` |

- **A CSS doc is `/** _/`in the guttered shape, and a CSS comment is`/_ \*/`.\*\*
- **A CSS stylesheet never carries `/*! */`.**

## The Doc Shape in CSS

- **A CSS doc puts
  `/**`alone on its line, an aligned`_`on each line of text, and`_/`alone on its line.** It is the JSDoc shape of`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`,
  with no tags.
- **A tag is never written in a CSS doc.** Nothing reads a tag in a CSS file, so `@see`, `@param`
  and the rest are never written, and a reference is a backticked name inside a sentence.
- **Text never shares a line with a delimiter, and a single-line `/** … \*/` is disallowed.\*\*

```css
/**
 * Defines the opacity each translucent step of a status tone is drawn at.
 *
 * The dark palette raises both, because the same alpha over a dark page reads fainter than it does
 * over a white one.
 */
:root {
  --alpha-muted: 0.3;
  --alpha-subtle: 0.12;
}
```

## The Comment Shape in CSS

- **A CSS comment takes the bare-block shape.** Text opens beside the `/*`, continuation lines are
  indented three spaces so they align with that text, and `*/` closes the last line of text.
- **The closer takes a line of its own only when appending it would breach 100 characters.**

```css
/* Correct: the text hugs both delimiters, so the block reads as a comment and not as a doc. */
.dark {
  /* A red lifted this far at its own hue reads as pink rather than as an error, so the strong step
     turns toward orange as it lightens. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

```css
/* Disallowed: the guttered shape above one declaration, which is a comment's position, so the shape
   claims a doc where the position admits none. */
.dark {
  /**
   * A red lifted this far at its own hue reads as pink rather than as an error.
   */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

## The Forms in SCSS and Sass

Sass drops `//` and `///` at compile and emits `/* */` into the served stylesheet in every output
style but `compressed` (and `/*!` even in that one), so the choice is behavioral, not stylistic.

- **A doc is `///`, on every line of the doc, at every position a doc attaches.** It is the form
  SassDoc reads.
- **A comment is `//`, on its own line above what it is about.**
- **No block form is written in SCSS or Sass: not `/* */`, not `/** _/`and not`/_! \*/`.\*\*
- **`/*!` is never written in CSS either.** It marks a comment a minifier must keep, which is a
  license header, and this repository ships no licensed source.

### The SassDoc Tags

- **The working set of tags is closed: `@see`, `@param`, `@content`, `@return`, in that order.**
- **One blank `///` line sits between the description and the first tag and between tag groups.**
- **A mixin or a function that documents one parameter documents all of them, and every `@param` and
  `@return` carries a brace-wrapped type.**
- **A tag description that does not fit starts on the next line, indented two spaces.**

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

```scss
// Disallowed: a `/* */` block, which Sass compiles into the served stylesheet.
/* Clamps a size between its phone and desktop values. */
@function fluid-size($min, $max) {
  // ...
}
```

## Where a Doc or a Comment Sits

- **A doc or a comment sits on its own line, directly above what it is about, and never at the end
  of a declaration's line.**
- **A space always follows the opener: `/* `, `// `, `/// `.**
- **A comment a tool reads keeps the position the tool reads it from.** The hex value trailing a
  colour token is the one such comment here: the design-token generator copies it into the design
  export from the end of the declaration's line.

```css
:root {
  --gold: oklch(0.7665 0.1387 91.06); /* #D4AF37 */
}
```

## Line Length

- **A doc is held to the 100-character limit
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets for a JSDoc block, packed
  close to it before wrapping and wrapped by hand.**

## Enforcement

Nothing checks any rule on this page. No stylesheet linter is configured, `**/*.css` is listed in
`tooling/eslint/src/configs/base/ignores.mjs`, and no SassDoc tooling is installed, so the shape
binds as a convention and review is its only checker.
