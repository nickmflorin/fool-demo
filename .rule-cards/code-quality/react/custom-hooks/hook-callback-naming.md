<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-callback-naming.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6a1253bdf79e -->

# A Returned Callback Is Named for What It Does

A function a hook returns is named with the verb for what calling it does (`dismiss`, `retry`,
`selectPlan`), never `onX`.

- **Reserve the `onX` form for a callback prop the child invokes when its own X happens, and for a callback parameter a hook invokes when its own X happens.**
- **Name a function a context publishes with the verb form too.**

Full rule: .rule-library/code-quality/react/custom-hooks/hook-callback-naming.md
