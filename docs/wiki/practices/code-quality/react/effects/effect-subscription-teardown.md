<!-- Rule-sync: f9e1a99ae1e3 -->

# A Subscribing Effect Returns Its Teardown

An effect that subscribes returns its teardown, and `useSyncExternalStore` replaces the effect
wherever render reads the subscribed value.

## Content

A subscription is the case an effect exists for: something with a lifecycle React knows nothing
about is started, kept in step and torn down. The third step is the one that gets left out, because
nothing fails while the component stays mounted. Subscribe, synchronize, and always clean up. An
effect that subscribes without returning its teardown leaks its listener, and doubles it under
StrictMode's development remount, which is what that remount exists to expose.

### What Belongs Here

This page sets how a subscribing effect ends its subscription, and when `useSyncExternalStore`
stands in for the effect.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether an effect is warranted at all**: [Effect Last Resort](./effect-last-resort.md)
- **Reading a value inside an effect without depending on it**: [Effect Events](../effect-events.md)

## Subscribe, Synchronize and Clean Up

The media query below is a browser value that announces its own changes, so an effect seeds the
state from an initial read, listens for changes, and removes the listener when the component
unmounts:

```tsx
// Correct: `matchMedia` has a lifecycle React knows nothing about, so an effect starts it, an
// initial read seeds the state, and the cleanup ends it.
useEffect(() => {
  const query = window.matchMedia(`(max-width: ${MobileBreakpoint - 1}px)`);
  const handleChange = () => setIsMobile(query.matches);

  handleChange();
  query.addEventListener('change', handleChange);
  return () => query.removeEventListener('change', handleChange);
}, []);

// Disallowed: the effect subscribes and returns no teardown, so the listener outlives the
// component, and StrictMode's development remount adds a second one.
useEffect(() => {
  const query = window.matchMedia(`(max-width: ${MobileBreakpoint - 1}px)`);
  const handleChange = () => setIsMobile(query.matches);

  handleChange();
  query.addEventListener('change', handleChange);
}, []);
```

The same shape reads any browser value that announces its changes, such as a viewport media query or
the reduced-motion preference. Its imperative variant drives a third-party plugin's timer rather
than reading a browser value, and starts, keeps in step and stops that timer the same way.

## Reading a Subscribed Value Through `useSyncExternalStore`

Prefer `useSyncExternalStore` to a subscribing effect whenever the subscription's value is read
during render. It takes a subscribe function and a snapshot getter, so the seed-then-subscribe
ordering disappears, the server render gets an explicit snapshot instead of a guessed default, and
the value cannot tear under concurrent rendering:

```tsx
const subscribeToMobileQuery = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(`(max-width: ${MobileBreakpoint - 1}px)`);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

export const useIsMobile = (): boolean =>
  useSyncExternalStore(
    subscribeToMobileQuery,
    () => window.matchMedia(`(max-width: ${MobileBreakpoint - 1}px)`).matches,
    () => false,
  );
```

The effect form reads the store one commit late, which is exactly the window a tear opens in.
Reserve the effect form for synchronization that is genuinely lifecycle-shaped (starting and
stopping something) rather than for reading a value.
