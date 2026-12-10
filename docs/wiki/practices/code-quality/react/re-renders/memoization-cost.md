<!-- Rule-sync: 346060ba4945 -->

# Memoize Only an Expensive Computation

`useMemo` wraps only a genuinely expensive computation; a cheap expression is computed inline.

## Content

`useMemo` and `memo` are not free. They add a dependency array that can be wrong and a comparison
that runs on every render, so they are reached for when a computation is genuinely expensive, not as
a reflex. A cheap expression (a comparison, a string concatenation, a lookup) is computed inline,
where a memo would cost more than the work it caches.

```tsx
// Disallowed: the memo adds a dependency array and a comparison to cache a string concatenation.
const fullName = useMemo(() => `${item.firstName} ${item.lastName}`, [item]);

// Correct: the expression is cheaper than the memo that would cache it.
const fullName = `${item.firstName} ${item.lastName}`;
```

The memo threshold is where the performance concern and the correctness concern part. A re-render
rule such as `docs/wiki/practices/code-quality/react/re-renders/derived-values.md` binds because
skipping it produces a wrong or stale screen, while memoization only changes how much work the
screen costs, so it earns its place by a measured or evident cost.
