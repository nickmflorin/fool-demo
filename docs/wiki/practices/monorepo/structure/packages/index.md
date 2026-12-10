# Packages

This module sets what a workspace of the package category carries, and what each package sub-type
changes about it.

## Sections

1. [The Package Contract](./contract.md): What binds every package whatever its sub-type (it never
   stands alone, its surface is a promise to consumers it cannot see, and it is just-in-time or
   compiled, which decides the rest of its shape)
2. [Zones of Responsibility](./zones-of-responsibility.md): A package encodes only what it can
   decide from inside its own box; a value its consumer must know as well belongs to the consumer,
   and the package takes it as input
3. [reusable/](./reusable/index.md): Logic other workspaces import, just-in-time or compiled, and
   exported from wherever its delivery model reads
4. [tooling/](./tooling/index.md): Configuration consumed while developing, shipped as what is
   committed rather than as a build
5. [ui/](./ui/index.md): A component library, just-in-time or compiled, which sizes itself against a
   container rather than the window

## Structure

Child modules at this level are `[sub-type]/`, one per package sub-type, named exactly as
`tooling/monorepo/src/workspaces/taxonomy.mts` names it, whether or not the sub-type has earned a
second page yet. Each holds an `index.md` that maps it, and the pages that state what that sub-type
settles, one per subject large enough to read on its own.

Pages at this level, beside the directories, bind **every** package whatever its sub-type. A rule
that holds for two sub-types and not the third is still a page here, saying which two it binds,
because the alternative is two copies.

## Content

A **package** exists to be consumed by apps and other packages, and **never stands alone**. That
contract is what every page in this module rests on, and it is argued, with what follows from it, in
[The Package Contract](./contract.md).

The contract sits in a page of its own because the rule library skips `index.md` when it collects
rules, so a rule stated only in an index reaches no agent. [apps/](../apps/index.md) places the app
contract the same way, and this index carries the map.

### What Belongs Here

This module sets the requirements that hold for a package of a given sub-type and would be wrong
applied to an app.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                                  | It goes here instead                               |
| --------------------------------------------------------- | -------------------------------------------------- |
| What every workspace carries, app or package              | The pages at the root of [structure/](../index.md) |
| The folder vocabulary a UI package shares with a frontend | [UI Workspaces](../ui-workspaces/index.md)         |
| Which packages a workspace may depend on                  | [dependencies/](../../dependencies/index.md)       |
| Which category and sub-type a workspace is                | [Workspace Taxonomy](../taxonomy.md)               |
