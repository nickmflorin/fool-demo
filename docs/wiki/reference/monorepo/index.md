# Monorepo

This module describes how the larder monorepo itself is organized and operated: its workspace
tooling and its shared configuration.

## Sections

1. [structure/](./structure/index.md): what a workspace is and what it contains, namely the model,
   the layout, the shared TypeScript configurations and the script glossary
2. [Compiler Toolchain](./compiler-toolchain.md): which TypeScript compiler each consumer runs and
   why, how the two compiler aliases resolve, and where the two compilers differ
3. [Adding a Workspace: Every Touchpoint](./adding-a-workspace.md): every file outside a new
   workspace that names workspaces, and whether each is derived from the manifests or has to be told
4. [Environment Traps](./environment-traps.md): failures whose symptom names the wrong cause, with
   the repair for each

## Structure

Child modules at this level are `[subject]/`, one per subject that also has a prescriptive face
under [Practices → monorepo/](../../practices/monorepo/index.md), named exactly as that face is
named. `structure/` pairs page for page with the rules at the same path, so a reader on either side
finds the other by swapping the division segment. A subject that grows both faces moves into a
directory in both divisions at once, rather than into one of them.

A page at this level has no prescriptive module as its counterpart. Most describe something nobody
is being told to do (what a hook does, how a secret is rotated), and a page that serves one
practices page pairs with that page alone, as
[Adding a Workspace: Every Touchpoint](./adding-a-workspace.md) pairs with
[Practices → Adding a Workspace](../../practices/monorepo/adding-a-workspace.md).

Some descriptions that concern the monorepo sit elsewhere in [Reference](../index.md), beside this
module, among them the codebase index, the root scripts, the git hooks and the tooling graph.

## Content

This module is descriptive, and the policies that constrain what a workspace may declare live in
[Practices](../../practices/index.md). Dependency versioning is one such policy, because it governs
what a `package.json` may declare, so it sits in
[Practices → Dependencies](../../practices/monorepo/dependencies/index.md) and mirrors into the
agent rule trees, which nothing under `reference/` does.

### What Belongs Here

This module holds descriptions of the monorepo's tooling and shared configuration as they currently
stand.

### What Does Not

Two neighboring subjects are policy, and live under Practices:

| Not this                                      | It goes here instead                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------- |
| A rule constraining what a workspace declares | [Practices → Monorepo](../../practices/monorepo/index.md)                  |
| How dependency versions must be declared      | [Practices → Dependencies](../../practices/monorepo/dependencies/index.md) |

## Quick Navigation

This section's table pairs each task with the page, or the section of one, that answers it:

| I want to...                                       | Go to                                                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Know what a workspace, an app or a package is      | [The Workspace Model](./structure/taxonomy.md)                                                                  |
| Know which folder a kind of workspace lives in     | [Workspace Layout](./structure/layout.md)                                                                       |
| Know how a particular workspace is classified      | [Codebase Index → Workspace Taxonomy](../codebase-index.md#workspace-taxonomy)                                  |
| Find every file a new workspace has to reach       | [Adding a Workspace: Every Touchpoint](./adding-a-workspace.md)                                                 |
| Know which shared tsconfig a package extends       | [Shared TypeScript Configurations](./structure/typescript.md)                                                   |
| Know which TypeScript compiler a consumer runs     | [Compiler Toolchain → Each Consumer](./compiler-toolchain.md#the-compiler-each-consumer-runs)                   |
| Set up the tsconfig for a new workspace            | [Shared TypeScript Configurations → Adding a new workspace](./structure/typescript.md#adding-a-new-workspace)   |
| Know what `yarn <something>` at the root does      | [Root Scripts](../scripts/index.md)                                                                             |
| Know what a `yarn rules:*` or other AI script does | [Rule Corpus Scripts](../scripts/rules.md)                                                                      |
| Know what a script is called in every package      | [Workspace Scripts](./structure/scripts.md)                                                                     |
| Format the repository, or one package              | [Workspace Scripts → Root scripts](./structure/scripts.md#root-scripts-two-scopes-named-apart)                  |
| Understand why lint runs per workspace             | [Workspace Scripts](./structure/scripts.md#why-prettier-runs-once-and-eslint-runs-per-workspace)                |
| Add a dependency another workspace already has     | [Practices → Single Version Policy](../../practices/monorepo/dependencies/single-version-policy.md)             |
| Get a reviewer chip off a pull request             | [Reviewer Labels → Two Commands](../workflows/pull-requests/reviewer-labels.md#two-commands-settle-it-directly) |
| Know what comment marks someone a reviewer         | [Reviewer Labels → Phrases That Add You](../workflows/pull-requests/reviewer-labels.md#phrases-that-add-you)    |
| Understand why a coverage ignore hint does nothing | [Coverage Instrumentation](../testing/coverage-instrumentation.md)                                              |
