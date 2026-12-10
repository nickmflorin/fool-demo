<!-- Generated from .rule-library/code-quality/react/effects/effect-dependency-narrowing.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1c2e399b372e -->

# An Effect Depends on the Narrowest Value It Reads

An effect, a memo and a memoized callback re-run when a value in their dependency array changes
identity. Give each the value that changes exactly when its work has to happen again. A memoized
callback depending on a fetcher's stable `submit` rather than the fetcher is this requirement
applied to `useCallback`, carried by
`docs/wiki/practices/code-quality/react/custom-hooks/hook-callback-stability.md`.

- **List the member the body reads, `[item.id]`, never the record it sits on, `[item]`.**
- **Where the effect acts on a condition of a value, derive the condition before the effect and depend on it.**

Full rule: .rule-library/code-quality/react/effects/effect-dependency-narrowing.md
