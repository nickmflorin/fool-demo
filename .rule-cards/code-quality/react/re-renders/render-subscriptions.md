<!-- Generated from .rule-library/code-quality/react/re-renders/render-subscriptions.md by `yarn rules:build` — edit the library file, never this one. Rule body: 6e042c960eb2 -->

# A Component Subscribes to the Coarsest Value Its Render Needs

A component subscribes to the coarsest value its render needs, never to the continuous source that
value is computed from.

- **A component that branches on a breakpoint subscribes to the media query, never to a hook reporting the width.**
- **The same holds for any continuous source: a render that needs to know whether an item is speaking subscribes to that boolean, never to the audio level it is computed from.**

Full rule: .rule-library/code-quality/react/re-renders/render-subscriptions.md
