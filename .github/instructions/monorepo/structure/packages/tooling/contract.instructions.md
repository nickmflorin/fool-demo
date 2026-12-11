---
applyTo: 'tooling/agents/**,tooling/cspell/**,tooling/docs/**,tooling/eslint/**,tooling/github/**,tooling/lib/**,tooling/monorepo/**,tooling/prettier/**,tooling/scenario/**,tooling/testing/**,tooling/tsconfig/**'
description:
  'A tooling package roots at src/ like every package, is never compiled, exports from ./src/ under
  keys that never name it, keeps each command in an entry folder behind a bin or a workspace script,
  lists the tooling packages allowed to depend on it, and is a devDependency of every product
  workspace that takes it'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/monorepo/structure/packages/tooling/contract.md by `yarn rules:build` — edit the library file, never this one -->

# Tooling Packages

A **tooling package** holds configuration and support consumed while developing and never shipped
(lint configuration, TypeScript configuration, the modules an agent session reads). It is a package,
so it never stands alone, and `docs/wiki/practices/monorepo/structure/packages/index.md` carries
what being a package settles.

What a tooling package changes about the shape every workspace carries:

| Surface      | A tooling package declares                                                  |
| ------------ | --------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.tooling.json` where it has TypeScript to check  |
| Sources root | `src/`, with `tests/` beside it                                             |
| Producing    | None. A tooling package is always just-in-time                              |
| `exports`    | One key per public entry, targeting a file under `./src/`, never a wildcard |
| Commands     | Entry folders, run through a `bin` entry or the workspace script            |
| Dependents   | `workspace.dependents`: the tooling packages allowed to depend on it        |
| Deployment   | None. A product takes it as a devDependency, and it reaches no runtime      |

- **A tooling package declares `@tooling/tsconfig/tsconfig.tooling.json` where it has TypeScript to
  check.**
- **A tooling package roots at `src/`, with `tests/` beside it.**
- **A tooling package declares one `exports` key per public entry, targeting a file under `./src/`,
  never a wildcard.**
- **A tooling package keeps each command in an entry folder, run through a `bin` entry or the
  workspace script.**
- **A tooling package declares `workspace.dependents`, the tooling packages allowed to depend on
  it.**
- **A tooling package has no deployment.** A product takes it as a devDependency, and it reaches no
  runtime.

## The Product Is Committed, Not Built

- **A tooling package is always just-in-time and declares nothing that emits.** It is the one
  package sub-type that admits no other delivery model.
- **A tooling package declares the formatting scripts, the lint surface, and `test` and `test:cov`
  like every workspace**, `@tooling/tsconfig` excepted since it ships no TypeScript. Its suite is
  the `tests/` beside `src/`, laid out as `src/` is: a spec sits in the folder of the file it
  covers.
- **A tooling package roots at `src/` whether or not anything compiles it**, per
  `docs/wiki/practices/monorepo/structure/layout.md`.
- **A tooling package's `exports` keys never name `src`; only the target does.** Each key names one
  public entry and carries no wildcard, per
  `docs/wiki/practices/monorepo/structure/explicit-exports.md`.

```json
// Correct: the key is the public name, and only the target knows about src/.
{
  "exports": {
    "./rules": "./src/rules/index.mts"
  }
}

// Disallowed: the key names src/, so every consumer's import spells the directory.
{
  "exports": {
    "./src/rules": "./src/rules/index.mts"
  }
}
```

## A Command Is an Entry Folder, and Is Run Through Yarn

- **A command a tooling package runs (a validator, a generator, a CLI wrapper) is an entry folder,
  `<name>/exec.mts`**, under the `scripts/` folder of its module, or the `validation/` folder where
  it checks the repository, per
  `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **Nothing outside the package runs a command by its path**, apart from the four callers in the
  last table of this section.
- **A file that a command and other code both need stays out of the entry folder**, at its module's
  root, and is imported by the package's name.
- **A command is reached by the route its caller selects.** A root script, CI, a developer or one
  workspace's script goes through the workspace's own script, and a script every workspace declares
  identically goes through a `bin` entry. The table below sets the two routes:

| The caller                                                | Reaches the command through                                     |
| --------------------------------------------------------- | --------------------------------------------------------------- |
| A root script, CI, a developer, or one workspace's script | The workspace's own script, as `yarn workspace <name> <script>` |
| A script every workspace declares identically             | A `bin` entry, available wherever it is a dependency            |

- **A single workspace running a tooling command takes no dependency on the package for it.** The
  affected-job selection walks declared dependencies, so a devDependency taken only to reach a `bin`
  runs that workspace's CI job on every change to the tooling package and everything it depends on.

```json
// Correct, in a tooling package's manifest: the workspace names its own file.
{ "scripts": { "workspaces:check": "node src/structure/validation/check-structure/exec.mts" } }

// Correct, in the root package.json: the root names the workspace, never the file.
{ "scripts": { "workspaces:check": "yarn workspace @tooling/monorepo workspaces:check" } }

// Disallowed, in the root package.json: the root names a file under another package's src/.
{
  "scripts": {
    "workspaces:check": "node tooling/monorepo/src/structure/validation/check-structure/exec.mts"
  }
}

// Correct, in services/api/package.json: one workspace runs another's command by naming it.
{ "scripts": { "typecheck": "yarn workspace @tooling/monorepo libs:check api && tsc" } }
```

```json
// Correct, in a tooling package's manifest: a command every workspace runs is a bin.
{ "bin": { "eslint-changed": "./src/changed/scripts/eslint-changed/exec.mts" } }

// Correct, in any workspace: the same definition at every depth.
{ "scripts": { "eslint:changed": "eslint-changed" } }

// Disallowed: a relative path into the package, which differs per workspace and names src/.
{
  "scripts": {
    "eslint:changed": "node ../../tooling/eslint/src/changed/scripts/eslint-changed/exec.mts"
  }
}
```

- **Only the four callers in the table below run a command by its path from the repository root**,
  because Yarn is out of their reach, and no other caller does.

| The caller                                          | Why it cannot go through Yarn                                 | The commands                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A CI step before `yarn install`, or on a sparse one | No install exists, so a command imports only Node's built-ins | `affected.mts`, `require-issue-link.mts`, `reviewer-label-verdict.mts`                                                        |
| A git hook                                          | It runs in a checkout that may not be installed yet           | `run-checks.mts` and the `affected.mts` it calls in `pre-commit` and `pre-push`, `setup-worktree/exec.mts` in `post-checkout` |
| A Claude Code hook                                  | It must stay in its own checkout and start in milliseconds    | `validate-settings/exec.mts`, `setup-worktree/exec.mts --hook`, and `hooks/exec.mts`, the runner of every hook                |
| A session or developer in an uninstalled worktree   | Yarn cannot run before the worktree has a `node_modules`      | `setup-worktree/exec.mts`, which seeds the worktree's install                                                                 |

## One Package Holds Every Table

- **Every registry and table of `@tooling/agents`, `@tooling/docs`, `@tooling/github` and
  `@tooling/monorepo` lives in `@tooling/monorepo`'s `src/config/`**, one file per subject,
  whichever workspace reads it, per
  `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **The other tooling packages declare their own tables beside the code that reads them.**

## A Product Workspace Takes It as a devDependency

- **A product workspace declares a tooling package in `devDependencies`** and imports it from a
  config file, a script or a test, never from a module under its sources root.
- What it declares is `docs/wiki/practices/monorepo/dependencies/dependency-direction.md`, and which
  of its files may import one is `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.
- **A runtime import of a tooling package is the signal that the module in question is not
  tooling.**
- **A tooling package's own third-party libraries are `dependencies` of that package** (`zod` and
  `js-yaml` in `@tooling/monorepo`), because its code imports them when a tool runs, and they follow
  `docs/wiki/practices/monorepo/dependencies/single-version-policy.md`. "Runtime" is the product's.

```json
// Correct: the three every product workspace takes, as devDependencies.
{
  "devDependencies": {
    "@tooling/eslint": "workspace:*",
    "@tooling/tsconfig": "workspace:*",
    "@tooling/prettier": "workspace:*"
  }
}

// Disallowed: the same three as runtime dependencies, which claims a runtime need that no module
// under the sources root has.
{
  "dependencies": {
    "@tooling/eslint": "workspace:*",
    "@tooling/tsconfig": "workspace:*",
    "@tooling/prettier": "workspace:*"
  }
}
```

## A Tooling Package Lists Its Dependents

- **A tooling package lists the tooling packages allowed to depend on it as
  `workspace.dependents`**, `[]` where none may. Another tooling package imports or declares it only
  where it is on the list.
- `yarn workspaces:check` fails a tooling package that declares no list. The layers derived from the
  list, their exemptions and what enforces them are
  `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.
- **Between tooling packages the manifest follows the code.** A package whose code imports another
  declares it in `dependencies`, and one that only its config files or bins use is a
  `devDependencies` entry.

```json
// Correct: the list is declared once, beside the classification every check already reads.
{
  "workspace": {
    "delivery": "just-in-time",
    "dependents": ["@tooling/agents"],
    "subtype": "tooling",
    "type": "package"
  }
}

// Disallowed: no list at all, which `yarn workspaces:check` fails.
{
  "workspace": {
    "delivery": "just-in-time",
    "subtype": "tooling",
    "type": "package"
  }
}
```

```json
// Correct, in @tooling/docs: its code imports @tooling/monorepo, and its Vitest config alone reads
// @tooling/testing.
{
  "dependencies": { "@tooling/monorepo": "workspace:*" },
  "devDependencies": { "@tooling/testing": "workspace:*" }
}

// Disallowed: the code edge is declared as a devDependency, so the manifest hides what it makes.
{
  "devDependencies": { "@tooling/monorepo": "workspace:*", "@tooling/testing": "workspace:*" }
}
```

## A Tooling Package May Ship No TypeScript at All

- **`@tooling/tsconfig` publishes JSON configs and nothing else, so it declares no `tsconfig.json`
  of its own and no `type` field.** `yarn workspaces:check` exempts it from the tsconfig requirement
  by name, never by inference. `docs/wiki/practices/monorepo/structure/manifests.md` records the
  absent `type`.
- **Its configs sit in `src/` and its manifest exports each under the name a consumer extends**, so
  a consumer's `extends` never names the directory.

```json
// Correct, in a consumer's tsconfig.json: the name the manifest exports, which never names src/.
{ "extends": "@tooling/tsconfig/tsconfig.node.json" }

// Disallowed, in the same file: the path names src/, which the exports map does not publish.
{ "extends": "@tooling/tsconfig/src/tsconfig.node.json" }
```
