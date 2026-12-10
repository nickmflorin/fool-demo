# UI

How the shared interface is composed: which form of a component to reach for, and what a surface
built from them may and may not do.

## Sections

1. [components/](./components/index.md): How a component is filed, named, shared and replaced, and
   which form to reach for in the button and layout families
2. [design/](./design/index.md): The design patterns and UX decisions that span many components,
   such as what a page shows when part of it fails
3. [forms/](./forms/index.md): How a form behaves for the person filling it in, starting with when
   it validates and when its submit control may be disabled
4. [styling/](./styling/index.md): The utility layer beneath the components, where siblings are
   spaced by a gap on their container, never by `space-*` or a margin on the child

## Structure

Child modules at this level are `[design-system-layer]/`, one per layer of the shared interface a
rule can be about, plus `[cross-layer-pattern]/`, one per pattern that cuts across the layers. A
rule about one component is a page inside the layer that owns it, never a directory here.

The axis shifts at this level. The parent, [practices/](../index.md), is organized by domain;
beneath this module the domain is fixed at the shared interface and the layer is what distinguishes
one child from the next.

## Content

The rules in this module govern **using** the shared components, which is a different subject from
[code-quality/react/](../code-quality/react/index.md). That domain governs how any React is written
in this repository: how props are typed, where state lives, what a component may declare. This
module governs the house's own primitives: which of a component's several correct-looking forms is
the one to write.

### What Belongs Here

This module holds the rules about composing the shared components: which form to prefer, what
combinations are disallowed, and what a consuming surface owes the primitive it renders.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                            | It goes here instead                                  |
| --------------------------------------------------- | ----------------------------------------------------- |
| A convention about React itself, not our primitives | [code-quality/react/](../code-quality/react/index.md) |
| A rule about the package's structure or exports     | [monorepo/](../monorepo/index.md)                     |
