<!-- Generated from .rule-library/code-quality/react/re-renders/nested-component-declarations.md by `yarn rules:build` — edit the library file, never this one. Rule body: 653e3bd1c957 -->

# Never Define a Component Inside a Component

- **Never declare a component inside another component's body: it is a new type on every render, so React unmounts the old tree and mounts a new one, destroying all state and DOM within it.**
- **A function declared in a component's body that takes arguments and returns a node is a render function, not a component declaration**, and `.rule-library/code-quality/react/render-functions-are-components.md` forbids it at every scope, with or without `useCallback`.
- **Declare every component at module scope, in its own file where it is exported and beside its consumer where it is module-local, per `docs/wiki/practices/code-quality/code-organization/component-files.md`.**

Full rule: .rule-library/code-quality/react/re-renders/nested-component-declarations.md
