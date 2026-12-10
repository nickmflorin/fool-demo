---
description:
  "A workspace's tsconfig.json compiles everything internal to it, sources and suite alike, and
  never emits; a package that emits does so from a separate tsconfig.build.json and
  tsconfig.build.esm.json over src/ alone, and each extends one shared base"
paths:
  - '**/tsconfig*.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.config']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/typescript.md -->

# Workspace TypeScript Configuration

This rule governs which TypeScript configuration a workspace extends and how its compile surface is
kept apart from its emit surface. What the workspace's directory holds is
`docs/wiki/practices/monorepo/structure/layout.md`, and the descriptive account of the shared
configs is `docs/wiki/reference/monorepo/structure/typescript.md`.

## Every tsconfig Extends a Shared Base

`@tooling/tsconfig` publishes the shared configs below.

- **Each of a workspace's configs extends exactly one of the shared configs, or a sibling config
  that does, rather than restating a baseline.**
- **`tsconfig.base.json` is extended directly only by a bundler-resolved suite.**
- **A tooling workspace's `tsconfig.json` extends `tsconfig.tooling.json`.**
- **Any other Node workspace's `tsconfig.json` extends `tsconfig.node.json`.**
- **A Node app's `tsconfig.build.json`, the emit surface, extends `tsconfig.node.build.json`.**
- **A package's `tsconfig.build.json`, the emit surface, extends `tsconfig.package.json`.**
- **Browser code a bundler emits, where tsc only typechecks, extends `tsconfig.react-app.json`.**

| Shared config              | Extend it for                                           | What it supplies                                                                     |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `tsconfig.base.json`       | Nothing directly, except a bundler-resolved suite       | `target ES2023`, `strict`, `noEmit`, `skipLibCheck`, `isolatedModules`, the excludes |
| `tsconfig.node.json`       | A Node workspace's `tsconfig.json`, tooling's excepted  | `module`/`moduleResolution` `nodenext`, `types: ["node"]`                            |
| `tsconfig.tooling.json`    | A tooling workspace's `tsconfig.json`                   | `tsconfig.node.json` and `erasableSyntaxOnly`, since Node strips its types           |
| `tsconfig.node.build.json` | A Node app's `tsconfig.build.json`, the emit surface    | The emit switched on, `src/` → `dist/`, the specs left out                           |
| `tsconfig.package.json`    | A package's `tsconfig.build.json`, the emit surface     | The emit switched on, `composite`, declarations and maps, `src/` → `dist/`           |
| `tsconfig.react-app.json`  | Browser code a bundler emits, where tsc only typechecks | DOM libs, `module ES2022`, `moduleResolution bundler`, `jsx`                         |

- **Add `"@tooling/tsconfig": "workspace:*"` to the workspace's `devDependencies` and keep each
  local file to `extends` plus genuinely local settings.**
- **A setting that would help other workspaces is promoted into the shared config instead of copied
  into a second one.**

## `tsconfig.json` Compiles Everything Internal to the Workspace, and Never Emits

- **A workspace's `tsconfig.json` is the compile surface: it includes every TypeScript file internal
  to the workspace (its sources, its suite, and the runner and tool configs at its root) under one
  set of settings, and it never emits.**

```json
// Correct, a package's tsconfig.json: sources, suite and runner config, one project, no emit.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "paths": { "~/*": ["./src/*"] },
    "types": ["node"]
  },
  "include": ["src/**/*", "tests/**/*", "vitest.config.mts"]
}
```

```json
// Disallowed, the same tsconfig.json: the suite and the runner config are in no project, so the
// type-aware linter refuses every spec.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "paths": { "~/*": ["./src/*"] },
    "types": ["node"]
  },
  "include": ["src/**/*"]
}
```

- **A `tests/` directory never carries a `tsconfig.json` of its own.**

`yarn workspaces:check` resolves each workspace's `tsconfig.json` through everything it extends and
refuses one that emits, and it holds every `tsconfig*.json` at the workspace's root or one directory
below to extending a shared base or a sibling config that does.

## A Package That Emits Does So From a Separate Config Over `src/` Alone

- **The emit surface is two files: `tsconfig.build.json`, extending `tsconfig.package.json` and
  emitting CommonJS to `dist/cjs`, and `tsconfig.build.esm.json`, extending the first and emitting
  ES modules to `dist/esm`.**

The shared package config includes `src/` and nothing else, so no spec, fixture or config reaches
`dist/`.

- **Both halves are required, because a compiled package emits both formats,** per
  `docs/wiki/practices/monorepo/structure/packages/contract.md`.

```json
// Correct, a package's tsconfig.build.json: the emit, and only the emit.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "outDir": "dist/cjs",
    "paths": { "~/*": ["./src/*"] }
  }
}
```

```json
// Disallowed: one config doing both. Either the suite is in no project, or it is in the emit.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json"
}
```

```json
// Correct, a package's tsconfig.build.esm.json: the ES-module half, overriding the module
// settings the node base would otherwise resolve as nodenext, which emits CommonJS whatever the
// outDir says.
{
  "extends": "./tsconfig.build.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "outDir": "dist/esm"
  }
}
```

```json
// Disallowed, the same tsconfig.build.esm.json: the module settings stay nodenext, so the files
// emitted to dist/esm are CommonJS.
{
  "extends": "./tsconfig.build.json",
  "compilerOptions": {
    "outDir": "dist/esm"
  }
}
```

- **The two files are always separate, however small either is.**
- **A `compile` script points at the emit config and never at `tsconfig.json`.**
- **An app that emits (a service, a worker) splits the same way, with its emit config extending
  `tsconfig.node.build.json` rather than `tsconfig.package.json`.**

```json
// Correct, a service's tsconfig.build.json: the shared app base carries every emit setting.
{
  "extends": "@tooling/tsconfig/tsconfig.node.build.json"
}
```

```json
// Disallowed: the service restates the output paths and the spec exclusion the shared app base
// already carries, so a change to either is made once per app rather than once.
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "noEmit": false, "outDir": "dist", "rootDir": "src" },
  "include": ["src/**/*.ts"],
  "exclude": ["dist", "node_modules", "src/**/*.test.ts"]
}
```

- **Copy the shapes above rather than inventing a variant.**
