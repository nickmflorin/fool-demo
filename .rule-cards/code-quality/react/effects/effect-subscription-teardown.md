<!-- Generated from .rule-library/code-quality/react/effects/effect-subscription-teardown.md by `yarn rules:build` — edit the library file, never this one. Rule body: f9e1a99ae1e3 -->

# A Subscribing Effect Returns Its Teardown

An effect that subscribes always returns its teardown. Without it the listener leaks, and doubles
under StrictMode's development remount.

- **Give the same shape to any browser value that announces its changes, and to a third-party plugin's timer: start, keep in step, stop.**
- **Prefer `useSyncExternalStore` to the effect whenever the subscription's value is read during render.**

Full rule: .rule-library/code-quality/react/effects/effect-subscription-teardown.md
