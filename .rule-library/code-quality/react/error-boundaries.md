---
description:
  'A unit that fetches is wrapped in an error boundary and Suspense around the same subtree, with
  ErrorBoundary from @ui/base/components/errors where neither a route nor a streamed promise
  supplies one, and an anticipated condition is a rendered state, never a thrown error'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors', 'ux.feedback']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/error-boundaries.md -->

# Error Boundaries

A component never defines an error state for the data it fetches. A boundary placed around it does,
and where that boundary sits decides how much of the screen a failure takes with it.

## Pair a Boundary With Suspense

- **Give a unit that fetches both an error boundary and Suspense, wrapping the same subtree.** Its
  failure and its pending state are then contained to the same region.
- **Wrap a subtree that is neither a route nor a streamed promise in `ErrorBoundary` from
  `@ui/base/components/errors`.**
- A route's own `ErrorBoundary` export, and the pairing for a promise streamed out of a loader, are
  `docs/wiki/practices/code-quality/react-router/error-boundaries.md`.

## Expected Conditions Are Not Errors

- **Render a condition the component anticipated as a state, and throw only what nothing planned
  for.** An empty result thrown as an error is disallowed.
