<!-- Rule-sync: 9f44764afa9c -->

# A Hook Owning an Event Source Offers Its Transitions as Callbacks

A hook that owns an event source takes its transitions as `onX` callback parameters, calls them
where it computes each transition, and reads them through `useEffectEvent` or a latest-value ref.

## Content

A hook that owns an event source (an interval, a subscription, a socket) and exposes only a derived
boolean hides a chain of event, state, render, effect and side effect. The hook computes the
transition, the moment the boolean turns true, and throws it away. A consumer that needs to act on
the transition then rebuilds it with an effect that watches the boolean, one commit after the hook
already knew, and that effect re-runs whenever any other dependency it lists changes while the
boolean is still true.

The hook offers the transition instead, as an `onX` callback parameter it calls where it computes
the transition, so a consumer acts on the event itself and never edge-detects a boolean. The `onX`
form fits because the hook calls the callback when its own X happens, the way a component calls a
callback prop.

The hook reads that callback through `useEffectEvent`, or through a latest-value ref where it hands
the callback on to another hook, per [Effect Events](../effect-events.md). A consumer passing a new
callback on each render then never restarts the interval or the subscription.

### What Belongs Here

This page sets how a hook that owns an event source hands its transitions to a consumer.

### What Does Not

Two neighboring subjects have pages of their own:

- **Running an event's side effect in its handler rather than through state**:
  [Event Side Effects](../effects/event-side-effects.md)
- **Naming the functions a hook returns, as opposed to the callbacks it takes**:
  [Hook Callback Naming](./hook-callback-naming.md)

## Calling the Callback Where the Transition Is Computed

The example declares an invented detector whose signature carries the callback the verdict turns on:

```tsx
// ~/hooks/use-stall-detector.ts, invented and declared here for the example.
/**
 * Returns whether the player has stalled, sampled on an interval, and calls `onStall` on each
 * sample that finds a stall the sample before it did not.
 */
export const useStallDetector = (
  player: HTMLVideoElement,
  options?: { readonly onStall?: () => void },
): boolean => {
  /* ... */
};
```

```tsx
interface PlayerStatusProps {
  readonly player: HTMLVideoElement;
}

// Disallowed: the consumer rebuilds the transition from the boolean, in an effect that runs one
// commit after the detector computed it.
const PlayerStatus: FC<PlayerStatusProps> = ({ player }) => {
  const isStalled = useStallDetector(player);
  useEffect(() => {
    if (isStalled) {
      reportStall();
    }
  }, [isStalled]);
  return <StallBadge isVisible={isStalled} />;
};

// Correct: the detector calls `onStall` where it computes the transition, and no effect is involved.
const PlayerStatus: FC<PlayerStatusProps> = ({ player }) => {
  const isStalled = useStallDetector(player, { onStall: reportStall });
  return <StallBadge isVisible={isStalled} />;
};
```
