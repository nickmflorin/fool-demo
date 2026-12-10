# Adding a Workspace: Every Touchpoint

This page inventories every file outside a new workspace's own directory that names workspaces,
stating what each one holds and whether a new workspace has to be added to it by hand or is picked
up automatically. What a new workspace must declare, and why, is
[Practices → Adding a Workspace](../../practices/monorepo/adding-a-workspace.md); this page is the
inventory that rule points at.

`yarn docs:touchpoints:check` holds the page to the repository from the other side. It fails when a
tracked file outside the documentation, the rule trees and the specs names four or more workspace
directories and the page carries neither a row for it nor an entry under _Surfaces That Take No
Entry_, so a file that lists workspaces cannot go unlisted here.

A touchpoint is one of two kinds, and the distinction is the whole value of the page:

- **Derived**: the file reads the root `workspaces` array or walks the manifests, so declaring the
  workspace is enough.
- **Hand-maintained**: the file lists workspaces by name or path, so a new workspace is invisible to
  it until someone adds an entry. A missing entry fails silently, as a job that never runs, which is
  why these files are listed on this page rather than discovered.

## The Workspace Graph

The root manifest declares the workspace graph, and these files read or restate it:

| File                                                                   | Holds                                                                                       | Kind            | A new workspace needs                                                                                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json` (root) `workspaces`                                     | Every workspace, in the form Practices → Folder Groups states                               | Hand-maintained | Its entry, always                                                                                                                                  |
| `package.json` (root) fan-out scripts                                  | The `dev`, `typecheck`, `test` and `eslint` fan-outs, which exclude only the root workspace | Derived         | Nothing; a workspace lacking one of those scripts is skipped without an entry                                                                      |
| `tooling/monorepo/src/config/scopes.mts` `InternalScopes`              | Every package-name scope a workspace carries                                                | Hand-maintained | Its scope, where no workspace carries it yet; `yarn workspaces:check` fails without it                                                             |
| `tooling/monorepo/src/config/workspaces.mts` `WorkspacePropertiesById` | Every workspace's name and path, keyed by its generated `WorkspaceId`                       | Hand-maintained | Its row, once `yarn workspace @tooling/monorepo workspaces:ids` has added its id; the compiler and `yarn workspaces:check` fail without it         |
| `yarn.config.cjs`                                                      | The catalog policy, the taxonomy check                                                      | Derived         | Nothing; the taxonomy check requires the workspace to be created at its target                                                                     |
| `docs/wiki/reference/codebase-index.md`                                | The generated package and taxonomy tables                                                   | Derived         | `yarn docs:index` run after it is declared, which `yarn docs:index:check` fails CI without                                                         |
| `docs/wiki/reference/architecture/tooling-layers.md`                   | The generated tooling graph, and who may depend on each package                             | Derived         | Where it is a tooling package, `workspace.dependents` in its manifest and then `yarn docs:layers`, which `yarn docs:layers:check` fails CI without |

## Continuous Integration

Continuous integration selects, runs and gates a workspace's checks through these files:

| File                                                     | Holds                                                                                       | Kind            | A new workspace needs                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `tooling/monorepo/src/config/affected.mts` `OutputOf`    | Workspace name to the CI output that gates it                                               | Hand-maintained | An entry, or no change to it ever selects a job                                                                      |
| `tooling/monorepo/src/config/affected.mts` `Typechecked` | The workspaces root `yarn typecheck` compiles                                               | Hand-maintained | Its output, if root `typecheck` reaches it; `tooling/github/tests/affected/affected.test.mts` fails when this drifts |
| `.github/workflows/ci.yml` `WORKSPACES`                  | The workspaces the one `checks` job runs Prettier, ESLint, the typecheck and the tests over | Hand-maintained | Its name in the list, or CI never checks it; the `cspell` step names the directories it lints separately             |

## Development Environment

The configuration of the lint and the formatter names workspaces in these files:

| File                       | Holds                                                        | Kind            | A new workspace needs                         |
| -------------------------- | ------------------------------------------------------------ | --------------- | --------------------------------------------- |
| `eslint.config.mjs` (root) | The ignore list keeping the root lint out of every workspace | Derived         | Nothing                                       |
| `.prettierignore`          | Generated files Prettier must not rewrite                    | Hand-maintained | An entry, only if it commits generated output |

## Documentation

The reference wiki documents each workspace, and checks part of that documentation, in these places:

| File                                                     | Holds                                            | Kind            | A new workspace needs                                                               |
| -------------------------------------------------------- | ------------------------------------------------ | --------------- | ----------------------------------------------------------------------------------- |
| `docs/wiki/reference/workspaces/<folder-group>/<name>/`  | The workspace's own reference module             | Hand-maintained | An `index.md` carrying its primary information, and a page for each further subject |
| `docs/wiki/reference/workspaces/<folder-group>/index.md` | The numbered list of that folder group's modules | Hand-maintained | An entry                                                                            |

## Rules and the Dependency Graph

The rule corpus scopes rules to workspace directories, and states which way the graph's edges point,
in these files:

| File                                                                | Holds                                                         | Kind            | A new workspace needs                                                                                                                                                                     |
| ------------------------------------------------------------------- | ------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.rule-library/monorepo/structure/**/contract.md`                   | The workspaces each sub-type's contract binds                 | Hand-maintained | Its directory in its sub-type's `paths:`, unless its folder group's glob is already there; `yarn workspaces:globs:check` fails without either                                             |
| Any other rule whose `paths:` names a workspace directory           | The workspaces a rule scoped to one kind attaches to          | Hand-maintained | Its directory wherever a sibling of the same kind appears. `yarn workspaces:globs:check` checks the rules it has an expectation for, and nothing checks the rest                          |
| `tooling/monorepo/src/config/rules.mts` `PathTokenExpansions`       | The directories the workspace path tokens name                | Hand-maintained | Its directory where it belongs to `react-workspace`, `tooling-workspace`, `frontend-workspace`, `react-router-app` or `service-workspace`; `yarn workspaces:globs:check` fails without it |
| `tooling/agents/src/rules/validation/validate-globs/validate.mts`   | Which workspaces each kind of rule is expected to bind        | Hand-maintained | An entry in `ModuleLayoutWorkspaces`, only if it is a tooling workspace laid out by module                                                                                                |
| `tooling/eslint/src/plugins/larder/rules/import-boundaries/`        | The relative-path exceptions for files read before an install | Hand-maintained | An edge, only if a file it reads before an install imports another tooling package by relative path                                                                                       |
| `.github/instructions/`                                             | The generated mirror, carrying the globs as `applyTo`         | Derived         | `yarn rules:build` after the two `paths:` edits                                                                                                                                           |
| `docs/wiki/practices/monorepo/dependencies/dependency-direction.md` | Which way an edge in the workspace graph may point            | Hand-maintained | Nothing where it joins an existing layer; an edit where it adds a layer or an exemption                                                                                                   |

## Surfaces That Take No Entry

Several surfaces look as though they list workspaces, and a new workspace adds nothing to them:

- **The local-verifying skill's input tables**, in
  `tooling/monorepo/src/config/local-verifying.mts`, name the workspace directories whose change
  makes a check stale or in which a check runs. They are inputs of the checks rather than a registry
  of workspaces.
- **The root ESLint ignore list** reads the `workspaces` array, so a workspace is excluded from the
  root lint the moment it is declared.
- **The context-budget ledger**, `context-budget.ledger.yaml`, is rewritten by
  `yarn context-budget:record`, its one writer.
- **The root `CLAUDE.md`** points at the generated codebase index rather than listing packages, so
  no document lists a new workspace by hand except its own reference module and the workspaces
  index.
