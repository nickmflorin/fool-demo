---
description:
  'An array, object or function default in a destructure or a hook parameter is a module-scope
  constant'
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/non-primitive-defaults.md -->

# A Non-Primitive Default Is a Module-Scope Constant

- **An array, object or function default written in a destructure is a new value on every render, so
  it never appears there: hoist an array or object default to a PascalCase module-scope constant,
  and a function default to a module-scope function named in camelCase.**
- **The requirement covers a custom hook's parameters as much as a component's props: `options = {}`
  in a hook's signature is the same defect.**
- **No lint rule in the shared configuration reports a non-primitive default, so apply the
  requirement while the destructure is written.**

```tsx
interface SessionTranscriptProps {
  readonly highlightedTurnIds?: readonly string[];
  readonly sessionId: string;
}

// Disallowed: a caller omitting the prop gets a new empty array on every render, so the effect
// scrolls to the highlighted turns again each time the transcript re-renders.
const SessionTranscript: FC<SessionTranscriptProps> = ({ highlightedTurnIds = [], sessionId }) => {
  useEffect(() => scrollToTurns(highlightedTurnIds), [highlightedTurnIds]);
  return <Transcript sessionId={sessionId} />;
};

// Correct: an omitted prop is the same array on every render, so the effect runs once.
const NoHighlightedTurnIds: readonly string[] = [];

const SessionTranscript: FC<SessionTranscriptProps> = ({
  highlightedTurnIds = NoHighlightedTurnIds,
  sessionId,
}) => {
  useEffect(() => scrollToTurns(highlightedTurnIds), [highlightedTurnIds]);
  return <Transcript sessionId={sessionId} />;
};
```
