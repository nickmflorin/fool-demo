<!-- Rule-sync: bb1170159d44 -->

# Lazy Loaded Components

A route module needs no lazy(); code deferred inside a route loads through lazy() behind Suspense,
mapping the named export.

## Content

React Router already code-splits per route, so route modules need no help. Code deferred inside a
route loads through `lazy()` behind a `<Suspense>` fallback, so its cost is paid on use rather than
on load. [Bundle Splitting](./bundle-splitting.md) sets which code is deferred.

```tsx
// Disallowed: the charting library is in the route's initial chunk even when the panel is never
// opened.
import { EngagementChart } from '~/components/charts/EngagementChart';

<EngagementChart itemId={itemId} />;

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

`lazy()` resolves the module's **default** export, and component files in this repository export
their component by name, so map the named export in the `then` rather than adding a default export
to the component file.

### What Belongs Here

This page sets that a route module is never wrapped in `lazy()`, and how deferred code inside a
route is loaded.

### What Does Not

One neighboring subject has a page of its own:

- **Which code is deferred, and which chunk a module rides in**:
  [Bundle Splitting](./bundle-splitting.md)
