<!-- Rule-sync: cfe669a7c66e -->

# Effect Events

<!-- illustrative-paths: packages/auth -->

A value an effect reads but must not re-run for goes through `useEffectEvent`, the function it wraps
takes the value its effect depends on as a parameter, and React 18 code reads the value through a
ref written in an effect.

## Content

An effect that logs, reports or subscribes usually reads two kinds of value: the one it should
re-run on, and the ones it should merely use. `useEffectEvent` exists to separate them. The value
the effect re-runs on goes in the dependency array, and the values it only uses are read by the
event from the render, without becoming dependencies.

A developer can easily leave the separation half-made. An event that reads the dependency from its
closure works, and the array still lists it, but nothing connects the two: the array says `[error]`
while the body reads whatever `error` the render closed over, and a later edit can change one
without the other. Passing the dependency as an argument makes the connection the code's own. The
effect hands the value it depends on to the event, so the value the event acts on is, by
construction, the value the effect re-ran for.

### What Belongs Here

This page sets when an effect reads a value through `useEffectEvent`, how the wrapped function
receives the value its effect depends on and what it reads from the render instead, and what React
18 code does where the API does not exist. It does not reach a test file: a `*.test.*` or `*.spec.*`
file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **When an effect is the right tool at all**:
  [An Effect Is a Last Resort](./effects/effect-last-resort.md)
- **Which value an effect depends on, once it is a dependency**:
  [An Effect Depends on the Narrowest Value It Reads](./effects/effect-dependency-narrowing.md)
- **How an effect that logs an error is scoped to a boundary**:
  [Error Boundaries](../react-router/error-boundaries.md)

## A Value the Effect Must Not Re-Run For Is Read Through an Event

The dependency linter leaves two ways out of an effect that reads a callback prop, and both are
wrong. Listing the callback makes the effect repeat its work whenever a parent passes a new
function, which an inline arrow in the parent's render does on every render: a debounce that
restarts on each parent render waits for as long as the parent keeps rendering. Dropping the
callback from the array behind a disable directive silences `@eslint-react/exhaustive-deps` without
answering it, and the effect goes on calling whichever callback the render that last re-ran it
closed over. The lint is right that the effect reads the value; what it cannot know is that the
effect should not re-run for it, and `useEffectEvent` is how the code says so.

```tsx
interface ItemSearchProps {
  readonly onSearch: (query: string) => void;
}

// Correct: the debounce restarts only when the query changes, and the event calls whichever
// `onSearch` the latest render received.
const ItemSearch: FC<ItemSearchProps> = ({ onSearch }) => {
  const [query, setQuery] = useState('');
  const search = useEffectEvent((searchedQuery: string) => {
    onSearch(searchedQuery);
  });
  useEffect(() => {
    const timeout = setTimeout(() => search(query), SearchDebounceMs);
    return () => clearTimeout(timeout);
  }, [query]);
  return <SearchField value={query} onChange={setQuery} />;
};

// Disallowed: a parent passing a new `onSearch` on every render restarts the debounce each time,
// so the search waits for as long as the parent keeps rendering.
const ItemSearch: FC<ItemSearchProps> = ({ onSearch }) => {
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timeout = setTimeout(() => onSearch(query), SearchDebounceMs);
    return () => clearTimeout(timeout);
  }, [onSearch, query]);
  return <SearchField value={query} onChange={setQuery} />;
};
```

## The Dependency Is an Argument

The effect hands the value it depends on to the event as an argument, and the event reads from the
render only what the effect should not re-run on:

```tsx
// Correct: the error is the dependency, the effect hands it to the event, and the event reads only
// what the effect should not re-run on.
const useLogPresentedError = (error: unknown, httpStatus: number): void => {
  const logPresentedError = useEffectEvent((presentedError: unknown) => {
    logger.error('A route boundary presented an error.', {
      error: presentedError,
      status: httpStatus,
    });
  });
  useEffect(() => {
    logPresentedError(error);
  }, [error]);
};
```

```tsx
// Disallowed: the event reads `error` from the render, so the dependency array and the body say
// different things, and the event could be handed any error the effect never saw.
const useLogPresentedError = (error: unknown, httpStatus: number): void => {
  const logPresentedError = useEffectEvent(() => {
    logger.error('A route boundary presented an error.', { error, status: httpStatus });
  });
  useEffect(() => {
    logPresentedError();
  }, [error]);
};
```

What the event reads from the render and the effect does not depend on stays in the closure. The
logger and the status in the correct example are the point of the event: a boundary should not log
again because the logger's identity changed, or because the status was recomputed.

The parameter is named for what it is and never for the value in the enclosing scope, so the event
does not shadow it: `presentedError` beside `error`.

## Where an Effect Event May Be Called

An effect event is called only from inside an effect or another effect event, never from a render or
an event handler. It is never listed in a dependency array, passed to a child or returned from a
hook, because its identity changes on every render.

## React 18 Code Reads the Latest Value Through a Ref

`useEffectEvent` does not exist in React 18, and two parts of the repository compile under it:
`packages/auth`, the Themekit theme, and the `@ui/base` primitives that
`@ui/base/components/react-18` re-exports for it. Code reaching that compiler keeps the latest value
in a ref, writes the ref in an effect that depends on the value, and reads it from the effect that
must not re-run for it.

```tsx
// Correct, on React 18: the ref is written after commit, so the listener calls the latest handler
// and the subscription is never torn down for a new one.
const useWindowKeyDown = (handleKeyDown: (event: KeyboardEvent) => void): void => {
  const handlerRef = useRef(handleKeyDown);
  useEffect(() => {
    handlerRef.current = handleKeyDown;
  }, [handleKeyDown]);
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handlerRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
};

// Disallowed: the ref is written during render, which `react-hooks/refs` reports, and a render
// React discards still replaces the handler the listener calls.
const useWindowKeyDown = (handleKeyDown: (event: KeyboardEvent) => void): void => {
  const handlerRef = useRef(handleKeyDown);
  handlerRef.current = handleKeyDown;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handlerRef.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
};
```

The write happens in an effect rather than during render because a render is not a commitment.
Concurrent rendering can start a render and throw it away, and a ref written during that render
hands the listener a handler from a tree that never reached the screen. Writing it after commit
means only a committed value reaches the reader, and `react-hooks/refs` reports the render-time
write.

On React 19 the ref is not retired entirely. An effect event may not be passed to a child, returned
from a hook or published through context, so a reader that is one of those (a callback handed to
another hook, or to components through a context) still reads a latest-value ref written the same
way. Where the reader is an effect in the same component or hook, `useEffectEvent` is the form,
because it says in the code what the ref only implies.

## A Module Using Effect Events Requires React 19.2

The `useEffectEvent` API is stable from React 19.2, so a package that uses it declares `react` at
`>=19.2` in its peer dependencies:

```json
{
  "peerDependencies": {
    "react": ">=19.2"
  }
}
```

A package whose peer range deliberately admits React 18 is the exception, and `@ui/base` is the one
this repository has: `auth` runs on React 18 and imports the React 18 entry of `@ui/base`, so the
range has to stay `>=18` for that install to be honest. The requirement then moves from the package
to its modules, and [React Versions](../../workspaces/ui/base/react-versions.md) owns which modules
may call `useEffectEvent`. Raising the package's range instead would misstate what `auth` installs
it against, and nothing would stop a React 18 entry from reaching an effect event.
