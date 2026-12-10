<!-- Rule-sync: 5286171b1593 -->

# Legacy Placement

This page lists the modules under `apps/cookbook/app/` that an earlier layout placed, so a reader
meeting one does not take it as precedent.

Where a module goes is
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md), which binds every
frontend, and what React Router adds is
[React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md). Nothing on this
page is a convention the cookbook follows instead; it is an inventory of what has not moved.

## Content

<!-- transitional: cookbook-legacy-placement
     refresh: another domain is laid out to the structure rules, or a domain named here gains or
       loses a folder
     expires: app/lib holds no .server.ts module and app/components holds no hyphen-case component
       file
     then: delete this page, its library rule, the rule's mirror and .claude/rules link, and its
       wiki index entry -->

> **Transitional.** This states how far the cookbook is from the layout the structure rules state,
> and changes as each domain is laid out.

The cookbook was written before the structure rules, and only two of its domains are laid out to
them yet: articles, in `domain/articles/` and `features/articles/`, and fidelity, in
`domain/fidelity/`, `features/fidelity/` and `server/fidelity/`. The larder domain keeps its
contracts in `domain/larder/`, its server modules in `server/larder/`, and its refusal message and
its profile, directory, behavior and cookbook components in `features/larder/`, and its other
modules are in the inventory. The voice domain keeps its contracts in `domain/voice/` and its
components in `features/voice/`.

Everything else is the inventory on this page, which is short to state and easy to misread, because
a reader who opens `components/` sees files arranged consistently with one another and reasonably
takes that arrangement as the convention. The arrangement is the previous convention.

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

<!-- transitional: cookbook-legacy-placement
     refresh: a module named in this region moves, or a domain folder named here is created
     expires: app/lib holds no .server.ts module and app/components holds no hyphen-case component
       file
     then: delete this page, its library rule, the rule's mirror and .claude/rules link, and its
       wiki index entry -->

> **Transitional.** This is the inventory of the cookbook's modules from before the structure rules,
> and it shrinks as each one moves.

Outside the domains laid out to the structure rules, three kinds of module sit where an earlier
layout put them:

- **Every other domain component sits in a flat `components/`**: the item, article, cookbook and
  importer components alike, `item-table.tsx`, `article-viewer-editor.tsx` and
  `importer-jobs-tab.tsx` among them. Where they go is
  [UI Workspace Folders](../../../monorepo/structure/ui-workspaces/folders.md) and
  [UI Workspace Features](../../../monorepo/structure/ui-workspaces/features.md). Their file names
  are hyphen-case, where [File Names](../../../code-quality/code-organization/file-names.md) makes a
  component file PascalCase, so a move is also a rename.
- **Every other server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`,
  `env.server.ts`, `portrait.server.ts`, `document-upload.server.ts` and `voice-upload.server.ts`.
  Where they go is [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md).
- **Every other spec sits beside its subject**, the colocated layout, which stays until the
  developer asks for a module's specs to move. A new spec goes in the module's `tests/` folder
  instead, as [Spec Placement](../../../code-quality/testing/spec-placement.md) argues.

The domain a component or a helper serves decides which feature should own it, and its folder is
added when the first of its modules moves there. The cookbooks domain and the importers domain are
the ones the remaining component names imply, and the articles and larder domains already exist for
the components still in `components/` to move into.

## No Boundary Lint Binds the Cookbook's Modules

The kitchen enforces its layout through `apps/kitchen/eslint/lib-boundaries.mjs`, so a module in the
kitchen's inventory is in the wrong folder and still held to what its folder allows. The cookbook
carries no such configuration: nothing reports a module reaching where its folder should not let it.
The missing lint is one more reason a module this page lists is not the pattern to copy, because
nothing would catch the copy either, and a domain that moves into `features/` is where such a lint
would first be worth writing.

<!-- /transitional -->
