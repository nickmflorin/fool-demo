<!-- Rule-sync: f8a4375f5697 -->

# Named Imports

This page decides how React's own APIs are reached: by name, never through the namespace.

## Content

Every React API (hooks, components and types alike) is imported by name.
`import * as React from 'react'` is never written, and no API is reached as `React.something`.

The rule is narrow and the reasoning is mostly unglamorous: named imports are shorter at the use
site and put the file's dependencies where a reader already looks for them. What makes it worth
writing down is that the namespace form is not neutral here. It arrives with vendored code, spreads
by imitation, and interacts badly with a React 19 type change that most files have not had to notice
yet.

### What Belongs Here

This page sets which import form a React API takes, why the namespace form is refused, and how a
vendored file is converted.

### What Does Not

Two neighboring subjects are settled elsewhere:

- **Which module path a non-React import resolves through, including the barrel question**:
  [Browser Bundle Imports](../code-organization/browser-bundle-imports.md)
- **Whether a type import is written with `import type`**: the shared ESLint configuration

## The Named Import Form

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

Types are the larger half of the namespace usage in practice, and the half most often assumed to be
exempt. Among the `React.` references in this repository, `React.ComponentProps` and
`React.ReactNode` are the most common by a wide margin, well ahead of `React.HTMLAttributes` and
`React.useState`. Each has a named equivalent; none needs the namespace.

## Why the Namespace Form Is Refused

The use-site brevity is real but minor. Two arguments carry more weight.

A namespace import erases the only record of what a file uses. `import { useState, useRef }` states
two dependencies that a reader, a reviewer and a tool can each read off the first lines of the file;
`import * as React` states that the file needs React and refuses to say which part of it. The
information is still in the file, scattered across every use site, which is precisely where it costs
something to collect.

The second argument is that the habit conceals a migration. React 19's types removed the global
`JSX` namespace, so `JSX.Element` now resolves as `React.JSX.Element`. That change is easy to miss
in a file already reaching through `React.` for everything else, and surfaces immediately in a file
importing `ReactElement` by name.

## Nothing Lints This

No rule in `@tooling/eslint` reports the namespace form. The repository's `no-restricted-imports`
entry is built by `tooling/eslint/src/support/rules/restricted-imports.mjs` and restricts barrel
imports only. This convention is therefore enforced by authorship and review, and a file that
violates it fails nothing.

## Applying the Convention

The files carrying the namespace import concentrate in the shadcn-vendored surface: the generator
emits `import * as React from 'react'` as its house style, and every component copied from it
inherits the form. This search lists the current set:

```bash
# Files still carrying the namespace import.
git grep -l "import \* as React from 'react'" -- '*.ts' '*.tsx'
```

The concentration in vendored code is the reason the rule exists rather than an argument against it:
vendored code is what a developer reaches for when writing a similar component, so the form
reproduces itself unless something says not to.

The conversion of a vendored file has no call-site impact (the import line changes and each
`React.X` loses its prefix), so it is safe to fold into an unrelated edit to the same file.
