<!-- Generated from .rule-library/code-quality/react/component-awareness.md by `yarn rules:build` — edit the library file, never this one. Rule body: b517e283822f -->

# Component Awareness

A component knows nothing of where it is used. Nothing in a component, defined on it or named on it
may encode how a consumer uses it.

- **A prop names what the component does or draws**, never what the consumer puts around, beneath or beside it.
- **A finite set of modes is a string enum**, and `docs/wiki/practices/code-quality/react/enum-props.md` sets how the prop is typed from it.
- **A boolean named for a consumer's situation is the usual tell**: `isInSidebar`, `hasHeaderAbove`, `isOverlaid`.
- **Rename such a boolean for what the component changes.**
- **A boolean whose `false` is a second thing rather than an absence is not a boolean at all**, per "A Boolean Answers One Question About One Thing" in `docs/wiki/practices/code-quality/react/boolean-props.md`.
- **A JSDoc block, a constant, a data attribute and a type name describe the component itself**, never the page or the parent it sits in.
- **The component sets no outer margin and no position relative to its siblings.**
- **The test is that every prop name, doc sentence and class stays true when a different consumer renders the component in a different layout.**

Full rule: .rule-library/code-quality/react/component-awareness.md
