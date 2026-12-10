<!-- Rule-sync: b13c5131bccb -->

# A Non-Primitive Default Is a Module-Scope Constant

An array, object or function default in a destructure or a hook parameter is a module-scope
constant.

## Content

A default value in a destructure is evaluated on every render in which the prop is omitted. A
primitive default compares equal to the last one, so it costs nothing. An array, an object or a
function does not: `highlightedTurnIds = []` hands the component a new array each time, and every
effect, memo and memoized callback depending on it runs again, as does any `memo()` child it is
passed to. The defect is invisible at the call site, because the caller wrote nothing, and invisible
in the dependency array, which lists the right name.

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

Hoisting gives the default one identity for the life of the module. An array or object default
becomes a PascalCase constant, like any module-scope value, and a function default becomes a
module-scope function, named in camelCase like any function. A custom hook's parameters are held to
the same requirement, since `options = {}` in a hook's signature reaches the hook's own dependency
arrays in exactly the same way. No lint rule in the shared configuration reports a non-primitive
default, so the requirement is applied while the destructure is written.

### What Belongs Here

This page sets how a default of a non-primitive type is declared in a component's props or a custom
hook's parameters.

### What Does Not

One neighboring subject has a page of its own:

- **Which value an effect lists in its dependency array**:
  [Effect Dependency Narrowing](../effects/effect-dependency-narrowing.md)
