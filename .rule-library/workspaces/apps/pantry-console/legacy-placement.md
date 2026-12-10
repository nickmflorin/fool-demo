---
description:
  "The modules under the capture console's app/ that sit where an earlier layout put them: domain
  components in a flat components/, server-only and hook modules in lib/, and the ipc/ and machines/
  folders the frontend vocabulary does not name"
paths:
  - 'apps/pantry-console/app/**'
select:
  acts: ['read', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/apps/pantry-console/legacy-placement.md -->

# Legacy Placement

Where a module goes under `apps/pantry-console/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

<!-- transitional: pantry-console-legacy-placement
     refresh: a module named in this region moves, or the console gains a domain/, features/ or
       server/ folder
     expires: app/lib holds no .server.ts module, hook or context, and app/components holds no
       hyphen-case component file
     then: if a PascalCase domain component is still in the flat components/, or ipc/ or machines/
       remains, reduce the rule to what remains and give it a condition of its own; otherwise
       delete this rule, its wiki page, its mirror, its .claude/rules link and its wiki index
       entry -->

> **Transitional.** This lists the console's modules that predate the structure rules, and shrinks
> as each one moves.

Nothing in the console is laid out to the shape the structure rules state. It has no `domain/`, no
`features/` and no `server/`, and every module this rule lists predates them.

## What Is Placement Rather Than Precedent

- **Every domain component sits in a flat `components/`**, under two spellings (`MicLostBanner.tsx`
  beside `address-combobox.tsx`), with `dashboard/` and `shell/` the only groups. Where each belongs
  is the placement test in `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`. The
  hyphen-case files are also renames, since a component file is PascalCase.
- **Every server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`, `env.server.ts`,
  `consent-grants.server.ts`, `personas.server.ts` and `script.server.ts`. Where each belongs is
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **Hooks and contexts sit in `lib/`**: `use-operator-keys.ts`, `use-prompt-gate.ts`,
  `console-context.ts`, `chrome-locale-context.ts` and their kin. Where a domain's hooks and context
  belong is `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.
- **Every spec sits beside its subject**, the colocated layout, which stays until the developer asks
  for a module's specs to move.
- **A new spec goes in the module's `tests/` folder instead**, per
  `docs/wiki/practices/code-quality/testing/spec-placement.md`.

Two folders sit outside the vocabulary rather than in the wrong place within it. `ipc/` holds the
renderer's side of the Electron channels and `machines/` the session state machines, and the
frontend layout names neither; where each belongs is decided when the console's first domain is laid
out.

- **Until then, neither `ipc/` nor `machines/` is precedent for a new folder.**

<!-- /transitional -->

## No Boundary Lint Binds Them

The console carries no `eslint/` directory of its own, so unlike the kitchen nothing reports a
module reaching where its folder should not let it.
