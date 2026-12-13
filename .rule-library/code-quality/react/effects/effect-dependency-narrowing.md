---
description:
  'An effect, a memo or a memoized callback depends on the narrowest value it reads, or on a
  condition derived before it'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['**/use-*.ts']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.react', 'performance.render']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/effects/effect-dependency-narrowing.md -->

# An Effect Depends on the Narrowest Value It Reads

An effect, a memo and a memoized callback re-run when a value in their dependency array changes
identity. Give each the value that changes exactly when its work has to happen again. A memoized
callback depending on a fetcher's stable `submit` rather than the fetcher is this requirement
applied to `useCallback`, carried by
`docs/wiki/practices/code-quality/react/custom-hooks/hook-callback-stability.md`.

- **List the member the body reads, `[item.id]`, never the record it sits on, `[item]`.**
- **Where the effect acts on a condition of a value, derive the condition before the effect and
  depend on it.** The effect then runs when the condition changes rather than every time the value
  does.

```tsx
// Disallowed: the array names the record, so every revalidation closes the presence subscription
// and opens it again for the same item.
const ItemPresence: FC<ItemPresenceProps> = ({ item }) => {
  useEffect(() => subscribeToPresence(item.id), [item]);
  return <PresenceDot itemId={item.id} />;
};

// Correct: the effect reads the id alone, so it re-runs only for a different item.
const ItemPresence: FC<ItemPresenceProps> = ({ item }) => {
  useEffect(() => subscribeToPresence(item.id), [item.id]);
  return <PresenceDot itemId={item.id} />;
};
```

```tsx
// Disallowed: the effect calls into the player for every pixel the panel is resized by, though the
// layout changes only when the panel crosses the breakpoint.
useEffect(() => {
  player.setControlsLayout(panelWidth < CompactPanelWidth ? 'compact' : 'full');
}, [panelWidth, player]);

// Correct: the layout is derived first, so the effect re-runs only when it changes.
const controlsLayout = panelWidth < CompactPanelWidth ? 'compact' : 'full';
useEffect(() => {
  player.setControlsLayout(controlsLayout);
}, [controlsLayout, player]);
```
