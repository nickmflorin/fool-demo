---
applyTo: 'apps/**/*.css,apps/**/*.scss,apps/**/*.sass,clis/**/*.css,clis/**/*.scss,clis/**/*.sass,demo/**/*.css,demo/**/*.scss,demo/**/*.sass,packages/**/*.css,packages/**/*.scss,packages/**/*.sass,services/**/*.css,services/**/*.scss,services/**/*.sass,tooling/**/*.css,tooling/**/*.scss,tooling/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'Every place a stylesheet doc or comment attaches, from the file header to a single declaration,
  with the what threshold and why radius each one takes'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/applications.md by `yarn rules:build` — edit the library file, never this one -->

# Stylesheet Applications

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the radii (`declaration`,
`file`, `repository`), the vantages and the why sources are defined in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; what a stylesheet
changes about them is `docs/wiki/practices/code-quality/style/commenting/stylesheets/content.md`.

A position takes a **doc** or a **comment**, never both, and the delimiter follows from it: `/** */`
or `///` for a doc, `/* */` or `//` for a comment. A doc carries a what and, where one clears the
radius, a why. A comment carries a why and nothing else, held to
`docs/wiki/practices/code-quality/style/commenting/comments.md`.

## The Taxonomy

| Path                             | Takes   | What             | Why           |
| -------------------------------- | ------- | ---------------- | ------------- |
| `file`                           | Doc     | `name-gap`       | `repository`  |
| `rule-sets\|tokens`              | Doc     | `name-gap`       | `repository`  |
| `rule-sets\|styles`              | Doc     | `name-gap`       | `repository`  |
| `declarations`                   | Comment | Never written    | `declaration` |
| `at-rules\|keyframes`            | Doc     | `name-gap`       | `repository`  |
| `at-rules\|layers`               | Doc     | `why-bound`      | `repository`  |
| `at-rules\|theme\|registrations` | Doc     | `name-gap`       | `repository`  |
| `at-rules\|theme\|mappings`      | Doc     | `why-bound`      | `repository`  |
| `at-rules\|imports`              | Comment | Never written    | `declaration` |
| `sass-members\|exposed`          | Doc     | `public-surface` | `repository`  |
| `sass-members\|internal`         | Doc     | `why-bound`      | `repository`  |
| `sass-members\|parameters`       | Doc     | `name-gap`       | `repository`  |

- **Each position takes the form its row names: `declarations` and `at-rules|imports` take a
  comment, and every other path takes a doc.**
- **The two comment leaves sit at the `declaration` radius: their why may be about other code in the
  repository, the relationship between declarations that no single name spans.** That relationship
  is the case `docs/wiki/practices/code-quality/style/commenting/comments.md` reserves a comment for
  outside node files, and the why still passes that page's coupling test.

## The File (code = `file`, path = `file`)

The file position is the block at the top of a stylesheet, above its first rule or import, attached
to no declaration.

- **A blank line follows it: a doc with no blank line beneath it belongs to the statement it sits
  on.**
- **The what threshold is `name-gap`.** A sentence saying what the file contributes as a unit, where
  its name leaves that open.
- **The why radius is `repository`, about the file as a whole: the scheme its rule sets follow, the
  constraint that shaped it.** A why about one rule set is written on that rule set.
- Reader: someone opening the file, who has its name and its rule sets and none of their roles.
- **The opening is the agent vantage, as in `Defines`, `Styles` or `Imports`.**
- **The file's doc takes no tags.**
- **Never write an index of the file's selectors, which is a banner, and never write the file's
  history.**

```css
/* Correct: the file's role and the scheme every rule set in it follows. */
/**
 * Defines the status colours: the tones a message, a badge or a field reports a state in.
 *
 * Each tone's anchor is put through the same steps, so one step does one job for every tone.
 */

/* Disallowed: an index of what the file declares, which the file itself is. */
/**
 * Contains the error, warning, success and info tokens and their dark overrides.
 */
```

## Rule Sets (code = `rule-sets`, path = `rule-sets`)

A rule set is a selector and its block. The two leaves share their tags (none) and their prohibition
(the declarations translated into English), and differ in what the block holds.

- **Neither rule set leaf takes tags, and neither translates its declarations into English.**

### Token Rule Sets (code = `tokens`, path = `rule-sets|tokens`)

A token rule set declares custom properties and nothing else, most often on `:root` or a theme
class.

- **The what threshold is `name-gap`, nearly always met, because the selector names a scope and not
  which group of tokens the block holds.**
- **The why radius is `repository` (a design source the values are pinned to, or a perceptual fact
  that fixed them).**
- Reader: someone scanning a file of anonymous `:root` blocks for the group they need.
- **The opening is the definition vantage, `Defines`.**

```css
/* Correct: `:root` names nothing, so the what stands alone. */
/**
 * Defines the error tone's steps, from the vivid fill to a tinted message's title.
 */
:root {
  --error-vivid: var(--garnet);
}

/* Disallowed: the doc restates the selector and says nothing about the group. */
/**
 * Defines the custom properties declared on `:root`.
 */
:root {
  --error-vivid: var(--garnet);
}
```

### Style Rule Sets (code = `styles`, path = `rule-sets|styles`)

A style rule set is a rule set whose declarations style the elements it selects, or a Sass
`%placeholder` extended into one.

- **The what threshold is `name-gap`, met where the selector does not name the element's role: a
  class named for a component already does, a compound or structural selector usually does not.**
- **The why radius is `repository` (the browser behavior, the specification or the accessibility
  requirement that forced a declaration no class name would suggest).**
- Reader: someone reading the selector, who can see what it matches and not why.
- **The opening is the agent vantage, `Styles`.**

```css
/* Correct: the selector says where, and the doc says what and why. */
/**
 * Styles the text inputs the page renders on a coarse pointer.
 *
 * Their text stays at 16px, because iOS zooms the page when a focused input's text is smaller.
 */
@media (pointer: coarse) {
  .search-field input {
    font-size: 16px;
  }
}

/* Disallowed: the class names the component, and the doc restates it. */
/**
 * Styles the glass panel.
 */
.glass-panel {
  backdrop-filter: blur(12px);
}
```

## Declarations (code = `declarations`, path = `declarations`)

This position covers one declaration inside a block, custom properties included, and the condition
of a `@media`, `@container` or `@supports` rule.

- **The what is never written: the property's name and value are the what, so the position takes a
  comment.**
- **The why radius is `declaration`.** The why is a reason the declaration's own line cannot state
  (a browser defect, a perceptual fact, or the declaration elsewhere in the repository that this one
  exists for).
- Reader: someone reading the block, who can see every declaration in it.
- **The comment opens on its why.**
- **The comment takes no tags.**
- **Never write the value read aloud, nor the arithmetic of an opaque value.**
- **A comment a tool reads is the one exception, as a pragma is in a node file.** The hex value
  trailing a colour token, which the design-token generator copies into the design export, stays at
  the end of its declaration's line.

```css
:root {
  /* Correct: the generator reads the trailing hex, and nothing else about the line is explained. */
  --gold: oklch(0.7665 0.1387 91.06); /* #D4AF37 */

  /* Disallowed: the hex sits above its line, where the generator does not read it. */
  /* #C0C0C0 */
  --silver: oklch(0.8 0 0);
}
```

```css
.chat-bubble {
  /* Correct: the reason is the relationship to another rule, which no name here carries. */
  /* The sender's portrait is positioned absolutely against the bubble. */
  position: relative;
}

.chat-frame {
  /* Disallowed: a what, which is the declaration below it. */
  /* Makes the frame a positioning context. */
  position: relative;
}
```

## At-Rules (code = `at-rules`, path = `at-rules`)

This position covers an at-rule that is not a conditional group rule: a statement beginning with
`@`. The leaves differ in what the at-rule declares.

### Keyframes (code = `keyframes`, path = `at-rules|keyframes`)

- **The what threshold is `name-gap`, met where the animation's name does not say what moves.**
- **The why radius is `repository` (a timing pinned to a design source, or a motion constraint such
  as a vestibular one).**
- Reader: someone at a class that plays the animation by name.
- **The opening is the definition vantage, `Defines`.**
- **The doc takes no tags.**
- **Never translate the keyframe stops into English.**

```css
/* Correct: the name says it pulses, and the sentence says what it is for. */
/**
 * Defines the ring that expands from the indicator while a sitting is recording.
 */
@keyframes pulse-ring {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.6);
  }
}

/* Disallowed: the stops, read aloud. */
/**
 * Defines a scale from 1 to 1.6.
 */
@keyframes pulse-ring {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.6);
  }
}
```

### Layers (code = `layers`, path = `at-rules|layers`)

- **The what threshold is `why-bound`.** The layer names and their order are the statement itself.
- **The why radius is `repository` (the external stylesheet whose specificity decided where a layer
  sits).**
- Reader: someone adding a rule who needs to know which layer wins.
- **The opening is the definition vantage, `Defines`.**
- **The doc takes no tags.**
- **Never restate the order.**

```css
/* Correct: the order answers to a third-party stylesheet the repository does not control. */
/**
 * Defines the cascade layers, with the vendor layer first.
 *
 * The toast library's rules are imported into the vendor layer, and a later layer wins whatever its
 * specificity, so any other position lets the library override the theme's restyling of a toast.
 */
@layer vendor, base, components, utilities;

/* Disallowed: the order, restated. */
/**
 * Defines the layers in the order vendor, base, components and utilities.
 */
@layer vendor, base, components, utilities;
```

### Theme Blocks (code = `theme`, path = `at-rules|theme`)

A theme block is a Tailwind `@theme` block, `inline` or not. The two leaves split on what its lines
hold, never on the keyword: a block whose every line maps an existing token onto a theme name
(`--color-card: var(--card)`) is a mapping, and a block declaring any value of its own is a
registration.

- **The two theme block leaves split on what the lines hold, never on the keyword: a block whose
  every line maps an existing token onto a theme name is a mapping, and a block declaring any value
  of its own is a registration.**
- **Both theme block leaves take no tags.**

#### Theme Registrations (code = `registrations`, path = `at-rules|theme|registrations`)

- **The what threshold is `name-gap`.** The block declares values under names that say where they
  apply (a breakpoint, a container, a colour) and not what they are for.
- **The why radius is `repository` (a design source the values are pinned to, a specification that
  fixed a unit, or a product decision about where a layout steps).**
- Reader: someone looking for the utility or the query a value produces.
- **The opening is the agent vantage, `Registers`.**
- **Never write the values read aloud.**

```css
/* Correct: the names say chat, and the sentence says what the stops are for. */
/**
 * Registers the column widths a chat steps its bubbles at.
 */
@theme {
  --container-chat: 560px;
  --container-chat-wide: 880px;
}

/* Disallowed: the values, read aloud. */
/**
 * Registers containers of 560px and 880px.
 */
@theme {
  --container-chat: 560px;
  --container-chat-wide: 880px;
}
```

#### Theme Mappings (code = `mappings`, path = `at-rules|theme|mappings`)

- **The what threshold is `why-bound`.** The block maps each token onto a theme name, and the
  mapping says so line by line.
- **The why radius is `repository` (a token deliberately left unmapped, or mapped under another
  name, and the outside reason it is).**
- Reader: someone looking for the utility a token produces.
- **The opening is the agent vantage, `Maps`.**
- **Never write a sentence saying the block maps the tokens, which the block is.**

```css
/* Correct: the doc carries the outside reason a token is left out. */
/**
 * Maps the error tokens onto Tailwind colours.
 *
 * The faint step is left unmapped, because Tailwind's opacity modifier cannot apply to a colour
 * that already carries alpha.
 */
@theme inline {
  --color-error-vivid: var(--error-vivid);
}

/* Disallowed: the block, described. */
/**
 * Maps the error tokens onto Tailwind colours.
 */
@theme inline {
  --color-error-vivid: var(--error-vivid);
}
```

### Imports (code = `imports`, path = `at-rules|imports`)

This position covers the ordering of `@import`, `@use`, `@forward`, and Tailwind's `@source` and
`@plugin`.

- **The what is never written: the import names what it brings in, so the position takes a
  comment.**
- **The why radius is `declaration`.** The why is the reason the order is load-bearing (which later
  file overrides which earlier one) and the outside reason it has to be.
- Reader: someone adding an import who does not know where it goes.
- **The comment opens on its why.**
- **The comment takes no tags.**
- **Never write a comment labelling each import, which is a banner.**

```css
/* Correct: the order carries a constraint the lines cannot. */
/* The toast library's stylesheet comes before the theme, which restyles its rules at the same
   specificity and so has to be read later. */
@import 'sonner/dist/styles.css';
@import './theme.css';

/* Disallowed: a label on each import, which the import names itself. */
/* The toast library's styles. */
@import 'sonner/dist/styles.css';
/* The theme. */
@import './theme.css';
```

## Sass Members (code = `sass-members`, path = `sass-members`)

A Sass member is a `$variable`, `@mixin`, `@function` or `%placeholder` declared at the top of a
module. Reach is the Sass module system's own: a member whose name begins with `-` or `_` is private
to its module and is `internal`, and every other member is `exposed` to whatever `@use`s it. Both
reaches share their opening, their tags and their prohibition:

- **A Sass member whose name begins with `-` or `_` is private to its module and is `internal`, and
  every other member is `exposed` to whatever `@use`s it.**
- **A Sass member opens as follows: the definition vantage, `Defines`, on a `$variable`; the agent
  vantage on a `@mixin` or a `@function`, a predicate such as `Clamps` or `Converts`; and `Styles`
  on a `%placeholder`.**
- **A Sass member takes `@param` on every parameter of a mixin or a function that documents one,
  `@content` on a mixin that takes a content block, and `@return` on a function, in the order and
  shape `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md` fixes.**
- **Never write the body read aloud (what the mixin emits, how the function computes).**

### Exposed Members (code = `exposed`, path = `sass-members|exposed`)

- **The what threshold is `public-surface`.** A module that `@use`s the member sees its name and
  nothing of its body.
- **The why radius is `repository`: the outside constraint a value or a computation answers to.**
- Reader: someone in another module, calling the member through its namespace.
- **An exposed member takes the opening, the tags and the prohibition set out above.**

### Internal Members (code = `internal`, path = `sass-members|internal`)

- **The what threshold is `why-bound`.** The reader is in the module, with the body in front of
  them.
- **The why radius is `repository`, and it is the whole justification for the doc.**
- Reader: someone reading this module.
- **An internal member takes the opening, the tags and the prohibition set out above.**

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

### Parameters (code = `parameters`, path = `sass-members|parameters`)

- **The what threshold is `name-gap`.** A parameter's `@param` says what the name and the type leave
  open, a unit or the viewport a size belongs to.
- **The why radius is `repository`.**
- Reader: someone writing the call.
- **The opening is the slot vantage, a noun phrase naming what supplying it settles.**
- **The tag is `@param`, with a brace-wrapped type.**
- **Never restate the name with its type.**

## Filing the Ambiguous Cases

- **A rule set holding custom properties and anything else is `rule-sets|styles`.**
- **A conditional group rule (`@media`, `@container`, `@supports`) is filed by what it wraps.** A
  doc on the rule sets inside it goes above the at-rule, where the reader meets them, and a why
  about the condition alone is a `declarations` comment above it.
- **A Tailwind `@utility` or `@custom-variant` is `rule-sets|styles`**, opened on `Styles`.
- **A nested rule set is filed as a rule set**, whatever its depth.

## What Is Never an Application

- **A single selector in a selector list is never an application.** The rule set is the declaration.
- **A value inside a declaration is never an application.** Extraction turns it into a custom
  property or a Sass variable, per
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/extraction.md`.
