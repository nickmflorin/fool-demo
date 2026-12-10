# Packages

This module gives each project in the `packages/` folder group a module of its own: the reusable
libraries that the api, the `larder` command-line tool and the tooling workspaces import, none of
which runs on its own.

## Sections

1. [@larder/node-lib](./node-library/index.md): the Node-only library of command-line seams, the
   argument parser, caught-error readers, styled console output and the registry factory
2. [@larder/pantry](./pantry/index.md): the pantry model, made of the pantry item, stock changes,
   the reorder and expiry rules, and the pantry that holds the items
3. [@larder/units](./units/index.md): the quantity and money value types, with unit conversion and
   priced line totals

## Structure

Child modules at this level are `[project]/`, one per documented project the `packages/` folder
group holds, named for the project's directory at its target path. A subsystem inside a project is a
page within that project's module, never a directory beside it.

## Content

A module here describes one project as it stands, as [Workspaces](../index.md) explains for every
folder group.

### What Belongs Here

This module holds one module per project in the `packages/` folder group, each describing what the
project does, how it is structured and how it works.

### What Does Not

Three neighboring subjects have homes of their own:

| Not this                                         | It goes here instead                                             |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| A project in another folder group                | That folder group's module under [Workspaces](../index.md)       |
| A convention one of these projects follows       | [Practices → Workspaces](../../../practices/workspaces/index.md) |
| What a folder group is, and which kinds it holds | [Workspace Layout](../../monorepo/structure/layout.md)           |
