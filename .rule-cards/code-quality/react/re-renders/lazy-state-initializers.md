<!-- Generated from .rule-library/code-quality/react/re-renders/lazy-state-initializers.md by `yarn rules:build` — edit the library file, never this one. Rule body: b8c9af2d22ad -->

# Initialize Expensive State With a Function

- **Pass a function to `useState` when the initial value is expensive to compute, so it runs once rather than on every render.**
- **Leave a cheap literal such as `useState(0)` as it is.**

Full rule: .rule-library/code-quality/react/re-renders/lazy-state-initializers.md
