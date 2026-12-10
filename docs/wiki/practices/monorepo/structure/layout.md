<!-- Rule-sync: 28b212caf78a -->

# Workspace Contents

This page argues why every package roots its sources at `src/` with its suite beside it, why that
directory is the package's own knowledge and never appears in a path outside it, and why a
workspace's root is left to manifests and configuration. Which TypeScript configuration a workspace
extends is [Workspace TypeScript Configuration](./typescript.md), and which manifest fields it
declares is [Workspace Manifest Fields](./manifests.md).

The inventory of every workspace is
[Reference → Codebase Index](../../../reference/codebase-index.md), generated from the manifests,
and this page does not restate it.

## Every Package Has a `src/`, and `tests/` Beside It

Every package (reusable, UI and tooling alike) puts its sources under `src/` and its suite under
`tests/`, beside `src/` and never inside it. The root is left to manifests, configs and the README:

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

The separation is not tidiness. A package's directory holds two kinds of file: what it ships, and
what exists to build, lint and test what it ships. Every tool that processes the first kind wants to
be pointed at it without the second: a compiler emitting `dist/`, a bundler compiling the package
from source, a coverage report deciding which files count, an `exports` map deciding what a consumer
may reach. With `src/`, each of them names one directory. Without it, each names a list of globs and
a list of exclusions, and the two lists drift: a config file lands in the emit, a spec is counted as
an uncovered source, or a module at the root is dead to the build because nobody added it to an
include.

`tests/` sits outside `src/` for the same reason, from the other side: a spec is not something the
package ships, so it does not belong in the directory whose whole meaning is "what ships". It
mirrors `src/` as closely as it can (the spec for `src/slots/overlap.ts` is
`tests/slots/overlap.test.ts`), so a reader goes from a module to its spec, and back, by swapping
the first path segment, and a module with no spec is visible as a gap in the mirror.

A spec is never compiled into the output, and the placement is what makes that free. The config a
package emits from includes `src/` and nothing else, so no spec, fixture or runner config reaches
`dist/` without anybody writing an exclusion for it. Specs beside their sources need the opposite: a
glob such as `**/*.test.ts` in every emit config, which holds until somebody names a spec
differently, and a consumer then installs test code. The package's `tsconfig.json` includes `tests/`
beside `src/`, so the editor and the type-aware linter check the suite under the sources' settings,
and the emit config includes `src/` alone; the two files and why they are never one is
[Workspace TypeScript Configuration](./typescript.md).

A tooling package follows the same layout although nothing compiles it. The reasons for `src/` and
`tests/` do not depend on a compiler: its coverage report, its `exports` map and its reader still
want the product apart from the configuration. A file it runs as a command is an entry folder under
a module's `scripts/` or `validation/`, which [Tooling Packages](./packages/tooling/contract.md)
states.

<!-- transitional: package-suite-relocation
     refresh: a package moves a suite out of src/ into its package-root tests/
     expires: no package keeps a tests directory under src, so every package suite sits beside it
     then: delete this region; the section above states the rule with nothing to add -->

> **Transitional.** Some packages still keep module-level `tests/` folders under `src/`, laid out
> before this rule.

Module-level `tests/` folders under `src/` are migration debt, never precedent: a new module in such
a package puts its suite in the package-root `tests/`. A new spec for a module whose suite is still
under `src/` joins it there, since a module never has its suite in two places
([Spec Placement](../../code-quality/testing/spec-placement.md) draws that boundary), and the
module's whole suite moves to the package root as one dedicated change.

<!-- /transitional -->

## An App Roots Where Its Framework Says

The workspaces that root their sources elsewhere are apps, and each does so because a tool owns the
name rather than by preference:

- A frontend declaring `@react-router/dev` uses `app/`, which React Router owns: `root.tsx`,
  `routes.ts` and the route modules all resolve from it.
- A harness has `tests/` and no sources at all; it is a suite, not a library.

Each of these roots is read from the manifest rather than listed, and checked rather than trusted:
`yarn workspaces:check` holds every workspace to the root its sub-type declares in
`tooling/monorepo/src/workspaces/taxonomy.mts`. No package roots elsewhere: a package has no
framework deciding where its sources go, so nothing earns one an exception.

## `src/` Is Internal to the Package

That a package keeps its sources in `src/` is the package's own knowledge, in the same way its file
names are. A consumer that writes `src` in a path has coupled itself to how the package is arranged
rather than to what it publishes, and the package can then no longer move a file without breaking
somebody. Three things follow, and each holds for every package:

- **`dist/` never contains `src`.** An emitting package compiles with `rootDir` at `src/`, so
  `src/slots/overlap.ts` emits to `dist/slots/overlap.js`, never `dist/src/slots/overlap.js`. A
  `dist/src/` is the sign that something outside `src/` was pulled into the program, which is the
  leak `src/` exists to prevent.
- **No `exports` key names `src`.** The key is what a consumer writes, so it is the public name:
  `./slots`, never `./src/slots`. The target an export resolves to may point into `./src/`, where
  the package is just-in-time (shipped as source for each consumer's bundler to compile), because
  the target is the package's own business and the consumer never sees it.
- **Nothing outside the package names its `src/`** in an import, a script or a configuration value.
  A module is reached by the package's name through its `exports` map, a command through a `bin`
  entry or the workspace's own script, and a shared config through an export. The one exception is
  the `@/*` alias a consumer declares so a just-in-time package compiles: it is the package's own
  alias, written by the shadcn CLI into files the consumer's bundler has to compile, and
  [Workspace Path Aliases](./path-aliases.md) draws its limit.

```typescript
// Correct: the package's name, resolved through its exports map.
import { RepoRoot } from '@tooling/lib/constants';

// Disallowed: a path into the package, which names src/ and skips the exports map.
import { RepoRoot } from '../../tooling/lib/src/constants.mts';
```

```json
// packages/scheduling/package.json
// Correct: the key is the public name, and only the target, which no consumer sees, names src/.
{
  "workspace": { "delivery": "just-in-time" },
  "exports": { "./slots": "./src/slots/index.ts" }
}
```

```json
// packages/scheduling/package.json
// Disallowed: the key publishes the directory name, so every consumer writes src in its import.
{
  "workspace": { "delivery": "just-in-time" },
  "exports": { "./src/slots": "./src/slots/index.ts" }
}
```

```json
// Correct: the root script runs the workspace's own script.
{ "workspaces:check": "yarn workspace @tooling/monorepo workspaces:check" }

// Disallowed: a root script that reaches into the package by path.
{ "workspaces:check": "node tooling/monorepo/src/workspaces/validation/validate-structure/exec.mts" }
```

The relative import is the form a reach into `src/` most often takes, because inside one repository
it works: the file is right there. What it costs is the `exports` map. A package reached by path
publishes every file it holds, whatever its manifest says, so the map stops describing the package's
surface and no check can hold a consumer to it.

Documentation citing where a file lives is the one place a `src/` path appears outside its package.
A path to a file is that file's location, and a reader has to be able to open it; that is a
different thing from a program depending on it.

## Every Workspace Carries Its Configuration at the Root

Every workspace carries `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its root,
and the root lint fan-outs, which run one script in every workspace, assume the two configs. Runner
configuration lives there too (`vitest.config.ts`, `playwright.config.ts`), which is what forces the
tsconfig split argued in [Workspace TypeScript Configuration](./typescript.md).

## What a New Workspace Declares

What a new workspace declares, and every surface outside it that lists workspaces by hand, is
[Adding a Workspace](../adding-a-workspace.md), where it sits beside the classification that decides
half of it. This page keeps only the layout of a workspace's own directory.
