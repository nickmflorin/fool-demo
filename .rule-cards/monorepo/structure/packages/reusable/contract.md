<!-- Generated from .rule-library/monorepo/structure/packages/reusable/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4f2640713630 -->

# Reusable Packages

A **reusable package** holds logic other workspaces import, with no UI and no development-only role.
It is a package, so it never stands alone, and
`docs/wiki/practices/monorepo/structure/packages/index.md` carries what being a package settles.

What a reusable package changes about the shape every workspace carries:

- **A reusable package declares `tsconfig.node.json` for its `tsconfig.json`, and `tsconfig.package.json` for its emit config where it emits.**
- **A reusable package roots its sources at `src/`.**
- **A reusable package declares `compile` where compiled and no producing task where just-in-time, and never declares `build`.**
- **A reusable package declares one `exports` subpath per module**, over `dist/` where compiled and over `src/` where just-in-time.
- **A reusable package has no deployment**, since it reaches production inside whatever imports it.

## A Reusable Package Is Just-in-Time or Compiled
- **A reusable package is one of the two delivery models** `docs/wiki/practices/monorepo/structure/packages/contract.md` defines, and neither is the default.
- **The choice is made when the package is created**, because it decides its producing task, its `exports` and its tsconfig base together.
- **The package declares its model as `workspace.delivery` in its manifest**, and `docs/wiki/practices/monorepo/structure/packages/contract.md` holds its scripts and `exports` to the declaration.

## A Package That Emits Does So Through `compile`, Always to `dist/`
- **A package never declares `build`.**
- **A package that emits to an output directory other workspaces import declares `compile`**, which runs TypeScript's emit, always to `dist/`.
- **A compiled package emits ES modules and CommonJS, always**, split into `compile:cjs` and `compile:esm` from two emit configs, in the shape `docs/wiki/practices/monorepo/structure/packages/contract.md` states.
- **A just-in-time package declares neither task.**

## The Exports Map Points at What the Consumer Reads
- **A compiled reusable package points `exports` into `dist/`, one subpath per module**, with each format's declarations under its own condition.
- **A just-in-time reusable package points `exports` at `src/`, one subpath per module**, as a just-in-time UI package does (`docs/wiki/practices/monorepo/structure/packages/ui/contract.md`).
- **A subpath whose subject is one file targets that file's output** (`./dist/esm/typeguards.js`), never a folder's `index` created only to hold it, per `docs/wiki/practices/code-quality/code-organization/modularization.md`.

## A Type-Only Subpath Carries No JavaScript
- **A package publishing generic types with no runtime (branded types, utility types, the ambient `declare const` a brand needs) publishes them from a subpath of their own**, from TypeScript source with no JavaScript beside it.
- **A consumer reaches a type-only subpath only with `import type`**, because any form that survives compilation fails to resolve at runtime.

Full rule: .rule-library/monorepo/structure/packages/reusable/contract.md
