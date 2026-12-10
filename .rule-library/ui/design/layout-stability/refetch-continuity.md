---
description:
  'Content already on screen stays there while it refetches and shows that it is reloading; dropping
  back to a skeleton on revalidation is disallowed'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.feedback', 'ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/refetch-continuity.md -->

# Refetch Continuity

Content the reader already has stays on screen while it is fetched again. A refetch changes how the
content looks while it waits, never whether it is there.

## A Refetch Never Replaces Content

- **Stale content stays on screen and indicates that it is reloading.**
- **Dropping back to a skeleton on revalidation is disallowed.**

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

- **In a React Router route, the indication is the dim treatment in
  `docs/wiki/practices/code-quality/react-router/search-param-writes.md`.**
