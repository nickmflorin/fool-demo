---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'A hook that owns an event source takes its transitions as onX callback parameters, read through
  useEffectEvent or a latest-value ref'
---

<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-event-callbacks.md by `yarn rules:build` — edit the library file, never this one -->

# A Hook Owning an Event Source Offers Its Transitions as Callbacks

A hook that owns an event source (an interval, a subscription, a socket) and computes a transition
from it takes that transition as an `onX` callback parameter, and calls it where the transition is
computed.

- **A consumer never rebuilds the transition by watching a boolean the hook returns in an effect of
  its own.**
- **Read the callback through `useEffectEvent`, or through a latest-value ref where the hook hands
  the callback on to another hook.** A new callback identity then never restarts the source, per
  `docs/wiki/practices/code-quality/react/effect-events.md`.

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
