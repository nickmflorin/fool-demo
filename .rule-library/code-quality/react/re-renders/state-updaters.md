---
description: 'A next state that depends on the current state is set through the updater form'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/state-updaters.md -->

# Set State From Current State With an Updater

- **When the next state depends on the current state, pass an updater function to the setter.**
- **Never read the state variable inside a callback to compute the next state: it captures the
  render the callback closed over, so the callback goes stale or must be recreated on every
  change.**

```tsx
const [selected, setSelected] = useState<string[]>([]);

// Disallowed: the empty dependency array freezes `selected` at its initial value, so every toggle
// works from a stale list.
const toggleItem = useCallback((id: string) => {
  setSelected(
    selected.includes(id) ? selected.filter(memberId => memberId !== id) : [...selected, id],
  );
}, []);

// Correct: the updater receives the current value, and the callback never needs recreating.
const toggleItem = useCallback((id: string) => {
  setSelected(curr =>
    curr.includes(id) ? curr.filter(memberId => memberId !== id) : [...curr, id],
  );
}, []);
```
