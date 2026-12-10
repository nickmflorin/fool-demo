---
description: 'An initial state that is expensive to compute is passed to useState as a function'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.compute']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/lazy-state-initializers.md -->

# Initialize Expensive State With a Function

- **Pass a function to `useState` when the initial value is expensive to compute, so it runs once
  rather than on every render.**
- **Leave a cheap literal such as `useState(0)` as it is.**

```tsx
// Disallowed: the draft is re-parsed on every render and the result discarded.
const [draft, setDraft] = useState(parseStoredDraft(itemId));

// Correct: parsed once, on the initial render only.
const [draft, setDraft] = useState(() => parseStoredDraft(itemId));
```
