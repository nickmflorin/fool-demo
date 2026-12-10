---
description:
  'Every tooling package lists the tooling packages allowed to depend on it, and the layers are
  derived from those lists; the toolchain is open to config files and scripts, nothing in tooling
  depends on the product but @larder/node-lib, the root imports only the toolchain from its config
  files, and every git or gh call runs through @tooling/github'
paths:
  - 'tooling/**'
  - '**/eslint.config*.mjs'
  - '**/vitest.config.*'
  - '**/yarn.config.cjs'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block']
enforcement:
  - type: 'tool'
    by:
      - 'constraints'
      - 'workspaces:check'
      - 'docs:layers:check'
      - 'eslint:larder/no-unlisted-workspace-imports'
      - 'eslint:larder/no-tooling-product-imports'
      - 'eslint:larder/no-product-source-tooling-imports'
      - 'eslint:larder/no-root-imports-of-non-config-workspaces'
      - 'eslint:larder/no-relative-workspace-crossing'
      - 'eslint:larder/no-ui-imports-outside-base-star'
      - 'eslint:larder/no-external-module-entry-imports'
      - 'eslint:larder/no-external-plugin-folder-imports'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/dependencies/tooling-layers.md -->

# Tooling Layers

<!-- illustrative-names: @larder/lib @tooling/example -->

Every tooling package lists, as `workspace.dependents` in its manifest, the tooling packages allowed
to depend on it, `[]` where none may. `docs/wiki/practices/monorepo/dependencies/dependents.md`
states what the list enforces for any workspace, and every package sub-type requires it. A tooling
package's code imports another only where that package lists it, and its manifest declares one only
on the same terms.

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

// Disallowed: no list is declared, so every tooling package may import it.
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

```typescript
// Correct, in a module of @tooling/docs: @tooling/monorepo lists @tooling/docs.
import { Repository } from '@tooling/monorepo/model';

// Disallowed, in a module of @tooling/monorepo: @tooling/agents lists no package.
import { libraryEntries } from '@tooling/agents/rules';
```

The layers are derived from the lists, as `docs/wiki/practices/monorepo/dependencies/dependents.md`
defines them. Never restate the graph or a package's layer:
`docs/wiki/reference/architecture/tooling-layers.md` draws both. `yarn docs:layers` generates that
page and `yarn docs:layers:check` holds it to the manifests, so a manifest that changes its list
regenerates the page in the same change.

A code import is declared in `dependencies`, and a toolchain package that only a config file or a
bin uses is declared in `devDependencies`, the one block where the constraint admits a toolchain
package that does not list the declarer.

## The Toolchain Is Exempt in Config Files and Scripts

The toolchain is `@tooling/cspell`, `@tooling/eslint`, `@tooling/prettier`, `@tooling/testing` and
`@tooling/tsconfig`, declared once as `ToolchainPackages` in `tooling/eslint/src/constants.mjs`.
Every tooling package's config files and scripts may import it, whatever it lists. A tooling
package's tests and other modules may not: a test is code, and imports the toolchain only where the
toolchain package lists its package.

- **Every tooling package's config files and scripts may import the toolchain, whatever the
  toolchain package lists.**
- **A tooling package's tests and other modules import the toolchain only where the toolchain
  package lists that tooling package.**

| File kind | What makes a file one                                                      |
| --------- | -------------------------------------------------------------------------- |
| Config    | `*.config.*` at the workspace's root, or a module under its `eslint/`      |
| Test      | Under `tests/`, `test/` or `__tests__/`, or named `*.test.*` or `*.spec.*` |
| Script    | Under `scripts/` or `src/scripts/`, or in an entry folder of a module      |
| Source    | Every other file                                                           |

```typescript
// Correct, in the eslint.config.mjs of @tooling/lib: a config file takes the toolchain.
import config from '@tooling/eslint';

// Disallowed, in a spec of @tooling/lib: a test is code, and @tooling/prettier does not list lib.
import { formatMarkdown } from '@tooling/prettier/format-markdown';
```

The part of `@tooling/eslint` a config file loads (`src/configs/`, `src/plugins/`,
`src/support/rules/` and `src/constants.mjs`) imports no workspace but three modules of
`@tooling/monorepo` that themselves import nothing outside their own files, so loading a workspace's
lint config runs no other workspace's code beyond declaring data:

- `@tooling/monorepo/workspaces/dependents`: the parser of the `workspace.dependents` field
- `@tooling/monorepo/config/scopes`: `InternalScopes`, which `src/constants.mjs` re-exports so a
  product workspace's config file reads it from the toolchain
- `@tooling/monorepo/model/feature-graph/order`: the feature order that
  `larder/feature-import-order` reads, which imports nothing outside its own folder

A `no-restricted-imports` entry in `tooling/eslint/eslint.config.mjs` bans every other workspace
specifier there, and any of the three importing anything outside itself breaks the exception.

- **The part of `@tooling/eslint` a config file loads imports no workspace but
  `@tooling/monorepo/workspaces/dependents`, `@tooling/monorepo/config/scopes` and
  `@tooling/monorepo/model/feature-graph/order`, and none of the three imports anything outside
  itself.**

## A Product Workspace Takes Tooling Only Where a Tool Reads It

- **A product workspace imports tooling from its config files, its scripts and its tests, and never
  from its sources.**
- **A product workspace's config files import the toolchain, its scripts and tests import
  `@tooling/testing`, and its sources import no tooling package.**

| File kind      | May import         |
| -------------- | ------------------ |
| Config         | The toolchain      |
| Script or test | `@tooling/testing` |
| Source         | No tooling package |

- **A product workspace's manifest declares tooling only as `devDependencies`, and only the
  toolchain and `@tooling/testing`, as
  `docs/wiki/practices/monorepo/dependencies/dependency-direction.md` states.**
- **A script's helpers come from `@larder/node-lib`.**

```typescript
// Correct, in a product workspace's tests/roster.test.ts: a test may use the test helpers.
import { withScratchDir } from '@tooling/testing/scratch-dir';

// Disallowed, in a product workspace's src/roster/roster.service.ts: tooling reaches no runtime.
import { withScratchDir } from '@tooling/testing/scratch-dir';
```

## Nothing in Tooling Depends on the Product but `@larder/node-lib`

- **A tooling package imports no product workspace, `@larder/lib` included, and declares none in its
  manifest, except `@larder/node-lib`, which `ToolingProductPackages` in
  `tooling/eslint/src/constants.mjs` lists.**
- **A helper both sides need belongs in `@larder/node-lib` where it runs on Node alone and imports
  no workspace, and in a tooling package otherwise.**

## The Root Imports Only the Toolchain, and Only From Its Config Files

The root scope is every file outside a workspace, and no `workspace.dependents` list admits it.

- **A root file imports a workspace only where it is a config file a root tool looks for (the file
  kinds above, measured from the repository root) and only from `RootConfigPackages` in
  `tooling/eslint/src/constants.mjs`: the toolchain, `@tooling/github` for `commitlint.config.mjs`,
  and `@tooling/monorepo` for `yarn.config.cjs`.**
- **Every other root file imports no workspace, so code that needs one moves into it.** A hook's or
  a skill's entry point lives in `@tooling/agents` and runs by path.

```typescript
// Correct, in the root cspell.config.mts: a config file a root tool reads takes the toolchain.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

// Disallowed, in a root script: the root scope imports no workspace outside its config files.
import { RepoRoot } from '@tooling/lib/constants';
```

- **The root manifest declares only `RootConfigPackages` as `workspace:*` dependencies, since a
  workspace declared there is one nothing at the root may import; `yarn constraints` fails any
  other.**
- **A root script that runs another workspace's script through `yarn workspace <name> …` declares
  nothing for it.**

### A Root Config Takes Types From a Public Type Surface

- **A root config file may also take types, by `import type` or `export type` alone, from a module
  under a prefix in `RootConfigTypeSurfaces`, declared in `tooling/monorepo/src/config/scopes.mts`
  and re-exported from `tooling/eslint/src/constants.mjs`.**
- **The root manifest declares nothing for the type surface.**

The one surface is `@tooling/agents/public-surface-types/`, which holds the types
`checks.config.mts` and a machine's `checks.config.local.mts` are checked against.

```typescript
// Correct, in the root checks.config.mts: a type from the public type surface, erased at load.
import type { CheckConfig } from '@tooling/agents/public-surface-types/check-schedule';

// Disallowed, in the same file: the type comes from outside the surface, so the root reaches into
// the package's internals.
import type { CheckConfig } from '@tooling/agents/check-schedule';
```

## No Workspace Imports From `.claude/` or `.github/`

- **Nothing imports a file under `.claude/` or `.github/` apart from the root workspace's own
  `.claude/` files, from one another.**
- **A relative path that leaves a tooling package, or enters one, is an error too, because a
  workspace reaches another by its package name.**
- **The one exception is a file read before an install: it reaches a file of another tooling package
  that imports only Node's built-ins by relative path, and only along an edge `BootstrapEdges` in
  `tooling/eslint/src/plugins/larder/rules/import-boundaries/` names.**

```typescript
// Correct, in tooling/agents/src/hooks/run-hook.mts: an edge the rule names, into a built-ins-only
// file.
import { readStdin } from '../../../lib/src/claude-hooks.mts';

// Disallowed, in the same file: no edge names this target, so the import goes by package name.
import { RepoRoot } from '../../../lib/src/constants.mts';
```

```typescript
// Disallowed, in a spec of @tooling/docs: the relative path leaves the package for another one.
import { gitOrNull } from '../../github/src/git/runner.mts';

// Correct, in the same spec: the module is imported from its own package.
import { gitOrNull } from '@tooling/github/git';
```

## Every `git` and `gh` Call Runs Through `@tooling/github`

- **Tooling packages, and the hooks and skills they hold, run `git` and `gh` through
  `@tooling/github`, never through a runner of their own.** The modules it offers are the ones its
  `exports` map lists.
- **Inside `@tooling/github`, every `git` command is a method of `GitClient` and every `gh` call a
  method of `GitHubClient`, both in `tooling/github/src/client/`, apart from the `git` commands of
  the modules that run git directly.** A model or a script takes the client and asks it, and a
  command the client lacks is added to the client. Only the clients call the `git`, `gitOrNull`,
  `gh` and `ghOrNull` runners, apart from code a change has not yet converted.

```typescript
// Correct: the command is a method of the client, which owns its arguments and its parsing.
const behind = GitClient.at({ cwd: root }).getCommitsBehind({ base, head });

// Disallowed: a model runs the shared runner itself, so the command is spelled in two places.
const listing = gitOrNull(['rev-list', '--count', `${head}..${base}`], { cwd: root });

// Disallowed: a second runner, which drifts from the first the moment either is fixed.
const git = (args: readonly string[]): string => execFileSync('git', args, { encoding: 'utf8' });
```

- **A module of the tooling packages runs git directly only where it cannot use `GitClient`, as in
  these cases:**
  - `@tooling/testing`'s git-environment probe: it runs `git rev-parse --local-env-vars` to learn
    which variables to clear before a suite, and `@tooling/testing` lists `@tooling/github`, whose
    own suites load it, so an import the other way would be a cycle.
  - `tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`: the `post-checkout` hook runs it
    by path before the new worktree has a `node_modules`, so it imports nothing but Node's built-ins
    and its own package's modules by relative path.
  - `tooling/github/src/worktrees/head-source.mts`: it reads the head commit and extracts that
    commit's hook source for the hook runner's fallback. It must load when no other tooling module
    does, so it imports nothing but Node's built-ins and relative paths.

## These Checks Enforce It

These checks hold the tooling layers, and each reads `workspace.dependents` from the manifests:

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

- The eight `larder/` rules sit in `tooling/eslint/src/plugins/larder/rules/import-boundaries/`, one
  file per rule, built by one shared factory.
- Each is set to `error` in `tooling/eslint/src/configs/base/core.mjs`, the base config every
  workspace spreads, with no options.
- Each reports in this form, naming its own id:

```text
tooling/monorepo/src/workspaces/validation/validate-structure/exec.mts
  20:1  error  @tooling/monorepo may not import @tooling/agents, which admits no workspace: a
               workspace that declares workspace.dependents is imported only by the workspaces it
               admits. See docs/wiki/practices/monorepo/dependencies/dependents.md.
               larder/no-unlisted-workspace-imports
```

The constraint in `yarn.config.cjs` and the structure check report a manifest instead:

```text
➤ @tooling/lib may not depend on @tooling/github in dependencies: @tooling/github admits
  @tooling/agents, @tooling/docs, @tooling/eslint, @tooling/prettier as workspace.dependents — see
  docs/wiki/practices/monorepo/dependencies/dependents.md

✖ @tooling/example: a package/tooling lists the workspaces allowed to depend on it as
  workspace.dependents, and declares none
```
