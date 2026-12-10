<!-- Rule-sync: 557685508ae9 -->

# Loading, Presence and Emptiness

A component renders the data it is handed. What shows while that data is missing is decided by the
boundary above it, never by the component itself, and whether data has loaded, whether it is present
and whether it is empty stay three separate answers at every layer.

## Content

A component that carries `isLoading` carries a second render path for a condition it does not own.
The condition belongs to whoever fetches (a route loader, a boundary, the parent that decided to
stream), and the component has no way to know what the surrounding layout wants shown in the
meantime. Every caller inherits whatever that component happened to choose.

Moving the decision up has a structural payoff beyond consistency: the component collapses to one
render path, so it can be tested by passing data and reading output, with no need to simulate a
pending state that no longer exists inside it.

### What Belongs Here

This page sets who decides what shows while data is missing, how loading and emptiness are told
apart, and when the data layer may coalesce an absent value. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                            | It goes here instead                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Where a skeleton lives and how much it covers       | [Capability Seams](./capability-seams.md)                                                |
| Where the fallback's dimensions come from           | [Stable Region Containers](../../ui/design/layout-stability/stable-region-containers.md) |
| What stays on screen while loaded content refetches | [Refetch Continuity](../../ui/design/layout-stability/refetch-continuity.md)             |
| What shows when the fetch fails rather than pends   | [Error Boundaries](./error-boundaries.md)                                                |

## Components Never Define a Loading State for Data They Are Handed

A component never defines a loading state for the data its parent loads. It takes the data it
renders, and never a flag saying whether that data has arrived:

```tsx
// Disallowed: the component carries a second render path for a condition it does not own, so every
// caller inherits that spinner whether or not it suits the surrounding layout.
const ItemList: FC<ItemListProps> = ({ isLoading, larder }) =>
  isLoading ? <Spinner /> : <ul>{/* ... */}</ul>;

// Correct: one render path, and the fallback is the boundary's decision.
const ItemList: FC<ItemListProps> = ({ larder }) => <ul>{/* ... */}</ul>;
```

The scope is where the data comes from. A state the component's own interaction produces (a fetcher
submission, an upload in flight) has no loader behind it and no promise a boundary could suspend on,
so the component that started it is the only unit that knows it exists. That state is a lifecycle
union the component renders, per [State Modeling](./state-modeling.md).

## Loading, Presence and Emptiness Are Three Questions

Loading, presence and emptiness are independent facts, and collapsing them into one `if`/`else`
chain produces answers that are wrong rather than merely imprecise.

```tsx
// Disallowed: an unresolved list and a genuinely empty one render the same message, so "no larder
// match your search" appears while the search is still in flight.
if (!larder?.length) {
  return <EmptyState isFiltered={isFiltered} />;
}
return <ItemList larder={larder} />;
```

```tsx
// Correct: unknown is a separate answer from known-and-empty, and the empty copy can say which
// emptiness it is, filtered or unfiltered.
if (larder === undefined) {
  return <ItemListSkeleton />;
}
return larder.length === 0 ? <EmptyState isFiltered={isFiltered} /> : <ItemList larder={larder} />;
```

## The Data Layer Never Defaults `undefined` to `[]`

`?? []` at the data boundary erases the difference between "never arrived" and "arrived with
nothing". Every consumer downstream then renders the empty state for a failure, and the failure is
reported to nobody: the screen says there are no larder, which is a claim the application never
verified.

Coalescing is correct only once the unknown case has already been handled. A route loader shows the
shape:

```typescript
// Disallowed: a failed request leaves `data` absent, and `?? []` turns the failure into an empty
// list, so the screen says no item exists.
export const loader = async () => {
  const itemsResult = await fetchActiveItems();
  return { larder: itemsResult.data?.getAllActiveItems ?? [] };
};

// Correct: the failure throws first, so by the time the return runs an absent list really does
// mean none.
export const loader = async () => {
  const itemsResult = await fetchActiveItems();
  if (!itemsResult.data && itemsResult.errors.length) {
    throw new Error('Failed to load larder');
  }
  return { larder: itemsResult.data?.getAllActiveItems ?? [] };
};
```

Read in isolation, the correct loader's `?? []` looks like the disallowed form. It is not, because
the guard before it has already converted the unknown case into a throw. The general fix is to
handle unknown explicitly, then coalesce what remains.
