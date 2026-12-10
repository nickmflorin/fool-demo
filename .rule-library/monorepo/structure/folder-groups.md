---
description:
  'Each sub-type names one folder group at the repository root, every group holds its workspaces one
  layer deep, and a workspace is a declared directory carrying a manifest'
paths:
  - '**/package.json'
  - 'yarn.config.cjs'
  - 'tooling/monorepo/src/workspaces/taxonomy.mts'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block', 'tree']
enforcement:
  - type: 'tool'
    by: ['constraints', 'workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/folder-groups.md -->

# Folder Groups

<!-- illustrative-names: @larder/lib -->

<!-- illustrative-paths: packages/library -->

Every workspace's sub-type names one directory at the repository root (`apps/`, `services/`,
`clis/`, `packages/`, `ui/` or `tooling/`), and the workspace sits directly inside it.
`docs/wiki/reference/monorepo/structure/layout.md` draws the groups as a tree.

Which sub-type names which group is `docs/wiki/practices/monorepo/structure/taxonomy.md`, and
`tooling/monorepo/src/config/monorepo.mts` declares the pairing once for every consumer.
`yarn constraints` holds each workspace's target path to its sub-type's group, and
`yarn workspaces:check` holds it to the depth below. A group's scope is a package-name scope like
any other, so a new group adds it to `InternalScopes` in `tooling/monorepo/src/config/scopes.mts`,
per `docs/wiki/practices/monorepo/guardrails/eslint.md`.

## A Group Holds Its Workspaces One Layer Deep

- **A target path is the group and the workspace's own directory, with nothing between them.**
- **An app's directory carries the whole name**, so the directory and the workspace's name read the
  same.

```text
Correct: the group holds the workspace directly.
  packages/scheduling
  apps/insights-console
  ui/base

Disallowed: a product directory between the group and the workspace.
  packages/insights/scheduling
  apps/insights/console
```

`WorkspaceDepth` in `tooling/monorepo/src/config/monorepo.mts` is those two segments, and
`yarn workspaces:check` fails a target of any other depth.

- A group's workspaces are enumerated by one glob, `packages/*`, and a first segment classifies a
  workspace at its target.
- **A manifest any deeper is never a workspace's.** Which two-segment manifests are workspaces is
  the `workspaces` array's to say, because a project outside the toolchain can carry one inside a
  group.
- **A group's glob is never written down twice.** `WorkspaceGlobs` in
  `tooling/monorepo/src/config/monorepo.mts` is derived from the folder groups.

## A Workspace Is a Declared Directory Carrying a Manifest

Yarn resolves a workspace from the root manifest's `workspaces` array, and an entry is a workspace
only where the directory it names holds a `package.json`; which projects can be one at all is
`docs/wiki/reference/monorepo/structure/taxonomy.md`. Carrying a manifest is necessary and not
sufficient; a workspace is also:

- **A workspace is one install, resolved by the root `yarn.lock`.** `catalog:` and
  `yarn constraints` hold its manifest to the single version policy.
- **A workspace is resolvable by name.** Another workspace declares it as `workspace:*`, so an
  import of its name reaches the directory itself rather than a published copy.
- **A workspace is reachable by script.** `yarn workspace <name> <script>` runs in it, and
  `yarn workspaces foreach` can include it: the root ESLint fan-outs reach every workspace, and
  which other fan-outs skip a workspace is the root `CLAUDE.md`'s to say.

Three consequences:

- **A directory with no manifest is not a workspace**, whatever it holds and wherever it sits.
  Nothing imports it by a package name, and nothing runs a script in it.
- **A manifest in a directory no entry names is not a workspace either.** A package with a lockfile
  of its own is the usual case: `yarn workspace` does not reach it, the root fan-outs skip it, and
  `yarn constraints` does not police its dependencies.
- **A workspace is never nested inside another**, because hoisting rather than its own declaration
  would decide which copy of a dependency the inner one takes.

<!-- transitional: workspace-migration
     refresh: a workspace moves into its folder group, or the root manifest's workspaces array
       changes
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region, and replace the enumerated workspaces array in the root manifest with
       the per-group globs WorkspaceGlobs derives -->

> **Transitional.** Every workspace that has not yet reached its target path or name sits in the
> single `packages/` namespace the repository began with, so the root manifest enumerates every
> workspace by hand rather than globbing each group.

Until the last workspace reaches its target, the `workspaces` array names each path literally, and a
workspace that has not moved is classified through its manifest's `workspace.target` rather than
through its path. `PendingWorkspaceMigrations` in `yarn.config.cjs` lists the ones still to move,
and `docs/wiki/practices/monorepo/structure/taxonomy.md` governs the list.

Workspaces move one at a time, or one group at a time. A move updates every surface naming the path
(the `workspaces` array, CI path filters, Dockerfiles and deploy triggers, tsconfig references) and
removes the workspace from the pending list in the same change.

<!-- /transitional -->

## Deliberate Exceptions

Two paths break the pattern by decision, and they stay:

- **`@larder/lib` lives at `packages/library`.** The directory and the name differ, and the
  directory is kept.
- **`@larder/node-lib` lives at `packages/node-library`**, mirroring `@larder/lib`.
