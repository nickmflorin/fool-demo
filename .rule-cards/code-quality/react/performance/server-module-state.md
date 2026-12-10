<!-- Generated from .rule-library/code-quality/react/performance/server-module-state.md by `yarn rules:build` — edit the library file, never this one. Rule body: 758434ecf80a -->

# Never Stage Request Data in Module Scope

Never stage request-scoped data (the current user, the active item, anything derived from the
`request`) in a mutable module-level variable. Every module in the server bundle loads once and is
shared by concurrent requests, so one user's data renders into another user's response.

- **Server module scope holds only immutable configuration and caches built for cross-request reuse.**
- **Never read a passing lint run as evidence that server code satisfies this rule.**

Full rule: .rule-library/code-quality/react/performance/server-module-state.md
