# Buttons

How `Button` from `@ui/base/components/buttons/legacy` is used: how its icon is declared, how a
loading state is shown without moving the layout, and which action may start a loading state.

## Sections

1. [Button Icons](./button-icons.md): The icon prop is the default, `ButtonIcon` covers what a prop
   cannot reach, and a bare icon child is legacy
2. [Button Loading Trigger](./button-loading-trigger.md): A button loads only for the action its own
   click started
3. [Button Size When Loading](./button-size-when-loading.md): A loading state is never hand-rolled
   and changes neither the label nor the size of the button nor anything beside it

## Content

The pages divide on the construct each governs: the icon a button declares, the markup and layout of
its loading state, and the condition that starts that state. Each is written to stand alone.

### What Belongs Here

This module holds the prescriptions about using `Button`: the preferred form, the forms kept for
compatibility, the combinations that are disallowed, and what a call site must not do.

### What Does Not

A neighboring subject has a page of its own:

| Not this                                       | It goes here instead                                        |
| ---------------------------------------------- | ----------------------------------------------------------- |
| A rule that would hold for any React component | [code-quality/react/](../../../code-quality/react/index.md) |
