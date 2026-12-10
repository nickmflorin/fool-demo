# Styling

This module sets the rules for the Tailwind utility layer beneath the components: how a consuming
surface spaces, sizes and positions the markup it composes, and which correct-looking utilities are
disallowed.

## Sections

1. [Appearance](./appearance/index.md): How a control's colors, variants, states and shared axes are
   declared, and how a prop, a default and a caller's `className` override one another
2. [Spacing](./spacing.md): Siblings are spaced by `gap-*` on the container that holds them, never
   by `space-x-*`, `space-y-*` or a margin on the child

## Structure

Child modules at this level are `[styling-system]/`, one per system whose rules split into several
pages. A rule about one utility is a page here, never a directory.

## Content

A component decides how it looks inside its own box. The utilities a surface applies around and
between components are the surface's decision, and several of them have two spellings that render
identically on the page a developer is looking at and diverge on the next one. The pages in this
module pick the spelling that keeps working.

### What Belongs Here

This module holds the rules about the utilities a surface applies to its own markup: which utility
expresses an intent, and which alternatives are disallowed because they express it by accident.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                             | It goes here instead                                                          |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| How a class list is written, grouped and split       | [Strings](../../code-quality/style/strings.md)                                |
| When a class list is extracted into a named constant | [Class Name Abstractions](../../code-quality/react/class-name-abstraction.md) |
| The page frame's gutters, landmarks and scroll owner | [The Layout Module](../components/layout.md)                                  |
