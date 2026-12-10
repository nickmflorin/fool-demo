---
description:
  "The modules under the cookbook's app/ that sit where an earlier layout put them: the domain
  components not yet under features/ in a flat components/, and the server-only modules not yet
  under server/ in lib/"
paths:
  - 'apps/cookbook/app/**'
select:
  acts: ['read', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/apps/cookbook/legacy-placement.md -->

# Legacy Placement

Where a module goes under `apps/cookbook/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

<!-- transitional: cookbook-legacy-placement
     refresh: a module named in this region moves, or another domain is laid out to the structure
       rules
     expires: app/lib holds no .server.ts module and app/components holds no hyphen-case component
       file
     then: delete this rule, its wiki page, its mirror, its .claude/rules link and its wiki index
       entry -->

> **Transitional.** This lists the cookbook's modules that predate the structure rules, and shrinks
> as each one moves.

Two domains are laid out to the shape the structure rules state: articles, in `domain/articles/` and
`features/articles/`, and fidelity, in `domain/fidelity/`, `features/fidelity/` and
`server/fidelity/`. The larder domain keeps its contracts in `domain/larder/`, its server modules in
`server/larder/`, and its refusal message and its profile, directory, behavior and cookbook
components in `features/larder/`. Its other modules are among those this rule lists. The voice
domain keeps its contracts in `domain/voice/` and its components in `features/voice/`. Every module
this rule lists sits outside them and predates the rules.

## What Is Placement Rather Than Precedent

- **Every other domain component sits in a flat `components/`**: the item, article, cookbook and
  importer components alike, `item-table.tsx`, `article-viewer-editor.tsx` and
  `importer-jobs-tab.tsx` among them. Where they go is
  `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md` and
  `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`. Their file names are
  hyphen-case, where a component file is PascalCase, per
  `docs/wiki/practices/code-quality/code-organization/file-names.md`.
- **Every other server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`,
  `env.server.ts`, `portrait.server.ts`, `document-upload.server.ts` and `voice-upload.server.ts`.
  Where they go is `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **Every other spec sits beside its subject**, the colocated layout, which stays until the
  developer asks for a module's specs to move.
- **A new spec goes in the module's `tests/` folder instead**, per
  `docs/wiki/practices/code-quality/testing/spec-placement.md`.
- **The domain a component or a helper serves decides which feature should own it, and its folder is
  added when the first of its modules moves there.**

## No Boundary Lint Binds Them

The kitchen enforces its layout through `apps/kitchen/eslint/lib-boundaries.mjs`; the cookbook
carries no such configuration, so nothing reports a module reaching where its folder should not let
it, and nothing would catch a copy of one.

<!-- /transitional -->
