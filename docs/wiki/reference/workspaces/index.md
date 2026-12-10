# Workspaces

This module gives each documented package in the monorepo a module of its own, describing what it
does, how it is structured, and how it works.

## Sections

1. [services/](./services/index.md): the api, the HTTP service that serves the pantry
2. [clis/](./clis/index.md): the `larder` command-line tool, which reads and updates a pantry file
3. [packages/](./packages/index.md): the reusable libraries the other projects share
4. [tooling/](./tooling/index.md): the repository's own configuration, checks, formatters and
   generators

## Structure

Child modules at this level are `[folder-group]/`, one per folder group the documented projects sit
in (`services/`, `clis/`, `packages/` and `tooling/`), each holding one module per project, named
for the project's directory and present whether or not it is a yarn workspace, as
[Workspace Documentation](../../practices/documentation/workspace-documentation.md) states.
`[folder-group]/` is the axis [Reference](../index.md) names `workspaces/` re-organizing onto. A
subsystem inside a project is a page within that project's module, never a directory beside it: a
page on the api's routing would sit under `services/api/`, not beside it.

## Content

A package's module here does not depend on whether it is a yarn workspace, because a reader looking
for "what is this package" should not have to know which toolchain owns it. Not every package has a
module, and the [codebase index](../codebase-index.md) lists every package, documented or not.
"Package" on this page means any project, in the sense
[The Workspace Model](../monorepo/structure/taxonomy.md#a-project-carries-a-manifest-and-a-workspace-is-a-project-yarn-manages)
gives the word; only the projects whose `package.json` declares a `workspace` field, every yarn
workspace among them, are classified as apps or packages.

Each folder group's directory holds an `index.md` listing its modules, and each module holds an
`index.md` carrying the project's primary information and naming the pages beside it, one for each
further subject. A module that predates that shape keeps its description in a page named for the
project until a change that edits it converts it.

### What Belongs Here

This module describes the packages as they currently stand: their responsibilities, their structure,
their mechanisms and their dependents.

### What Does Not

Two neighboring subjects have homes of their own:

| Not this                                    | It goes here instead                           |
| ------------------------------------------- | ---------------------------------------------- |
| A convention the package's code must follow | [practices/](../../practices/index.md)         |
| Instructions aimed at an agent editing it   | The package's own `CLAUDE.md`, beside the code |
