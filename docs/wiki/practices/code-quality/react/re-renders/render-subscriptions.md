<!-- Rule-sync: 6e042c960eb2 -->

# A Component Subscribes to the Coarsest Value Its Render Needs

A component subscribes to the coarsest value its render needs, never the continuous source it is
computed from.

## Content

A dependency array decides when an effect re-runs; a subscription decides when the component
renders. A hook reporting the viewport's width re-renders its caller on every resize event, and a
component that only chooses between a collapsed and an expanded rail throws away every one of those
renders except the one that crossed the breakpoint. A media query reports exactly the fact the
render needs, and the browser tells the page only when that fact changes.

The example declares two invented hooks, `useViewportWidth` and `useMediaQuery`, whose docs carry
the property the verdict turns on:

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

A breakpoint is the common case of a coarse value, and not the only one. A speaking indicator needs
to know whether an item is speaking, and subscribing it to the audio level that boolean is computed
from re-renders it at the sampling rate to draw the same dot. How a subscription to a browser API is
set up, and why `useSyncExternalStore` is preferred for one, is
[Effect Subscription Teardown](../effects/effect-subscription-teardown.md).

The consumer can only subscribe as coarsely as the producer publishes, so the same requirement binds
the two places a value is published from. A context publishes apart the values that change at
different rates, per [Context Change Rates](./context-change-rates.md), and a setter fed by a
repeating source keeps the current state when a message changes nothing, per
[Repeating Source Setters](./repeating-source-setters.md).

### What Belongs Here

This page sets which value a component subscribes to when its render branches on a fact computed
from a continuous source, such as a width or an audio level.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a context publishes values that change at different rates**:
  [Context Change Rates](./context-change-rates.md)
- **How a setter treats a message that changes nothing**:
  [Repeating Source Setters](./repeating-source-setters.md)
- **Which value an effect depends on**:
  [Effect Dependency Narrowing](../effects/effect-dependency-narrowing.md)
