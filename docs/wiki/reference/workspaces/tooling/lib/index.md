# @tooling/lib

`@tooling/lib` holds what every other tooling workspace reads and that depends on no workspace but
`@larder/node-lib`: the repository root, the tooling error hierarchy, the JSON and frontmatter
readers, the Claude hook payload readers, the validator runner, the filesystem, process and shell
helpers, the markdown-table, text-table and regular-expression helpers, the local-file test, and the
utility types the tooling workspaces share.

## Sections

This module has no pages beside its index, because each of its subjects fits in a paragraph. The
command-line argument parser lives in `@larder/node-lib`, whose
[Argument Parser](../../packages/node-library/cli.md) page describes it.

The workspace's primary information follows `## Content`.

## Content

It lives at `tooling/lib` and is a yarn workspace of the `tooling` sub-type, so it roots at `src/`,
ships what it holds rather than a build, and is consumed only while developing.

### What Belongs Here

This module describes what the package is, how it is structured, and how its pieces fit together.

### What Does Not

The neighboring subjects each have a page of their own:

| Not this                                     | It goes here instead                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The rule about where a tooling module goes   | [Tooling Packages](../../../../practices/monorepo/structure/packages/tooling/contract.md) |
| The workspace graph readers                  | [@tooling/monorepo](../monorepo/index.md)                                                 |
| The agent corpus readers                     | [@tooling/agents](../agents/index.md)                                                     |
| The session and local-verifying-mark ledgers | [@tooling/agents](../agents/index.md)                                                     |
| The touched-checkout ledger                  | [@tooling/github](../github/index.md)                                                     |
| Every module that runs `git` or `gh`         | [@tooling/github](../github/index.md)                                                     |
| The Prettier check and formatter             | [@tooling/prettier](../prettier/index.md)                                                 |
| The helpers a test runner config reads       | [@tooling/testing](../testing/index.md)                                                   |

## Commands

There is no build script. The package ships what it holds, and its consumers resolve the `.mts`
modules directly.

```bash
yarn workspace @tooling/lib test       # vitest; also: test:cov, test:integration
yarn workspace @tooling/lib lint
yarn workspace @tooling/lib typecheck
```

The script `lint` is the everyday entry point into a surface every workspace declares identically:
`format`, `lint:errors`, and the `eslint` and `prettier` scripts alongside it. What each one costs
and when to reach for it is [Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map declares one subpath per module, each named and pointing at its one file, so a
consumer names the module it wants and a module the map does not list cannot be imported. The
manifest holds the full list; an excerpt:

```json
{
  "exports": {
    "./entry": "./src/entry.mts",
    "./errors": "./src/errors/index.mts",
    "./markdown": "./src/markdown/index.mts",
    "./processes": "./src/processes.mts",
    "./regexp": "./src/regexp.mts"
  }
}
```

## Boundary

The package answers one question: what does a tooling module need that has no subject of its own? A
module belongs here when it meets three conditions. It would otherwise be copied into each workspace
that wants it, it reads no workspace's surface (no manifest, no rule tree, no tool's configuration),
and it knows no other workspace's subject.

The second condition is what keeps the package from becoming a junk drawer. A module that reads a
workspace's surface belongs to the workspace that owns that surface, as
[Tooling Packages](../../../../practices/monorepo/structure/packages/tooling/contract.md) states:

- **The workspace graph**: `@tooling/monorepo`
- **The agent corpus**: `@tooling/agents`
- **What a test runner config or a spec reads** (the worker cap, the coverage scope, the git
  isolation a suite runs under): `@tooling/testing`
- **A `git` or `gh` call**: `@tooling/github`
- **A tool it drives**: that tool's own workspace

The third condition keeps a reader here generic. A module of this package reads structured data from
a format (markdown, JSON, frontmatter, a shell command) or helps a process run, and it stays unaware
of what any other tooling workspace does with what it returns, as
[Tooling Models](../../../../practices/architecture/tooling-models.md) requires. A module that
declares any of these belongs to `@tooling/monorepo` instead:

| Not this                                                                         | It goes here instead       |
| -------------------------------------------------------------------------------- | -------------------------- |
| A rule's threshold or ceiling, or a table of kinds                               | `src/config/`              |
| A finding kind, a finding type or a verdict type                                 | The `types.mts` of a model |
| A scan, a comparison against a base, or a validation of any subject              | A method of a model        |
| A reader that says whether the structure it read is acceptable, as a check would | A method of a model        |

A module under `src/markdown/` belongs here when it returns only the structure of a markdown text:
its headings, sections, paragraphs, sentences, lists, tables and fences.

`constants.mts` is the case worth naming, because it looks like it reads something and does not: it
resolves the repository root from its own file location, which is a fact about where the module sits
rather than about anything in the tree.

Two things that look like they belong here are not this package's:

- **The ledgers the hooks keep**: sessions and local-verifying marks are the agent tooling's state,
  and they sit in `@tooling/agents`, while the touched-checkout ledger is a record of checkouts and
  sits in `@tooling/github`.
- **The Node floor**: it reads the root manifest's `engines.node`, so it sits in `@tooling/monorepo`
  as `@tooling/monorepo/node/floor`.

### Local Files Across the Validators

A local file is one a single machine keeps: its path carries the `.local.` marker, ends in `.local`
or sits under a `local` directory, and git ignores it and does not track it. `local-files.mts`
declares that test and the heading a validator prints local findings under, because the validators
of `@tooling/eslint`, `@tooling/prettier` and `@tooling/agents` all report those findings apart from
the ones that decide their exit status. `validator.mts` prints them under that heading and reads
them back out of a validator's output. The test takes git's answer as a function its caller passes,
so the package itself still runs no `git`.

## Source Layout

`src/` holds one module per concern at its root, each reached through its own subpath. Each
declaration's doc says what it does. One of those modules is `entry.mts`, reached as
`@tooling/lib/entry`, whose `runScript` is the call a command's entry file ends on.

### The Integer Readers

`integers.mts`, reached as `@tooling/lib/integers`, is the shared reader of an integer from a
command-line argument or an environment variable. It exports `positiveIntegerOf` and
`nonNegativeIntegerOf`, which return the number for a plain decimal and `null` for anything else.
Both refuse `1.0`, padded text, hexadecimal, exponents and leading zeros, since `Number` would
accept each of them.

### The Folders

Several folders hold a concern that spans more than one file:

```text
tooling/lib/
├── src/
│   ├── errors/   # the ToolingError every tooling error extends, and Result re-exported
│   ├── markdown/ # a markdown text read as fences, block starts and tables
│   └── shell/    # a shell command read as statements and tokens, and the commands they run
└── tests/        # the suite, mirroring src/
```

## Consumers

The tooling workspaces its `workspace.dependents` lists import this package by module name:

```typescript
// Correct: the subpath names the module, and the exports map resolves it to src/.
import { RepoRoot } from '@tooling/lib/constants';

// Disallowed: a relative path into the package, which breaks when either file moves.
import { RepoRoot } from '../../tooling/lib/src/constants.mts';
```

The package's sources import no workspace but `@larder/node-lib`, which imports none, so everything
else can still depend on it.

Its other workspace dependencies are all development ones: the three every workspace takes,
`@tooling/eslint`, `@tooling/prettier` and `@tooling/tsconfig`, and `@tooling/testing`, whose worker
cap, coverage scope, coverage hints and git isolation its runner config reads. `@tooling/eslint` and
`@tooling/prettier` each depend on this package in turn. Those cycles run through the manifest's
scripts and the configuration files at the package root, never through a module under `src/`.
