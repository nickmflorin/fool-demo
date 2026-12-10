# Kitchen

This module holds what is left to say about `kitchen`, the React Router application under
`apps/kitchen`, once the rules it shares with every frontend are stated elsewhere.

## Sections

1. [Legacy Placement](./legacy-placement.md): The modules under `app/` that sit where an earlier
   layout put them, and what each one's destination is

## Structure

Pages at this level are `[convention].md`, one per convention the kitchen follows that the rest of
the monorepo does not. A convention earns a page when it decides something a reader of the code
cannot infer from it, and it leaves this module as soon as a second workspace follows it too.

## Content

The kitchen's source layout is not its own. `lib/`, `domain/`, `features/` and `server/` are the
folders the layout gives every frontend, and the `.server` suffix is what React Router decides for
the frontends in its framework mode; both are stated in
[structure/](../../../monorepo/structure/index.md), where the cookbook and `pantry-console`, the
desktop capture console, read them as well.

What this module holds is the part no other workspace shares: an inventory of the modules that have
not reached that layout yet. The kitchen is the largest frontend, so it carries the most of them,
and a reader meeting one needs to know it is not the pattern.

### What Belongs Here

This module holds a convention that is genuinely the kitchen's, and the record of the modules it has
not migrated.

### What Does Not

Each of these neighboring subjects has a page of its own:

| Not this                                        | It goes here instead                                                                |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| Where a module lives under `app/`               | [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md)       |
| What React Router decides about the layout      | [React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md) |
| What `components/`, `features/` and `lib/` mean | [UI Workspaces](../../../monorepo/structure/ui-workspaces/index.md)                 |
| What every workspace's root holds               | [Workspace Contents](../../../monorepo/structure/layout.md)                         |
