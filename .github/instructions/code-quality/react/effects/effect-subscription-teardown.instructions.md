---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'An effect that subscribes returns its teardown, and useSyncExternalStore replaces it where render
  reads the value'
---

<!-- Generated from .rule-library/code-quality/react/effects/effect-subscription-teardown.md by `yarn rules:build` — edit the library file, never this one -->

# A Subscribing Effect Returns Its Teardown

An effect that subscribes always returns its teardown. Without it the listener leaks, and doubles
under StrictMode's development remount.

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

- **Give the same shape to any browser value that announces its changes, and to a third-party
  plugin's timer: start, keep in step, stop.** A viewport media query and the reduced-motion
  preference are such values.
- **Prefer `useSyncExternalStore` to the effect whenever the subscription's value is read during
  render.** It gives the server render an explicit snapshot and cannot tear under concurrent
  rendering, which the effect form can.
