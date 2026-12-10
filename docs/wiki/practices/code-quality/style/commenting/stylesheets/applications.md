<!-- Rule-sync: 2a0a2eb60cb3 -->

# Stylesheet Applications

This page files every place a stylesheet doc or comment attaches, from the file header to a single
declaration, and gives each one the what threshold and the why radius it takes.

## Content

[Applications](../jsdoc/applications/index.md) in the JSDoc module files every TypeScript
declaration into a taxonomy and gives each leaf, the deepest node of that taxonomy, two thresholds.
The what threshold says when a sentence saying what the declaration is may stand alone, and the why
radius says how far from the declaration the source of a why has to lie. A stylesheet needs the same
taxonomy, for its own declarations, and one decision the JSDoc module never faces: whether a
position takes a doc or a comment at all, which this page calls the position's register, since in a
stylesheet both are written in the same place and the reader tells them apart by the delimiter.

### What Belongs Here

This page sets the taxonomy of stylesheet positions, the register each takes, each leaf's what
threshold and why radius, and the reach Sass members carry, and it holds the rules for filing the
ambiguous cases and names the positions that are never an application.

### What Does Not

Three neighboring subjects have pages of their own:

- **The definitions of the thresholds, the radius and the vantages**:
  [Applications](../jsdoc/applications/index.md), in the JSDoc module
- **The delimiter each register takes**: [Format](./format.md)
- **Whether a value should have been a custom property instead**: [Extraction](./extraction.md)

## A Position Takes a Doc or a Comment

The register follows from what sits beneath the text. A position that holds something nothing names
(the file, a rule set, an at-rule, a Sass member) takes a **doc**, because the reader needs to be
told what it is. A position that holds something already named (one declaration, whose property is
its name, or an import, which names what it brings in) takes a **comment**, and a comment carries a
why alone, because its what is the line beneath it.

The split between a doc and a comment is the node corpus's own, applied where a stylesheet draws it.
A member of a TypeScript type is met with its name, and a block on it earns a sentence only by
saying what the name does not; a declaration in a stylesheet is met the same way, and since no doc
form sits naturally on one, the position takes the comment form and the what is never written there.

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

## The Taxonomy

The taxonomy draws every position a stylesheet doc or comment attaches at. A name with a trailing
slash is a category, which groups the nodes beneath it, and a name without one is a leaf:

```text
.
├── file
├── rule-sets/
│   ├── tokens
│   └── styles
├── declarations
├── at-rules/
│   ├── keyframes
│   ├── layers
│   ├── theme/
│   │   ├── registrations
│   │   └── mappings
│   └── imports
└── sass-members/
    ├── exposed
    ├── internal
    └── parameters
```

A leaf's path is its codes from the root joined with `|`, and each leaf takes a register, a what
threshold and a why radius, whose values [Applications](../jsdoc/applications/index.md) defines:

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

Each leaf's full answers (its reader, its opening, its tags and the narration it never carries) are
in the rule, `.rule-library/code-quality/style/commenting/stylesheets/applications.md`.

## Why the Doc Leaves Sit at `name-gap`

In the JSDoc registry a file, a module-local constant and a component all sit at `why-bound`: their
names carry the what, so a doc exists only to carry a why. Here the file, both kinds of rule set and
a `@theme` block that registers values sit at `name-gap`, because a selector, a filename and a theme
name leave the meaning of an anonymous group of values open far more often than a TypeScript name
does, and the argument is [What a Stylesheet Doc Says](./content.md).

Three doc leaves stay at `why-bound`. A `@layer` statement's names and order are its whole content,
a `@theme` block that only maps existing tokens restates each one under a new name line by line, and
a private Sass member is read by someone who has its body in front of them. In all three the what is
on screen, and only an outside reason for it earns a doc.

## A Theme Block Splits on What It Holds

Tailwind's `@theme` does two jobs, and the keyword does not say which. A block declaring
`--container-chat: 560px` registers a value that exists nowhere else, and a reader needs telling
what the stops are for as much as they do for a `:root` block of tokens. A block of
`--color-card: var(--card)` lines only renames tokens already declared, and a doc saying so is the
block read aloud. So the leaf splits by content: a block whose every line maps an existing token is
a mapping, and a block declaring any value of its own is a registration, whether or not it is
`inline`.

```css
/* Correct: the names say chat, and the sentence says what the stops are for. */
/**
 * Registers the column widths a chat steps its bubbles at.
 */
@theme {
  --container-chat: 560px;
  --container-chat-wide: 880px;
}
```

```css
/* Disallowed: every line maps an existing token, so the block is a mapping, and a sentence saying
   it maps them is the block read aloud. */
/**
 * Maps the chat container widths onto Tailwind containers.
 */
@theme {
  --container-chat: var(--chat-width);
  --container-chat-wide: var(--chat-width-wide);
}
```

## Why the Comment Leaves Sit at `declaration`

Every JSDoc leaf sits at the `repository` radius, and the narrower radii exist so a leaf can be
moved deliberately. The two comment leaves are that move. The one explanation
[Comments and Deferred Work](../comments.md) reserves a comment for outside node files is a
relationship between statements that no single name spans, and in a stylesheet that relationship is
usually with another rule in the repository: a positioning context a child depends on, a file whose
rules have to be read after another's. Holding such a comment to `repository` would ban the one
thing it is for. It is held to `declaration` instead (the why cannot be read off the line it sits
on) and to the coupling test the comments page sets, so a comment copying what another file does
still fails.

```css
.chat-bubble {
  /* Correct: the reason is the relationship to another rule, which no name here carries. */
  /* The sender's portrait is positioned absolutely against the bubble. */
  position: relative;
}
```

```css
.chat-bubble {
  /* Disallowed: the sentence copies the portrait rule's offsets, which this declaration does not
     depend on, so it goes wrong when that rule changes and nothing here is edited. */
  /* The sender's portrait sits 8px above and to the left of the bubble's corner. */
  position: relative;
}
```

## A Comment a Tool Reads Keeps Its What

A comment a tool reads is the one exception to the comment leaves' rule that a what is never
written, for the reason a pragma is exempt in a node file: the reader it is written for is a
program. The hex value trailing a colour token is that comment in this repository. The design-token
generator copies it into the design export from the end of the declaration's line, so it stays there
and says what it says.

```css
:root {
  --gold: oklch(0.7665 0.1387 91.06); /* #D4AF37 */
}
```

## Sass Members Carry Real Reach

A stylesheet in CSS has no reach to speak of: every custom property is global once it is declared.
The Sass module system does have reach, and it is the one the JSDoc module splits on. A member whose
name begins with `-` or `_` is private to its module and files as `internal`; every other member is
available to whatever `@use`s it and files as `exposed`. The thresholds follow as they do for a
TypeScript constant: an exposed member is met by its name alone and takes `public-surface`, and a
private one is read beside its body and takes `why-bound`.

## Filing the Ambiguous Cases

Five cases could be read as filing under more than one path, and each settles as follows:

- **A rule set holding custom properties and anything else is `rule-sets|styles`.**
- **A conditional group rule (`@media`, `@container`, `@supports`) is filed by what it wraps.** A
  doc on the rule sets inside it goes above the at-rule, where the reader meets them, and a why
  about the condition alone is a `declarations` comment above it.
- **A Tailwind `@utility` or `@custom-variant` is `rule-sets|styles`**, opened on `Styles`.
- **A nested rule set is filed as a rule set**, whatever its depth.
- **A file doc is followed by a blank line.** The file's doc and the first statement's doc both sit
  at the top of the file in the same guttered shape, so position alone cannot say which one a reader
  is looking at. The blank line does: a doc with none beneath it belongs to the statement it sits
  on, whatever it says.

## What Is Never an Application

Two positions sit inside a statement the taxonomy files, and look as though they could carry text of
their own. Neither is an application, because neither is a declaration: each is part of one, and its
text belongs to the declaration it is part of. The two are these:

1. **A single selector in a selector list**: the rule set is the declaration
2. **A value inside a declaration**: extraction gives the value a declaration of its own

### A Selector in a Selector List

A selector list shares one block, so every declaration under it applies to every selector equally,
and no selector in the list declares anything alone. A sentence about one selector is therefore
either true of the whole list, which makes it the rule set's doc, or a sign that the selector's
styling has diverged, in which case the selector takes a rule set of its own and the sentence has a
declaration to sit on. Text wedged between the selectors is read as about the next selector only,
and neither case makes that claim.

```css
/* Correct: the doc sits on the rule set, which is what both selectors share. */
/**
 * Styles the fields a sitting's notes are typed into.
 *
 * Their text stays at 16px, because iOS zooms the page when a focused field's text is smaller.
 */
.side-panel input,
.side-panel textarea {
  font-size: 16px;
}
```

```css
/* Disallowed: the reason is attached to one selector, and that selector declares nothing alone. */
.side-panel input,
/* iOS zooms the page when a focused field's text is under 16px. */
.side-panel textarea {
  font-size: 16px;
}
```

### A Value Inside a Declaration

A value has no line of its own. A comment beside one either sits inside the declaration, where it
splits the value it explains, or above the declaration, where it reads as about the whole line. A
value that needs a reason needs a name, and [Extraction](./extraction.md) gives it one: a custom
property or a Sass variable, which is a declaration, and so a position the taxonomy already files
under `declarations`.

```css
/* Correct: the value is extracted, so its reason sits on the custom property that names it. */
:root {
  /* The rail is drawn at this width, and the layout's first column has to match it. */
  --rail-width: 240px;
}

.session-layout {
  grid-template-columns: var(--rail-width) 1fr;
}
```

```css
/* Disallowed: the reason is wedged inside the declaration, beside one of its two values. */
.session-layout {
  grid-template-columns: 240px /* The rail is drawn at this width. */ 1fr;
}
```
