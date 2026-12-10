# Workspaces

This module holds the conventions that belong to one workspace and no other. They cover how a single
package is laid out inside `src/`, what its subpath exports may hold, the shape a new module in it
takes, and the vocabulary a package declares for the workspaces that depend on it.

## Sections

1. [apps/](./apps/index.md): the frontends' inventories of the modules that predate the layout every
   frontend shares
2. [packages/](./packages/index.md): the contract package's fixed subpaths and the error vocabulary
   it declares for its consumers
3. [ui/](./ui/index.md): where the shared UI package's generated components live, which React it is
   written to, and why it depends on no router

## Structure

Child modules at this level are `[folder-group]/`, one per folder group a workspace with conventions
of its own sits in, each holding one module per such workspace, named as the workspace's directory
is named, as [Workspace Documentation](../documentation/workspace-documentation.md) states. A
workspace earns a module here when it has a convention the rest of the monorepo does not share; a
rule every package follows is a page under [monorepo/](../monorepo/index.md) instead. That is the
division this directory sits beside: `monorepo/` holds what binds every workspace, and this module
holds what belongs to one by name, the same split
[Reference → Workspaces](../../reference/workspaces/index.md) makes against
[Reference → Monorepo](../../reference/monorepo/index.md).

## Content

A rule that binds every workspace at once belongs to [monorepo/](../monorepo/index.md). A rule binds
one package only where that package has an internal shape its consumers depend on (a domain layout,
a manifest `exports` map, a barrel that may or may not re-export something), and that shape is a
decision rather than a description. Such rules are prescriptive, they attach on edits inside the
package and on edits in any other workspace the rule constrains, and they belong in this module
rather than on the package's reference page.

A convention belongs to one workspace less often than it seems, which is why this module is small. A
convention that reads as one workspace's is usually its sub-type's (every frontend lays out
`domain/` and `server/` the same way, and every UI workspace splits on the same question), so it
belongs to [structure/](../monorepo/structure/index.md), where the workspaces that share it can find
it. What belongs in this module is what a second workspace of the same sub-type would not do.

### What Belongs Here

This module holds the rules that belong to one workspace by name, each argued and shown in its
disallowed and correct forms: the internal layout of that workspace, what it may import, or a
vocabulary it declares for the workspaces that depend on it. A frontend's module also records the
modules of that frontend that have not yet moved to the layout every frontend shares.

### What Does Not

Four neighboring subjects are covered elsewhere:

| Not this                                   | It goes here instead                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| What a workspace does and how it is built  | [Reference → Workspaces](../../reference/workspaces/index.md)            |
| A convention every workspace follows       | [monorepo/](../monorepo/index.md)                                        |
| What a workspace may depend on             | [Dependency Direction](../monorepo/dependencies/dependency-direction.md) |
| Where a workspace's sources and configs go | [Workspace Contents](../monorepo/structure/layout.md)                    |
