---
description:
  "The modules under the kitchen's app/ that sit where an earlier layout put them: domain-named and
  server-only modules in lib/, and loose files at its root"
paths:
  - 'apps/kitchen/app/**'
select:
  acts: ['read', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/apps/kitchen/legacy-placement.md -->

# Legacy Placement

Where a module goes under `apps/kitchen/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

<!-- transitional: kitchen-legacy-placement
     refresh: a module or folder named in this region leaves app/lib, another domain is laid out to
       the structure rules, or a lib-boundaries.mjs exemption is lifted
     expires: app/lib holds no .server.ts module, no module at its root and none of the domain
       folders this region lists
     then: if the larder domain's components/menus/ or components/popovers/ still carries an
       index.ts, keep only that sentence and give it a condition of its own; otherwise delete this
       rule, its wiki page, its mirror, its .claude/rules link and its wiki index entry -->

> **Transitional.** This lists the modules still in the kitchen's `app/lib/` from before the
> structure rules, and shrinks as each one moves.

The larder domain is the first laid out to the shape the structure rules state, apart from the
`index.ts` its `components/menus/` and `components/popovers/` groups still carry. Every module this
rule lists predates it.

## What Is Placement Rather Than Precedent

Three kinds of module in `app/lib/` sit where an earlier layout put them:

- **The domain-named module `item.ts`, and the folders `library/`, `reading/`, `shares/` and
  `artifacts/`, are placement rather than precedent.** Where their types, helpers and `.server.ts`
  modules go is `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **The `.server.ts` files in `app/lib/` are placement rather than precedent.** Where an app-wide
  one goes is `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **Every loose `lib/*.ts` file outside a module folder is placement rather than precedent.**

Where a type a feature still reads from a `.server` module goes is
`docs/wiki/practices/monorepo/structure/apps/frontend/react-router.md`.

## The Boundary Lint Binds Them Anyway

- `apps/kitchen/eslint/lib-boundaries.mjs` enforces the directory boundary through
  `import-x/no-restricted-paths` and the Node ban through `import-x/no-nodejs-modules`. `tests/`
  folders and colocated specs are exempt.
- The lib modules that reach into the app are named there, each admitted only the paths it reaches
  and each with the move that lifts its exemption: every `.server.ts` module that reads the api
  client in `server/api/` or the server environment in `environment.server.ts`.
- **A module listed under "What Is Placement Rather Than Precedent" is in the wrong folder and is
  still held to what its current folder allows.**

<!-- /transitional -->
