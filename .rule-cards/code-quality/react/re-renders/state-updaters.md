<!-- Generated from .rule-library/code-quality/react/re-renders/state-updaters.md by `yarn rules:build` — edit the library file, never this one. Rule body: 635dee7c9465 -->

# Set State From Current State With an Updater

- **When the next state depends on the current state, pass an updater function to the setter.**
- **Never read the state variable inside a callback to compute the next state: it captures the render the callback closed over, so the callback goes stale or must be recreated on every change.**

Full rule: .rule-library/code-quality/react/re-renders/state-updaters.md
