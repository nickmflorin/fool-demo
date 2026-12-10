---
description:
  'A component never defines a loading state for the data its parent loads; loading, presence and
  emptiness stay three independent questions, and the data layer never defaults an unknown value to
  an empty one'
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.feedback', 'architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/loading-presence-emptiness.md -->

# Loading, Presence and Emptiness

A component renders the data it is handed, and whoever loads that data decides what shows while it
is missing. Whether data has loaded, whether it is present and whether it is empty are three
separate answers, and no layer collapses one into another.

## Components Never Define a Loading State for Data They Are Handed

- **A component never defines a loading state for the data its parent loads.** It renders the data
  it is handed, and the boundary above it decides what shows while that data is missing.
- **A state the component's own interaction produces, such as a fetcher submission or an upload in
  flight, is a lifecycle union the component renders**, per
  `docs/wiki/practices/code-quality/react/state-modeling.md`.

```tsx
// Disallowed: the component carries a second render path for a condition it does not own, so every
// caller inherits that spinner whether or not it suits the surrounding layout.
const ItemList: FC<ItemListProps> = ({ isLoading, larder }) =>
  isLoading ? <Spinner /> : <ul>{/* ... */}</ul>;

// Correct: one render path, and the fallback is the boundary's decision.
const ItemList: FC<ItemListProps> = ({ larder }) => <ul>{/* ... */}</ul>;
```

## Loading, Presence and Emptiness Are Three Questions

- **Loading, presence and emptiness are independent facts and are never collapsed into one
  `if`/`else` chain.**

```tsx
// Disallowed: an unresolved list and a genuinely empty one render the same message, so "no larder
// match" appears while the search is still in flight.
if (!larder?.length) {
  return <EmptyState isFiltered={isFiltered} />;
}
return <ItemList larder={larder} />;

// Correct: unknown is a separate answer from known-and-empty.
if (larder === undefined) {
  return <ItemListSkeleton />;
}
return larder.length === 0 ? <EmptyState isFiltered={isFiltered} /> : <ItemList larder={larder} />;
```

## The Data Layer Never Defaults `undefined` to `[]`

- **`?? []` at the data boundary is correct only once the unknown case has been handled.**

```typescript
// Disallowed: a failed request leaves `data` absent, and `?? []` turns the failure into an empty
// list, so the screen says no item exists.
export const loader = async () => {
  const itemsResult = await fetchActiveItems();
  return { larder: itemsResult.data?.getAllActiveItems ?? [] };
};

// Correct: the failure throws first, so by the return an absent list really does mean none.
export const loader = async () => {
  const itemsResult = await fetchActiveItems();
  if (!itemsResult.data && itemsResult.errors.length) {
    throw new Error('Failed to load larder');
  }
  return { larder: itemsResult.data?.getAllActiveItems ?? [] };
};
```
