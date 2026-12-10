<!-- Generated from .rule-library/ui/components/buttons/button-icons.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9c1fd9ba92f0 -->

# Button Icons

`Button` from `@ui/base/components/buttons/legacy` takes its icon as a **prop**, and that is the
form a call site of it uses. Two other forms exist for what the prop cannot reach, and neither is an
alternative to it. `docs/wiki/reference/ui/components/buttons.md` describes the components, their
props and tiers included.

## Declare the Icon as a Prop
- **`icon` takes the icon component itself or rendered output, and `iconPosition` places it before or after the label.**
- **Icon placement takes nothing else than `iconPosition`.**
- **Neither `disabled` nor `aria-busy` is written at the call site.**

## A ButtonIcon Child Covers What the Prop Cannot Reach
- **`ButtonIcon` is written in exactly two situations: when the button renders through `asChild`, so the markup is the caller's and the prop never reaches it, and when the icon is composed into markup a single prop cannot express.**
- **`ButtonIcon` takes `icon` or a single element as `children`, never both.**
- **`ButtonIcon` adds no wrapper element**, because the size variants pad on `has-[>svg]`, which keys on an SVG that is a **direct** child of the button.

## A Bare Icon Child Is Legacy
- **A bare icon child is not the form new code takes.**

## Never Combine the Forms
- **A button declares one icon, in one way.**

## `asChild` Admits Exactly One Child
- **Under `asChild`, the icon goes in the caller's markup as a `ButtonIcon`.**
- **A slotted root takes no `disabled`, because an anchor has no such attribute.**

## An Icon That Renders Nothing Is No Icon
- **Code deciding whether an icon renders uses `iconRenders` from `@ui/base/lib/icons`, never a presence check.**

Full rule: .rule-library/ui/components/buttons/button-icons.md
