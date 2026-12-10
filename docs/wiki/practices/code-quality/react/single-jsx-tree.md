<!-- Rule-sync: 31d76149d617 -->

# One Nested JSX Tree

A component's markup is one tree that reads top to bottom. Where a wrapper applies on one path and
not on another, the choice belongs to a component of its own, and the markup is never built into a
variable that two branches render.

## Why

A variable holding markup splits one tree into three things a reader has to join: the variable, the
condition and the second place the variable is used. The shape of the rendered output is no longer
visible in the order of the code, and each branch added later grows the code sideways rather than
deeper.

A component that takes `children` and the boolean that decides keeps the markup written once, in the
position it renders at. The decision is an early-return `if` inside that component, so the call site
reads as the pyramid it renders. The component is also reusable: the next place that wraps
conditionally calls it instead of rebuilding the variable.

## What It Costs

A small component exists for each conditional wrapper, so a reader meets one more name. That name is
what the conditional is, and a package that already has one (`ConditionallyAnimatePresence` in
`@ui/base/components/animation`) is used rather than written again.

## What It Rules Out

- **JSX bound to a variable that more than one branch renders**, written to place a wrapper on one
  path and not another.
- **A ternary tree at the call site** that chooses between the wrapped and the unwrapped markup.

A binding that one path renders once, and a `renderX()` helper (a separate defect,
[Render Functions Are Components](./render-functions-are-components.md)), are not this.
