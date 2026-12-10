# Command-Line Tools

This module gives each project in the `clis/` folder group a module of its own: the command-line
tools someone runs on demand, each an app that is never deployed and that no workspace imports.

## Sections

1. [larder](./larder/index.md): the Larder command-line tool, which lists a JSON pantry file's items
   and restocks them

## Structure

Child modules at this level are `[project]/`, one per documented project the `clis/` folder group
holds, named for the project's directory at its target path. A subsystem inside a project is a page
within that project's module, never a directory beside it.

## Content

A module here describes one project as it stands, as [Workspaces](../index.md) explains for every
folder group.

### What Belongs Here

This module holds one module per project in the `clis/` folder group, each describing what the
project does, how it is structured and how it works.

### What Does Not

Three neighboring subjects have homes of their own:

| Not this                                         | It goes here instead                                             |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| A project in another folder group                | That folder group's module under [Workspaces](../index.md)       |
| A convention one of these projects follows       | [Practices → Workspaces](../../../practices/workspaces/index.md) |
| What a folder group is, and which kinds it holds | [Workspace Layout](../../monorepo/structure/layout.md)           |
