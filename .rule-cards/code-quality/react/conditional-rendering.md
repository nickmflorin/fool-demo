<!-- Generated from .rule-library/code-quality/react/conditional-rendering.md by `yarn rules:build` — edit the library file, never this one. Rule body: 220e8d729a48 -->

# Conditional Rendering Uses a Ternary, Never `&&`

With `&&`, a falsy left operand that is not a boolean renders **itself**: a `0` count renders the
literal `0` into the document.

- **Render a condition with a ternary, never with `&&`.**

Full rule: .rule-library/code-quality/react/conditional-rendering.md
