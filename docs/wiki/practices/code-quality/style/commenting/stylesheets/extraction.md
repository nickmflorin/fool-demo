<!-- Rule-sync: aa6b63273c5d -->

# Extraction in a Stylesheet

In a stylesheet, a literal carrying an explanation is extracted into a custom property or a Sass
variable, a repeated block into a class, a utility or a mixin, and a value with nothing to explain
stays where it is.

## Content

The gate [Comments and Deferred Work](../comments.md) states is language-neutral: before writing a
comment, ask what would have to be named for it not to be one. It binds a stylesheet unchanged. What
a stylesheet changes is the list of things that can be named, and so where an explanation goes once
it is.

### What Belongs Here

This page sets the extraction targets a stylesheet offers and what the extracted name holds, decides
when a value is left alone, and names the explanation no name can carry.

### What Does Not

Three neighboring subjects have pages of their own:

- **The gate itself, and the tests a why passes before it reaches the gate**:
  [Comments and Deferred Work](../comments.md)
- **Whether the extracted declaration then takes a doc or a comment**:
  [Stylesheet Applications](./applications.md)
- **A class inside a `className`, which is decided in the markup**:
  [Class Lists](../jsdoc/extraction/class-lists.md)

## The Targets a Stylesheet Offers

A TypeScript file extracts into a constant, a function or a component. A stylesheet has its own
three: a custom property for a value, a class or a Tailwind `@utility` for a block of declarations,
and, in SCSS, a `$variable`, a `@function`, a `@mixin` or a `%placeholder`. Each kind of explanation
has its target in each language:

| The explanation is about           | In CSS it becomes        | In SCSS and Sass it becomes         |
| ---------------------------------- | ------------------------ | ----------------------------------- |
| A literal in a declaration         | A custom property        | A `$variable`, or a custom property |
| A magic number inside a `calc()`   | A custom property        | A `$variable`                       |
| A block of declarations used twice | A class, or a `@utility` | A `@mixin`, or a `%placeholder`     |
| A computation used twice           | A custom property        | A `@function`                       |

A custom property stays the target in SCSS wherever the value has to change at runtime (under a
theme class, or inside a container), because a Sass variable is resolved once, at compile, and
cannot.

## The Name Carries the What, and the Comment the Why

In a node file an extracted constant takes a doc, because a constant is a declaration a doc attaches
to. An extracted custom property is a declaration inside a rule set, which
[Applications](./applications.md) gives a comment rather than a doc, so the explanation lands on it
as a comment carrying the why, and the property's name carries the what. The move is the same one:
the explanation leaves the expression it was stranded beside and sits on the thing it is about,
where every rule that reads the property meets it.

```css
/* Disallowed: the reason sits above a literal that nothing else can reach. */
.transcript {
  /* The pinned name row is a touch target, and a touch target is 44px at the least. */
  scroll-padding-top: calc(44px + 1rem);
}
```

```css
/* Correct: the value is named, the reason travels with it, and the expression states the rule. */
:root {
  /* The pinned name row is a touch target, and a touch target is 44px at the least. */
  --name-row-height: 44px;
}

.transcript {
  scroll-padding-top: calc(var(--name-row-height) + 1rem);
}
```

## A Value With Nothing to Explain Stays

The trigger is always the explanation and never the value. A literal is not named because it is a
literal, and a file of single-use custom properties, each one hop from a number a reader could have
read in place, is what extraction for its own sake produces.

```css
/* Disallowed: the property carries no explanation, so it is an indirection to a number. */
:root {
  --card-padding: 1rem;
}
```

## The Explanation No Name Carries

The gate fails in the one situation the comments page names: an explanation about a relationship
between statements that no single name spans. In a stylesheet that is a relationship between
declarations, such as a positioning context a child depends on or a stacking order two rules share.
It stays a comment, on the declaration the relationship is for. A stylesheet is not a node file, so
a comment that survives the gate is a last resort rather than a banned form.

The declaration the relationship is for is the one that would look removable without it:

```css
/* Correct: the comment sits on the declaration that exists only for the relationship. */
.chat-bubble {
  /* The sender's portrait is positioned absolutely against the bubble. */
  position: relative;
}

.chat-bubble-portrait {
  position: absolute;
}
```

```css
/* Disallowed: the comment sits on the portrait, so the bubble's declaration reads as removable. */
.chat-bubble {
  position: relative;
}

.chat-bubble-portrait {
  /* The sender's portrait is positioned absolutely against the bubble. */
  position: absolute;
}
```
