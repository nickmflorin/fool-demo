---
description:
  'A route module needs no lazy(); code deferred inside a route loads through lazy() behind
  Suspense, mapping the named export'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.bundle']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/performance/lazy-loaded-components.md -->

# Defer Heavy Client-Only Components With `lazy()`

Route modules need no `lazy()`, because React Router already code-splits per route. Code deferred
inside a route loads through `lazy()` behind a `<Suspense>` fallback.

- **Do not wrap a route module in `lazy()`**, because React Router already code-splits per route.
- **Load code deferred inside a route through `lazy()` behind a `<Suspense>` fallback.**
- Which code is deferred is
  `docs/wiki/practices/code-quality/react/performance/bundle-splitting.md`.
- **Map the named export in the `then` of `lazy()`, and never add a default export to the component
  file.** `lazy()` resolves the module's default export, and component files here export by name.

```tsx
// Disallowed: the charting library is in the route's initial chunk even when the panel is never
// opened.
import { EngagementChart } from '~/components/charts/EngagementChart';

// Correct: fetched when the panel first renders.
const EngagementChart = lazy(() =>
  import('~/components/charts/EngagementChart').then(module => ({
    default: module.EngagementChart,
  })),
);

<Suspense fallback={<ChartSkeleton />}>
  <EngagementChart itemId={itemId} />
</Suspense>;
```
