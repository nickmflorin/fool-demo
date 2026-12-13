---
description:
  'Which region a request may block: a fetch gates only the subtree that renders from it, a
  dependent chain sits in the deepest segment loader that consumes it and never on the client, and a
  link to another route preloads through prefetch="intent"'
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  anticipates: ['**/routes/**/*.<typescript-non-jsx>']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.network', 'architecture.react-router']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react-router/loader-waterfalls.md -->

# Loader Waterfalls

This rule owns which region a request may block. The mechanics of running requests together belong
to `docs/wiki/practices/code-quality/async-concurrency.md` (`Promise.all` in a loader).

## A Fetch Gates Only the Content That Renders From It

- **The blocking scope of a request is exactly the subtree behind it.**
- **An `await` above bystander content is misplaced: return the promise unresolved and let a
  boundary deeper in the tree wait on it.**

```typescript
// Disallowed: the suggestions are awaited with the grid's data, so the whole page waits on a panel
// that renders below the fold.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const [larder, roster, suggestions] = await Promise.all([
    loadItems(request),
    loadMyRoster(request),
    loadSuggestions(request),
  ]);
  return { larder, roster, suggestions };
};

// Correct: the grid's data is awaited because the grid cannot render without it; the suggestion
// panel's promise carries a branch handler and is returned unresolved, so it never delays the
// first paint.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const suggestions = loadSuggestions(request);
  void suggestions.catch(() => undefined);
  const [larder, roster] = await Promise.all([loadItems(request), loadMyRoster(request)]);
  return { larder, roster, suggestions };
};
```

- **A promise returned unresolved carries a handler on a branch before the loader's first `await`**,
  per `docs/wiki/practices/code-quality/async-concurrency.md`.

## Dependent Chains Are Confined to the Smallest Region That Needs Them

- **A chain of two requests, where the second needs the first's result, belongs in the loader of the
  deepest segment that consumes it, never in an ancestor's.** A chain hoisted into a layout stalls
  every panel beneath it.

```typescript
// Disallowed: the chain sits in the layout's loader, so the tab bar and the item header wait on
// both hops, although only the engagement tab reads the result.
// app/routes/larder.$slug.tsx
export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const itemId = await resolveItemId(request, params.slug);
  return { engagement: await loadEngagementRange(request, itemId) };
};

// Correct: the same chain sits in the engagement segment's loader, so only that tab waits on it.
// app/routes/larder.$slug.engagement.tsx
export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const itemId = await resolveItemId(request, params.slug);
  return { engagement: await loadEngagementRange(request, itemId) };
};
```

- **A chain with no sibling request awaits its hops in sequence**, the case
  `docs/wiki/practices/code-quality/async-concurrency.md` admits under _Where Sequential Awaits Are
  Correct_.

## No Client-Side Dependent Query Chains

- **Resolve the dependency in the loader, or collapse the two requests into one query that returns
  both sides.**
- **Never fetch in a `useEffect` to feed a second fetch.**

```tsx
// Disallowed: the second fetch starts only once the first resolves after hydration, so the panel
// pays hydration plus both round trips.
useEffect(() => {
  void fetchItemId(slug).then(setItemId);
}, [slug]);

useEffect(() => {
  if (itemId !== undefined) {
    void fetchEngagementRange(itemId).then(setEngagement);
  }
}, [itemId]);

// Correct: the loader resolves both hops, and the component renders what it returns.
export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const itemId = await resolveItemId(request, params.slug);
  return { engagement: await loadEngagementRange(request, itemId) };
};
```

## A Link to Another Route Preloads on Intent

- **A link to another route preloads through `<Link prefetch="intent">`, never a hand-written
  import.**

```tsx
// Disallowed: the link imports the target route's module by hand, duplicating what the router
// already fetches.
<Link to='/orders' onPointerEnter={() => void import('~/routes/orders')}>
  Orders
</Link>;

// Correct: the router fetches the target route's modules and data on the same hover and focus.
<Link to='/orders' prefetch='intent'>
  Orders
</Link>;
```
