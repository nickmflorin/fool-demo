<!-- Generated from .rule-library/code-quality/react/performance/lazy-loaded-components.md by `yarn rules:build` — edit the library file, never this one. Rule body: bb1170159d44 -->

# Defer Heavy Client-Only Components With `lazy()`

Route modules need no `lazy()`, because React Router already code-splits per route. Code deferred
inside a route loads through `lazy()` behind a `<Suspense>` fallback.

- **Do not wrap a route module in `lazy()`**, because React Router already code-splits per route.
- **Load code deferred inside a route through `lazy()` behind a `<Suspense>` fallback.**
- **Map the named export in the `then` of `lazy()`, and never add a default export to the component file.**

Full rule: .rule-library/code-quality/react/performance/lazy-loaded-components.md
