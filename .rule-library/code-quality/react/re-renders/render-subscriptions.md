---
description:
  'A component subscribes to the coarsest value its render needs, never the continuous source it is
  computed from'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['**/use-*.ts']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications: ['performance.render']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/render-subscriptions.md -->

# A Component Subscribes to the Coarsest Value Its Render Needs

A component subscribes to the coarsest value its render needs, never to the continuous source that
value is computed from.

- **A component that branches on a breakpoint subscribes to the media query, never to a hook
  reporting the width.**
- **The same holds for any continuous source: a render that needs to know whether an item is
  speaking subscribes to that boolean, never to the audio level it is computed from.**

```tsx
// ~/hooks/viewport.ts — invented, declared here for the example.
/**
 * Returns the viewport's width in pixels, updated on every resize event.
 */
export const useViewportWidth = (): number => {
  /* ... */
};

/**
 * Returns whether the media query matches, updated only when the match changes.
 */
export const useMediaQuery = (query: string): boolean => {
  /* ... */
};
```

```tsx
// Disallowed: the rail re-renders on every resize event, and all but the one crossing the
// breakpoint render the same markup.
const ItemRail: FC<ItemRailProps> = ({ larder }) => {
  const isNarrow = useViewportWidth() < NarrowViewportWidth;
  return <Rail isCollapsed={isNarrow} larder={larder} />;
};

// Correct: the subscription changes only when the breakpoint is crossed, so the rail re-renders
// only then.
const ItemRail: FC<ItemRailProps> = ({ larder }) => {
  const isNarrow = useMediaQuery(`(max-width: ${NarrowViewportWidth - 1}px)`);
  return <Rail isCollapsed={isNarrow} larder={larder} />;
};
```
