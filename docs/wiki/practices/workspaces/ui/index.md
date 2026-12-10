# UI

This module holds the conventions that belong to one project in the `ui/` folder group and no other:
where a shared package's generated code lives, which React it is written to, and what it may import.

## Sections

1. [base/](./base/index.md): where the shared package's generated components live, why it is written
   to React 19 although the login theme compiles it under React 18, and why it depends on no router

## Structure

Child modules at this level are `[project]/`, one per project in the `ui/` folder group that has
conventions of its own, named for the project's directory at its target path. A convention every UI
workspace follows is a page under [UI Workspaces](../../monorepo/structure/ui-workspaces/index.md)
instead.

## Content

A project in the `ui/` folder group earns a module here only for a convention a second UI package
would not follow, as [Workspaces](../index.md) explains for every folder group.

### What Belongs Here

This module holds one module per UI package with conventions of its own, each stating and arguing
them.

### What Does Not

Two neighboring subjects have homes of their own:

| Not this                                   | It goes here instead                                             |
| ------------------------------------------ | ---------------------------------------------------------------- |
| A convention of a project in another group | That folder group's module under [Workspaces](../index.md)       |
| A convention every UI workspace follows    | [UI Workspaces](../../monorepo/structure/ui-workspaces/index.md) |
