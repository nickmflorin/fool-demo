---
description:
  'useMemo wraps only a genuinely expensive computation; a cheap expression is computed inline'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.compute', 'simplicity.economy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/memoization-cost.md -->

# Memoize Only an Expensive Computation

- **Reach for `useMemo` only when the computation is genuinely expensive.**
- **Compute a cheap expression (a comparison, a concatenation, a lookup) inline.**

```tsx
// Disallowed: the memo adds a dependency array and a comparison to cache a string concatenation.
const fullName = useMemo(() => `${item.firstName} ${item.lastName}`, [item]);

// Correct: the expression is cheaper than the memo that would cache it.
const fullName = `${item.firstName} ${item.lastName}`;
```
