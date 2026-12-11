---
applyTo: 'apps/**/*.css,apps/**/*.scss,apps/**/*.sass,clis/**/*.css,clis/**/*.scss,clis/**/*.sass,demo/**/*.css,demo/**/*.scss,demo/**/*.sass,packages/**/*.css,packages/**/*.scss,packages/**/*.sass,services/**/*.css,services/**/*.scss,services/**/*.sass,tooling/**/*.css,tooling/**/*.scss,tooling/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'Extraction in a stylesheet: a literal carrying an explanation becomes a custom property or a Sass
  variable, a repeated block becomes a class, a utility or a mixin, and a value with nothing to
  explain stays where it is'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/style/commenting/stylesheets/extraction.md by `yarn rules:build` — edit the library file, never this one -->

# Extraction in a Stylesheet

The gate `docs/wiki/practices/code-quality/style/commenting/comments.md` states binds a stylesheet
unchanged: before a comment is written, ask **what would have to be named for this not to be a
comment?** Three rungs, in order: name it, extract and document it, comment it. The gate takes only
an explanation that already passed both tests a why is held to. A comment that survives it is a last
resort in a stylesheet, not a banned form.

## The Targets

- **An explanation becomes the target its row names, in CSS or in SCSS and Sass.**

| The explanation is about           | In CSS it becomes        | In SCSS and Sass it becomes         |
| ---------------------------------- | ------------------------ | ----------------------------------- |
| A literal in a declaration         | A custom property        | A `$variable`, or a custom property |
| A magic number inside a `calc()`   | A custom property        | A `$variable`                       |
| A block of declarations used twice | A class, or a `@utility` | A `@mixin`, or a `%placeholder`     |
| A computation used twice           | A custom property        | A `@function`                       |
| One class inside a `className`     | See the class-lists page | See the class-lists page            |

- **In SCSS a custom property is the target where the value has to change at runtime, under a theme
  class or inside a container, because a Sass variable is resolved at compile.** The class-list case
  is `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`.

## The Name Holds What the Explanation Is About

- **The extracted property holds exactly the value the sentence is about, and its comment carries
  the why, per `docs/wiki/practices/code-quality/style/commenting/stylesheets/applications.md`.**

```css
/* Disallowed: the reason sits above a literal that nothing else can reach. */
.transcript {
  /* The pinned name row is a touch target, and a touch target is 44px at the least. */
  scroll-padding-top: calc(44px + 1rem);
}

/* Correct: the value is named, the reason travels with it, and the expression states the rule. */
:root {
  /* The pinned name row is a touch target, and a touch target is 44px at the least. */
  --name-row-height: 44px;
}

.transcript {
  scroll-padding-top: calc(var(--name-row-height) + 1rem);
}
```

## The Value Is Not the Trigger

- **A literal is never named because it is a literal.** The trigger is an explanation that already
  had to be written, and a value with nothing to explain stays in the declaration it belongs to.

```css
/* Disallowed: the property carries no explanation, so it is an indirection to a number. */
:root {
  --card-padding: 1rem;
}

/* Correct: the value has nothing to explain, so it stays in its declaration. */
.card {
  padding: 1rem;
}
```

## Where Extraction Fails

The gate fails where `docs/wiki/practices/code-quality/style/commenting/comments.md` says it does:
the explanation is about a **relationship between declarations** that no single name spans, such as
a positioning context a child depends on or a stacking order two rules share. That explanation stays
a comment, on the declaration the relationship is for.

- **An explanation about a relationship between declarations that no single name spans stays a
  comment, on the declaration the relationship is for.**
