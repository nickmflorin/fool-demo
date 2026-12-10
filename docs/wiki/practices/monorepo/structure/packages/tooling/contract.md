<!-- Rule-sync: eb928965b4f1 -->

# Tooling Packages

This page argues why a tooling package roots at `src/` although nothing compiles it, why each of its
commands is an entry folder and is run through Yarn rather than by path, why it has no producing
task, why a product workspace takes it as a devDependency, and why it lists the tooling packages
allowed to depend on it.

A **tooling package** holds configuration and support consumed while developing and never shipped
(lint configuration, TypeScript configuration, the modules an agent session reads). What it shares
with every package is [packages/](../index.md).

## What a Tooling Package Declares

A tooling package changes seven surfaces of the shape every workspace carries:

| Surface      | A tooling package declares                                                  |
| ------------ | --------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.tooling.json` where it has TypeScript to check  |
| Sources root | `src/`, with `tests/` beside it                                             |
| Producing    | None. A tooling package is always just-in-time                              |
| `exports`    | One key per public entry, targeting a file under `./src/`, never a wildcard |
| Commands     | Entry folders, run through a `bin` entry or the workspace script            |
| Dependents   | `workspace.dependents`: the tooling packages allowed to depend on it        |
| Deployment   | None. A product takes it as a devDependency, and it reaches no runtime      |

## The Product Is Committed, Not Built

A tooling package is always just-in-time: it is the one package sub-type that admits no other
delivery model, where [The Package Contract](../contract.md) lets a reusable or UI package choose.
Its product is the configuration a tool reads, so there is nothing to compile. Because the file a
consumer resolves is the file in the repository, and Node runs an `.mts` module directly, the
producing task is absent. A tooling package declares the formatting scripts, the lint surface, and
`test` and `test:cov` like every workspace (`@tooling/tsconfig` excepted, since it ships no
TypeScript) and nothing that emits. Its suite is the `tests/` beside `src/`, laid out as `src/` is,
so a spec sits in the folder of the file it covers and a reader goes from one to the other by
swapping the first path segment.

Configuration cannot wait for a build. ESLint resolves its config while deciding how to lint, and
tsc resolves the base config while deciding how to compile, so neither could use a product that had
to be produced first. The same holds for the readers that are not build tools: the Claude Code hooks
load `@tooling/agents` at the start of a session, before any script has run, and `@tooling/lib`
after its first edit, and `yarn.config.cjs` requires `@tooling/monorepo` inside Yarn's install. A
`dist/` would be absent on a fresh checkout and stale after every edit that was not followed by a
compile, which is the state a session or an install is most likely to find. Reading the source is
what makes a tooling package usable with no step before it, a property every consumer of one relies
on, so the model is fixed for the sub-type rather than left to each package.

Reading the source is no argument against `src/`, though it is easy to mistake for one. A `src/`
directory is not a build step; an `exports` map is what stands between the file and its consumer,
and a map resolves at import time with nothing to run. What `src/` buys a tooling package is what it
buys any package, which [Workspace Contents](../../layout.md) argues. The map names each public
entry by a key of its own and carries no wildcard, which
[Explicit Exports](../../explicit-exports.md) argues.

```json
// Correct: the key is the public name, and only the target knows about src/.
{
  "exports": {
    "./rules": "./src/rules/index.mts"
  }
}

// Disallowed: the key names src/, so every consumer's import spells the directory the package
// alone should know about.
{
  "exports": {
    "./src/rules": "./src/rules/index.mts"
  }
}
```

## A Command Is an Entry Folder, and Is Run Through Yarn

Tooling packages hold two kinds of module, and they are used differently. Most are imported: a
taxonomy, a registry, a rule catalog. Some are run: a validator, a generator, a CLI wrapper. The
second kind is an entry folder, `<name>/exec.mts`, under the `scripts/` folder of its module, or the
`validation/` folder where it checks the repository. A reader can then see which files are entry
points, and a file that is only ever run is not mistaken for part of the package's importable
surface. [Tooling Modules](./modules.md) argues the layout.

Nothing outside the package runs one by its path, apart from four callers Yarn cannot reach, which
the last table in this section lists. A path into another package names its `src/`, which
[Workspace Contents](../../layout.md) rules out, and it breaks the moment the package moves a file.
Two routes reach a command instead, chosen by who calls it:

| The caller                                                | Reaches the command through                                     |
| --------------------------------------------------------- | --------------------------------------------------------------- |
| A root script, CI, a developer, or one workspace's script | The workspace's own script, as `yarn workspace <name> <script>` |
| A script every workspace declares identically             | A `bin` entry, available wherever it is a dependency            |

```json
// Correct, in a tooling package's manifest: the workspace names its own file.
{ "scripts": { "workspaces:check": "node src/structure/validation/check-structure/exec.mts" } }

// Correct, in the root package.json: the root names the workspace, never the file.
{ "scripts": { "workspaces:check": "yarn workspace @tooling/monorepo workspaces:check" } }

// Disallowed, in the root package.json: the root names a file under another package's src/, and
// breaks the moment that package moves it.
{
  "scripts": {
    "workspaces:check": "node tooling/monorepo/src/structure/validation/check-structure/exec.mts"
  }
}

// Correct, in a product workspace's manifest: one workspace runs another's command by naming it.
{ "scripts": { "typecheck": "yarn workspace @tooling/monorepo libs:check api && tsc" } }
```

The workspace script is the right route for a command run from one place, because the only manifest
that names the file is the one beside it, and that holds when the one place is another workspace. A
product workspace that guards its build with a tooling command names the tooling package and runs
its script, rather than taking the package as a devDependency to reach a `bin`. The dependency would
cost more than it looks. CI's affected-job selection, which picks the jobs a change needs by walking
declared dependencies, would treat an edge taken only to reach a command as a real one, so it would
run that workspace's CI job, and the jobs downstream of it, on every change to the tooling package
and to everything that package depends on, none of which the guard reads.

A command every workspace runs is different: it has to work from any directory, in a script
definition that is the same string in every manifest, so it is a `bin`. Every workspace already
depends on the package that ships it, so the `bin` adds no edge.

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

The relative form has a second cost beyond naming `src/`: its depth differs per workspace, so the
"same" script is a different string in a package two levels down and one three levels down, and a
copied block is wrong in a way nothing reports until the script is run.

Four callers run a command by its path from the repository root anyway, because each runs where Yarn
cannot:

| The caller                                          | Why it cannot go through Yarn                                 | The commands                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A CI step before `yarn install`, or on a sparse one | No install exists, so a command imports only Node's built-ins | `affected.mts`, `require-issue-link.mts`, `reviewer-label-verdict.mts`                                                        |
| A git hook                                          | It runs in a checkout that may not be installed yet           | `run-checks.mts` and the `affected.mts` it calls in `pre-commit` and `pre-push`, `setup-worktree/exec.mts` in `post-checkout` |
| A Claude Code hook                                  | It must stay in its own checkout and start in milliseconds    | `validate-settings/exec.mts`, `setup-worktree/exec.mts --hook`, and `hooks/exec.mts`, the runner of every hook                |
| A session or developer in an uninstalled worktree   | Yarn cannot run before the worktree has a `node_modules`      | `setup-worktree/exec.mts`, which seeds the worktree's install                                                                 |

The CI job that decides which other jobs run is the clearest case. It gates every other job, so it
runs on every workflow run, and it decides what runs from the manifests alone; a `yarn install` in
front of it would sit on the critical path of the whole workflow to answer a question the manifests
already answer. The price is that a command run before any install cannot import a package, which is
why the CI and git-hook commands read only Node's built-ins. From the root the path is one fixed
string, so the per-workspace depth problem a relative path carries does not arise.

A file that a command and other code both need stays out of the entry folder, at its module's root,
and is imported by the package's name.

## One Package Holds Every Table

Every registry and table of the four workspaces laid out by module lives in one place,
`@tooling/monorepo`'s `src/config/`, one file per subject, whichever workspace reads it. A table
that sits in the workspace that happened to need it first has to move the day a second workspace
reads it, and every reader's import moves with it; a table that starts in the one place never moves.
The cost is that a table-only change reaches `@tooling/monorepo`, which every tooling workspace
depends on, and [Tooling Modules](./modules.md) argues why that cost is the right one. The other
tooling packages declare their own tables beside the code that reads them.

## A Product Workspace Takes It as a devDependency

A product workspace consumes a tooling package while developing and never at runtime, so it declares
the package in `devDependencies` and imports it from a config file, a script or a test rather than
from a module under its sources root.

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

A runtime import of one is the signal that the module in question is not tooling. Something
genuinely shared has found its way into a package classified as development-only, and the answer is
to move it into a reusable package rather than to let a devDependency become a runtime one, because
a devDependency is not installed where the runtime one would have to be.

"Runtime" here is the product's. A tooling package's own third-party libraries are a different case:
`@tooling/monorepo` declares `zod` and `js-yaml` in `dependencies`, because its code imports them
whenever a tool runs, and a devDependency would hide an edge the code makes, the same reason a
package declares the tooling packages its code imports. Those libraries follow the single version
policy like any other, so they are catalog references. The clause forbids a product importing
tooling, and says nothing against tooling importing a library.

The line between runtime and development matters most for the foundation package, the one every
other workspace may depend on, which may depend on no product workspace at all. Its tooling
declarations follow the same line as every other product workspace's, the toolchain as
devDependencies, and they are admissible precisely because nothing under its sources imports them:
two are read by tsc and by ESLint, and the rest are resolved by its own scripts and runner config
rather than by a module under `src/`.
[Dependency Direction](../../../dependencies/dependency-direction.md) carries that argument.

## A Tooling Package Lists Its Dependents

A tooling package lists, as `workspace.dependents` beside its sub-type and delivery model, the
tooling packages allowed to depend on it, `[]` where none may, and another tooling package imports
or declares it only where it is on that list. Every package deciding who uses it is what keeps the
tooling a graph rather than a web, in which a change to one package reaches every other.
[Tooling Layers](../../../dependencies/tooling-layers.md) argues the list and the layers derived
from it, and `yarn workspaces:check` fails a tooling package that declares no list.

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

// Correct: no tooling package may depend on this one, and the empty list says so.
{
  "workspace": {
    "delivery": "just-in-time",
    "dependents": [],
    "subtype": "tooling",
    "type": "package"
  }
}

// Disallowed: no list at all, which `yarn workspaces:check` fails, because an absent list states
// nothing about who may depend on the package.
{
  "workspace": {
    "delivery": "just-in-time",
    "subtype": "tooling",
    "type": "package"
  }
}
```

Between tooling packages, the manifest follows the code. A package whose code imports another
declares it in `dependencies`, so the manifest records the edge the code makes, and a toolchain
package that only its config files or bins use is declared in `devDependencies`:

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

`@tooling/tsconfig` publishes JSON configs and nothing else, so it declares no `tsconfig.json` of
its own and no `type` field: there is no JavaScript for either to describe. Its configs sit in
`src/`, and its manifest exports each under the name a consumer extends, so
`"extends": "@tooling/tsconfig/tsconfig.node.json"` never names the directory.

```json
// Correct, in a consumer's tsconfig.json: the name the manifest exports, which never names src/.
{ "extends": "@tooling/tsconfig/tsconfig.node.json" }

// Disallowed, in the same file: the path names src/, which the exports map does not publish, so
// the consumer reaches past the package's public names.
{ "extends": "@tooling/tsconfig/src/tsconfig.node.json" }
```

[Workspace Manifest Fields](../../manifests.md) records it as the case where an absent `type` is a
property of the workspace rather than a style, and `yarn workspaces:check` exempts it from the
tsconfig requirement by name. Exempting it by name rather than by inferring "no TypeScript, no
config needed" is deliberate: the inference would also exempt a workspace that had lost its config
by accident.
