<!-- Rule-sync: 2bbaa65442a7 -->

# Legacy Placement

This page lists the modules under `apps/kitchen/app/` that an earlier layout placed, so a reader
meeting one does not take it as precedent.

Where a module goes is
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md), which binds every
frontend, and what React Router adds is
[React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md). Nothing on this
page is a convention the kitchen follows instead; it is an inventory of what has not moved.

## Content

<!-- transitional: kitchen-legacy-placement
     refresh: another domain is laid out to the structure rules, or the larder domain's groups drop
       their index.ts
     expires: app/lib holds no .server.ts module, no module at its root and none of the domain
       folders the inventory below lists
     then: if the larder domain's components/menus/ or components/popovers/ still carries an
       index.ts, keep only that sentence and give it a condition of its own; otherwise delete this
       page, its library rule, the rule's mirror and .claude/rules link, and its wiki index entry -->

> **Transitional.** This states how far the kitchen is from the layout the structure rules state,
> and changes as each domain is laid out.

The larder domain is the first laid out to the shape the structure rules state, apart from the
`index.ts` its `components/menus/` and `components/popovers/` groups still carry. The kitchen is the
largest frontend, so it is also the one carrying the most modules that predate those rules, and an
inventory is what stops the next contributor reading a misplaced module as the pattern to copy.

<!-- /transitional -->

### What Belongs Here

This page lists the modules that have not reached the layout the structure rules state.

### What Does Not

This page states no rule about where a module should go, because a second statement of the structure
corpus here would be the copy that drifts. The rules are on two neighboring pages:

- **Where a module goes under `app/`**:
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md)
- **What React Router adds to that layout**:
  [React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md)

## What Is Placement Rather Than Precedent

<!-- transitional: kitchen-legacy-placement
     refresh: a module or folder named in this region leaves app/lib, or a lib-boundaries.mjs
       exemption is lifted
     expires: app/lib holds no .server.ts module, no module at its root and none of the domain
       folders this region lists
     then: delete this page, its library rule, the rule's mirror and .claude/rules link, and its
       wiki index entry -->

> **Transitional.** This is the inventory of the kitchen's `app/lib/` modules from before the
> structure rules, and it shrinks as each one moves.

Three kinds of module in `app/lib/` sit where an earlier layout put them:

- **Domain-named modules**: `item.ts`, and the folders `library/`, `reading/`, `shares/`,
  `artifacts/`. Where their types, helpers and `.server.ts` modules go is
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md).
- **Server-only modules**: the `.server.ts` files in `app/lib/`. Where an app-wide one goes is
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md).
- **Loose files at the root of `lib/`**: every `lib/*.ts` outside a module folder.

[React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md) sets out where a
type a feature still reads from a `.server` module goes.

## The Boundary Lint Binds a Legacy Module Anyway

`apps/kitchen/eslint/lib-boundaries.mjs` enforces the `lib/` boundary, under which a module in
`app/lib/` imports nothing else under `app/`, through `import-x/no-restricted-paths`, and the ban on
Node built-in modules through `import-x/no-nodejs-modules`; `tests/` folders and colocated specs are
exempt. The lib modules that reach into the app (every `.server.ts` module that reads the api client
in `server/api/` or the server environment in `environment.server.ts`) are named in that file, each
admitted only the paths it reaches and each with the move that lifts its exemption.

A module this page lists is therefore in the wrong folder and still held to what its current folder
allows. Neither fact excuses the other, and the lint is why the inventory can shrink one module at a
time without the rest decaying while it waits.

<!-- /transitional -->
