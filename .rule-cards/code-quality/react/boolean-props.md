<!-- Generated from .rule-library/code-quality/react/boolean-props.md by `yarn rules:build` — edit the library file, never this one. Rule body: de60ae5f9c97 -->

# Boolean Props

A boolean prop may name a **state** the same component can be in. It may never name **which
component this really is**.

- **The test is whether the flag changes _what renders_ or _how the same thing behaves_.**
- **Name a boolean prop with an `are`, `is`, `has`, `can`, `will` or `should` prefix followed by an uppercase letter**, the pattern `^asChild$|^(are|is|has|can|will|should)[A-Z]([A-Za-z0-9]?)+`.
- **`asChild` is the one name admitted outside the six prefixes**, because it is Radix UI's slot-merging prop and the upstream API fixes it.
- **A verb-first name is rejected**: `showTeamBadge`, `renderFooter` and `enableRetry` read as callbacks.

## A Boolean Answers One Question About One Thing
- **Its `false` is that thing's absence or opposite**: not visible, not loading, not animated.
- **Two alternatives are a union-typed prop, even exactly two**: a string enum, with the prop typed from it as `docs/wiki/practices/code-quality/react/enum-props.md` sets.
- **The test is to describe `false` without naming anything `true` does not do.**
- **A boolean named for the consumer's situation (`isInSidebar`, `hasHeaderAbove`) is the related failure** in `docs/wiki/practices/code-quality/react/component-awareness.md`.

## Applying the Convention
- **Treat a third boolean arriving on an existing component as the signal to split it, not to extend it.**

Full rule: .rule-library/code-quality/react/boolean-props.md
