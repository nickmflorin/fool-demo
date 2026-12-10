# Apps

This module holds the conventions that belong to one project in the `apps/` folder group and no
other. Each of the three frontends here records the modules under its `app/` that have not reached
the layout every frontend shares.

## Sections

1. [kitchen/](./kitchen/index.md): the modules under the kitchen's `app/` that sit where an earlier
   layout put them, and what each one's destination is
2. [cookbook/](./cookbook/index.md): the modules under the cookbook's `app/` that sit where an
   earlier layout put them, which is all of them but the articles and fidelity domains
3. [pantry-console/](./pantry-console/index.md): the modules under the console's `app/` that sit
   where an earlier layout put them, and the two folders only an Electron frontend has

## Structure

Child modules at this level are `[project]/`, one per project in the `apps/` folder group that has
conventions of its own, named for the project's directory at its target path. A convention every app
follows is a page under [structure/](../../monorepo/structure/index.md) instead.

## Content

A project in the `apps/` folder group earns a module here only for a convention a second app would
not follow, as [Workspaces](../index.md) explains for every folder group.

### What Belongs Here

This module holds one module per app with conventions of its own, each stating and arguing them.

### What Does Not

Two neighboring subjects have homes of their own:

| Not this                                   | It goes here instead                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| A convention of a project in another group | That folder group's module under [Workspaces](../index.md)                 |
| A convention every frontend follows        | [Frontend Source Layout](../../monorepo/structure/apps/frontend/layout.md) |
