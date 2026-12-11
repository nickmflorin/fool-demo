---
applyTo: 'apps/**/*.css,apps/**/*.scss,apps/**/*.sass,clis/**/*.css,clis/**/*.scss,clis/**/*.sass,demo/**/*.css,demo/**/*.scss,demo/**/*.sass,packages/**/*.css,packages/**/*.scss,packages/**/*.sass,services/**/*.css,services/**/*.scss,services/**/*.sass,tooling/**/*.css,tooling/**/*.scss,tooling/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'What a stylesheet doc says: the what a nameless declaration earns more often, the why from
  outside the repository, the how it never carries, the opening each vantage takes, and the
  staleness and exactness bars it shares with a comment'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/content.md by `yarn rules:build` — edit the library file, never this one -->

# What a Stylesheet Doc Says

A stylesheet doc carries the what and the why and never the how, exactly as a JSDoc block does.
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` defines the three terms and
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md` the thresholds, the
radius and the vantages, and all of it binds a stylesheet doc unchanged except:

- `{@link}` and the JSDoc tags do not exist in a stylesheet.
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/format.md` fixes the SassDoc set
  that replaces them.
- One source of a why is added, under _The Why Comes From Outside the Repository_.

A stylesheet comment is held to `docs/wiki/practices/code-quality/style/commenting/comments.md`
instead: why, never what.

## A Nameless Declaration Earns Its What More Often

- **A description that restates what the declaration already says is deleted, not improved.** A
  selector or an at-rule names **where** its declarations apply, not **what they are for**: `:root`,
  `.dark` and `@theme inline` say nothing about which group they hold.
- **The `name-gap` trigger (a what may stand alone where the name leaves the meaning open) is
  therefore met far more often than on a named TypeScript declaration, and a doc that is only a what
  is the common, correct case.** A selector that does name its purpose leaves no gap.

```css
/* Correct: `:root` names nothing, and the sentence says which group this block is. */
/**
 * Defines the error tone's steps, from the vivid fill to a tinted message's title.
 */
:root {
  --error-vivid: var(--garnet);
  --error-strong: oklch(from var(--garnet) 0.42 calc(c * 0.9) h);
  /* ... */
}

/* Disallowed: the doc restates the selector, and the declaration says the rest. */
/**
 * Styles the chat bubble's border.
 */
.chat-bubble {
  border: 1px solid var(--border);
}

/* Disallowed: a caption where the vantage wanted a verb, and one that restates `.dark`. */
/**
 * The dark palette overrides.
 */
.dark {
  --error-title: var(--white);
}
```

## An Opaque Value's Effect Is a What, and Its Arithmetic Is the How

A colour function, a `calc()` or a cubic Bézier states its mechanism and hides its result.

- **Naming the visible effect of an opaque value is a what, and it is written.**
- **Restating the arithmetic of an opaque value, which channel moves and by how much, is the how,
  and it never is.**

```css
.dark {
  /* Correct: the effect of the hue shift, and the perceptual fact that forced it. */
  /* A red lifted this far at its own hue reads as pink rather than as an error, so the strong step
     turns toward orange as it lightens. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}

.light {
  /* Disallowed: the expression, read aloud. */
  /* Raises the lightness to 0.8, scales the chroma by 0.65 and adds fifteen degrees to the hue. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

## The Why Comes From Outside the Repository

- **A doc's why clears the `repository` radius, as a JSDoc block's does: no code anywhere tells the
  reader this, and a competent reader would get something concrete wrong without it.**
- **In a stylesheet the sources of a why are a browser's behavior or defect, a specification, a
  perceptual or accessibility fact, a design source, an observed failure, and a dependency's
  ordering or silent failure.**

The sources are these:

- A browser's behavior or defect: iOS zooming the page when a focused input's text is under 16px, an
  engine that drops a property it does not support without a fallback.
- A specification: the cascade, `var()` substituting on the element that declares the property
  rather than on the one that reads it, a colour space's gamut.
- A perceptual or accessibility fact: a contrast ratio a pairing has to hold, a hue that reads as
  another colour at a given lightness.
- A design source: a value pinned to the brand's specification rather than chosen here.
- A failure that was observed: what went wrong when the obvious value shipped.
- A dependency's ordering or silent failure: the order Tailwind emits its variants in, or a function
  that generates nothing on a missing key where a directive would fail the build. This diverges
  deliberately from `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, whose why
  never comes from a framework's source.

- **None of these qualifies: what the declarations do, what a dependency documents it generates from
  a token, what a component does with a class or a property, and what another stylesheet
  overrides.** Each is code or documentation somebody can open.

## The Opening Follows the Vantage

- **The first sentence says what the declaration is from where the reader meets it.** The caption,
  the interrogative and the pronoun openers fail here as they do in a JSDoc block.
- **The file opens on `Defines`, `Styles` or `Imports`.**
- **A rule set declaring custom properties and nothing else opens on `Defines`.**
- **A rule set that styles elements, or a `%placeholder`, opens on `Styles`.**
- **A `@theme` block declaring values of its own opens on `Registers`.**
- **A `@theme` block mapping existing tokens and no more opens on `Maps`.**
- **`@keyframes`, a `@layer` statement and a Sass `$variable` open on `Defines`.**
- **A Sass `@mixin` or `@function` opens on a predicate such as `Clamps` or `Converts`.**
- **A SassDoc `@param` opens on a noun phrase naming what it settles.**

| The declaration                                         | Vantage    | The opening                          |
| ------------------------------------------------------- | ---------- | ------------------------------------ |
| The file                                                | Agent      | `Defines`, `Styles` or `Imports`     |
| A rule set declaring custom properties and nothing else | Definition | `Defines`                            |
| A rule set that styles elements, or a `%placeholder`    | Agent      | `Styles`                             |
| A `@theme` block declaring values of its own            | Agent      | `Registers`                          |
| A `@theme` block mapping existing tokens and no more    | Agent      | `Maps`                               |
| `@keyframes`, a `@layer` statement, a Sass `$variable`  | Definition | `Defines`                            |
| A Sass `@mixin` or `@function`                          | Agent      | A predicate: `Clamps`, `Converts`    |
| A SassDoc `@param`                                      | Slot       | A noun phrase naming what it settles |

## Paragraphs and Lists

- **The first paragraph is the what, and each further concern takes a paragraph of its own.**
- **The four prose habits (the aphorism, stacked asides, the inversion and the literary closer) are
  banned by name, and a discrete set under one umbrella is a numbered list with a bold term per
  case, all per `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`.**

```css
/* Correct: the what, the sentence saying what the items are, and one bold term per case. */
/**
 * Defines the status colours: the tones a message, a badge or a field reports a state in.
 *
 * Each tone's anchor is put through the same steps, so one step does one job for every tone:
 *
 * 1. **Vivid**: The colour at full strength, for an icon, a solid fill and an invalid border.
 * 2. **Strong**: The text that reads against the page.
 * 3. **Faint**: A message's background.
 */

/* Disallowed: the same set run into a paragraph, so no case can be found by its term. */
/**
 * Defines the status colours. Each tone has a vivid step for icons, fills and invalid borders, a
 * strong step for text that reads against the page, and a faint step for a message's background.
 */
```

## A Doc Attaches to the Narrowest Thing It Is About

- **A sentence about one custom property goes above that property, as a comment carrying its why,
  and never on the rule set around it.**
- **A sentence about one rule set goes on that rule set, and never on the file.**

```css
/* Disallowed: the second paragraph is about one property, hoisted onto the block that holds it. */
/**
 * Defines the opacity each translucent step of a status tone is drawn at.
 *
 * The muted step is heavier than the other two because a focus ring drawn at it has to hold 3:1
 * against the page.
 */
:root {
  --alpha-muted: 0.3;
  --alpha-subtle: 0.12;
}

/* Correct: the why sits on the property it is about, and the block keeps only its what. */
/**
 * Defines the opacity each translucent step of a status tone is drawn at.
 */
:root {
  /* A focus ring is drawn at this step, and a ring has to hold 3:1 against the page. */
  --alpha-muted: 0.3;
  --alpha-subtle: 0.12;
}
```

## Nothing That Can Go Stale Without a Code Change

A stylesheet doc never carries information whose correctness is owned outside the file:

- **A tracker or spec reference is left out, per
  `docs/wiki/practices/code-quality/external-references.md`.**
- **Historical context of every kind is left out: the bug it fixed, the incident that motivated it,
  what the value replaced, who asked for it, when it landed.**
- **Comparative phrasing, such as "a softer version of the previous palette", fails the same test.**
- **An observed failure is still a why, stated as what happens today under its condition, never as
  the event that once happened.**
- **What a doc says is what the declaration is and why it is shaped that way _today_.**

```css
/* Disallowed: the second paragraph is the history of the block, which goes wrong with nothing in
   this file edited. */
/**
 * Styles the text inputs the page renders on a coarse pointer.
 *
 * Raised from 14px after the input zoom was reported on the search page.
 */
@media (pointer: coarse) {
  .search-field input {
    font-size: 16px;
  }
}

/* Correct: the why is the platform behavior the value answers to today. */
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
```

## A Doc States Behavior Exactly

- **A stylesheet doc that is approximately true is worse than none: the wrong verb, a condition
  stated as an outcome, a case left out.**
- **Changing described behavior means changing the doc in the same edit, and a doc left behind is a
  defect that change introduced.** Nothing lints this; a review is its only checker.

```css
/* Disallowed: the doc drops the condition, so it reads as true on every pointer. */
/**
 * Styles the text inputs the page renders.
 */
@media (pointer: coarse) {
  .search-field input {
    font-size: 16px;
  }
}

/* Correct: the condition the block applies under is stated. */
/**
 * Styles the text inputs the page renders on a coarse pointer.
 */
@media (pointer: coarse) {
  .search-field input {
    font-size: 16px;
  }
}
```
