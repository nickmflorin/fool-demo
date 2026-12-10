# @tooling/monorepo

`@tooling/monorepo` holds the workspace graph the repository's own tooling reads: the taxonomy, the
manifest reader, the structure validators and the Node floor.

## Sections

1. [Commands](./commands.md): what sits behind each command whose behavior reaches past its name,
   from the dev server guard to the CI superset check

## Content

`@tooling/monorepo` lives at `tooling/monorepo` and is a yarn workspace of the `tooling` sub-type,
so it roots at `src/`, ships what it holds rather than a build, and is consumed only while
developing.

### What Belongs Here

This module describes what the package is, how it is structured, and how its pieces fit together.

### What Does Not

The neighboring subjects each have a page of their own:

| Not this                                    | It goes here instead                                            |
| ------------------------------------------- | --------------------------------------------------------------- |
| The rules the validators enforce            | [structure/](../../../../practices/monorepo/structure/index.md) |
| The generators and validators of docs pages | [@tooling/docs](../docs/index.md)                               |
| What every tooling module reads             | [@tooling/lib](../lib/index.md)                                 |
| The agent corpus readers                    | [@tooling/agents](../agents/index.md)                           |

## Commands

The package has no build script, because it ships what it holds. Each command is the `exec.mts` of
one entry folder behind a workspace script of the same name. The commands with a root script are run
through it, and the rest are run through `yarn workspace @tooling/monorepo <name>`. These commands
have a root script:

```bash
yarn workspaces:check           # every workspace against the structure rules
yarn libs:check                 # every consumed compiled library has a current dist
yarn libs:compile               # compile the consumed libraries that are unbuilt, stale or downstream
yarn libs:compile:fast          # the same selection, through each library's compile:fast script
yarn images:check               # every image and deploy trigger carries its workspace dependencies
yarn ci:check                   # every check script a manifest declares is run by a workflow
```

The generators and validators that read the workspace graph but check or write a page under `docs/`
are [@tooling/docs](../docs/index.md)'s, and the one that reads the rule library is
[@tooling/agents](../agents/index.md)'s.

The commands with no root script run through the workspace:

```bash
yarn workspace @tooling/monorepo workspaces:ids     # regenerate WorkspaceId from the root manifest
yarn workspace @tooling/monorepo claude:ids         # regenerate RuleId, SkillId and AgentId from the tracked files
yarn workspace @tooling/monorepo node:check         # the running Node against the engines floor
yarn workspace @tooling/monorepo deploy:paths:check # the bridge gate's _API_PATHS_REGEX against the api trigger
yarn workspace @tooling/monorepo dev:guard api nest start --watch  # one dev server per app
yarn workspace @tooling/monorepo env:ensure api --scaffold  # a workspace has its .env, or the fix
```

What sits behind the commands whose behavior reaches past their one-line comments, such as the dev
server guard and the library compile, is [Commands](./commands.md).

### The Package's Own Checks

The package's own suite, lint and typecheck run through its workspace scripts:

```bash
yarn workspace @tooling/monorepo test       # vitest; also: test:cov, test:integration
yarn workspace @tooling/monorepo lint
yarn workspace @tooling/monorepo typecheck
```

`test:integration` runs `vitest run --config vitest.integration.config.mts` over the specs named
`*.integration.test.mts`, which the unit config excludes. Two groups of specs live there: the dev
server guard's `guard-dev-server` and `supervise-dev-server` specs, which start real processes and
listen on Unix sockets, and
`tests/model/repository/compilation/library-compilation.integration.test.mts`, which runs the real
`tsc -b` as a process.

The script `lint` is the everyday entry point into a surface every workspace declares identically:
`format`, `lint:errors` and the `eslint` scripts alongside it. What each one costs and when to reach
for it is [Workspace Scripts](../../../monorepo/structure/scripts.md).

## Boundary

A module belongs here on either of two grounds. The first is that it is a model, or logic
characteristic of a model: `src/model/` is the home of every model the tooling workspaces read
through, and of whatever reads, derives or decides something about the repository's data, whichever
workspace's command, hook or validator asks.
[Tooling Models](../../../../practices/architecture/tooling-models.md) sets that out. The second is
that what it **reads** is the workspace graph (the manifests, the taxonomy, the dependents graph)
and what it checks or writes is not a page under `docs/`. Five kinds of module that look like they
belong here go elsewhere:

| Not this                                                                     | It goes here instead                      |
| ---------------------------------------------------------------------------- | ----------------------------------------- |
| The entry point and flow of a generator or validator of a page under `docs/` | `@tooling/docs`                           |
| The entry point, hook handler or flow of a check over the agent corpus       | `@tooling/agents`                         |
| A generic reader or helper that knows no workspace's subject                 | `@tooling/lib`                            |
| A module that drives one tool                                                | That tool's package, `@tooling/eslint`    |
| An operational script                                                        | The workspace whose system it operates on |

The first row is what puts the codebase index generator, the sub-type table check and the
workspace-page script check in `@tooling/docs` although each reads the manifests. Those modules
import this package's readers by name, so the graph is still read in one place; what moves out is
only the step that writes or compares a page. That keeps the layering one-directional: this package
sits below `@tooling/docs` and `@tooling/agents`, and imports neither.

## Source Layout

```text
tooling/monorepo/
├── src/
│   ├── ci/             # the CI workflow, its images and its triggers
│   │   └── validation/ # a check that holds a workflow, an image or a trigger to the manifests
│   ├── claude/         # the Claude Code identifier modules and their generator
│   │   └── scripts/    # the generator
│   ├── config/         # every registry and table the tooling workspaces read
│   ├── dev-server/     # refusing a second dev server on a held port
│   │   └── scripts/    # the guard a dev script runs its server through
│   ├── env/            # a workspace's .env file
│   │   └── scripts/    # the check a dev start runs before it boots, and the scaffold
│   ├── errors/         # the git, workspace, key-collision and resolution errors
│   ├── imports/        # the static imports of a file, and an edit that rewrites only a specifier
│   ├── journal/        # which pages are design documents and design records
│   ├── markdown/       # the file trees and repository paths a markdown page draws and names
│   ├── model/          # every model the tooling workspaces read through, and the logic
│   │                   # characteristic of one
│   ├── node/           # the Node version floor
│   │   └── validation/ # the floor check the root postinstall runs
│   ├── rules/          # where each rule's pages sit, from its stem
│   ├── source/         # a source file's text read as tokens, statements and the kind of change an edit made
│   └── workspaces/     # the taxonomy and the dependents graph
│       ├── scripts/    # a command that writes from the graph: the identifiers, the library compile
│       └── validation/ # a check over the graph: the structure rules, the compiled libraries
└── tests/              # the suite, mirroring src/
```

`src/` is laid out by module, and each command is an entry folder under its module's `scripts/` or
`validation/`: an `exec.mts` that runs, beside a `main.mts` that holds the logic wherever the
command exports any, and the files it splits into.

A module's `index.mts` is the one file another module imports, so `model/index.mts` is where the
repository, its workspaces and their manifests are reached, and `workspaces/index.mts` where the
taxonomy and the dependents graph are. The entry points a reader starts from are `model/index.mts`
for the graph and `config/monorepo.mts` for the vocabulary, which `workspaces/taxonomy.mts` parses
manifests against.

A new check is an entry folder under the module of its subject, behind a workspace script.
`config/extensions.mts` holds the file-kind predicates every tooling workspace classifies a path by.

## Consumers

Several consumers reach the package, each by the surface it needs:

- **`yarn.config.cjs`**: requires the taxonomy's declaration through the package's
  `config/workspaces` key, which Node loads with its types stripped.
- **The root check scripts**: invoke the validators.
- **The api and the item evaluation CLI**: the api's build, start and typecheck scripts and the
  CLI's typecheck run its `libs:check` through `yarn workspace`.
- **The api's start scripts and the frontends' `dev` scripts**: run their dev servers through its
  `dev:guard`.
- **The api's `start:dev` and `env:scaffold`**: run its `env:ensure`.
- **`@tooling/docs` and `@tooling/agents`**: import its manifest reader and taxonomy, and
  `@tooling/agents` its GitHub review and tool-call models.
- **`@tooling/prettier`**: reads the workspace paths through its `Repository` model, so a root run
  leaves out every file a workspace's own run reaches.
- **The SessionStart hook, the local-verifying skill and the worktree seed script**: import its Node
  floor.
- **`@tooling/eslint` and `@tooling/github`**: depend on it, for the internal scopes and the
  `dependents` parser `@tooling/eslint` reads, and for the registries `@tooling/github` reads before
  an install and the GitHub tool-call models its hooks read.

The package itself depends at runtime on `@tooling/lib`.
