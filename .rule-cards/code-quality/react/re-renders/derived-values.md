<!-- Generated from .rule-library/code-quality/react/re-renders/derived-values.md by `yarn rules:build` — edit the library file, never this one. Rule body: 51b226a091cb -->

# Derive During Render, Never Sync With an Effect

- **Compute a value that props or state determine during render.**
- **Never copy it into state and sync it with an effect**: the copy costs a second render pass and drifts from its source.

Full rule: .rule-library/code-quality/react/re-renders/derived-values.md
