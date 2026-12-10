# Workspace Scripts

This page is the glossary of the monorepo's script surface: what each script is called, what it
does, and whether it belongs at the root, in a workspace, or in both. The naming is uniform on
purpose: a script with the same name means the same thing everywhere, so `yarn eslint` behaves
identically whether it runs from the repo root or from inside `services/api`, differing only in what
it covers.

The page documents the formatting, lint and test script vocabularies. The `build` and `typecheck`
vocabularies are still per-workspace improvisations, and they join this page when the uniform task
vocabulary lands. A root script that names one specific tool rather than belonging to a vocabulary —
`context-budget:report`, `rules:check` — is in [Root Scripts](../../scripts/index.md) instead.

Formatting runs through **both engines**: `eslint --fix` owns code files (running Prettier's layout
pass internally via `eslint-plugin-prettier`, plus the ordering, comment and structural fixes
Prettier does not do), and Prettier runs directly for the files ESLint does not fix (markdown and
stylesheets wholly; JSON and YAML for layout, while the json/yml lint modules check their
correctness). Every composite script on this page reflects that pairing: `format` is both fixers,
`lint` is both checks.

## The Two Levels

Every script in the repo sits at one of two levels, and the distinction is what the rest of this
page turns on:

| Level         | Lives in                         | Covers                                                                                                                                         |
| ------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Root**      | the repo's own `package.json`    | the whole repository, or only its non-workspace files — the script's name says which, per [Root Scripts](#root-scripts-two-scopes-named-apart) |
| **Workspace** | a workspace's own `package.json` | that workspace's directory and nothing outside it                                                                                              |

A root script is not automatically a fan-out over workspace scripts. Some are — `yarn eslint` from
the root is the root's own scope plus `yarn workspaces foreach … run eslint`, one child process per
workspace — and some run one logical pass across everything, which is what the Prettier scripts do.
Which of the two a root script is depends entirely on whether the underlying tool can see the whole
repo at once, and
[Why Prettier Runs Once and ESLint Runs per Workspace](#why-prettier-runs-once-and-eslint-runs-per-workspace)
is about exactly that.

## Required Workspace Scripts

Every yarn workspace declares the Prettier scripts and the lint vocabulary:

<!-- generated: shared-workspace-scripts -->

| Script                           | Definition                                                                                                                                                                                 | Purpose                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eslint`                         | `TIMING=1 eslint-all`                                                                                                                                                                      | The full type-aware lint, with per-rule timing.                                                                                                                                   |
| `eslint:cached`                  | `eslint-all --cache`                                                                                                                                                                       | Repeat runs touch only changed files.                                                                                                                                             |
| `eslint:cached:changed`          | `eslint-changed --cache`                                                                                                                                                                   | The changed files, with the same cache.                                                                                                                                           |
| `eslint:changed`                 | `eslint-changed`                                                                                                                                                                           | Only files this branch changed, plus the working tree.                                                                                                                            |
| `eslint:errors`                  | `eslint-all --quiet`                                                                                                                                                                       | Errors only.                                                                                                                                                                      |
| `eslint:errors:changed`          | `eslint-changed --quiet`                                                                                                                                                                   | The changed files, errors only.                                                                                                                                                   |
| `eslint:format`                  | `eslint-all --fix`                                                                                                                                                                         | The code-file fix pipeline, Prettier's layout pass included.                                                                                                                      |
| `eslint:format:changed`          | `eslint-changed --fix`                                                                                                                                                                     | The same pipeline, over the changed files.                                                                                                                                        |
| `eslint:format:fast`             | `ESLINT_PROGRESS_LABEL=formatting eslint-progress -c eslint.config.format.mjs --fix --cache --cache-strategy content --cache-location .eslintcache.format --no-error-on-unmatched-pattern` | Auto-fixable rules only, no type program; local dev only. Takes a file list, and covers the workspace when given none. `--type-aware` opts into the type-aware fixable rules too. |
| `format`                         | `yarn prettier:format && yarn eslint:format`                                                                                                                                               | Makes the package conform: both engines' fixers.                                                                                                                                  |
| `lint`                           | `yarn eslint && yarn prettier`                                                                                                                                                             | The package's full verification: both engines' checks.                                                                                                                            |
| `lint:errors`                    | `yarn eslint:errors && yarn prettier`                                                                                                                                                      | The same, with warn-severity migration noise suppressed.                                                                                                                          |
| `prettier`                       | `prettier-all`                                                                                                                                                                             | The non-code formatting check, over every file under the package. Writes nothing.                                                                                                 |
| `prettier:cached`                | `prettier-all --cache`                                                                                                                                                                     | The same check, caching each file's result by its content in `.prettiercache`, so repeat runs re-check only what changed.                                                         |
| `prettier:cached:changed`        | `prettier-changed --cache`                                                                                                                                                                 | The changed files, with the same cache.                                                                                                                                           |
| `prettier:changed`               | `prettier-changed`                                                                                                                                                                         | The same check, over the files this branch changed, plus the working tree.                                                                                                        |
| `prettier:format`                | `prettier-all --write`                                                                                                                                                                     | Reformats the package's Prettier-owned files in place.                                                                                                                            |
| `prettier:format:cached`         | `prettier-all --write --cache`                                                                                                                                                             | The same rewrite, through the same cache, so a repeat run reads only what changed.                                                                                                |
| `prettier:format:cached:changed` | `prettier-changed --write --cache`                                                                                                                                                         | The changed files, rewritten through the same cache.                                                                                                                              |
| `prettier:format:changed`        | `prettier-changed --write`                                                                                                                                                                 | Reformats the changed files in place.                                                                                                                                             |

<!-- /generated -->

The lint half of the vocabulary is argued in
[Practices → ESLint](../../../practices/monorepo/guardrails/eslint.md).

The Prettier scripts and every `eslint` script but `eslint:format:fast` come in two scopes, named
apart. A script without `:changed` covers the whole package: for Prettier every file git would carry
under it, so a new untracked file is checked and a gitignored one is not, local files apart, and for
ESLint every file under it on disk, whatever git makes of it. A script with it covers the files the
branch changed against the branch its pull request targets, or `origin/main` where none answers,
plus the working tree, untracked files included. A full-scope script also covers every local file
under the package — one git ignores and does not track whose name, or the name of a directory above
it, holds `.local.` or ends in `.local`, or that sits under a directory named `local` — and prints
its findings under `Local files, which git ignores (reported, never failing):` without reaching the
exit status. A `:changed` script never lists a local file, because git's list of untracked files
leaves out every file git ignores. Why a full Prettier run takes its files from git rather than the
filesystem is [Practices → Prettier](../../../practices/monorepo/guardrails/prettier.md).

Every definition is the same string at every depth, and `yarn workspaces:check` fails a manifest
whose command differs from the one `SharedWorkspaceScriptCommands` in
`tooling/monorepo/src/config/monorepo.mts` declares. `@tooling/prettier` is the one workspace it
excuses, for its Prettier scripts, which run the bins' files because Yarn links no workspace as its
own dependency. `prettier-all` and `prettier-changed` are bins of `@tooling/prettier` and pass both
root ignore files and `--ignore-unknown` themselves; `eslint-all` and `eslint-changed` are bins of
`@tooling/eslint` and take only `--cache`, `--fix`, `--quiet`, `--format <name>` and
`--output-file <path>`.
[Practices → Workspace Script Requirements](../../../practices/monorepo/structure/scripts.md)
explains why, and makes `format` and `lint` the stable entry points over the engine-specific
scripts.

The per-package pages under [workspaces/](../../workspaces/index.md) name only what their own
package declares beyond the shared scripts, and point back to this page.

### The Test Tiers

Every workspace's suites answer three names, each meaning one tier wherever it appears:

| Script             | Declared by                                                                          | Runs                                                              |
| ------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `test`             | Every workspace but `@tooling/tsconfig`                                              | The hermetic Vitest suite, reaching no running service            |
| `test:cov`         | Every workspace that declares `test`                                                 | The same suite, with coverage held at the workspace's bar         |
| `test:integration` | Only a workspace whose suite exercises a service, a real tool or a heavy computation | That suite, against the service, tool or computation it exercises |

The root `test` and `test:cov` fan out over every workspace. CI runs one `checks` job that runs
Prettier, ESLint, CSpell, the typecheck and `test` over `@larder/units`, `@larder/pantry`, `api` and
`larder`. A workspace with no suite at a tier declares nothing for it.

Every other test script is its workspace's own and is named on that workspace's page;
[Practices → Workspace Script Requirements](../../../practices/monorepo/structure/scripts.md) argues
where the line between the tiers sits and why a stub is refused.

## Root Scripts: Two Scopes, Named Apart

The root carries the same vocabulary as a workspace, split by an explicit naming rule:

- **Bare names mean the whole repository.** `yarn eslint`, `yarn eslint:format`, `yarn lint`,
  `yarn format` from the root cover everything: the root's own scope first, then a fan-out.
- **`:root`-suffixed names mean only the non-workspace files** — the root scripts, configuration
  files and CI helpers that the root `eslint.config.mjs` owns because no workspace does.

Prettier's configuration is root-only, so the root's `yarn prettier` checks every file in the
repository in one logical pass. `prettier:root` is the narrower check the `lint:root` composite
runs: it leaves out every file under a directory the root manifest declares as a workspace, since
each workspace's own `prettier` checks its files. The rest of the `prettier:root*` set mirrors the
workspace vocabulary over those same files: `prettier-all` and `prettier-changed` both take
`--outside-workspaces`, which combines with `--cache` and `--write` in any combination. Both bins
name their files, and hand them over in batches that stay inside `ARG_MAX`; that is an
implementation detail of one logical pass, not a second scope.

The root's lint and format vocabulary, with each script's scope and definition:

<!-- generated: root-vocabulary -->

| Script                                | Scope               | Definition                                                                                                                                                                                 |
| ------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eslint`                              | whole repo          | `yarn eslint:root && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint`                                                                                          |
| `eslint:cached`                       | whole repo          | `yarn eslint:root:cached && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:cached`                                                                            |
| `eslint:cached:changed`               | whole repo          | `yarn eslint:root:cached:changed && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:cached:changed`                                                            |
| `eslint:changed`                      | whole repo          | `yarn eslint:root:changed && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:changed`                                                                          |
| `eslint:errors`                       | whole repo          | `yarn eslint:root:errors && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:errors`                                                                            |
| `eslint:errors:changed`               | whole repo          | `yarn eslint:root:errors:changed && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:errors:changed`                                                            |
| `eslint:format`                       | whole repo          | `yarn eslint:root:format && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:format`                                                                            |
| `eslint:format:changed`               | whole repo          | `yarn eslint:root:format:changed && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:format:changed`                                                            |
| `eslint:format:fast`                  | whole repo          | `yarn eslint:root:format:fast && yarn workspaces foreach -A -p --jobs 8 --exclude larder-monorepo run eslint:format:fast`                                                                  |
| `eslint:root`                         | non-workspace files | `TIMING=1 eslint-all`                                                                                                                                                                      |
| `eslint:root:cached`                  | non-workspace files | `eslint-all --cache`                                                                                                                                                                       |
| `eslint:root:cached:changed`          | non-workspace files | `eslint-changed --cache`                                                                                                                                                                   |
| `eslint:root:changed`                 | non-workspace files | `eslint-changed`                                                                                                                                                                           |
| `eslint:root:errors`                  | non-workspace files | `eslint-all --quiet`                                                                                                                                                                       |
| `eslint:root:errors:changed`          | non-workspace files | `eslint-changed --quiet`                                                                                                                                                                   |
| `eslint:root:format`                  | non-workspace files | `eslint-all --fix`                                                                                                                                                                         |
| `eslint:root:format:changed`          | non-workspace files | `eslint-changed --fix`                                                                                                                                                                     |
| `eslint:root:format:fast`             | non-workspace files | `ESLINT_PROGRESS_LABEL=formatting eslint-progress -c eslint.config.format.mjs --fix --cache --cache-strategy content --cache-location .eslintcache.format --no-error-on-unmatched-pattern` |
| `eslint:rule-census`                  | whole repo          | `eslint-rule-census`                                                                                                                                                                       |
| `format`                              | whole repo          | `yarn prettier:format && yarn eslint:format`                                                                                                                                               |
| `lint`                                | whole repo          | `yarn eslint && yarn prettier`                                                                                                                                                             |
| `lint:errors`                         | whole repo          | `yarn eslint:errors && yarn prettier`                                                                                                                                                      |
| `lint:root`                           | non-workspace files | `yarn eslint:root && yarn prettier:root`                                                                                                                                                   |
| `lint:root:errors`                    | non-workspace files | `yarn eslint:root:errors && yarn prettier:root`                                                                                                                                            |
| `prettier`                            | whole repo          | `prettier-all`                                                                                                                                                                             |
| `prettier:cached`                     | whole repo          | `prettier-all --cache`                                                                                                                                                                     |
| `prettier:cached:changed`             | whole repo          | `prettier-changed --cache`                                                                                                                                                                 |
| `prettier:changed`                    | whole repo          | `prettier-changed`                                                                                                                                                                         |
| `prettier:format`                     | whole repo          | `prettier-all --write`                                                                                                                                                                     |
| `prettier:format:cached`              | whole repo          | `prettier-all --write --cache`                                                                                                                                                             |
| `prettier:format:cached:changed`      | whole repo          | `prettier-changed --write --cache`                                                                                                                                                         |
| `prettier:format:changed`             | whole repo          | `prettier-changed --write`                                                                                                                                                                 |
| `prettier:root`                       | non-workspace files | `prettier-all --outside-workspaces`                                                                                                                                                        |
| `prettier:root:cached`                | non-workspace files | `prettier-all --outside-workspaces --cache`                                                                                                                                                |
| `prettier:root:cached:changed`        | non-workspace files | `prettier-changed --outside-workspaces --cache`                                                                                                                                            |
| `prettier:root:changed`               | non-workspace files | `prettier-changed --outside-workspaces`                                                                                                                                                    |
| `prettier:root:format`                | non-workspace files | `prettier-all --outside-workspaces --write`                                                                                                                                                |
| `prettier:root:format:cached`         | non-workspace files | `prettier-all --outside-workspaces --write --cache`                                                                                                                                        |
| `prettier:root:format:cached:changed` | non-workspace files | `prettier-changed --outside-workspaces --write --cache`                                                                                                                                    |
| `prettier:root:format:changed`        | non-workspace files | `prettier-changed --outside-workspaces --write`                                                                                                                                            |

<!-- /generated -->

The fan-out runs each workspace's own script, so every workspace lints under its own config and its
own type program — no workspace is linted twice, and nothing is linted from outside its type
context. The fan-out runs in parallel, at most eight workspaces at a time (`-p --jobs 8`), so no
more than eight type programs are in memory at once.

## Staged Files: The Commit's Checks

A commit runs the `at-commit` cells of the check schedule over the staged files, through the same
adapters the agent's hooks run after an edit and at `Stop`;
[Check Schedule](../../workflows/checks/schedule/index.md) lists the cells. The ESLint pass groups
the staged files by the workspace whose `eslint.config.mjs` is nearest and lints each group from
that workspace's directory — the same process shape as `yarn workspace api eslint`, never a
root-invoked lint reaching across workspace boundaries. The working directory is load-bearing, not
cosmetic: parser options like the project-service allowances resolve their patterns against it.

JSON and YAML go to ESLint with the code files, because the json and yml modules validate them and
the yml module fixes quoting and indentation, and `prettier/prettier` lays them out inside that
pass. Every other file Prettier supports — markdown, stylesheets, HTML — goes to standalone
Prettier, so no file is formatted twice.

## Why Prettier Runs Once and ESLint Runs per Workspace

The Prettier scripts run one logical pass over every file git would carry plus local files, handed
to Prettier in batches. The lint scripts cannot, and the reason is not a preference — it is forced
by what each tool needs in order to answer its question.

Prettier has no cross-file question to answer. It parses one file into a syntax tree and reprints
that tree with consistent whitespace. Nothing about formatting `services/api/src/main.mts` depends
on any other file existing, so the monorepo's workspace boundaries are invisible to it: the
repository flattens into one list of files, one config, one pass.

Type-aware ESLint's most valuable rules are entirely cross-file. Deciding whether a promise floats
or a member access is unsafe requires knowing the _types_ involved, which means building a
TypeScript program — and it must be that workspace's own `tsconfig.json`, with its own `paths`, its
own `include`, its own compiler options. There is no root tsconfig the whole repo shares, so there
is no single program a root-level ESLint run could build.

```mermaid
flowchart TB
    subgraph P["yarn prettier — ONE logical pass from the root"]
        direction TB
        PC[".prettierrc.yaml<br/>.prettierignore"] --> PR["prettier-all → prettier --list-different"]
        PR --> PF["git's files plus local files, in batches<br/>workspace boundaries invisible"]
    end

    subgraph E["yarn eslint — ONE process PER workspace (plus eslint:root)"]
        direction LR
        subgraph E1["services/api"]
            A1["eslint.config.mjs<br/>base"] --> A2["tsconfig.json"] --> A3["type program"]
        end
        subgraph E2["packages/units"]
            B1["eslint.config.mjs<br/>base"] --> B2["tsconfig.json"] --> B3["type program"]
        end
    end

    P ~~~ E
```

That asymmetry is fully realized: every workspace carries a thin `eslint.config.mjs` spreading
`@tooling/eslint` plus its own opt-ins (its test runner), and `projectService: true` binds each lint
run to that workspace's own type program. At the root, the `eslint:root*` scripts cover the
non-workspace content and the bare `eslint*` names fan out over every workspace, so no workspace is
linted twice and `yarn eslint` from the root means everything.

## What Each Costs

The structural difference shows up directly as wall-clock, and it is the reason Prettier and the
fast-format pass are allowed near every commit while the full type-aware lint is not:

| Operation                            | Scope                   | Rough cost                                |
| ------------------------------------ | ----------------------- | ----------------------------------------- |
| `yarn prettier` (whole repository)   | every file              | tens of seconds, no build prerequisites   |
| Type-aware `eslint` on one workspace | one workspace's sources | comparable or worse, for a fraction of it |
| `eslint:format:fast` on a workspace  | auto-fixable rules only | seconds — no type program is ever built   |

The comparison worth internalizing is the second row against the first: linting a **single**
workspace costs about what formatting the **entire** repository does. Treat the numbers as orders of
magnitude rather than benchmarks — they move with the machine and with how much has been built
already — but the shape holds, and it follows from what each tool has to do.

Prettier's work is linear in file size and parallelizes across files, because each file is
independent, and it needs nothing on disk beyond the files themselves. Type-aware linting pays a
fixed program-build cost before the first rule evaluates: every import is resolved transitively
until the workspace's whole type graph is in memory. That cost is paid per workspace, cannot be
skipped. Turning rules off does not recover it — the program is what the rules read.
`eslint:format:fast` recovers it the only honest way: by running a mechanically derived config that
contains no type-aware rules at all.

The practical consequences are the ones worth remembering:

- **Formatting is cheap enough to be unconditional.** Fix-on-save in the editor, both engines on
  every staged file, and a Prettier step in every CI lint run — none of those placements needs
  defending.
- **Never reach for a workspace's `prettier` script to check the repo.** The root script is one pass
  over everything and is not meaningfully slower than the per-workspace one.
- **A formatting failure never means a build is stale**, so CI runs Prettier as a step of its own
  rather than inside a build. The `checks` job runs each CI workspace's `prettier`. No CI step runs
  the root `yarn prettier`.

## Adding a New Package

Two steps give a new package the script surface this page describes:

1. Add the full script vocabulary from [Required Workspace Scripts](#required-workspace-scripts),
   copied unchanged, with `@tooling/prettier` declared as a devDependency for the `prettier-all` and
   `prettier-changed` bins, and an `eslint.config.mjs` + `eslint.config.format.mjs` pair per
   [Practices → ESLint](../../../practices/monorepo/guardrails/eslint.md).
2. Do **not** add a `.prettierrc*` or a `.prettierignore` to the package — see
   [Practices → Prettier](../../../practices/monorepo/guardrails/prettier.md). Formatting
   configuration is root-only, without exception.
