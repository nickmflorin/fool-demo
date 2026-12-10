<!-- Rule-sync: bb47f47e033a -->

# Callbacks Returned From a Custom Hook Are Memoized

Every function a custom hook returns is memoized on its stable members, and a container holding
several of them is memoized too.

## Content

A custom hook's boundary is its call sites. The hook cannot see them, so it cannot know which of
them will list its return value in a dependency array or hand it to a memoized child. Referential
stability is therefore a guarantee the hook owes, not an optimization a consumer opts into, because
the consumer has no way to add it after the fact.

None of this memoization is done automatically unless a workspace's build configures the React
Compiler (`babel-plugin-react-compiler`), and neither web workspace does. The memoization is written
by hand or it does not exist.

### What Belongs Here

This page sets the referential stability a custom hook guarantees for the functions it returns and
for the container that holds them.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the functions a hook returns are named**: [Hook Callback Naming](./hook-callback-naming.md)
- **Which value an effect or a memo depends on**:
  [Effect Dependency Narrowing](../effects/effect-dependency-narrowing.md)

## Wrapping a Returned Function in `useCallback`

Every function a custom hook returns is wrapped in `useCallback`, or is already referentially stable
(a `useState` setter, a `dispatch`, a router `submit`).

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
```

```tsx
// Disallowed: a new function each render. Every consumer that lists it in a dependency array now
// re-runs that effect on every render of its own.
export const useLocalizedNavigate = () => {
  const navigate = useNavigate();
  const { locale } = useLocale();
  return (to: To, options?: NavigateOptions) => navigate(localizeTo(to, locale), options);
};
```

The why belongs in the memoized hook's JSDoc, and it is a fact about the hook's consumers rather
than an incident: a consumer listing the returned callback in a dependency array must not see a new
identity on every render, because the effect it gates re-fires each time it does. The hook's author
cannot find that from inside the hook. That is the argument in miniature: the cost of the missing
`useCallback` is paid somewhere the hook cannot see, by someone who cannot fix it without editing
the hook.

## Keeping the Dependency List From Defeating the Memo

Two mechanics keep the dependency list from quietly defeating the memo:

- **Depend on the stable member, never the container.** A fetcher object is a new value on every
  state change; its `submit` is not. A hook that destructures `submit` and lists it keeps its
  callback stable through the fetcher's own transitions.
- **Use the updater form for state the callback writes**, so the current value never has to be a
  dependency at all. [State Updaters](../re-renders/state-updaters.md) covers that form.

Inside a hook that submits a plan choice, the first mechanic decides which value the callback lists:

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

## Memoizing the Container

A hook returning several callbacks memoizes the container as well. Stable members inside a fresh
object literal are still a fresh value at every call site, so the object is built with `useMemo`, or
the hook returns a tuple:

```tsx
// Disallowed: `selectPlan` is stable and the returned object is not, so a consumer depending on
// the hook's result sees a change on every render anyway.
return { isPending: fetcher.state !== 'idle', selectPlan };

// Correct: the container is memoized with its members.
return useMemo(
  () => ({ isPending: fetcher.state !== 'idle', selectPlan }),
  [fetcher.state, selectPlan],
);
```
