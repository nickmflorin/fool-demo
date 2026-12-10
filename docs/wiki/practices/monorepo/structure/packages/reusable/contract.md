<!-- Rule-sync: 4f2640713630 -->

# Reusable Packages

This page argues what a reusable package declares, why it is just-in-time or compiled and never
both, why a compiled one emits through `compile` while `build` is reserved for an app, and why the
exports map points at whichever of `src/` or `dist/` its delivery model reads. This page's rule does
not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

A **reusable package** holds logic other workspaces import, with no UI and no development-only role.
What it shares with every package is [packages/](../index.md).

## What a Reusable Package Declares

A reusable package changes five surfaces of the shape every workspace carries:

| Surface      | A reusable package declares                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| tsconfig     | `tsconfig.node.json` for `tsconfig.json`; `tsconfig.package.json` for the emit config, where it emits |
| Sources root | `src/`                                                                                                |
| Producing    | `compile` where compiled, and nothing where just-in-time. Never `build`                               |
| `exports`    | One subpath per module, over `dist/` where compiled and over `src/` where just-in-time                |
| Deployment   | None. It reaches production inside whatever imports it                                                |

## A Reusable Package Is Just-in-Time or Compiled

A reusable package is one of the two delivery models [The Package Contract](../contract.md) defines,
and the choice decides its producing task, its `exports` and its tsconfig base together, so it is
made once, when the package is created.

Neither is the default, and being reusable does not oblige a package to be compiled.
[Reference → The Workspace Model](../../../../../reference/monorepo/structure/taxonomy.md) weighs
the two. The package declares its choice as `workspace.delivery` in its manifest, and
[The Package Contract](../contract.md) holds its scripts and `exports` to the declaration.

## A Package That Emits Does So Through `compile`, Always to `dist/`

The two producing tasks are reserved, and what the workspace is decides which one it may declare:

- **`build`** belongs to an app. It produces a deployable unit: a server bundle, a client bundle, an
  image's contents. A package never declares it.
- **`compile`** belongs to a package that emits to an output directory other workspaces import. It
  runs TypeScript's emit, and the directory it emits to is always `dist/`.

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

The split follows the one the taxonomy is built on. An app stands alone and a package is consumed,
so the question a script name answers is which of those two things just happened: `build` says a
unit is ready to ship, and `compile` says a dependency is ready to be imported. A fan-out needs
exactly that answer from the name. `yarn build` reaching only what deploys, and a compile step
reaching only what has to exist before anything downstream typechecks, are both statements about the
workspace graph, and they hold only while neither name crosses the line.

`compile` runs both halves of the emit. A compiled package emits ES modules and CommonJS, always,
split into `compile:cjs` and `compile:esm` from two emit configs, in the shape
[The Package Contract](../contract.md) states and argues: which module system loads a package is the
consumer's choice rather than the package's, so an emit carrying one format is a bet on every
consumer being on the same side, and it is lost the first time one is not. `yarn workspaces:check`
refuses a package emitting one format, so there is no second shape to copy.

The requirement to emit through `compile` reaches a compiled package and no other. A just-in-time
package (a reusable or [UI package](../ui/contract.md) that chose to be, or any
[tooling package](../tooling/contract.md)) produces nothing, so it declares neither task and nothing
asks it to. "Package" is the type a manifest declares, never the `packages/` directory: a service or
a frontend is an app wherever it sits, `packages/` included, and its `build` is correct.

`yarn workspaces:check` refuses a producing task the sub-type does not admit, read from
`tooling/monorepo/src/workspaces/taxonomy.mts`.

## The Exports Map Points at What the Consumer Reads

A compiled reusable package is built before it is consumed, so its `exports` point into `dist/`
rather than into `src/`, with one subpath per module and each format's declarations under its own
condition.

A root `.` entry may sit beside the subpaths. A [UI package](../ui/contract.md) declares none,
because every application compiles it from source and would pay for each re-export a root barrel
names. A reusable package's consumers include services and scripts that never reach a bundle, where
importing through a barrel costs nothing at runtime. A module that does reach the browser is still
held to the narrowest subpath by
[Browser Bundle Imports](../../../../code-quality/code-organization/browser-bundle-imports.md), so
the root entry adds a convenience for one kind of consumer without lifting the bundle rule from the
other:

```json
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
```

A subpath whose subject is a single file targets that file's output, because a folder created only
to hold one file behind an `index` is the shape
[Modularization](../../../../code-quality/code-organization/modularization.md) rules out:

```json
// Correct: the subject is one file, so the subpath targets its output.
{
  "exports": {
    "./typeguards": {
      "import": {
        "types": "./dist/esm/typeguards.d.ts",
        "default": "./dist/esm/typeguards.js"
      },
      "require": {
        "types": "./dist/cjs/typeguards.d.ts",
        "default": "./dist/cjs/typeguards.js"
      }
    }
  }
}

// Disallowed: a folder and an index exist only to hold the one file behind the subpath.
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
```

A just-in-time reusable package points its exports at `src/` instead, one subpath per module, the
way a just-in-time [UI package](../ui/contract.md) does:

```json
{
  "exports": {
    "./typeguards": "./src/typeguards/index.ts"
  }
}
```

Which of the two a package is decides its `exports`, its tsconfig base and whether it declares a
producing task at all (three coupled answers), so it is settled when the package is created rather
than discovered when the first consumer fails to resolve it. The failure is quiet in both
directions: a compiled package exporting `src/` hands raw TypeScript to a consumer with no compiler
configured to read it, and a just-in-time package exporting `dist/` is stale for every consumer the
moment its source changes, until someone runs a build nobody knew was required.

## A Type-Only Subpath Carries No JavaScript

A package publishing generic types with no runtime (branded types, utility types, the ambient
`declare const` a brand needs) publishes them from a subpath of their own, from TypeScript source
with no JavaScript beside it. Its `types` condition names the source, and no condition names
JavaScript, even in a compiled package whose other subpaths point into `dist/`:

```json
{
  "exports": {
    "./types": { "types": "./src/types/index.ts" }
  }
}
```

A consumer reaches it only with `import type`. Any form that survives compilation fails to resolve
at runtime, because there is no emitted module behind the subpath at all. The failure is sharper
than it sounds, since the import compiles, the types check, and the error arrives when something
runs.
