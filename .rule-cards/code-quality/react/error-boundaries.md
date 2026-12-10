<!-- Generated from .rule-library/code-quality/react/error-boundaries.md by `yarn rules:build` — edit the library file, never this one. Rule body: ea391beb994a -->

# Error Boundaries

A component never defines an error state for the data it fetches. A boundary placed around it does,
and where that boundary sits decides how much of the screen a failure takes with it.

## Pair a Boundary With Suspense
- **Give a unit that fetches both an error boundary and Suspense, wrapping the same subtree.**
- **Wrap a subtree that is neither a route nor a streamed promise in `ErrorBoundary` from `@ui/base/components/errors`.**

## Expected Conditions Are Not Errors
- **Render a condition the component anticipated as a state, and throw only what nothing planned for.**

Full rule: .rule-library/code-quality/react/error-boundaries.md
