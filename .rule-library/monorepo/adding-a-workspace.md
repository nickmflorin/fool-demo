---
description:
  'The act of adding a workspace: classify it, create it at its target, and reach every
  hand-maintained surface that stays blind to it until it is told'
paths:
  - '**/eslint.config.mjs'
  - '**/package.json'
  - '**/tsconfig*.json'
  - '**/vitest.config.*'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block', 'tree']
enforcement:
  - type: 'tool'
    by:
      - 'constraints'
      - 'workspaces:check'
      - 'docs:index:check'
      - 'docs:layers:check'
      - 'workspaces:globs:check'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace', 'architecture.placement']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/adding-a-workspace.md -->

# Adding a Workspace

Add a workspace in one change. A workspace missing any step below is invisible to something (the
codebase index, the linter, CI's change detection, a deploy trigger), and the omission reports
nothing.

What a workspace **contains** is `docs/wiki/practices/monorepo/structure/`, and this rule never
restates it. This rule covers only what is true while a workspace is being created.

## Classify It Before Writing a File

The sub-type decides the workspace's path, name, tsconfig base, producing task and sources root, so
choose it first. `docs/wiki/practices/monorepo/structure/taxonomy.md` is how to choose, and the
sub-type's module under `structure/` states what the choice settles.

## Create It at Its Target

A new workspace is created at its target path, under its target name, from its first commit, never
at a convenient location with a move planned. `yarn constraints` fails one that is not, and
`docs/wiki/practices/monorepo/structure/taxonomy.md` states the rule and the burn-down list of
existing workspaces it exempts.

- Declare it in the root `package.json` `workspaces` array, in the form
  `docs/wiki/practices/monorepo/structure/folder-groups.md` states for the array. The path is the
  sub-type's folder group plus the workspace's name.
- Where its name or target name carries a scope no workspace carries yet (a new folder group's, or a
  new product's), add the scope to `InternalScopes` in `tooling/monorepo/src/config/scopes.mts` in
  the same change. `yarn workspaces:check` fails a workspace whose scope the list lacks.

## Declare What the Structure Rules State

The first commit carries every row of `docs/wiki/practices/monorepo/structure/every-workspace.md`,
the one list of what every workspace carries. Two rows bind the first commit in particular:

- **The Vitest suite**, which `docs/wiki/practices/monorepo/structure/testing.md` requires in the
  change that creates the workspace.
- **Every rule at `error`**, since a workspace created today has no backlog
  `docs/wiki/practices/code-quality/guardrails/eslint.md` would grandfather.

## Write Its Documentation in the Same Change

1. **Its reference module**: `docs/wiki/reference/workspaces/<folder-group>/<name>/index.md`, with a
   page beside it for each further subject and the folder group's own `index.md` listing it, per
   `docs/wiki/practices/documentation/workspace-documentation.md`. The module's `index.md` carries a
   `## Boundary` section stating what a module has to be to belong in the workspace, and naming, for
   each thing a reader might expect to find there that lives elsewhere, the workspace it belongs to.
   The index's own **What Belongs Here** is about the documentation module, never the package, per
   `docs/wiki/practices/documentation/index-pages.md`.
2. **`workspace.docs` in the manifest**, the repository-relative path of that module.
   `yarn docs:scripts:check` fails a workspace that declares none.
3. **A `README.md` at the workspace root**, carrying the workspace's name, one sentence and a link
   to that reference module, and nothing the module holds.
4. **A practices page, only where the workspace has a convention no other workspace shares.** A
   convention its sub-type shares belongs under `structure/`, and
   `docs/wiki/practices/workspaces/index.md` carries that test.
5. **`yarn docs:index`**, because `yarn docs:index:check` fails CI on a stale codebase index.
6. **`yarn docs:layers`**, for a tooling package, because its dependents and dependencies join the
   graph generated at `docs/wiki/reference/architecture/tooling-layers.md` and
   `yarn docs:layers:check` fails CI on a stale graph.

## Bind the Rules to It

A rule attaches by path, so a rule whose `paths:` lists workspaces by directory is blind to a new
one until the directory is added:

1. **Its sub-type's contract** under `.rule-library/monorepo/structure/`, whose `paths:` names every
   workspace of that sub-type, or the folder group itself, as `clis/**`, where no other sub-type
   shares the group. `yarn workspaces:globs:check` fails when a structure rule does not bind a
   workspace its module claims.
2. **Any rule scoped to a kind of workspace** the new one belongs to: the UI rules for a workspace
   carrying components, the api rules for a service built the same way. Search the library's
   `paths:` for a sibling workspace's directory, and add the new one wherever the sibling appears.
3. **`yarn rules:build`**, since the generated mirror carries the same globs as `applyTo`.

## Place It in the Dependency Graph

State the workspace's layer by what it depends on, before the first import is written, per
`docs/wiki/practices/monorepo/dependencies/dependency-direction.md`: an app depends on packages and
nothing depends on it; a package depends only on packages below it. Edit that rule only when the
workspace changes the graph rather than joining it: a new foundation layer, a new exemption, or a
source-level import ban of its own. `yarn constraints` holds a manifest to the direction either way.

A package also lists, as `workspace.dependents`, the workspaces allowed to depend on it, `[]` until
one should, and is admitted by the list of every package its code imports
(`docs/wiki/practices/monorepo/dependencies/dependents.md`, and for tooling
`docs/wiki/practices/monorepo/dependencies/tooling-layers.md`), unless a selector there already
admits it. That edit is the decision the imported package's owner reviews. `yarn workspaces:check`
fails a package that declares no list, and a list that closes a cycle.

## Reach the Surfaces That Cannot See It

Surfaces that list workspaces by hand stay blind to a new one until it is added, so reach every one
that applies in the same change:

- **Every workspace**: CI's affected selection.
- **A compiled package CI jobs compile against**: the library build.
- **A deployed app, and every package it comes to depend on**: that app's image and deploy trigger.
- **A workspace the end-to-end suite drives**: the suite's coverage map.

`docs/wiki/reference/monorepo/adding-a-workspace.md` lists every touchpoint, along with the four
surfaces that take no entry, where adding one is a mistake.
