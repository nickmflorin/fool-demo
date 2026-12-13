---
description:
  'A value an effect reads but must not re-run for goes through useEffectEvent, which takes the
  value its effect depends on as a parameter; React 18 code reads it through a ref written in an
  effect'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['**/use-*.ts']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/effect-events.md -->

# Effect Events

<!-- illustrative-paths: packages/auth -->

An effect re-runs when a value in its dependency array changes. A value the effect reads and must
not re-run for (a callback prop, a logger, a status) is read through a function wrapped in
`useEffectEvent`:

- **Never list such a value in the dependency array.**
- **Never drop it from the array behind a disable directive.** `@eslint-react/exhaustive-deps` is
  right that the effect reads it, and the effect event is the answer the lint asks for.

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

- **A function wrapped in `useEffectEvent` takes the value its effect depends on as a parameter.**
- **The effect calls it with that value, and its dependency array lists that value and nothing
  else.**
- **The event never reads the dependency from the render it closed over.**
- **What the event reads from the render and the effect does not depend on (a logger, a status, a
  callback prop) stays in the closure.**
- **Name the parameter for what it is, never the name of the value in the enclosing scope:
  `presentedError` beside `error`.**

```tsx
// Correct: the error is the dependency, the effect hands it to the event, and the event reads only
// what the effect should not re-run on.
const logPresentedError = useEffectEvent((presentedError: unknown) => {
  logger.error('A route boundary presented an error.', {
    error: presentedError,
    status: httpStatus,
  });
});
useEffect(() => {
  logPresentedError(error);
}, [error]);

// Disallowed: the event reads `error` from the render, so the dependency array and the body say
// different things, and the event could be handed any error the effect never saw.
const logPresentedError = useEffectEvent(() => {
  logger.error('A route boundary presented an error.', { error, status: httpStatus });
});
useEffect(() => {
  logPresentedError();
}, [error]);
```

## Where an Effect Event May Be Called

- **An effect event is called only from inside an effect or another effect event, never from a
  render or an event handler, and it is never listed in a dependency array, passed to a child or
  returned from a hook.**

## React 18 Code Reads the Latest Value Through a Ref

`useEffectEvent` does not exist in React 18, which compiles `packages/auth` and the `@ui/base`
primitives that `@ui/base/components/react-18` re-exports. Code reaching that compiler reads the
value through a latest-value ref instead:

- **The ref is written in an effect that depends on the value, and the effect reading it does not
  list the value.**
- **The ref is never written during render.** `react-hooks/refs` reports the write.
- **Outside React 18, a latest-value ref is the form only for a reader an effect event may not be: a
  callback handed to another hook or to a child, or one published through context.**
- **A reader that is an effect in the same component or hook uses `useEffectEvent`.**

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

## A Module Using Effect Events Requires React 19.2

- **A package that uses `useEffectEvent` declares `react` at `>=19.2` in its peer dependencies.**
- **A package whose peer range deliberately admits React 18, as `@ui/base`'s does, keeps that range
  instead**, and which modules may call `useEffectEvent` is
  `docs/wiki/practices/workspaces/ui/base/react-versions.md`.
