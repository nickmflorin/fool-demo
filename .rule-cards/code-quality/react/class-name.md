<!-- Generated from .rule-library/code-quality/react/class-name.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0d6042c0f52d -->

# The className Prop

A component that renders a root element accepts `className`, merges it onto that root with `cn()`,
and places the caller's value **last** so it wins. `cn()` is `twMerge(clsx(...))`, declared in
`ui/base/src/lib/class-names.ts` and imported from `@ui/base/lib`; it resolves competing utilities
from one family by position, where string concatenation emits both and leaves the outcome to
stylesheet order.

- **Accepting the caller's classes is house-wide and unconditional.**
- **A component never filters the caller's classes, strips or parses them, accepts them only in some modes, or decides which of them reach the DOM.**
- **A variant function's result takes the place of the literal, and the caller's value still goes last.**
- **`ComponentProps<'div'>` already declares the prop, so exposing it is leaving it in the rest and merging it after the spread as `props.className`**, per `docs/wiki/practices/code-quality/react/root-props.md` and `.rule-library/code-quality/spread-order.md`.

## The Parent Owns Placement, the Child Owns Its Interior
- **The parent owns width, grid and flex placement, alignment and stacking order.**
- **The child owns padding, typography, color, internal spacing and every descendant.**
- **The space between siblings is the gap on the container that holds them**, and what a margin is still for is `docs/wiki/practices/ui/styling/spacing.md`.
- **A margin a component sets on itself to space against its neighbors is disallowed**, because it also breaks `docs/wiki/practices/code-quality/react/component-awareness.md`.
- **Reaching past the root is out** on either side of that line: a `classNames={{ body, header }}` grab bag, an arbitrary variant selecting a descendant (`[&_h2]:text-lg`), a `className` threaded down to an interior node.
- **A caller needing a different interior asks for a variant component or a slot**, per `docs/wiki/practices/code-quality/react/composition.md`.
- **Never type the line with a `placementClassName` prop or a branded class string.**

## Precedence Is a Component Design Decision
- **The caller wins by default.**
- **A component may place a specific group of its own classes after `className` only when those classes are load-bearing**: they encode a contract the component exists to guarantee, or derive from its props.
- **A class earns the trailing position only where overriding it would break the component rather than restyle it.**
- **Padding, type scale and color never qualify for the trailing position**, and stay in the caller-last merge.
- **A layout module whose guarantee is scroll containment places its overflow classes after `className`** for the same reason: one region scrolls and every other clips.
- **Only the conflict groups that are actually load-bearing go last.**
- **Layout, sizing and spacing classes stay ahead of `className`**, so a caller can still place and widen the component and change how it grows.
- **A component never inverts its whole class list.**
- **Document the reason where the ordering happens.**
- **The exception orders the caller's classes and never filters them.**

## This Is Not a Wire
- **A `className` threaded two levels down to reach an interior node is a wire**, and is disallowed under both rules.

## Applying the Convention
- **Converting an existing component exposes `className` on its root and merges it with `cn()`.**

Full rule: .rule-library/code-quality/react/class-name.md
