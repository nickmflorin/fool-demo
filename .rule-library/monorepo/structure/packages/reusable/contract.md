---
description:
  'A reusable package is just-in-time or compiled; a compiled one emits ES modules and CommonJS
  through compile, never build, always to dist/, and its exports point at whichever of dist/ or src/
  its delivery model reads'
paths:
  - 'packages/node-library/**'
  - 'packages/pantry/**'
  - 'packages/units/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates:
    - 'packages/recipes/**'
    - 'packages/library/**'
    - 'packages/barcode/**'
    - 'packages/api-contract/**'
    - 'packages/environment/**'
    - 'packages/scoring/**'
    - 'packages/external-files/**'
    - 'packages/capture/contract/**'
    - 'packages/common/adapters/**'
    - 'packages/conversation/**'
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/packages/reusable/contract.md -->

# Reusable Packages

A **reusable package** holds logic other workspaces import, with no UI and no development-only role.
It is a package, so it never stands alone, and
`docs/wiki/practices/monorepo/structure/packages/index.md` carries what being a package settles.

What a reusable package changes about the shape every workspace carries:

| Surface      | A reusable package declares                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| tsconfig     | `tsconfig.node.json` for `tsconfig.json`; `tsconfig.package.json` for the emit config, where it emits |
| Sources root | `src/`                                                                                                |
| Producing    | `compile` where compiled, and nothing where just-in-time. Never `build`                               |
| `exports`    | One subpath per module, over `dist/` where compiled and over `src/` where just-in-time                |
| Deployment   | None. It reaches production inside whatever imports it                                                |

- **A reusable package declares `tsconfig.node.json` for its `tsconfig.json`, and
  `tsconfig.package.json` for its emit config where it emits.**
- **A reusable package roots its sources at `src/`.**
- **A reusable package declares `compile` where compiled and no producing task where just-in-time,
  and never declares `build`.**
- **A reusable package declares one `exports` subpath per module**, over `dist/` where compiled and
  over `src/` where just-in-time.
- **A reusable package has no deployment**, since it reaches production inside whatever imports it.

## A Reusable Package Is Just-in-Time or Compiled

- **A reusable package is one of the two delivery models**
  `docs/wiki/practices/monorepo/structure/packages/contract.md` defines, and neither is the default.
- **The choice is made when the package is created**, because it decides its producing task, its
  `exports` and its tsconfig base together.
- **The package declares its model as `workspace.delivery` in its manifest**, and
  `docs/wiki/practices/monorepo/structure/packages/contract.md` holds its scripts and `exports` to
  the declaration.

## A Package That Emits Does So Through `compile`, Always to `dist/`

- **A package never declares `build`.** `build` belongs to an app, which produces a deployable unit.
- **A package that emits to an output directory other workspaces import declares `compile`**, which
  runs TypeScript's emit, always to `dist/`.
- **A compiled package emits ES modules and CommonJS, always**, split into `compile:cjs` and
  `compile:esm` from two emit configs, in the shape
  `docs/wiki/practices/monorepo/structure/packages/contract.md` states. `yarn workspaces:check`
  refuses a package emitting one format.
- **A just-in-time package declares neither task.** A reusable or UI package that chose to be, and
  every tooling package, produces nothing.
- "Package" is the type a manifest declares, never the `packages/` directory. A service or a
  frontend is an app wherever it sits, `packages/` included, and its `build` is correct.
- `yarn workspaces:check` refuses a producing task the sub-type does not admit, from
  `tooling/monorepo/src/workspaces/taxonomy.mts`.

```json
// Correct, in a compiled package: it emits, so the task is compile.
{
  "scripts": {
    "compile": "yarn compile:cjs && yarn compile:esm",
    "compile:cjs": "tsc -b tsconfig.build.json && tsc-alias -p tsconfig.build.json"
  }
}

// Disallowed, in a package: build names a deployable unit, and a package is never deployed.
{ "scripts": { "build": "tsc -b tsconfig.json" } }
```

## The Exports Map Points at What the Consumer Reads

- **A compiled reusable package points `exports` into `dist/`, one subpath per module**, with each
  format's declarations under its own condition.
- **A just-in-time reusable package points `exports` at `src/`, one subpath per module**, as a
  just-in-time UI package does (`docs/wiki/practices/monorepo/structure/packages/ui/contract.md`).
- **A subpath whose subject is one file targets that file's output** (`./dist/esm/typeguards.js`),
  never a folder's `index` created only to hold it, per
  `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- A root `.` entry may sit beside the subpaths. A module that reaches the browser still imports the
  narrowest subpath, per
  `docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`.

```json
// Correct, in a compiled package: each format's declarations and code sit under its own condition,
// over dist/.
{
  "exports": {
    "./typeguards": {
      "import": {
        "types": "./dist/esm/typeguards/index.d.ts",
        "default": "./dist/esm/typeguards/index.js"
      },
      "require": {
        "types": "./dist/cjs/typeguards/index.d.ts",
        "default": "./dist/cjs/typeguards/index.js"
      }
    }
  }
}

// Disallowed, in the same package: the target is source, which a consumer with no compiler
// configured for it cannot read.
{
  "exports": {
    "./typeguards": "./src/typeguards/index.ts"
  }
}
```

## A Type-Only Subpath Carries No JavaScript

- **A package publishing generic types with no runtime (branded types, utility types, the ambient
  `declare const` a brand needs) publishes them from a subpath of their own**, from TypeScript
  source with no JavaScript beside it.
- **A consumer reaches a type-only subpath only with `import type`**, because any form that survives
  compilation fails to resolve at runtime.
