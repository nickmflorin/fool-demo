<!-- Rule-sync: d24967362fc6 -->

# Legacy Placement

This page names the modules under `apps/pantry-console/app/` that sit where an earlier layout put
them, so a reader meeting one does not take it as precedent.

Where a module goes is
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md), which binds every
frontend, and what React Router adds is
[React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md). Nothing on this
page is a convention the console follows instead; it is an inventory of what has not moved.

## Content

<!-- transitional: pantry-console-legacy-placement
     refresh: the console gains a domain/, features/ or server/ folder, or ipc/ or machines/ moves
     expires: app/lib holds no .server.ts module, hook or context, and app/components holds no
       hyphen-case component file
     then: if a PascalCase domain component is still in the flat components/, or ipc/ or machines/
       remains, reduce the page to what remains and give it a condition of its own; otherwise
       delete this page, its library rule, the rule's mirror and .claude/rules link, and its wiki
       index entry -->

> **Transitional.** This states how far the console is from the layout the structure rules state,
> and changes once its first domain is laid out.

The console is a React Router frontend inside an Electron shell, written before the structure rules
and laid out to none of them: there is no `domain/`, no `features/` and no `server/` under its
`app/`. It also carries two folders outside the frontend vocabulary (the set of folders
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md) names), because that
vocabulary was written for a browser app and the console has a main process to talk to. This page
states both facts so that neither reads as a convention.

<!-- /transitional -->

### What Belongs Here

This page names the modules that have not reached the layout the structure rules state, points to
the page that owns each one's destination, and names the two folders whose destination the rules
have not settled.

### What Does Not

Every rule about where a module should go belongs to the structure corpus, and a second statement of
one on this page would be the copy that drifts. Two pages hold those rules:

- **Where a module goes in any frontend**:
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md)
- **What React Router adds to that layout**:
  [React Router Frontends](../../../monorepo/structure/apps/frontend/react-router.md)

## What Is Placement Rather Than Precedent

<!-- transitional: pantry-console-legacy-placement
     refresh: a module named in this region moves, or the console's first domain is laid out
     expires: app/lib holds no .server.ts module, hook or context, and app/components holds no
       hyphen-case component file
     then: if a PascalCase domain component is still in the flat components/, or ipc/ or machines/
       remains, reduce the page to what remains and give it a condition of its own; otherwise
       delete this page, its library rule, the rule's mirror and .claude/rules link, and its wiki
       index entry -->

> **Transitional.** This is the inventory of the console's modules from before the structure rules,
> and it shrinks as each one moves.

- **Every domain component sits in a flat `components/`**, under two spellings (`MicLostBanner.tsx`
  beside `address-combobox.tsx`), with `dashboard/` and `shell/` the only groups. Where each belongs
  is the placement test in [UI Folders](../../../monorepo/structure/ui-workspaces/folders.md). The
  hyphen-case files are also renames, since
  [File Names](../../../code-quality/code-organization/file-names.md) makes a component file
  PascalCase, and the two spellings side by side are the clearest sign that neither was a decision.
- **Every server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`, `env.server.ts`,
  `consent-grants.server.ts`, `personas.server.ts` and `script.server.ts`. Where each belongs is
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md).
- **Hooks and contexts sit in `lib/`**: `use-operator-keys.ts`, `use-prompt-gate.ts`,
  `console-context.ts`, `chrome-locale-context.ts` and their kin. Where a domain's hooks and context
  belong is [Feature Anatomy](../../../monorepo/structure/ui-workspaces/features.md).
- **Every spec sits beside its subject**, the colocated layout, which stays until the developer asks
  for a module's specs to move. A new spec goes in the module's `tests/` folder instead, as
  [Spec Placement](../../../code-quality/testing/spec-placement.md) argues.

Two folders sit outside the vocabulary rather than in the wrong place within it. `ipc/` holds the
renderer's side of the Electron channels (device, display, locale, session) and `machines/` the
session state machines. The frontend layout names neither, because it was written for apps with no
main process; where each belongs is decided when the console's first domain is laid out, and until
then neither is precedent for a new folder.

## No Boundary Lint Binds the Console's Modules

The console carries no `eslint/` directory of its own, so unlike the kitchen nothing reports a
module reaching where its folder should not let it. A domain that moves into `features/` is where
that lint would first be worth writing.

<!-- /transitional -->
