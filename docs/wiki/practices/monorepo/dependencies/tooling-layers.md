<!-- Rule-sync: c5751adffc8e -->

# Tooling Layers

<!-- illustrative-names: @larder/lib @tooling/example -->

[Dependency Direction](./dependency-direction.md) governs the graph the product workspaces form.
This page governs the tooling packages under `tooling/`, and the line between the two.

A tooling package that may import any other forms a web rather than a graph: understanding one
package means knowing every package around it, and a change to one reaches all of them. The same
freedom lets each change put its logic wherever is nearest, so the same job ends up written in
several packages, and a fix made to one copy never reaches the others. Giving every package a say in
who may depend on it, and keeping those permissions acyclic, turns the web into a graph with an
order: a package depends only on packages that admit it, and a change reaches only the packages it
admitted.

## Every Tooling Package Lists Who May Depend on It

A tooling package declares, as `workspace.dependents`, the tooling packages allowed to depend on it,
and `[]` where none may. [Dependents](./dependents.md) states what the list enforces for any
workspace; every package sub-type requires it, so no tooling package is open to everything by
omission:

```json
// Correct: @tooling/monorepo admits the packages that depend on it, and no other.
{
  "name": "@tooling/monorepo",
  "workspace": {
    "delivery": "just-in-time",
    "dependents": [
      "@tooling/agents",
      "@tooling/docs",
      "@tooling/eslint",
      "@tooling/github",
      "@tooling/prettier"
    ],
    "subtype": "tooling",
    "target": { "name": "@tooling/monorepo", "path": "tooling/monorepo" },
    "type": "package"
  }
}
```

```json
// Disallowed: @tooling/monorepo declares no list, so every tooling package may import it, and a
// change to it reaches all of them.
{
  "name": "@tooling/monorepo",
  "workspace": {
    "delivery": "just-in-time",
    "subtype": "tooling",
    "target": { "name": "@tooling/monorepo", "path": "tooling/monorepo" },
    "type": "package"
  }
}
```

An import by a package the target does not list is the edge the lists exist to refuse, because it is
the first strand of the web coming back:

```typescript
// Correct, in a module of @tooling/docs: @tooling/monorepo lists @tooling/docs.
import { Repository } from '@tooling/monorepo/model';

// Disallowed, in a module of @tooling/monorepo: @tooling/agents lists no package.
import { libraryEntries } from '@tooling/agents/rules';
```

A list says what may not happen as well as what may. A package that sits low in the graph is not
thereby open to everything above it: where it lists one dependent, every other package is refused,
however far above it that package sits.

### The Layers Are Derived, and the Reference Page Draws Them

The layers are a reading of the lists rather than a field, counted as [Dependents](./dependents.md)
defines them. This page never lists which package sits where or who may depend on whom. The
manifests already say it, and a second copy drifts from the first the day one of them changes.
[Tooling Layers](../../../reference/architecture/tooling-layers.md) under reference draws the graph,
with a solid arrow for each dependency a package declares and a dashed one for each it is allowed
and does not use, generated from the manifests by `yarn docs:layers`. `yarn docs:layers:check` fails
CI when the committed page no longer matches them, so a manifest that changes its list changes the
diagram in the same commit.

The diagram that follows draws the shape of the whole arrangement, with the product workspaces and
the root beside the tooling, and each of its arrows runs from what is imported to what may import
it:

```mermaid
flowchart TB
  subgraph tooling["Tooling packages, in the layers their dependents derive"]
    direction TB
    low["Layer 0"] --> mid["Layer 1"] --> high["Layer n"]
  end
  product["A product workspace's config files, scripts and tests"]
  root["The root scope's config files"]

  tooling -.->|"the toolchain, @tooling/github, @tooling/monorepo"| root
  tooling -.->|"the toolchain, @tooling/testing"| product
```

### Code Imports Are Dependencies, and Tool Use Is a devDependency

A package whose code imports another declares it in `dependencies`, so the manifest records the edge
the code makes. A toolchain package that only a config file or a bin uses is declared in
`devDependencies`, and that is the one block where the constraint admits a toolchain package that
does not list the declarer. The split keeps the manifest honest in both directions: a code edge
cannot hide as a devDependency, and a config file's use of the toolchain is not mistaken for one.

## The Toolchain Is Exempt in Config Files and Scripts

Every workspace lints, formats, type-checks and tests, and the packages that make it do so sit low
in the graph or in the middle of it. The toolchain is `@tooling/cspell`, `@tooling/eslint`,
`@tooling/prettier`, `@tooling/testing` and `@tooling/tsconfig`, declared once as
`ToolchainPackages` in `tooling/eslint/src/constants.mjs`, which the lint rule
`larder/no-unlisted-workspace-imports` and the constraint in `yarn.config.cjs` both read.
`@tooling/cspell` belongs to the toolchain because it is a config package a root tool reads, as the
other four are. Every tooling package's config files and scripts may use the toolchain whatever the
package lists, so a package that `@tooling/eslint` itself depends on still lints itself with
`@tooling/eslint`.

The exemption covers the file, never the package. A test is code, and imports the toolchain only
where the toolchain package lists its package:

```typescript
// Correct, in the eslint.config.mjs of @tooling/lib: a config file takes the toolchain.
import config from '@tooling/eslint';

// Disallowed, in a spec of @tooling/lib: a test is code, and @tooling/prettier does not list lib.
import { formatMarkdown } from '@tooling/prettier/format-markdown';
```

The import-boundary rules tell the kinds of file apart by path alone, by one classification they
share:

| File kind | What makes a file one                                                      |
| --------- | -------------------------------------------------------------------------- |
| Config    | `*.config.*` at the workspace's root, or a module under its `eslint/`      |
| Test      | Under `tests/`, `test/` or `__tests__/`, or named `*.test.*` or `*.spec.*` |
| Script    | Under `scripts/` or `src/scripts/`, or in an entry folder of a module      |
| Source    | Every other file                                                           |

A config file is anchored to the workspace's root because every one a tool reads sits there, and a
`*.config.*` module deeper in a workspace is the workspace's own code. A service's `src/config/`
modules load at boot, in an image installed without its devDependencies, so a toolchain import from
one of them would pass lint and fail at startup; classified as source, it is refused.

### Why the Toolchain Exemption Is Safe

The exemption would reopen the web if a config file loaded code the package it configures may not
depend on. It does not, because the part of `@tooling/eslint` a config file loads (`src/configs/`,
`src/plugins/`, `src/support/rules/` and `src/constants.mjs`) imports no workspace but three modules
of `@tooling/monorepo`, and none of the three imports anything outside its own files:

- **The dependents parser**: the parser of the `workspace.dependents` field, at
  `@tooling/monorepo/workspaces/dependents`
- **The internal scopes**: `InternalScopes`, at `@tooling/monorepo/config/scopes`
- **The feature order**: the order `larder/feature-import-order` holds an app's features to, at
  `@tooling/monorepo/model/feature-graph/order`

Loading the lint config of `@tooling/lib` therefore runs no code from `@tooling/github`, and from
`@tooling/monorepo` only the declaration of a list, a parser over it and the feature order's reading
of feature paths. A `no-restricted-imports` entry in `tooling/eslint/eslint.config.mjs` holds that
part to it, naming the three modules as its only exceptions.

The dependents parser and the internal scopes sit in `@tooling/monorepo` rather than in
`@tooling/eslint` because monorepo's own graph checks read them at run time, and monorepo reading
them from eslint would close a cycle once `@tooling/github` depends on monorepo: eslint's bins
already import github's git readers. The feature order sits there because it is part of the feature
graph model, which the `Repository` model builds for each app. A product workspace's config file
still imports only the toolchain, since `@tooling/eslint/constants` re-exports `InternalScopes`
rather than sending the reader to monorepo.

The toolchain's bins are the other half of the argument. `eslint-all`, `eslint-changed`,
`prettier-all`, `prettier-changed` and `prettier-write` import `@tooling/github` and `@tooling/lib`,
which list the toolchain, and every workspace's scripts run them. A defect in either package
therefore fails those scripts in every workspace at once, which is loud rather than silent, and
nothing reaches a lint config through them.

## A Product Workspace Takes Tooling Only Where a Tool Reads It

A product workspace is built and shipped, and tooling is used while developing and never shipped, so
the line between the two runs through the product's files by what reads them:

| File kind      | May import         |
| -------------- | ------------------ |
| Config         | The toolchain      |
| Script or test | `@tooling/testing` |
| Source         | No tooling package |

A test runs on the machine of a developer and in CI, where the test helpers belong. A module under
the sources of a product runs wherever the product does, and tooling reaching it would put
development-only code into a runtime. A script's helpers (the command-line seams, the styled writer,
the caught-error readers) come from `@larder/node-lib`, a product package, so no tooling package
serves a product script at all:

```typescript
// Correct, in a product workspace's tests/roster.test.ts: a test may use the test helpers.
import { withScratchDir } from '@tooling/testing/scratch-dir';

// Disallowed, in a product workspace's src/roster/roster.service.ts: tooling reaches no runtime.
import { withScratchDir } from '@tooling/testing/scratch-dir';
```

The manifest follows the same line, and [Dependency Direction](./dependency-direction.md) states it,
since that rule is the one a manifest's write loads: a product workspace declares tooling only as
`devDependencies`, and only the toolchain and `@tooling/testing`.

## Nothing in Tooling Depends on the Product but `@larder/node-lib`

A tooling package imports no product workspace, `@larder/lib` included, and declares none. The
product depends on the tooling where a tool reads it, so an edge the other way closes a cycle
through the two, and a product change would then reach the tooling that checks it.

`@larder/node-lib` is the one exception, and `ToolingProductPackages` in
`tooling/eslint/src/constants.mjs` lists it for `larder/no-tooling-product-imports` and
`yarn constraints`. It holds what product scripts and tooling both need and what runs on Node alone:
the command-line seams, the styled writer, the caught-error readers and the typed registry. It
imports no workspace, so the edge closes no cycle, and Node runs its sources directly, so depending
on it puts no build ahead of a hook or a tooling script, which a compiled package such as
`@larder/lib` would. Any other helper both sides need belongs in it where it runs on Node alone and
imports no workspace, and in a tooling package otherwise.

## The Root Imports Only the Toolchain, and Only From Its Config Files

The root scope is every file outside a workspace, which the root `eslint.config.mjs` lints. No
`workspace.dependents` list admits it, so it is held to a line of its own: a root file imports a
workspace only where it is a config file a root tool looks for (a `*.config.*` file at the
repository root, by the same file-kind table that classifies a workspace's files) and only from
`RootConfigPackages` in `tooling/eslint/src/constants.mjs`. That is the toolchain, `@tooling/github`
for `commitlint.config.mjs`, and `@tooling/monorepo` for `yarn.config.cjs`, which reads the taxonomy
because the constraint validates every manifest against it. Each of those tools looks for its config
at the root, and that is the only reason any of them is there.

Every other root file imports no workspace, and whatever needs one moves into it. A file outside a
workspace that imports one is checked against that package by the root lint but sits outside every
graph that selects work by what changed: a change confined to the package can break the root file,
and only a lint of the whole root scope finds out, uncached, since ESLint's cache replays a file's
result unless the file or the configuration changed. Keeping the root free of workspace imports
removes the edge instead of chasing it. A hook's or a skill's entry point therefore lives in
`@tooling/agents`, which Claude Code runs by path.

```typescript
// Correct, in the root cspell.config.mts: CSpell reads its config at the root, and the config
// takes the toolchain.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

// Disallowed, in a root script: the root scope imports no workspace outside its config files.
import { RepoRoot } from '@tooling/lib/constants';
```

The root manifest follows the same line: its `workspace:*` dependencies are `RootConfigPackages` and
nothing else, because a workspace declared there is one nothing at the root is allowed to import. A
root script that runs another workspace's script through `yarn workspace <name> …` declares nothing
for it.

### A Root Config Takes Types From a Public Type Surface

A root config file may also take types, by `import type` or `export type` alone, from a module under
a prefix in `RootConfigTypeSurfaces`, declared in `tooling/monorepo/src/config/scopes.mts` and
re-exported from `tooling/eslint/src/constants.mjs`. The one surface is
`@tooling/agents/public-surface-types/`, which holds the types `checks.config.mts` and a machine's
`checks.config.local.mts` are checked against.

The case for admitting it is that the alternative costs more than the edge. The check schedule is
read by `@tooling/agents`, so the shape its config must take is declared there, and a config typed
against nothing loses its editor checking: a misspelled cell is then caught only when the loader
reads the file and reports it rejected. A type import is erased before the config loads, so it runs
none of the package's code, and the edge it does add (a TypeScript reference from the root into the
package) is confined to one folder that holds only the types put there on purpose. Any other module
of the package stays out of the root's reach, by value or by type, and the root manifest declares
nothing for it.

```typescript
// Correct, in the root checks.config.mts: a type from the public type surface, erased at load.
import type { CheckConfig } from '@tooling/agents/public-surface-types/check-schedule';

// Disallowed, in the same file: the type comes from outside the surface, so the root reaches into
// the package's internals.
import type { CheckConfig } from '@tooling/agents/check-schedule';
```

## No Workspace Imports From `.claude/` or `.github/`

A file under `.claude/` or `.github/` belongs to no package, so an import of one by relative path is
an edge no manifest records and no list admits. Nothing imports from either directory apart from the
root workspace's own `.claude/` files, from one another. A relative path that leaves a tooling
package, or enters one, is refused for the same reason, and a workspace reaches another by its
package name:

```typescript
// Disallowed, in a spec of @tooling/docs: the relative path leaves the package for another one.
import { gitOrNull } from '../../github/src/git/runner.mts';

// Correct, in the same spec: the module is imported from its own package.
import { gitOrNull } from '@tooling/github/git';
```

A file read before an install is the one exception. A hook's guard, the seeding of a fresh worktree
and the hook that explains a missing install run before the checkout has a `node_modules`, where no
package resolves by its name, so such a file reaches a file of another tooling package by relative
path. It does so only along an edge `BootstrapEdges` in
`tooling/eslint/src/plugins/larder/rules/import-boundaries/` names, and only into a file that
imports nothing but Node's built-ins, so the edge never pulls in a package the install has not
provided:

```typescript
// Correct, in tooling/agents/src/hooks/run-hook.mts: an edge the rule names, into a built-ins-only
// file.
import { readStdin } from '../../../lib/src/claude-hooks.mts';

// Disallowed, in the same file: no edge names this target, so the import goes by package name.
import { RepoRoot } from '../../../lib/src/constants.mts';
```

## Every `git` and `gh` Call Runs Through `@tooling/github`

Running git is the job most often written twice. The root of a checkout, the base a branch is diffed
against, the files a branch changed and the files git tracks are each easy to compute in a line, and
each copy computes them slightly differently, so two tools asked the same question about one branch
answer it differently. `@tooling/github` holds one implementation of each, and every tooling
package, and every hook and skill one holds, imports it. The modules it offers are the ones its
`exports` map lists.

Inside `@tooling/github`, the same reasoning reaches one level further: every `git` command is a
method of `GitClient` and every `gh` call a method of `GitHubClient`, both in
`tooling/github/src/client/`, apart from the `git` commands of the modules that run git directly. A
runner call spelled inside a model is a second copy of the command's arguments and its output
parsing, and the next model to need it writes a third. A model or a script therefore takes the
client and asks it, and a command the client lacks is added to the client. Only the clients call the
runners, apart from code a change has not yet converted.

```typescript
// Correct: the command is a method of the client, which owns its arguments and its parsing.
const behind = GitClient.at({ cwd: root }).getCommitsBehind({ base, head });

// Disallowed: a model runs the shared runner itself, so the command is spelled in two places.
const listing = gitOrNull(['rev-list', '--count', `${head}..${base}`], { cwd: root });

// Disallowed: a second runner, which drifts from the first the moment either is fixed.
const git = (args: readonly string[]): string => execFileSync('git', args, { encoding: 'utf8' });
```

A module of the tooling packages runs git directly only where it cannot use `GitClient`, and these
modules are such cases:

- **`@tooling/testing`'s git-environment probe**: it runs `git rev-parse --local-env-vars` to learn
  which variables to clear before a suite, and every Vitest config loads it. `@tooling/testing`
  lists `@tooling/github`, whose own suites load it, so an import the other way would be a cycle.
- **`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`**: the `post-checkout` hook runs
  it by path to seed a new worktree, before that worktree has a `node_modules`, so it can import
  nothing but Node's built-ins and its own package's modules by relative path.
- **`tooling/github/src/worktrees/head-source.mts`**: the hook runner's fallback reads the head
  commit and extracts that commit's hook source through it, at a time when the tooling's modules may
  be the ones that do not load. It must load when no other tooling module does, so it imports
  nothing but Node's built-ins and relative paths.

## These Checks Enforce It

A restructure that nothing enforces drifts back one convenient import at a time. These checks turn
the next wrong-way edge into an error, and each reads `workspace.dependents` from the manifests:

| Check                                             | Catches                                                                                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `larder/no-unlisted-workspace-imports`            | An import the target's list does not admit, or of the toolchain outside a config file or a script                              |
| `larder/no-product-source-tooling-imports`        | A product workspace's import of tooling outside what its file kind may import                                                  |
| `larder/no-tooling-product-imports`               | A tooling import of a product workspace other than `@larder/node-lib`                                                          |
| `larder/no-root-imports-of-non-config-workspaces` | A root file's import of a workspace outside a root config file or `RootConfigPackages`                                         |
| `larder/no-relative-workspace-crossing`           | A relative path into or out of a tooling package, out of the root, or into `.claude/` or `.github/`, outside `BootstrapEdges`  |
| `larder/no-ui-imports-outside-base-star`          | A UI package edge outside the star around `@ui/base`                                                                           |
| `larder/no-external-module-entry-imports`         | An entry folder or `exec.mts` imported from outside its folder                                                                 |
| `larder/no-external-plugin-folder-imports`        | A plugin folder imported from outside that plugin and its specs                                                                |
| `no-restricted-imports`                           | A workspace import where config files load `@tooling/eslint`                                                                   |
| `yarn constraints`                                | A declared dependency the target does not admit, across the product line, or outside `RootConfigPackages` in the root manifest |
| `yarn workspaces:check`                           | A package with no list, an entry that reaches no workspace, or a cycle                                                         |

The lint rules read the manifests as JSON through `node:fs` rather than importing
`@tooling/monorepo`'s reader, because the reader is outside the two import-free files the lint layer
may load, and the constraint reads the field from the manifests Yarn hands it.

### The Import-Boundary Rules Are One Family, Set Together

The eight `larder/` rules in the table above are one family, in
`tooling/eslint/src/plugins/larder/rules/import-boundaries/`, one file per rule. Three of them hold
boundaries that other pages state:

- **`larder/no-ui-imports-outside-base-star`**: the star the UI packages form around `@ui/base`,
  stated in [UI Packages](../structure/packages/ui/contract.md)
- **`larder/no-external-module-entry-imports`**: a tooling package's entry folders, which only their
  own files import, and every `exec.mts`, which nothing imports, stated in
  [Tooling Modules](../structure/packages/tooling/modules.md)
- **`larder/no-external-plugin-folder-imports`**: a plugin's folder, which only its own files and
  its specs import, stated in [Plugins](../../ai/plugins.md)

One factory builds every rule in the family. It owns what the rules share (the selector over every
import, re-export, dynamic import and `require`, the lookup of the importing workspace, the
classification of file kinds and the report), and each rule supplies only its check, its messages
and its description. Where two rules could claim one import, the later one skips it by calling the
earlier one's predicate, so no import is reported twice. A rule cannot see which others are enabled,
so the family is set together: with an earlier rule off, an import it claims is reported by none.

Each rule is set to `error` in `tooling/eslint/src/configs/base/core.mjs`, the base config every
workspace spreads, and takes no options. Each reports under its own id:

```text
tooling/monorepo/src/workspaces/validation/validate-structure/exec.mts
  20:1  error  @tooling/monorepo may not import @tooling/agents, which admits no workspace: a
               workspace that declares workspace.dependents is imported only by the workspaces it
               admits. See docs/wiki/practices/monorepo/dependencies/dependents.md.
               larder/no-unlisted-workspace-imports
```

A report on a root file names the file, the package and where the code belongs:

```text
scripts/report.mjs
  1:1  error  scripts/report.mjs sits outside every workspace and may not import @tooling/lib: the
              root scope imports only @tooling/cspell, @tooling/eslint, @tooling/prettier,
              @tooling/testing, @tooling/tsconfig, @tooling/github, @tooling/monorepo, and types
              alone from @tooling/agents/public-surface-types/, and only from a config file a root
              tool looks for, so code that needs @tooling/lib belongs in a workspace that may
              depend on it. See
              docs/wiki/practices/monorepo/dependencies/tooling-layers.md.
              larder/no-root-imports-of-non-config-workspaces
```

The family's shape (rule ids of their own, set in the base, taking no options) matters because the
one property the enforcement needs is that no workspace can be left out. A `no-restricted-imports`
entry in the base config would be replaced wholesale by any workspace that sets the rule for itself,
since flat config replaces the options of a rule rather than merging them, and the boundary would
vanish from that workspace with no report. A factory each workspace calls in its own config has the
same hole: the workspace that forgets to call it has no enforcement and nothing says so. The
family's factory runs inside the plugin, never in a workspace's config, so it opens no such hole,
and a rule id assigned in the base and configurable by nobody has neither.

### `yarn constraints` Covers What ESLint Cannot See

ESLint reads imports, and a manifest can declare a dependency no file imports, a `tsconfig.json`
`extends` a package, and a package script runs another's bin. The constraint in `yarn.config.cjs`
checks every internal dependency a manifest declares, and runs inside every install as well as in
CI:

```text
➤ @tooling/lib may not depend on @tooling/github in dependencies: @tooling/github admits
  @tooling/agents, @tooling/docs, @tooling/eslint, @tooling/prettier as workspace.dependents — see
  docs/wiki/practices/monorepo/dependencies/dependents.md
```

The constraint also holds the root manifest, which no list reaches: a `workspace:*` dependency there
outside `RootConfigPackages` fails, so a root file that cannot import a package cannot declare it
either.

### `yarn workspaces:check` Holds the Field Itself

Where the lint rule and the constraint read the lists, `yarn workspaces:check` checks the lists
themselves: every package declares one, each entry reaches a workspace, and the lists together,
every selector resolved, form no cycle.

```text
✖ @tooling/example: a package/tooling lists the workspaces allowed to depend on it as
  workspace.dependents, and declares none
```
