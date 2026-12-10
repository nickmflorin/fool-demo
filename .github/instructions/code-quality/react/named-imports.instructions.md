---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'React APIs are imported by name; the React namespace is never used, for values or types'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/react/named-imports.md by `yarn rules:build` — edit the library file, never this one -->

# Named Imports

Import every React API by name. The `React` namespace is never used to reach one, and
`import * as React from 'react'` is never written.

```tsx
// Correct: values and types alike are named at the top of the file.
import { useCallback, useState } from 'react';
import type { ComponentProps, FC, ReactNode } from 'react';

interface PanelProps extends ComponentProps<'section'> {
  readonly footer?: ReactNode;
}

// Disallowed: the namespace import, and every API reached through it.
import * as React from 'react';

interface PanelProps extends React.ComponentProps<'section'> {
  readonly footer?: React.ReactNode;
}
```

- **The rule holds for types exactly as for values.** `React.ComponentProps`, `React.ReactNode`,
  `React.HTMLAttributes`, `React.CSSProperties` and `React.FC` each have a named `import type`
  equivalent, and type-only imports use `import type`, which
  `@typescript-eslint/consistent-type-imports` already requires.
- **Use `ReactElement` in place of `JSX.Element`, because React 19 removed the global `JSX`
  namespace.**
- Enforcement: no lint rule reports the namespace form. `no-restricted-imports`, built by
  `tooling/eslint/src/support/rules/restricted-imports.mjs`, restricts barrel imports only. Review
  and authorship hold this rule.
- **A file carrying the namespace import converts when a change already edits it.** The import line
  changes, and each `React.X` loses its prefix. The shadcn-vendored surface concentrates them:

```bash
# Files still carrying the namespace import.
git grep -l "import \* as React from 'react'" -- '*.ts' '*.tsx'
```
