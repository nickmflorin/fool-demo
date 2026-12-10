# @tooling/prettier

`@tooling/prettier` holds the repository's Prettier runners: the whole-directory and changed-files
commands every manifest's Prettier scripts run, and the checkout-aware formatter the hooks and
agents write through. Beside them sits the in-process markdown formatter generated pages are laid
out with.

## Sections

This module has no child pages. The package is documented in this index.

## Content

`@tooling/prettier` lives at `tooling/prettier` and is a yarn workspace of the `tooling` sub-type,
so it roots at `src/`, ships its `.mts` modules rather than a build, and is consumed only while
developing.

### What Belongs Here

This module describes what the package holds, how its commands resolve the files and the binary they
run against, and which consumers reach each one.

### What Does Not

The neighboring subjects the package reads or answers to have pages of their own:

| Not this                                             | It goes here instead                                              |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| The formatting rules and the single config           | [Prettier](../../../../practices/monorepo/guardrails/prettier.md) |
| The `prettier` and `prettier:format` script shape    | [Workspace Scripts](../../../monorepo/structure/scripts.md)       |
| The checkout, changed-file and local-file primitives | [@tooling/github](../github/index.md)                             |
| The repository-root and binary-path primitives       | [@tooling/lib](../lib/index.md)                                   |

## Commands

There is no build script. Node runs the `.mts` modules directly, and the manifest publishes the
commands as bins, so any workspace that declares the package runs them by name:

```json
{
  "bin": {
    "prettier-all": "./src/scripts/prettier-all.mts",
    "prettier-changed": "./src/scripts/prettier-changed.mts",
    "prettier-write": "./src/scripts/prettier-write.mts"
  }
}
```

The package declares the shared surface every workspace declares, plus `test`, `test:cov`,
`test:integration` and `typecheck`:

```bash
yarn workspace @tooling/prettier test       # vitest; also: test:cov, test:integration
yarn workspace @tooling/prettier lint
yarn workspace @tooling/prettier typecheck
```

Its Prettier scripts run `node src/scripts/prettier-all.mts` and
`node src/scripts/prettier-changed.mts`, with `--write` on the `:format` scripts and `--cache` on
the `:cached` ones, rather than the bins, because a workspace is not linked as its own dependency.
What each shared script costs and when to reach for it is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

Each of the three bin files ends in `if (import.meta.main) { await runScript(...) }`, where
`runScript` is the helper of `@tooling/lib/entry`. The helper passes the command's main function the
process's arguments and working directory and sets `process.exitCode` from the status it returns, so
importing a bin file runs nothing. The unit suite proves that wiring in process, in
`tooling/lib/tests/entry.test.mts`, and spawns no `node` child for it.

### The Check Commands

`prettier-all` checks every file git would carry under the directory it runs in and every local file
beneath it: a file git ignores and does not track whose name, or the name of a directory above it,
holds `.local.`, ends in `.local` or is `local`. A workspace's `prettier` script checks that
workspace and the root's checks the whole repository, and a gitignored file that is not a local file
is never read. `prettier-changed` checks only the files the branch changed under that directory:

```json
{ "scripts": { "prettier": "prettier-all", "prettier:changed": "prettier-changed" } }
```

Why a full run takes its files from git rather than walking the filesystem is
[Prettier](../../../../practices/monorepo/guardrails/prettier.md).

#### The Options

Each of the two commands takes three options:

- **`--write`**: rewrites the files rather than reporting them, and the `:format` scripts pass it
- **`--cache`**: caches each file's result by its content, and the `:cached` scripts pass it
- **`--outside-workspaces`**: leaves out every file under a workspace, and the root's
  `prettier:root*` scripts pass it

A cached run keeps its cache in the directory the command runs from, as `.prettiercache`, which is
gitignored beside `.eslintcache`.

#### How a Run Resolves

`prettier-changed` takes its list from `branchChangedFiles` in `@tooling/github/git/changes`.

Both commands run through `runPrettier` in `src/run-prettier.mts`. It resolves the one Prettier
binary and both `--ignore-path` files from the repository root, so a workspace invocation reads the
same configuration the root invocation does. It then sorts Prettier's findings into committed files,
which decide the exit status, and local files, which are reported and never fail.

### The Write Command

`prettier-write` formats the files it is given, each from inside the checkout that holds it:

```bash
prettier-write services/api/src/main.ts .claude/worktrees/roster-cleanup/README.md
```

Prettier takes its ignore file from the directory it starts in, and the root `.prettierignore` lists
`.claude/worktrees/`, so a plain run from the main checkout skips every worktree file while
reporting success. The command groups its arguments by checkout and runs one Prettier per group from
that group's root, and it refuses a file outside every checkout of this repository rather than
format it against a configuration the repository does not own. How it resolves the binary is
documented on `WriteInCheckoutOptions` in `src/prettier-write.mts`, and what it exits with on
`formatFiles` in `src/scripts/prettier-write.mts`.

## Boundary

The package owns running Prettier and nothing about how Prettier formats. The formatting parameters,
the ignore files and the rule that one root config governs every file are
[Prettier](../../../../practices/monorepo/guardrails/prettier.md); the shape of each manifest's
`prettier` and `prettier:format` scripts is
[Workspace Scripts](../../../monorepo/structure/scripts.md). Which checkout a path belongs to, which
files a branch changed, and which paths are local files, are `@tooling/github/checkouts/roots`,
`@tooling/github/git/changes` and `@tooling/github/git/files`, which this package reads and does not
restate.

### Why It Is a Workspace

The package is a workspace rather than a plain directory under `tooling/` for three reasons, each of
which a caller observes:

1. **A consumer imports it by name.** The check runner's Prettier check imports
   `@tooling/prettier/prettier-write`, where a plain directory would leave it a relative path into
   another tree.
2. **Every manifest runs it from its own depth.** Every other workspace's Prettier scripts run the
   `prettier-all` and `prettier-changed` bins, the same text at every depth, where a plain directory
   leaves every manifest carrying a relative path that differs by how deep the workspace sits.
3. **It has a test and typecheck boundary of its own.** Its suite runs at the 100% coverage bar
   under its own Vitest config, and its `typecheck` covers its modules alone.

## Source Layout

```text
tooling/prettier/
├── src/
│   └── scripts/   # the bins' entry points
└── tests/
    └── scripts/   # mirrors src/scripts/
```

A module a bin and another caller both use sits at the root of `src/`, and a file that exists only
to be run as a bin sits in `src/scripts/`. A reader starts from the entry points in `src/scripts/`,
one per bin, and from `run-prettier.mts`, `prettier-write.mts` and `format-markdown.mts` at the root
of `src/`.

`src/prettier-write.mts` sits outside `src/scripts/` because the command and the check runner's
Prettier check, which formats after an edit, at `Stop` and at a commit, both call it. That check
lives in `@tooling/agents` and imports it by name:

```typescript
// tooling/agents/src/checks/families/prettier.mts

// Correct: the exports map resolves the subpath to src/prettier-write.mts.
import { writeInCheckout } from '@tooling/prettier/prettier-write';

// Disallowed: a relative path into another workspace's tree, which breaks when either one moves.
import { writeInCheckout } from '../../../../prettier/src/prettier-write.mts';
```

`src/format-markdown.mts` is the third way in, and the one that spawns no binary. A generator that
renders a markdown page awaits `formatMarkdown(text)`, which resolves `.prettierrc.yaml` at the
repository root and formats the text through Prettier's own API with the markdown parser, so the
page it writes is byte-identical to what a formatting run would leave.
`@tooling/docs/generated-page` and the Copilot mirror generator in `@tooling/agents` both format
through it.

## Consumers

Several kinds of consumer reach the package:

- **Every other workspace's Prettier scripts and the root's**: run `prettier-all` and
  `prettier-changed`. Each of those workspaces declares this package so the bins are linked for it,
  as a devDependency, or in `dependencies` where its code imports the package.
- **This package's own Prettier scripts**: run the bins' files by path.
- **The `tooling/agents/src/checks/families/prettier.mts` check**: imports `writeInCheckout`, and a
  person or an agent formats files by hand with `prettier-write`.
- **`@tooling/docs` and `@tooling/agents`**: import `formatMarkdown`, and each declares this package
  in its `dependencies` for it.

### Dependency Cycles

Every workspace this package declares also devDepends on it for its own `prettier` script:
`@tooling/lib`, `@tooling/github` and `@tooling/monorepo`, which its modules import, and
`@tooling/eslint`, `@tooling/testing` and `@tooling/tsconfig`, which its lint, test and type
configurations read. Each of those cycles runs through the other workspace's manifest script, and no
module under that workspace's `src/` imports this package.
