<!-- Generated from .rule-library/code-quality/react/re-renders/non-primitive-defaults.md by `yarn rules:build` — edit the library file, never this one. Rule body: b13c5131bccb -->

# A Non-Primitive Default Is a Module-Scope Constant

- **An array, object or function default written in a destructure is a new value on every render, so it never appears there: hoist an array or object default to a PascalCase module-scope constant, and a function default to a module-scope function named in camelCase.**
- **The requirement covers a custom hook's parameters as much as a component's props: `options = {}` in a hook's signature is the same defect.**
- **No lint rule in the shared configuration reports a non-primitive default, so apply the requirement while the destructure is written.**

Full rule: .rule-library/code-quality/react/re-renders/non-primitive-defaults.md
