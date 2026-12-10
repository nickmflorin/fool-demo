<!-- Rule-sync: 69fa10fe04a5 -->

# Folder Groups

<!-- illustrative-names: @larder/lib @larder/scheduling -->

This page argues why every workspace sits directly inside a directory named for its sub-type, and
what the repository gets from holding that layout to a fixed depth. Which sub-type names which group
is [Workspace Taxonomy](./taxonomy.md); what sits **inside** a workspace once it is placed is
[Workspace Contents](./layout.md). The groups are `apps/`, `services/`, `clis/`, `packages/`, `ui/`
and `tooling/`, and [Reference → Workspace Layout](../../../reference/monorepo/structure/layout.md)
draws them as a tree.

`tooling/monorepo/src/config/monorepo.mts` declares the sub-type-to-group pairing once, and every
consumer reads it from there: the schema that parses a manifest, the constraint that validates one,
and the per-group globs `WorkspaceGlobs` derives. `yarn constraints` holds a workspace's target path
to its sub-type's group, and `yarn workspaces:check` holds it to the depth. A group also brings a
package-name scope, and a new group adds its scope to `InternalScopes` in
`tooling/monorepo/src/config/scopes.mts`, which is what the import order and the constraints read to
tell a first-party import from a third-party one. [ESLint](../guardrails/eslint.md) carries why the
list is declared once.

## Content

<!-- illustrative-paths: packages/insights/api packages/insights/scheduling
     packages/insights/web packages/library -->

The recurring temptation in a repository this size is to group by product rather than by kind:
`packages/insights/web` beside `packages/insights/api`, so that everything one product owns sits in
one place. It reads well on the day it is written, and it costs the two things a monorepo layout
exists to provide: a path that classifies, and a glob that enumerates.

### What Belongs Here

This page sets where a workspace sits, how deep it sits, and what makes a directory a workspace at
all.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                               | It goes here instead                                            |
| -------------------------------------- | --------------------------------------------------------------- |
| Which sub-type a workspace is          | [Workspace Taxonomy](./taxonomy.md)                             |
| What a workspace holds at its own root | [Workspace Contents](./layout.md)                               |
| The inventory of every workspace       | [Codebase Index](../../../reference/codebase-index.md)          |
| What a workspace may depend on         | [Dependency Direction](../dependencies/dependency-direction.md) |

## A Group Holds Its Workspaces One Layer Deep

A target path is the group and the workspace's own directory, with nothing between them:

```text
Correct: the group holds the workspace directly.
  packages/scheduling
  apps/insights-console
  ui/base

Disallowed: a product directory between the group and the workspace.
  packages/insights/scheduling
  apps/insights/console
```

An app's directory carries the whole name rather than splitting the product off as a parent, so the
directory and the workspace's name read the same and a reader goes from one to the other without a
lookup. `WorkspaceDepth` in `tooling/monorepo/src/config/monorepo.mts` is those two segments, and
`yarn workspaces:check` fails a target of any other depth.

## Why the Depth Is Fixed

The depth is not tidiness. Three properties follow from it, each load-bearing somewhere in the
toolchain, and none of them survives a group that nests:

1. **A Glob Enumerates a Group**: the fixed depth lets one `*` beneath a group match every workspace
   at its target in that group
2. **A Manifest Sits at a Known Depth**: the fixed depth puts a workspace at its target two segments
   below the root, so nothing walks the tree to find its manifest
3. **A Path Says What a Thing Is**: the fixed depth lets the first segment of a workspace at its
   target classify it without its manifest being opened

### A Glob Enumerates a Group

A group holding its workspaces one layer deep is enumerated by one glob: `packages/*` matches every
workspace directly inside `packages/`. That single fact is what lets the root manifest's
`workspaces` array, a CI path filter, a Docker build context and a rule's `paths:` frontmatter each
name a group rather than a list somebody maintains by hand. A list maintained by hand is wrong the
first time someone forgets it.

Under nesting the glob has to become `packages/**`, which matches every directory at every depth. A
`src/` inside a workspace matches it. So does a fixtures directory, a generated output, and the next
directory somebody adds for a reason that has nothing to do with workspaces. The pattern stops
meaning "a workspace" and starts meaning "a path", and every consumer of it has to re-filter.

`WorkspaceGlobs` is derived from the folder groups in `tooling/monorepo/src/config/monorepo.mts`
rather than written out, so the globs cannot disagree with the groups they are built from.

### A Manifest Sits at a Known Depth

The alternative way to find the workspaces is to walk the tree looking for `package.json` files. At
each one, something has to decide whether this is a workspace or a nested directory that happens to
carry a manifest (a vendored fixture, a generated output, a tool's own scratch directory), and the
file system carries nothing that answers it. Every consumer then invents its own heuristic, and the
heuristics disagree with one another.

At a fixed depth the search has one place to look. A workspace at its target keeps its manifest two
segments below the root, inside a folder group, so a manifest any deeper is never the manifest of a
workspace at its target. Which two-segment manifests are workspaces is still the `workspaces`
array's to say, because a project outside the toolchain can carry a manifest inside a group too.

### A Path Says What a Thing Is

A workspace sitting in its own sub-type's group is classified by its first segment. One under
`services/` is deployed and never imported, one under `clis/` is run on demand and neither deployed
nor imported, and one under `packages/` is imported and never deployed. That inference is made
constantly (by a reader orienting, by a script deciding what to build, by a CI filter deciding what
to run), and it is free only because the first segment is a classification.

A second layer puts a product name where the classification belongs. `packages/insights/scheduling`
says that something called insights owns something called scheduling, and says nothing at all about
whether either is deployed, imported, or built. The reader is back to opening manifests.

The layout also rules out the shape that has no groups at all: a single namespace holding every
project whatever it is. There a path carries no information, because a deployed backend and an
imported library sit at the same depth and look alike, and the projects outside the toolchain share
the namespace too. A script that globs such a directory treats them as workspaces and is wrong,
while one that reads the `workspaces` array is right, with nothing about the directory saying which.

## A Workspace Is a Declared Directory Carrying a Manifest

Yarn resolves a workspace from the root manifest's `workspaces` array, and an entry is a workspace
only where the directory it names holds a `package.json`. The array is what makes a workspace exist;
the manifest is what makes the entry resolvable. Which projects can be a workspace at all is
[Reference → The Workspace Model](../../../reference/monorepo/structure/taxonomy.md).

Carrying a manifest is therefore necessary and not sufficient. Plenty of directories in a repository
hold a `package.json` (a fixture, a vendored tool, a package with a toolchain of its own), and none
of them is a workspace for it. What makes a directory a workspace is what Yarn does with it once the
array names it:

- **It is one install.** The root `yarn.lock` resolves its dependencies, and `catalog:` and
  `yarn constraints` hold its manifest to the
  [single version policy](../dependencies/single-version-policy.md). A workspace cannot carry a
  second version of a shared dependency without a check saying so.
- **It is resolvable by name.** Another workspace declares it as `workspace:*`, and Yarn links it
  into `node_modules` wherever something depends on it, so an import of its name reaches the
  directory itself rather than a published copy.
- **It is reachable by script.** `yarn workspace <name> <script>` runs in it, and
  `yarn workspaces foreach` can include it: the root ESLint fan-outs reach every workspace, and
  which other fan-outs skip a workspace is the root `CLAUDE.md`'s to say. The shared script surface
  in [Workspace Script Requirements](./scripts.md) rests on that inclusion: a fan-out can only
  assume a script exists in a directory it can enumerate.

The three are visible in two manifests. The root's array names the directory, and a consumer
declares the workspace by name, so Yarn installs it with the rest, links it, and fans out to it:

```json
// package.json, at the repository root: the entry is what makes the directory a workspace.
{ "workspaces": ["packages/scheduling", "apps/insights-console"] }
```

```json
// apps/insights-console/package.json: the import of this name reaches packages/scheduling itself.
{ "dependencies": { "@larder/scheduling": "workspace:*" } }
```

Being one install, resolvable by name and reachable by script are each something the rest of this
corpus depends on, so "is it a workspace" is never a question about the directory's contents. Three
consequences follow:

- **A directory with no manifest is not a workspace**, whatever it holds and wherever it sits.
  Nothing imports it by a package name, and nothing runs a script in it.
- **A manifest in a directory no entry names is not a workspace either.** A package carrying a
  lockfile of its own is the usual case: `yarn workspace` does not reach it, the root fan-outs skip
  it, and `yarn constraints` does not police its dependencies, so a version it duplicates drifts
  with nothing reporting it.
- **A workspace is never nested inside another.** The inner manifest's dependencies resolve against
  the outer workspace's `node_modules` as readily as the root's, so which copy of a dependency it
  takes is decided by hoisting rather than by its own declaration, and hoisting changes whenever an
  unrelated workspace adds a dependency.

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
and [Workspace Taxonomy](./taxonomy.md) governs the list.

The migration proceeds in this order, and the order is what keeps it safe to stop partway:

1. **Every workspace is classified first**, so the destination of all of them is written down before
   any of them moves.
2. **A new workspace starts at its target**, which stops the list growing while it is being worked
   down.
3. **Workspaces move one at a time, or one group at a time.** A move updates every surface naming
   the path (the `workspaces` array, CI path filters, Dockerfiles and deploy triggers, tsconfig
   references) and removes the workspace from the pending list in the same change.
4. **Renames land with a move or on their own**, since a name is recorded in the target as the path
   is.
5. **The root manifest globs last.** The array cannot become `<group>/*` until nothing is left
   outside a group, which is what makes the final move the one that collapses this region.

<!-- /transitional -->

## Deliberate Exceptions

Two paths break the pattern by decision, and they stay: `@larder/lib` lives at `packages/library`,
and `@larder/node-lib` lives at `packages/node-library` to mirror it. The directory and the name
differ, and the directory is kept.
