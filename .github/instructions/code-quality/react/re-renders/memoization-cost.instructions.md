---
applyTo: '**/*.tsx'
description:
  'useMemo wraps only a genuinely expensive computation; a cheap expression is computed inline'
---

<!-- Generated from .rule-library/code-quality/react/re-renders/memoization-cost.md by `yarn rules:build` — edit the library file, never this one -->

# Memoize Only an Expensive Computation

- **Reach for `useMemo` only when the computation is genuinely expensive.**
- **Compute a cheap expression (a comparison, a concatenation, a lookup) inline.**

```tsx
// Disallowed: the memo adds a dependency array and a comparison to cache a string concatenation.
const fullName = useMemo(() => `${item.firstName} ${item.lastName}`, [item]);

// Correct: the expression is cheaper than the memo that would cache it.
const fullName = `${item.firstName} ${item.lastName}`;
```
