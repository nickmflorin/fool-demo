<!-- Rule-sync: adbd3047a73d -->

# What a Stylesheet Doc Says

This page sets what a stylesheet doc says: the what a nameless declaration earns more often, the why
from outside the repository, the how it never carries, the opening each vantage takes, and the
staleness and exactness bars it shares with a comment.

## Content

A stylesheet doc is held to the bar a JSDoc block is. [What a Block Says](../jsdoc/content.md)
defines the what, the why and the how and the prose habits a block may not have, and
[Applications](../jsdoc/applications/index.md) in the JSDoc module defines the thresholds, the
radius and the vantages, a vantage being the position a reader stands in when they meet a
declaration. Every one of those binds a stylesheet doc unchanged but one source of a why, argued
under _Where a Stylesheet Why Comes From_. This page argues the three places a stylesheet changes
how they land, and states in full the two bars a stylesheet doc shares with a comment.

### What Belongs Here

This page decides how often a stylesheet declaration earns a what, where an opaque value's effect
falls between the what and the how, which sources a stylesheet why comes from, which opening each
kind of declaration takes, and what a stylesheet doc owes on staleness and exactness.

### What Does Not

Four neighboring subjects have pages of their own:

- **The what, the why and the how this page applies**: [What a Block Says](../jsdoc/content.md)
- **The thresholds, the radius and the vantages**: [Applications](../jsdoc/applications/index.md),
  in the JSDoc module
- **Which positions take a doc at all**: [Stylesheet Applications](./applications.md)
- **The comment, which carries a why and nothing else**:
  [Comments and Deferred Work](../comments.md)

## The Bar Is the Same, and the Declaration Says Less

The floor under every JSDoc threshold is that a description restating the declaration is deleted,
not improved. A stylesheet doc stands on the same floor. What changes is how much the declaration
says before a doc is written.

A TypeScript declaration has a name, and a good name carries the what:
`ReminderDispatchRatePerSecond` leaves a doc nothing to add but a why. A stylesheet declaration
mostly does not. A selector names where its declarations apply rather than what they are for, and
the commonest selectors in a theme file name nothing at all: `:root` holds every token in the file,
`.dark` every override, and one file can carry five `:root` blocks with five different jobs. The
`name-gap` trigger (a what may stand alone where the name leaves the meaning open) is met far more
often as a result, and one sentence saying which group an anonymous block holds is the common,
correct doc.

The more frequent what is not a lower bar, and reading it as one is how narration gets back in. The
test is still whether the doc says something the declaration does not; the declaration simply says
less.

```css
/* Correct: `:root` names nothing, and the sentence says which group this block is. */
/**
 * Defines the error tone's steps, from the vivid fill to a tinted message's title.
 */
:root {
  --error-vivid: var(--garnet);
  /* ... */
}
```

```css
/* Disallowed: a caption, where the vantage wanted a verb, and one that restates `.dark`. */
/**
 * The dark palette overrides.
 */
.dark {
  --error-title: var(--white);
}
```

## An Opaque Value's Effect Is a What

The how is banned at every threshold because the mechanism is on screen below the block, and a block
restating it is a second copy nothing keeps true. A colour function, a `calc()` or a cubic Bézier is
the case where that reasoning splits in two. The expression is on screen, so restating it (which
channel moves, and by how much) is the how. What the expression produces is not on screen: nothing
in `oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15))` says the colour turns toward orange,
and a reader cannot see it without rendering it.

So the visible effect of an opaque value is a what, and it is written; its arithmetic is the how,
and it is not.

```css
/* Correct: the effect of the hue shift, and the perceptual fact that forced it. */
.dark {
  /* A red lifted this far at its own hue reads as pink rather than as an error, so the strong step
     turns toward orange as it lightens. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

```css
/* Disallowed: the expression, read aloud. */
.dark {
  /* Raises the lightness to 0.8, scales the chroma by 0.65 and adds fifteen degrees to the hue. */
  --error-strong: oklch(from var(--garnet) 0.8 calc(c * 0.65) calc(h + 15));
}
```

## Where a Stylesheet Why Comes From

The why clears the `repository` radius on every doc leaf, and it is held to both tests a JSDoc why
is: delete the repository and ask what survives, then ask what a competent reader would get wrong
without it. In a stylesheet five sources survive both tests:

- A browser's behavior or defect
- A specification, such as the cascade or `var()` substitution
- A perceptual or accessibility fact, such as a contrast ratio
- A design source a value is pinned to
- A failure that was observed

The near-misses are what a dependency documents it does with a token, what a component does with
one, and what another stylesheet overrides: which utilities a `--container-*` key generates, which
controls read a colour role, which of a block's values a later theme file replaces. Each reads as
outside knowledge from inside a stylesheet, and a reader can open the page, the code or the
stylesheet that says it.

A dependency's ordering or its silent failure is the one source this page adds to the JSDoc list,
and the divergence is deliberate. A stylesheet leans on its framework's behavior where a TypeScript
declaration leans on its own body: Tailwind orders a breakpoint variant by the unit of its width
before the number, and `theme()` on a missing key generates nothing where `@variant` fails the
build. Neither is stated where a reader looks for it, a competent reader of the stack gets each one
concretely wrong, and nothing reports the mistake, which is the footing a browser's defect already
stands on.

```css
/* Correct: the platform behavior survives the repository's deletion, and a reader who did not
   know it would shrink the text and reintroduce the zoom. */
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

```css
/* Disallowed: the reason is another component in the repository, which a reader can open, so it
   does not clear the repository radius. */
/**
 * Styles the text inputs the page renders on a coarse pointer.
 *
 * Their text stays at 16px to match the segmented controls beside the search field.
 */
@media (pointer: coarse) {
  .search-field input {
    font-size: 16px;
  }
}
```

## The Opening Follows the Vantage

The vantage rule in [Applications](../jsdoc/applications/index.md) applies as it stands, and each
kind of stylesheet declaration takes the frame its reader meets it from:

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

A token rule set takes `Defines` because it fixes a set of values, the way a constant does, and a
rule set that styles elements takes `Styles` because it acts on whatever it matches. The distinction
is the one a reader already makes between a `:root` block and a `.chat-bubble` block.

## Placement Follows the Narrowest Subject

A doc attaches to the narrowest thing it is about, as a JSDoc block does, and in a stylesheet the
narrowest thing is often a single custom property. A why about one property sits above that
property, as a comment, rather than in a second paragraph on the rule set around it, where a reader
looking at the property will not find it:

```css
/* Disallowed: the second paragraph is about one property, hoisted onto the block that holds it. */
/**
 * Defines the opacity each translucent step of a status tone is drawn at.
 *
 * The muted step is heavier than the subtle one because a focus ring drawn at it has to hold 3:1
 * against the page.
 */
:root {
  --alpha-muted: 0.3;
  --alpha-subtle: 0.12;
}
```

```css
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

## The Bars a Doc Shares With a Comment

A stylesheet doc is prose in a source file, and two bars bind it for that reason alone, as they bind
a comment and a JSDoc block. This page states them in full rather than pointing at the pages that
state them for the other two, because neither of those rules is held on a stylesheet doc's write:
[Comments and Deferred Work](../comments.md) reaches the comment form alone, and
[What a Block Says](../jsdoc/content.md) reaches scripts alone. A bar stated only on a page the
writer is never held on is a bar the writer never reads. The two bars are these:

1. **Nothing That Can Go Stale Without a Code Change**: a doc carries no fact whose correctness is
   owned outside the file
2. **A Doc States Behavior Exactly**: a doc that is approximately true is worse than none

### Nothing That Can Go Stale Without a Code Change

A reader takes a doc as describing the declaration beneath it as that declaration stands. A tracker
reference, the bug a value fixed, what it replaced or a comparison with an earlier palette is owned
by something outside the file (the tracker, the history, a version nobody can see any longer), so it
goes wrong with nothing in the file edited, and no review of the file can catch it. What survives is
what the declaration is and why it is shaped that way today. An observed failure is still a why,
stated as what happens today under its condition rather than as the event that once happened.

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

/* Correct: the same observation, stated as the platform behavior the value answers to today. */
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

### A Doc States Behavior Exactly

A doc that is approximately true is believed, so the reader acts on the part of it that is wrong. In
a stylesheet the commonest form is a condition dropped: a doc that leaves out the media query or the
selector state its block applies under reads as true everywhere. Nothing lints the match between a
doc and its declarations, so the edit that changes what a block does changes its doc too, and a doc
left behind is a defect that edit introduced.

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
