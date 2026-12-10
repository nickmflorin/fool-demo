<!-- Generated from .rule-library/code-quality/react/re-renders/repeating-source-setters.md by `yarn rules:build` — edit the library file, never this one. Rule body: 334be5ba38c0 -->

# A Setter Keeps the Current State When a Repeated Message Changes Nothing

A setter fed by a source that repeats its message returns the current state from its updater when
the message changes nothing, so React skips the render instead of rendering an equal new object.

- **Return the current state from the updater when a repeated message changes nothing, so React skips the render instead of rendering an equal new object.**

Full rule: .rule-library/code-quality/react/re-renders/repeating-source-setters.md
