<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/content.md by `yarn rules:build` — edit the library file, never this one. Rule body: adbd3047a73d -->

# What a Stylesheet Doc Says

A stylesheet doc carries the what and the why and never the how, exactly as a JSDoc block does.
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md` defines the three terms and
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md` the thresholds, the
radius and the vantages, and all of it binds a stylesheet doc unchanged except:

A stylesheet comment is held to `docs/wiki/practices/code-quality/style/commenting/comments.md`
instead: why, never what.

## A Nameless Declaration Earns Its What More Often
- **A description that restates what the declaration already says is deleted, not improved.**
- **The `name-gap` trigger (a what may stand alone where the name leaves the meaning open) is therefore met far more often than on a named TypeScript declaration, and a doc that is only a what is the common, correct case.**

## An Opaque Value's Effect Is a What, and Its Arithmetic Is the How
- **Naming the visible effect of an opaque value is a what, and it is written.**
- **Restating the arithmetic of an opaque value, which channel moves and by how much, is the how, and it never is.**

## The Why Comes From Outside the Repository
- **A doc's why clears the `repository` radius, as a JSDoc block's does: no code anywhere tells the reader this, and a competent reader would get something concrete wrong without it.**
- **In a stylesheet the sources of a why are a browser's behavior or defect, a specification, a perceptual or accessibility fact, a design source, an observed failure, and a dependency's ordering or silent failure.**
- **None of these qualifies: what the declarations do, what a dependency documents it generates from a token, what a component does with a class or a property, and what another stylesheet overrides.**

## The Opening Follows the Vantage
- **The first sentence says what the declaration is from where the reader meets it.**
- **The file opens on `Defines`, `Styles` or `Imports`.**
- **A rule set declaring custom properties and nothing else opens on `Defines`.**
- **A rule set that styles elements, or a `%placeholder`, opens on `Styles`.**
- **A `@theme` block declaring values of its own opens on `Registers`.**
- **A `@theme` block mapping existing tokens and no more opens on `Maps`.**
- **`@keyframes`, a `@layer` statement and a Sass `$variable` open on `Defines`.**
- **A Sass `@mixin` or `@function` opens on a predicate such as `Clamps` or `Converts`.**
- **A SassDoc `@param` opens on a noun phrase naming what it settles.**

## Paragraphs and Lists
- **The first paragraph is the what, and each further concern takes a paragraph of its own.**
- **The four prose habits (the aphorism, stacked asides, the inversion and the literary closer) are banned by name, and a discrete set under one umbrella is a numbered list with a bold term per case, all per `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`.**

## A Doc Attaches to the Narrowest Thing It Is About
- **A sentence about one custom property goes above that property, as a comment carrying its why, and never on the rule set around it.**
- **A sentence about one rule set goes on that rule set, and never on the file.**

## Nothing That Can Go Stale Without a Code Change
- **A tracker or spec reference is left out, per `docs/wiki/practices/code-quality/external-references.md`.**
- **Historical context of every kind is left out: the bug it fixed, the incident that motivated it, what the value replaced, who asked for it, when it landed.**
- **Comparative phrasing, such as "a softer version of the previous palette", fails the same test.**
- **An observed failure is still a why, stated as what happens today under its condition, never as the event that once happened.**
- **What a doc says is what the declaration is and why it is shaped that way _today_.**

## A Doc States Behavior Exactly
- **A stylesheet doc that is approximately true is worse than none: the wrong verb, a condition stated as an outcome, a case left out.**
- **Changing described behavior means changing the doc in the same edit, and a doc left behind is a defect that change introduced.**

Full rule: .rule-library/code-quality/style/commenting/stylesheets/content.md
