<!-- Generated from .rule-library/ui/styling/appearance/variants-and-states.md by `yarn rules:build` — edit the library file, never this one. Rule body: b77b3e743959 -->

# Variants and States

Scope:

## The Three Kinds of State
- **Interaction** (hover, active, focus) is a small change within the look.
- **Selection** is a different look.
- **Availability** (disabled, loading) is a state of its own and is not a variant.

## States Stack in One Order
- **Disabled overrides everything.**
- **Selection picks the base look.**
- **Hover and active change the base.**
- **Focus adds the ring** to whatever the rest produced and changes nothing else.

Full rule: .rule-library/ui/styling/appearance/variants-and-states.md
