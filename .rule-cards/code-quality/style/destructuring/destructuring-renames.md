<!-- Generated from .rule-library/code-quality/style/destructuring/destructuring-renames.md by `yarn rules:build` — edit the library file, never this one. Rule body: 94d4261aadfa -->

# Destructuring Renames

A destructuring pattern keeps each property under its own name and renames one only to resolve a
name collision.

- **The rule applies to a parameter as well as to a `const`.**
- **A collision is another binding of that name in the same scope, or one a nested scope would shadow where `no-shadow` is at `error`.**
- **A rename to something a reader might prefer is not a collision.**
- **A rename that keeps the names a consumer used before a refactor is not a collision.**
- **A prop takes a different name at the prop, as `state={available}`, and never through a local renamed to match it.**

Full rule: .rule-library/code-quality/style/destructuring/destructuring-renames.md
