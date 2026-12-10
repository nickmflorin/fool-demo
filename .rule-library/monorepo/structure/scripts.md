---
description:
  'Every package.json declares the formatting scripts; every yarn workspace also declares lint,
  lint:errors and the eslint scripts, defined the standard way; every workspace but a harness and
  @tooling/tsconfig declares test and test:cov, and test:integration is declared only where a suite
  exercises a running service or a real tool'
paths:
  - '**/package.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/scripts.md -->

# Workspace Script Requirements

Every `package.json` in the repository (including the packages that are not yarn workspaces)
declares the formatting scripts. Every **yarn workspace** additionally declares the lint surface:
`lint`, `lint:errors` and the `eslint` scripts, and answers the test tiers below under their names.

- **A script ending in `:changed` covers the files the branch changed, against the branch its pull
  request targets or `origin/main` where none answers, plus the working tree.**
- **The same script without the suffix covers the whole package: for Prettier, every file git would
  carry under it and every local file beneath it, and for ESLint every file under it, whatever git
  makes of it.**
- **Only a full-scope script covers a local file, printing its findings under a heading of their own
  and never failing the run on them.** A `:changed` script never lists one.
- The root ESLint fan-outs run `yarn workspaces foreach … run <name>` and skip a workspace that does
  not declare the script, so a workspace missing one drops out of the repository-wide run without a
  failure.

## The Formatting Scripts: Every package.json

| Script                           | Definition                                   | Purpose                                        |
| -------------------------------- | -------------------------------------------- | ---------------------------------------------- |
| `prettier`                       | `prettier-all`                               | Fails if a file in this package is unformatted |
| `prettier:cached`                | `prettier-all --cache`                       | Repeat runs re-check only what changed         |
| `prettier:cached:changed`        | `prettier-changed --cache`                   | The changed files, with the same cache         |
| `prettier:changed`               | `prettier-changed`                           | The same, over the branch's changed files      |
| `prettier:format`                | `prettier-all --write`                       | Reformats every file in this package in place  |
| `prettier:format:cached`         | `prettier-all --write --cache`               | The same rewrite, with the same cache          |
| `prettier:format:cached:changed` | `prettier-changed --write --cache`           | The changed-file rewrite, with the same cache  |
| `prettier:format:changed`        | `prettier-changed --write`                   | Reformats the branch's changed files in place  |
| `format`                         | `yarn prettier:format && yarn eslint:format` | The package's stable formatting entry point    |

- **Every `package.json` declares the formatting scripts the table lists, `format` included, each
  defined as the table gives.**
- **Each definition is the same string in every workspace manifest but one.** `prettier-all` and
  `prettier-changed` are `bin` entries of `@tooling/prettier`, which every workspace declares as a
  devDependency, or in `dependencies` where its code imports the package, the package itself
  excepted.
- **`@tooling/prettier`'s own Prettier scripts run the bins' files by path
  (`node src/scripts/prettier-all.mts`), because Yarn links no workspace as its own dependency.**
- **No workspace manifest names a path into the root: the bins pass both root ignore files and
  `--ignore-unknown` themselves.**
- `docs/wiki/practices/monorepo/guardrails/prettier.md` governs which files a run reads: its ignore
  files and the local files a full run reports.
- **Declare `format` as a separate name from `prettier:format`: it is the stable entry point,
  composing the package's formatting passes so a pass can join or leave without any caller
  changing.**
- **A yarn workspace chains `yarn prettier:format && yarn eslint:format`; a package outside the lint
  fan-out composes only the passes it declares.**

## The Lint Surface: Every Yarn Workspace

| Script                  | Definition                                        | Purpose                                                |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------ |
| `lint`                  | `yarn eslint && yarn prettier`                    | The full verification: both engines' checks            |
| `lint:errors`           | `yarn eslint:errors && yarn prettier`             | The same, with warn-severity migration noise dropped   |
| `eslint`                | `TIMING=1 eslint-all`                             | The full type-aware lint, with per-rule timing         |
| `eslint:cached`         | `eslint-all --cache`                              | Repeat runs re-lint only what changed                  |
| `eslint:cached:changed` | `eslint-changed --cache`                          | The changed files, with the same cache                 |
| `eslint:changed`        | `eslint-changed`                                  | Only the branch's changed files plus the working tree  |
| `eslint:errors`         | `eslint-all --quiet`                              | Errors only                                            |
| `eslint:errors:changed` | `eslint-changed --quiet`                          | The changed files, errors only                         |
| `eslint:format`         | `eslint-all --fix`                                | The code-file fix pipeline, Prettier's layout included |
| `eslint:format:changed` | `eslint-changed --fix`                            | The same pipeline over the changed files               |
| `eslint:format:fast`    | `eslint-progress` over `eslint.config.format.mjs` | Auto-fixable rules only, no type program; local dev    |

- **Every yarn workspace declares the lint surface the table lists, each script defined as the table
  gives.**
- **The definitions are identical in every workspace, character for character.** `eslint-all`,
  `eslint-changed` and `eslint-progress` are `bin` entries of `@tooling/eslint`, which every
  workspace declares as a devDependency, or in `dependencies` where its code imports the package,
  the package itself excepted.
- **No script names a path into `tooling/eslint`.**
- `eslint-all` and `eslint-changed` take `--cache`, `--fix`, `--quiet`, `--format <name>` and
  `--output-file <path>`, and refuse any other argument.
- **Declare the surface by copying a sibling workspace's block unchanged, never by renaming or
  redefining a script: the root fan-outs and CI invoke these by name.**

```json
// Correct: the bin resolves the same way at any depth, so a block copied from a sibling is right.
{ "scripts": { "eslint:changed": "eslint-changed" } }
```

```json
// Disallowed: a path into tooling/eslint, a different string at every depth.
{ "scripts": { "eslint:changed": "node ../../tooling/eslint/src/scripts/eslint-changed.mts" } }
```

## The Test Tiers: Every Yarn Workspace

Three names carry a workspace's suites, and each means the same tier in every workspace, so a root
fan-out, a CI job or a task runner names a tier once:

| Script             | Declared by                                                                                  | Runs                                                      |
| ------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `test`             | Every workspace, the harness and `@tooling/tsconfig` excepted                                | The unit suite, which reaches nothing past its code       |
| `test:cov`         | Every workspace that declares `test`                                                         | The same suite, with coverage held at the workspace's bar |
| `test:integration` | Only a workspace with a suite whose subject is a running service's or a real tool's behavior | That suite, against the service or tool it exercises      |

- **`test` is declared by every workspace, the harness and `@tooling/tsconfig` excepted, and runs
  the unit suite, which reaches nothing past its code.**
- **`test:cov` is declared by every workspace that declares `test`, and runs the same suite with
  coverage held at the workspace's bar.**
- **`test:integration` is declared only by a workspace with a suite whose subject is a running
  service's or a real tool's behavior, and runs that suite against the service or tool it
  exercises.**

- **`test` and `test:cov` run unit tests alone**, which reach no network, service, server, real tool
  or other real process and do no heavy work such as a real training run, render or model load, per
  `docs/wiki/practices/testing/unit-test-scope.md`, so their result can be cached.
- **A spec belongs to `test:integration`**, which is never cached, where its subject is the own
  behavior of a running database, identity provider or other service, of a real tool, or of a heavy
  computation, and no mock can stand in for it. A tool `yarn install` supplies, such as ESLint's or
  the TypeScript compiler's API, counts as a real tool as much as one it does not, such as
  `git-filter-repo`.

<!-- forward-ref: #1215 — the task cache, with test:integration kept out of it -->

> **Forward reference.** Nothing caches a test run today. A task orchestrator with caching will add
> the cache and keep `test:integration` out of it.

- **The suite that needs a service sits in a config of its own, never in a project of the default
  config, and no script but `test:integration` names that config.**

A run that names no config (an editor's runner, `vitest related`, a bare `vitest`) reads the default
config and every project in it, so an integration project there reaches whatever database the
developer has running.

```json
// Disallowed: the scripts keep the tiers apart and nothing else does, so a run naming no project
// reaches the integration suite too.
{
  "scripts": {
    "test": "vitest run --project unit",
    "test:integration": "vitest run --project integration"
  }
}
```

```json
// Correct: the hermetic suite answers `test` and `test:cov` from the default config, and the suite
// that needs a running Postgres answers the tier that names it, from a config of its own.
{
  "scripts": {
    "test": "vitest run",
    "test:cov": "vitest run --coverage",
    "test:integration": "vitest run --config vitest.integration.config.mts"
  }
}
```

```json
// Disallowed: `test` reaches a running Postgres, so it fails wherever the database is down, and a
// cache would record a result the workspace's inputs did not decide.
{ "scripts": { "test": "vitest run --project unit --project integration" } }
```

- **A workspace with no suite at a tier declares nothing for it, never a script that passes without
  running anything: the fan-outs skip an undeclared name, while a stub reports a suite as run that
  does not exist.**

`yarn workspaces:check` reports a workspace the table holds to `test` and `test:cov` that is missing
either.

```json
// Correct: a workspace with no integration suite declares no `test:integration`.
{ "scripts": { "test": "vitest run", "test:cov": "vitest run --coverage" } }
```

```json
// Disallowed: a stub, so the fan-out reports an integration suite this workspace does not have.
{ "scripts": { "test:integration": "echo 'no integration suite'" } }
```

- **Any other test script is the workspace's own, named on the workspace's page, and its name
  promises nothing about a script of the same name elsewhere.**
- **Never add an own name for a tier the three already name: a `test:unit` beside `test`, or a
  second name for a suite that needs a running service.**
- **A harness runs Playwright against the running apps, so it has no hermetic tier and declares none
  of the three.**
- **A harness's scripts name its Playwright projects and are its own,** and
  `docs/wiki/practices/monorepo/structure/apps/harness/contract.md` states what it declares instead.

## Packages Outside the Workspace Toolchain

A package with its own lockfile and its own `node_modules` never inherits the root's hoisted
`@tooling/prettier` bins and cannot take that package as a devDependency.

- **Reach both root binaries by path rather than adding Prettier to that package's dependencies.**

```json
{
  "scripts": {
    "prettier": "../../node_modules/.bin/prettier-all",
    "prettier:cached": "../../node_modules/.bin/prettier-all --cache",
    "prettier:cached:changed": "../../node_modules/.bin/prettier-changed --cache",
    "prettier:changed": "../../node_modules/.bin/prettier-changed",
    "prettier:format": "../../node_modules/.bin/prettier-all --write",
    "prettier:format:cached": "../../node_modules/.bin/prettier-all --write --cache",
    "prettier:format:cached:changed": "../../node_modules/.bin/prettier-changed --write --cache",
    "prettier:format:changed": "../../node_modules/.bin/prettier-changed --write",
    "format": "yarn prettier:format"
  }
}
```

- **Each of these scripts needs the path, unlike in a real workspace.**
- **These packages declare the formatting scripts and none of the lint surface, because they sit
  outside the ESLint fan-out.**

The glossary of every script, what each costs, and why Prettier runs once while ESLint runs per
workspace is at `docs/wiki/reference/monorepo/structure/scripts.md`.

## A Script Names the Workspace Whose Script It Runs

- **A script runs a script its own manifest declares as `yarn <script>`, and any other manifest's
  script as `yarn workspace <workspace> <script>`, naming the workspace that declares it (the root's
  included, whose workspace name is `larder-monorepo`).**
- **A script never leaves Yarn to find another script by its name alone.**

```json
// Correct, in services/api/package.json: the owner is named, so no other manifest can shadow it.
{ "scripts": { "typecheck": "yarn workspace @tooling/monorepo libs:check api && tsc" } }

// Disallowed: Yarn resolves this only while exactly one manifest in the project declares the name.
{ "scripts": { "typecheck": "yarn libs:check api && tsc" } }
```

The unnamed form breaks, with no error, the day a second manifest declares the same name.

- **The named form applies to a tooling command one workspace runs, such as `libs:check`; only a
  script every workspace declares identically reaches its command through a `bin`,** per
  `docs/wiki/practices/monorepo/structure/packages/tooling/contract.md`.

`yarn workspaces:check` reports a workspace script that runs `yarn <name>` for a colon-named script
its own manifest does not declare.

## A New Script Reaches Its Workspace Page

- **A script a package declares beyond the shared surface is named on that package's page under
  `docs/wiki/reference/workspaces/`, in the same change that adds it.**
- **The shared scripts are not repeated on that package's page; the page points at the glossary
  instead.**

`yarn docs:scripts:check` enforces both halves in CI. It resolves each workspace's page through its
`workspace.docs`, and a workspace with no `docs` fails:

```bash
✖ api: declares seed:larder, which the page never names
```
