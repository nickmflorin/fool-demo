---
description:
  'Every package roots its sources at src/ with tests/ beside it mirroring it; dist/ never contains
  src, no exports key names src, and nothing outside a package names its src/ in an import, a script
  or a config'
paths:
  - '**/package.json'
select:
  acts: ['plan', 'design-document']
  design-units: ['code-block', 'tree']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'architecture.boundaries', 'build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/layout.md -->

# Workspace Contents

<!-- illustrative-names: @larder/scheduling -->

This rule governs what a workspace's own directory holds. Which TypeScript configuration it extends
is `docs/wiki/practices/monorepo/structure/typescript.md`, and which manifest fields it declares is
`docs/wiki/practices/monorepo/structure/manifests.md`. The inventory of every workspace is
`docs/wiki/reference/codebase-index.md`, generated from the manifests.

## Every Package Has a `src/`, and `tests/` Beside It

- **Every package puts its sources under `src/` and its suite under `tests/`, beside `src/` and
  never inside it.** That holds for reusable, UI and tooling packages alike.
- **A package's root is left to manifests, configs and the README.**
- **`tests/` mirrors `src/`.** The spec for `src/slots/overlap.ts` is `tests/slots/overlap.test.ts`.
- **A spec is never compiled into the output.** The config a package emits from includes `src/` and
  nothing else, while the package's `tsconfig.json` includes `tests/` beside `src/`, per
  `docs/wiki/practices/monorepo/structure/typescript.md`.
- **A tooling package follows the same layout although nothing compiles it.** A file it runs as a
  command is an entry folder under a module's `scripts/` or `validation/`, per
  `docs/wiki/practices/monorepo/structure/packages/tooling/contract.md`.

```text
packages/scheduling/
├── src/                      # everything the package ships, and nothing else
│   ├── slots/
│   │   └── overlap.ts
│   └── index.ts
├── tests/                    # the suite, mirroring src/
│   ├── slots/
│   │   └── overlap.test.ts
│   └── fixtures.ts
├── package.json
├── tsconfig.json             # the compile surface: src/, tests/ and the configs, never emitting
├── tsconfig.build.json       # the emit surface: src/ alone, where the package emits
├── vitest.config.ts
├── eslint.config.mjs
├── eslint.config.format.mjs
└── README.md
```

<!-- transitional: package-suite-relocation
     refresh: a package moves a suite out of src/ into its package-root tests/
     expires: no package keeps a tests directory under src, so every package suite sits beside it
     then: delete this region; the section above states the rule with nothing to add -->

> **Transitional.** Some packages still keep module-level `tests/` folders under `src/`, laid out
> before this rule.

Those folders are migration debt, never precedent: a new module in such a package puts its suite in
the package-root `tests/`. A new spec for a module whose suite is still under `src/` joins it there,
since a module never has its suite in two places, and the module's whole suite moves to the package
root as one dedicated change.

<!-- /transitional -->

## An App Roots Where Its Framework Says

The workspaces that root their sources elsewhere are apps, and each does so because a tool owns the
name rather than by preference:

- **A frontend declaring `@react-router/dev` roots at `app/`**, which React Router owns: `root.tsx`,
  `routes.ts` and the route modules resolve from it.
- **A harness roots at `tests/` and has no sources at all**; it is a suite, not a library.
- **No package roots elsewhere than `src/`.**

`yarn workspaces:check` holds every workspace to the root its sub-type declares in
`tooling/monorepo/src/workspaces/taxonomy.mts`, so no other root is admitted.

## `src/` Is Internal to the Package

That a package keeps its sources in `src/` is the package's own knowledge, and three things hold for
every package:

- **`dist/` never contains `src`.** An emitting package compiles with `rootDir` at `src/`, so
  `src/slots/overlap.ts` emits to `dist/slots/overlap.js`, never `dist/src/slots/overlap.js`.
- **No `exports` key names `src`.** The key is what a consumer writes, so it is the public name:
  `./slots`, never `./src/slots`. The target an export resolves to may point into `./src/`, where
  the package is just-in-time, because the target is the package's own business.
- **Nothing outside the package names its `src/`** in an import, a script or a configuration value.
  A module is reached by the package's name through its `exports` map, a command through a `bin`
  entry or the workspace's own script, and a shared config through an export. The one exception is
  the `@/*` alias a consumer declares so a just-in-time package compiles, which is the package's own
  alias, per `docs/wiki/practices/monorepo/structure/path-aliases.md`.

```typescript
// Correct: the package's name, resolved through its exports map.
import { RepoRoot } from '@tooling/lib/constants';

// Disallowed: a path into the package, which names src/ and skips the exports map.
import { RepoRoot } from '../../tooling/lib/src/constants.mts';

// Disallowed: an exports key that publishes the directory name.
import { overlappingSlots } from '@larder/scheduling/src/slots';
```

```json
// Correct: the root script runs the workspace's own script.
{ "workspaces:check": "yarn workspace @tooling/monorepo workspaces:check" }

// Disallowed: a root script that reaches into the package by path.
{ "workspaces:check": "node tooling/monorepo/src/workspaces/validation/validate-structure/exec.mts" }
```

Documentation citing where a file lives is the one place a `src/` path appears outside its package:
a path to a file is that file's location, and a reader has to be able to open it.

## Every Workspace Carries Its Configuration at the Root

- **Every workspace carries `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its
  root.**
- **Runner configuration sits at the workspace root too** (`vitest.config.ts`,
  `playwright.config.ts`), and the compile tsconfig includes it, on the terms
  `docs/wiki/practices/monorepo/structure/typescript.md` sets.

## What a New Workspace Declares

Everything a new workspace declares (its path, its manifest fields and classification, its configs,
its scripts, its suite and its reference module) and every surface outside it that lists workspaces
by hand is `docs/wiki/practices/monorepo/adding-a-workspace.md`. This rule governs only the layout
described above.
