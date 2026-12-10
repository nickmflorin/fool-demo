---
description:
  '@ui/base is written to React 19, and the Themekit theme compiles it under React 18: a feature is
  never imported by the theme, and a piece the theme needs is a primitive that uses no API React 18
  lacks, reading a context with useContext rather than use'
paths:
  - 'ui/base/src/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/react-versions.md -->

# React 19 Is the Surface, and the Themekit Theme Is the Exception

<!-- illustrative-paths: packages/auth -->

- `@ui/base` has no build step, so each consumer compiles its source with the React it pins. The
  three React Router applications pin React 19, and `packages/auth` pins `catalog:react18` because
  Themekit builds its theme against React 18. The `react` peer range is `>=18` and states nothing
  about what any one module needs.
- **The package is written to React 19, including in primitives under `src/components/`.** The three
  React 19 forms are `docs/wiki/practices/code-quality/react/composition.md`.
  `ui/base/eslint.config.mjs` loads the `configs/react-19` overlay, and
  `docs/wiki/practices/monorepo/guardrails/eslint.md` owns what the overlay bans. The overlay
  refuses `useContext` and `<Context.Provider>` at `error`, with a `no-restricted-syntax` backstop
  on `<X.Provider>`.
- **The React 18 theme imports components from `./components/react-18`, helpers from `./lib`, and a
  type only from `./components/icons`.** A type import still brings every module it reaches into the
  theme's typecheck, so all three hold to React 18.
- **The `./components/react-18` `index.ts` re-exports exactly the primitives the theme renders, each
  from its own file and never through its group's barrel.** A group barrel also re-exports that
  group's React 19 modules.
- **`src/features/<domain>/` is never imported by the theme.**
- **A piece the theme needs moves down into `src/components/`, is written without an API React 18
  lacks, and is added to the `./components/react-18` barrel.**
- **A module the theme compiles may read a context, and reads it with `useContext`, never `use`.**
  Every other module in `@ui/base` reads a context with `use`, as `@eslint-react/no-use-context`
  requires.
- **Each `useContext` read in a module the theme compiles carries one
  `eslint-disable-next-line @eslint-react/no-use-context` directive, whose `--` explanation names
  the React 18 compile, and is never exempted with a config-level entry in
  `ui/base/eslint.config.mjs`.** `@eslint-react/no-use-context` is `Limited` in the disable catalog
  of `docs/wiki/practices/code-quality/guardrails/eslint.md` for this read alone.
- `yarn workspace auth typecheck` fails on a React 19 API anywhere the barrel reaches, because
  `auth`'s tsconfig resolves `@types/react` to its own React 18 copy.

```typescript
// Disallowed: the buttons group also re-exports a link provider that reads context with `use`, so
// the theme compiles a call React 18 does not have.
import { Button } from '@ui/base/components/buttons/legacy';

// Correct: the theme's own subpath re-exports the button from its file, and nothing else of the
// group reaches the theme.
import { Button } from '@ui/base/components/react-18';
```
