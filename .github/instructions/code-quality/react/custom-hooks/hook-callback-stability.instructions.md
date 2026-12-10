---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'Every function a custom hook returns is memoized on its stable members, and a container of
  several is memoized too'
---

<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-callback-stability.md by `yarn rules:build` — edit the library file, never this one -->

# Callbacks Returned From a Custom Hook Are Memoized

Every function a custom hook returns is wrapped in `useCallback`, or is already referentially stable
(a `useState` setter, a `dispatch`, a router `submit`). The hook owes this to consumers it cannot
see, and neither web workspace configures the React Compiler (`babel-plugin-react-compiler`), so
nothing memoizes it automatically. The memoized hook's JSDoc states the why as a fact about its
consumers: one that lists the callback in a dependency array must not see a new identity on every
render, because the effect it gates re-fires each time.

```tsx
// Correct: stable like the `useNavigate` it wraps, because a consumer listing it in effect
// dependencies must not see a new identity on every render.
export const useLocalizedNavigate = () => {
  const navigate = useNavigate();
  const { locale } = useLocale();
  return useCallback(
    (to: To, options?: NavigateOptions) => navigate(localizeTo(to, locale), options),
    [locale, navigate],
  );
};

// Disallowed: a new function each render, so every consumer that lists it in a dependency array
// re-runs that effect on every render of its own.
export const useLocalizedNavigate = () => {
  const navigate = useNavigate();
  const { locale } = useLocale();
  return (to: To, options?: NavigateOptions) => navigate(localizeTo(to, locale), options);
};
```

Two mechanics keep the dependency list from defeating the memo:

- **Depend on the stable member, never the container.** A fetcher object is new on every state
  change; its `submit` is not, so the callback lists `submit`.
- **Use the updater form for state the callback writes**, so the current value never has to be a
  dependency. That form is `docs/wiki/practices/code-quality/react/re-renders/state-updaters.md`.

```tsx
const fetcher = useFetcher();

// Correct: the callback depends on `submit`, which keeps its identity through the fetcher's own
// state changes.
const { submit } = fetcher;
const selectPlan = useCallback(
  (planId: string) => submit({ planId }, { method: 'post' }),
  [submit],
);

// Disallowed: the callback depends on the fetcher object, which is a new value on every state
// change, so the memo is rebuilt each time the fetcher moves.
const selectPlan = useCallback(
  (planId: string) => fetcher.submit({ planId }, { method: 'post' }),
  [fetcher],
);
```

A hook returning several callbacks memoizes the container too, with `useMemo` or by returning a
tuple, because stable members inside a fresh object literal are still a fresh value at every call
site:

```tsx
// Disallowed: `selectPlan` is stable and the returned object is not, so a consumer depending on
// the hook's result sees a change every render anyway.
return { isPending: fetcher.state !== 'idle', selectPlan };

// Correct: the container is memoized with its members.
return useMemo(
  () => ({ isPending: fetcher.state !== 'idle', selectPlan }),
  [fetcher.state, selectPlan],
);
```
