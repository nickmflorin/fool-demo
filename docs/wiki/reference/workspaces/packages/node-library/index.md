# @larder/node-lib

`@larder/node-lib` is the Node-only library that the `larder` command-line tool and the tooling
workspaces that run commands share: the command-line seams and argument parser, the caught-error
readers and the `Result` type, the styled console output and the registry factory. It lives at
`packages/node-library`, is a yarn workspace, and has no compile step: its `exports` map points at
the `.mts` sources, and Node runs them directly.

## Sections

1. [Argument Parser](./cli.md): the `@larder/node-lib/cli` module that parses a script's arguments
   with commander

## Content

This module is the package's reference: what it holds, who may depend on it and how its sources are
arranged.

### What Belongs Here

This module describes what the package is, what it may hold, and who consumes it.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                 | It goes here instead                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| A convention its code must follow        | [practices/](../../../../practices/index.md)                                                |
| The rule governing what it may depend on | [Dependency Direction](../../../../practices/monorepo/dependencies/dependency-direction.md) |

## Stack

The package is TypeScript in `.mts` files, tested with Vitest and measured with the Istanbul
coverage provider. Its runtime dependencies are `commander` and `@commander-js/extra-typings`, which
only `cli/` imports.

## Commands

The package has no build or compile script, because nothing is emitted:

```bash
yarn workspace @larder/node-lib test        # vitest; also: test:cov
yarn workspace @larder/node-lib typecheck
yarn workspace @larder/node-lib eslint
yarn workspace @larder/node-lib lint        # eslint, then the Prettier check
```

What each script a workspace declares costs is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map declares one subpath per module, and a module the map does not list cannot be
imported:

- **`./cli`**: the argument parser and the command-line seams, which [Argument Parser](./cli.md)
  describes
- **`./errors`**: `messageOf` and `errorCodeOf`, which read the message and the Node system error
  code a caught value carries, and the `Result` type a function with an expected failure returns
- **`./output/stdout`**: the `stdout` writer, which styles and marks each line by its role and
  writes error and warning lines to `stderr` and every other line to `stdout`
- **`./registry`**: `defineRegistry`, which builds a registry over a set of identifiers and one
  entry for each, and the types that describe a registry

## Boundary

A module belongs here when it runs only under Node, a product workspace's script and a tooling
workspace both need it, and it reads nothing about the repository: no manifest, no rule tree, no
tool's configuration and no process it would have to spawn. A helper only tooling reads belongs to
`@tooling/lib`, and one that reads the workspace graph to `@tooling/monorepo`.

Every module imports nothing but Node's built-ins, its siblings and the commander packages `cli/`
declares, and `src/errors.mts` and `src/registry.mts` import nothing at all. The modules import one
another by `.mts` specifier, so a tsconfig that includes a script importing them sets
`allowImportingTsExtensions`.

## Source Layout

`src/` holds one module per concern at its root, each reached through a subpath named for the file.
A module only its siblings read takes no subpath.

```text
packages/node-library/
├── src/
│   ├── cli/      # a command-line argument array parsed against a commander Command
│   └── output/   # the styled writer, and the roles a line can carry
└── tests/        # the suite, mirroring src/
```

## Consumers

The workspaces its `workspace.dependents` lists import it by subpath: the `larder` command-line
tool, and the tooling workspaces `@tooling/agents`, `@tooling/cspell`, `@tooling/docs`,
`@tooling/github`, `@tooling/lib` and `@tooling/monorepo`.

```typescript
// Correct: the subpath names the module, and the exports map resolves it to src/.
import { messageOf } from '@larder/node-lib/errors';

// Disallowed: a relative path into the package, which names its src/ and skips the exports map.
import { messageOf } from '../../packages/node-library/src/errors.mts';
```

The one exception is `tooling/monorepo/src/config/hooks.mts`, which runs before a checkout has an
install and so imports `src/registry.mts` by relative path. `larder/no-relative-workspace-crossing`
records that edge among its pre-install exceptions, in
`tooling/eslint/src/plugins/larder/rules/import-boundaries/bootstrap-edges.mjs`.
