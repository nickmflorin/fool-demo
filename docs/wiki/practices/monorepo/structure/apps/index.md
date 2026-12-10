# Apps

This module sets what a workspace of the app category carries, and what each app sub-type changes
about it.

## Sections

1. [The App Contract](./contract.md): What binds every app whatever its sub-type (it stands alone,
   nothing imports it, and a surface worth importing becomes a package the app depends on)
2. [cli/](./cli/index.md): A command-line tool run on demand, neither deployed nor a test suite,
   which roots at `src/`, builds nothing and imports no app
3. [frontend/](./frontend/index.md): What a deployed application a person sees and uses carries
   (where each module lives, and what React Router decides for the ones that run in its framework
   mode)
4. [harness/](./harness/index.md): A runner that exercises the deployed apps without being deployed,
   which holds no sources of its own and imports nothing it tests
5. [service/](./service/index.md): A deployed backend, compiled ahead of running, whose emit rather
   than whose sources is the thing deployed

## Structure

Child modules at this level are `[sub-type]/`, one per app sub-type, named exactly as
`tooling/monorepo/src/workspaces/taxonomy.mts` names it, whether or not the sub-type holds a second
page. Each holds an `index.md` that maps it, and the pages that state what that sub-type settles,
one per subject large enough to read on its own.

Pages at this level, beside the directories, bind **every** app whatever its sub-type. A rule that
holds for some sub-types and not the rest is still a page here, saying which it binds, because the
alternative is a copy per sub-type.

## Content

An **app** stands alone (deployed, run or executed on its own) and is **never a dependency** of
another workspace. That contract is what every page in this module rests on, and it is argued, with
what follows from it, in [The App Contract](./contract.md).

The contract sits in a page of its own because the rule library skips `index.md` when it collects
rules, so a rule stated only in one reaches no agent. This index carries the map.

### What Belongs Here

This module sets the requirements that hold for an app of a given sub-type and would be wrong
applied to a package.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                  | It goes here instead                               |
| --------------------------------------------------------- | -------------------------------------------------- |
| What every workspace carries, app or package              | The pages at the root of [structure/](../index.md) |
| The folder vocabulary a frontend shares with a UI package | [UI Workspaces](../ui-workspaces/index.md)         |
| Which category and sub-type a workspace is                | [Workspace Taxonomy](../taxonomy.md)               |
