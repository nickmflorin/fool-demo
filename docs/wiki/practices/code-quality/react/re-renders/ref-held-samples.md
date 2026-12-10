<!-- Rule-sync: 5305dbf06619 -->

# A Value No Render Reads Is Held in a Ref

A value sampled often that no render reads is held in a ref and written to the element, never in
state.

## Content

State exists so that a change repaints the screen through a render. A value sampled on every
animation frame (the level of an item's voice, a pointer position, a playback offset) changes far
more often than a render is worth, and when all it does is move a bar or a cursor, the render is
pure overhead: React diffs the tree to change one inline style. Holding the value in a ref and
writing it to the element's style directly costs no render at all.

```tsx
// ~/features/room/sample-every-frame.ts — invented, declared here for the example.
/**
 * Calls `onSample` with the analyser's level, between 0 and 1, on every animation frame.
 *
 * @returns The teardown that stops sampling.
 */
export const sampleEveryFrame = (
  analyser: AnalyserNode,
  onSample: (level: number) => void,
): (() => void) => {
  /* ... */
};
```

```tsx
interface VoiceLevelMeterProps {
  readonly analyser: AnalyserNode;
}

// Disallowed: the level is state, so the meter re-renders on every animation frame to move one bar.
const VoiceLevelMeter: FC<VoiceLevelMeterProps> = ({ analyser }) => {
  const [level, setLevel] = useState(0);
  useEffect(() => sampleEveryFrame(analyser, setLevel), [analyser]);
  return <div className='voice-level' style={{ transform: `scaleX(${level})` }} />;
};

// Correct: each sample is written to the bar's style, so the meter renders once per analyser.
const VoiceLevelMeter: FC<VoiceLevelMeterProps> = ({ analyser }) => {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      sampleEveryFrame(analyser, level => {
        if (barRef.current !== null) {
          barRef.current.style.transform = `scaleX(${level})`;
        }
      }),
    [analyser],
  );
  return <div className='voice-level' ref={barRef} />;
};
```

The line between state and a ref is whether a render reads the value. A ref read during render makes
the render depend on something React does not track, and `react-hooks/refs` reports that read. Where
the render does need something from a transient value, such as whether the item is speaking at all,
that coarse fact is state, as a component subscribes to the coarsest value its render needs (see
[Render Subscriptions](./render-subscriptions.md)), and the ref keeps the samples that only move the
bar.

### What Belongs Here

This page sets where a value sampled many times a second is held when no render reads it.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which value a component's render subscribes to**:
  [A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md)
- **How an effect that samples a source is torn down**:
  [Effect Subscription Teardown](../effects/effect-subscription-teardown.md)
