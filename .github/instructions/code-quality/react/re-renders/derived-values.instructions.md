---
applyTo: '**/*.tsx'
description:
  'A value computed from props or state is derived during render, never synced with an effect'
---

<!-- Generated from .rule-library/code-quality/react/re-renders/derived-values.md by `yarn rules:build` — edit the library file, never this one -->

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
