---
description:
  'A value sampled often that no render reads is held in a ref and written to the element, never in
  state'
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/ref-held-samples.md -->

# A Value No Render Reads Is Held in a Ref

- **A value sampled many times a second that only moves a style (an audio level, a pointer position,
  a playback offset) is held in a ref and written to the element directly, never in state.**
- **Where the render does need something from such a value, state holds only the coarse fact the
  render reads, such as whether the item is speaking, and the ref holds the samples.**
- **Rendering never reads the ref's `.current`.** `react-hooks/refs` reports such a read.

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
