<!-- Rule-sync: 63ec4c14c44c -->

# Refetch Continuity

Content the reader already has stays on screen while it is fetched again. A refetch changes how the
content looks while it waits, never whether it is there.

## Content

A first load and a refetch are different events, though both wait on the same request. On a first
load nothing is on screen, so a skeleton holds the space. On a refetch the reader is already reading
the content, and replacing it with a placeholder takes away the thing they were looking at to show
them an outline of it. The page shifts twice, once to the skeleton and once back, and the reader
loses their place in a list they had scrolled.

### What Belongs Here

This page sets what stays on screen while content that has already loaded is fetched again. The rule
does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                   | It goes here instead                                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The container a region's first load renders inside         | [Stable Region Containers](./stable-region-containers.md)                                    |
| How a route tells a refetch of its own view from a new one | [Search Param Writes](../../../code-quality/react-router/search-param-writes.md)             |
| Telling a pending value apart from an empty one            | [Loading, Presence and Emptiness](../../../code-quality/react/loading-presence-emptiness.md) |

## A Refetch Never Replaces Content

Stale content stays on screen and indicates that it is reloading. Dropping back to a skeleton on
revalidation is a regression, not a loading state: the reader had the data, and the interface took
it away to show them a placeholder for data they were already reading.

```tsx
// Disallowed: a refetch of the same view swaps the table for its skeleton, so the rows the reader
// was reading vanish until the new ones arrive.
const OrderResults: FC<OrderResultsProps> = ({ orders }) => {
  const navigation = useNavigation();
  const location = useLocation();
  const isRefetching =
    navigation.state === 'loading' && navigation.location.pathname === location.pathname;
  return isRefetching ? <OrderTableSkeleton /> : <OrderTable orders={orders} />;
};

// Correct: the rows stay mounted and dim while the refetch runs.
const OrderResults: FC<OrderResultsProps> = ({ orders }) => {
  const navigation = useNavigation();
  const location = useLocation();
  const isRefetching =
    navigation.state === 'loading' && navigation.location.pathname === location.pathname;
  return (
    <div className={cn(isRefetching && 'opacity-60')}>
      <OrderTable orders={orders} />
    </div>
  );
};
```

In a React Router route, the indication is the dim treatment in
[Search Param Writes](../../../code-quality/react-router/search-param-writes.md#detecting-the-refetch-a-write-starts):
the content stays mounted at reduced opacity while `useNavigation` reports a refetch of the current
path.
