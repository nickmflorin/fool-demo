# Services

This module gives each project in the `services/` folder group a module of its own: the deployed
backends, each an app that serves other units and that no workspace imports.

## Sections

1. [api](./api/index.md): the Larder pantry HTTP API, which lists pantry items, restocks and
   consumes them, and reports the items running low

## Structure

Child modules at this level are `[project]/`, one per documented project the `services/` folder
group holds, named for the project's directory at its target path. A subsystem inside a project is a
page within that project's module, never a directory beside it.

## Content

A module here describes one project as it stands, as [Workspaces](../index.md) explains for every
folder group.

### What Belongs Here

This module holds one module per project in the `services/` folder group, each describing what the
project does, how it is structured and how it works.

### What Does Not

Three neighboring subjects have homes of their own:

| Not this                                         | It goes here instead                                             |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| A project in another folder group                | That folder group's module under [Workspaces](../index.md)       |
| A convention one of these projects follows       | [Practices → Workspaces](../../../practices/workspaces/index.md) |
| What a folder group is, and which kinds it holds | [Workspace Layout](../../monorepo/structure/layout.md)           |
