<!-- Generated from .rule-library/code-quality/react/named-imports.md by `yarn rules:build` — edit the library file, never this one. Rule body: f8a4375f5697 -->

# Named Imports

Import every React API by name. The `React` namespace is never used to reach one, and
`import * as React from 'react'` is never written.

- **The rule holds for types exactly as for values.**
- **Use `ReactElement` in place of `JSX.Element`, because React 19 removed the global `JSX` namespace.**
- **A file carrying the namespace import converts when a change already edits it.**

Full rule: .rule-library/code-quality/react/named-imports.md
