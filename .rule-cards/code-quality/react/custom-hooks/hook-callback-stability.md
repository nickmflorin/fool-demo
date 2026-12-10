<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-callback-stability.md by `yarn rules:build` — edit the library file, never this one. Rule body: bb47f47e033a -->

# Callbacks Returned From a Custom Hook Are Memoized

Every function a custom hook returns is wrapped in `useCallback`, or is already referentially stable
(a `useState` setter, a `dispatch`, a router `submit`). The hook owes this to consumers it cannot
see, and neither web workspace configures the React Compiler (`babel-plugin-react-compiler`), so
nothing memoizes it automatically. The memoized hook's JSDoc states the why as a fact about its
consumers: one that lists the callback in a dependency array must not see a new identity on every
render, because the effect it gates re-fires each time.

Two mechanics keep the dependency list from defeating the memo:

A hook returning several callbacks memoizes the container too, with `useMemo` or by returning a
tuple, because stable members inside a fresh object literal are still a fresh value at every call
site:

- **Depend on the stable member, never the container.**
- **Use the updater form for state the callback writes**, so the current value never has to be a dependency.

Full rule: .rule-library/code-quality/react/custom-hooks/hook-callback-stability.md
