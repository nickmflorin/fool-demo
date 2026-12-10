<!-- Rule-sync: 9a1b75e8545e -->

# Adding a Workspace

A new workspace is created in one change that declares everything it needs and reaches every surface
outside it that lists workspaces by hand. What it declares depends on its sub-type, so the
classification comes first and the files come after.

## Content

Adding a workspace looks like a local act (a directory, a manifest, a config or two), and the ways
it goes wrong happen somewhere else. A workspace missing from the affected-selection map, the map
that tells CI which jobs a change to each workspace selects, is never tested by a change to itself.
One missing from its app's deploy trigger ships nothing when it changes. One missing from a
Dockerfile's manifest copies builds on every pull request and fails on the deploy path after merge.
None of these is an error at the moment of the omission, which is what makes the full list worth
keeping in one place rather than rediscovered each time.

The complete touchpoint inventory, with which entries are derived and which are hand-maintained, is
[Reference → Adding a Workspace](../../reference/monorepo/adding-a-workspace.md).

### What Belongs Here

This page sets what the act of creating a workspace takes: choosing its classification, putting it
at its target, and telling every surface that cannot see it.

### What Does Not

What a workspace **contains** belongs to [structure/](./structure/index.md), which holds every
requirement that lasts the workspace's whole life, one page per subject and one module per sub-type.
This page cites it rather than restating it.

The split between this page and `structure/` is the point rather than a filing decision. A
requirement stated in both places is a requirement with two authors: the copy here reads as the
authority while a workspace is being created, the copy there reads as the authority ever after, and
nothing reconciles them the first time one changes. Everything on this page is true only while a
workspace is being created, and everything that outlives that moment is somewhere else.

## Classify the Workspace First

The sub-type, which [Workspace Taxonomy](./structure/taxonomy.md) defines, decides where the
workspace lives, what it is called, which tsconfig base it extends and whether it produces anything.

A workspace written first and classified afterward takes the shape of whichever sibling was copied,
and a sibling's shape is not a classification: the sibling may be a legacy placement, or a different
sub-type that happened to look similar. [Workspace Taxonomy](./structure/taxonomy.md) is how to
choose, and the sub-type's own module under `structure/` states what the choice settles.

## Create the Workspace at Its Target

A new workspace is created at its target path, under its target name, from its first commit, never
at a convenient location with a move planned. `yarn constraints` fails one that is not, and
[Workspace Taxonomy](./structure/taxonomy.md) states the rule and the burn-down list of existing
workspaces it exempts.

Declare it in the root `package.json` `workspaces` array, in the form
[Folder Groups](./structure/folder-groups.md) states for the array. The path is the sub-type's
folder group plus the workspace's name.

A workspace whose name or target name carries a scope no workspace carries yet (the first in a new
folder group, or the first of a new product) adds that scope to `InternalScopes` in
`tooling/monorepo/src/config/scopes.mts` in the same change. The list is what makes a scope
first-party: until it is there, an import from the new workspace sorts among the third-party
packages, and `yarn constraints` checks a dependency on it against the catalog rather than resolving
it through the workspace graph. Neither of those reports anything, which is why
`yarn workspaces:check` fails a workspace whose scope is missing rather than leaving the omission to
be noticed. [ESLint](./guardrails/eslint.md) states what reads the list.

## Declare What the Structure Rules State

The first commit carries every row of
[What Every Workspace Carries](./structure/every-workspace.md), the one list of what every workspace
carries, and each row names the page that states it. Two rows bind the first commit in particular.
The Vitest suite is one, which [Workspace Test Configuration](./structure/testing.md) requires in
the change that creates the workspace: writing it later means deciding how the workspace is testable
after its shape is fixed, which is the order that produces a workspace with no seams. Every rule at
`error` is the other, since a workspace created today has no backlog for
[ESLint Discipline](../code-quality/guardrails/eslint.md) to grandfather.

## Write the Workspace's Documentation in the Same Change

A workspace with no page is a workspace the next reader learns about by opening its manifest, so the
change that creates one carries its documentation in six steps:

1. **Its reference module**: the change writes
   `docs/wiki/reference/workspaces/<folder-group>/<name>/index.md`, with a page beside it for each
   further subject, and adds the module's entry to its folder group's index under
   [Reference → Workspaces](../../reference/workspaces/index.md), at the path
   [Workspace Documentation](../documentation/workspace-documentation.md) states. The module's
   `index.md` carries a `## Boundary` section stating what a module has to be to belong in the
   workspace, and naming, for each thing a reader might expect to find there that lives elsewhere,
   the workspace it belongs to. The naming of those workspaces is the useful half. "Shared
   utilities" invites everything; "framework-agnostic utilities, and never anything that imports
   React, which is `@ui/base`" tells the next author where their module goes before they write it.
   The index's own **What Belongs Here** is a different statement (what kind of document belongs in
   the documentation module), and [Index Pages](../documentation/index-pages.md) fixes that one; the
   two are never merged.
2. **`workspace.docs` in the manifest**: the field holds the repository-relative path of that
   module. Nothing else connects a workspace to its page, and `yarn docs:scripts:check` fails a
   workspace that declares none.
3. **A `README.md` at the workspace root**: the README carries the workspace's name, one sentence
   and a link to that reference module, and nothing the module holds. It is where a reader who found
   the directory before the wiki looks, and a second copy of the page is a second thing to keep
   true.
4. **A practices page, only where the workspace has a convention no other workspace shares**: a
   convention its sub-type shares belongs under `structure/`, where the workspaces that share it can
   find it. [workspaces/](../workspaces/index.md) carries that test, and the test is harder to pass
   than it looks.
5. **`yarn docs:index`**: the change runs it, because `yarn docs:index:check` fails CI on a stale
   codebase index.
6. **`yarn docs:layers`, for a tooling package**: the change runs it, because the package's
   dependents and dependencies join the graph generated at
   [Reference → Tooling Layers](../../reference/architecture/tooling-layers.md) and
   `yarn docs:layers:check` fails CI on a stale graph.

Both generators run from the repository root, the second only for a tooling package:

```bash
yarn docs:index
yarn docs:layers
```

## Bind the Rules to the Workspace

A rule attaches by path. Attaching by path lets a rule about reusable packages stay out of the way
of someone editing a frontend, and it is also why a rule whose `paths:` lists workspaces by
directory is blind to a new one until the directory is added. Nothing fails when the directory is
missed: an author writes the workspace without the rules that govern it, never having been shown
them. A new workspace is bound to its rules in three steps:

1. **Its sub-type's contract**: the contract under `.rule-library/monorepo/structure/` names every
   workspace of that sub-type in its `paths:`, or the folder group itself, as `clis/**`, where no
   other sub-type shares the group. `yarn workspaces:globs:check` fails when a structure rule does
   not bind a workspace its module claims, so this one is caught.
2. **Any rule scoped to a kind of workspace the new one belongs to**: the UI rules bind a workspace
   carrying components, and the api rules a service built the same way. Two kinds of such rules are
   caught: `yarn workspaces:globs:check` fails a NestJS rule, or the API contract's error-code rule,
   that misses a workspace declaring that dependency, and nothing checks the rest, the UI rules
   among them. Search the library's `paths:` for a sibling workspace's directory, and add the new
   one wherever the sibling appears.
3. **`yarn rules:build`**: the change runs it, since the generated mirror carries the same globs as
   `applyTo`.

The mirror regenerates from the repository root:

```bash
yarn rules:build
```

## Place the Workspace in the Dependency Graph

State the workspace's layer by what it depends on, before the first import is written.
[Dependency Direction](./dependencies/dependency-direction.md) holds the rule: an app depends on
packages and nothing depends on it, and a package depends only on packages below it. The decision is
made first because a cycle is cheap to avoid and expensive to remove: by the time the graph turns
cyclic, both sides have call sites.

Edit [Dependency Direction](./dependencies/dependency-direction.md) when the workspace changes the
graph rather than merely joining it: a new foundation layer, a new exemption, or a source-level
import ban of its own. A workspace that joins an existing layer needs no edit there, and
`yarn constraints` holds its manifest to the direction either way.

A package also lists, as `workspace.dependents`, the workspaces allowed to depend on it, `[]` until
one should, and joins the list of every package its code imports, unless a `type:` or `subtype:`
selector there already admits it. Joining one is an edit to that package's manifest rather than the
new one's, which puts the decision in front of the owner of what is being depended on.
[Dependents](./dependencies/dependents.md) holds the rule, and
[Tooling Layers](./dependencies/tooling-layers.md) what it means for tooling;
`yarn workspaces:check` fails a package that declares no list, and a list that closes a cycle.

## Reach the Surfaces That Cannot See the Workspace

The surfaces that list workspaces by hand stay blind to a new one until they are told, so reach
every one that applies in the same change. Which apply depends on what the workspace is:

- **Every workspace**: CI's affected selection
- **A compiled package CI jobs compile against**: the library build CI restores or compiles
- **A deployed app, and every package it comes to depend on**: that app's image and deploy trigger
- **A workspace the end-to-end suite drives**: the suite's coverage map

[Reference → Adding a Workspace](../../reference/monorepo/adding-a-workspace.md) lists every
touchpoint, along with the four surfaces that take no entry. Adding a new workspace to any of those
four surfaces is a mistake, because the entry is either inert or a declaration that contradicts the
`workspaces` array.
