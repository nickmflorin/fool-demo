<!-- Generated from .rule-library/workspaces/apps/kitchen/legacy-placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2bbaa65442a7 -->

# Legacy Placement

Where a module goes under `apps/kitchen/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

The larder domain is the first laid out to the shape the structure rules state, apart from the
`index.ts` its `components/menus/` and `components/popovers/` groups still carry. Every module this
rule lists predates it.

## What Is Placement Rather Than Precedent
- **The domain-named module `item.ts`, and the folders `library/`, `reading/`, `shares/` and `artifacts/`, are placement rather than precedent.**
- **The `.server.ts` files in `app/lib/` are placement rather than precedent.**
- **Every loose `lib/*.ts` file outside a module folder is placement rather than precedent.**

## The Boundary Lint Binds Them Anyway
- **A module listed under "What Is Placement Rather Than Precedent" is in the wrong folder and is still held to what its current folder allows.**

Full rule: .rule-library/workspaces/apps/kitchen/legacy-placement.md
