<!-- Generated from .rule-library/code-quality/react/rest-props.md by `yarn rules:build` — edit the library file, never this one. Rule body: 24ee4b5e8e68 -->

# Rest Props

- **A component's rest props are named `props`, whatever they are spread onto.**
- **The rest is never named for the component, the child or the role it plays**: `...message`, `...button`, `...rest`, `...other`.
- **A component has one rest.**
- **A component that sends its props to two children names the props it consumes and passes the remainder as `props` to the one that takes it**, and the other child receives the named props it was written for.

Full rule: .rule-library/code-quality/react/rest-props.md
