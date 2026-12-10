# Appearance

How a shared control looks inside its own box: the axes every control on a UI package shares, the
colors and the variants that paint it, its states, and how an axis prop meets the caller's
`className`.

## Sections

1. [Colors](./colors.md): a color is a palette of purpose roles declared in the theme, and a
   component names its color with `data-color` and never writes a color class
2. [Precedence](./precedence.md): a styling prop the caller passed wins over a conflicting
   `className` class, and a default loses to it, through one shared helper
3. [Shared Definitions](./shared-definitions.md): every appearance axis more than one control
   carries is declared once, in a module no component owns, and no component declares a scale of its
   own for it
4. [Variants and States](./variants-and-states.md): a variant is a recipe over the color roles, and
   a control's states are named, stacked and swapped one way

## Content

An appearance axis is one dimension a control varies along: its color, its variant, its shape, its
size, its weight. A UI package declares each axis that several controls carry once, and every
control that varies along it reads the same members, the same records and the same looks, so two
controls set to the same values look the same whatever elements they render. The pages here state
what each axis is and who decides it.

### What Belongs Here

How a shared control's own box is painted and shaped: the axes, their members and records, the
colors and the recipes, the states, and the order an axis prop and a `className` class resolve in.

### What Does Not

| Not this                                              | It goes here instead                                                             |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| The utilities a surface applies around its components | [Styling](../index.md)                                                           |
| How `className` is exposed and merged in general      | [The className Prop](../../../code-quality/react/class-name.md)                  |
| When a class list becomes a component or a constant   | [Class Name Abstractions](../../../code-quality/react/class-name-abstraction.md) |
| How the theme's stylesheet blocks are commented       | [Stylesheets](../../../code-quality/style/commenting/stylesheets/index.md)       |
| What one component does, as a button or a badge       | [Components](../../components/index.md)                                          |
