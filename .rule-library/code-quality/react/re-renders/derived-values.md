---
description:
  'A value computed from props or state is derived during render, never synced with an effect'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.state', 'performance.render']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/derived-values.md -->

# Derive During Render, Never Sync With an Effect

- **Compute a value that props or state determine during render.**
- **Never copy it into state and sync it with an effect**: the copy costs a second render pass and
  drifts from its source.

```tsx
// Disallowed: renders once with the stale value, then again after the effect runs.
const [visibleItems, setVisibleItems] = useState<Item[]>([]);
useEffect(() => {
  setVisibleItems(larder.filter(item => item.isVisible));
}, [larder]);

// Correct: one render, and the value cannot go stale.
const visibleItems = larder.filter(item => item.isVisible);
```
