<!-- Rule-sync: 51b226a091cb -->

# Derive During Render, Never Sync With an Effect

A value computable from props or state is computed during render, never synced with an effect.

## Content

Putting a derived value in state and syncing it with an effect costs a second render pass and lets
the two drift apart. The first render shows the stale value, the effect runs after it, and the state
update triggers the render that shows the right one. The rule is correctness with a performance
name: deriving during render is faster, but the reason it binds is that the synced copy can go
stale.

```tsx
// Disallowed: renders once with the stale value, then again after the effect runs.
const [visibleItems, setVisibleItems] = useState<Item[]>([]);
useEffect(() => {
  setVisibleItems(larder.filter(item => item.isVisible));
}, [larder]);

// Correct: one render, and the value cannot go stale.
const visibleItems = larder.filter(item => item.isVisible);
```

The event-side counterpart of this rule, an action that runs in its handler rather than in an effect
fed by a state flag, is `docs/wiki/practices/code-quality/react/effects/event-side-effects.md`. When
the derived value is expensive to compute,
`docs/wiki/practices/code-quality/react/re-renders/memoization-cost.md` sets when a memo earns its
cost.
