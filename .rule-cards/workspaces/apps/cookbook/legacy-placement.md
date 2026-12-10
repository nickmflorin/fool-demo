<!-- Generated from .rule-library/workspaces/apps/cookbook/legacy-placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: 5286171b1593 -->

# Legacy Placement

Where a module goes under `apps/cookbook/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

Two domains are laid out to the shape the structure rules state: articles, in `domain/articles/` and
`features/articles/`, and fidelity, in `domain/fidelity/`, `features/fidelity/` and
`server/fidelity/`. The larder domain keeps its contracts in `domain/larder/`, its server modules in
`server/larder/`, and its refusal message and its profile, directory, behavior and cookbook
components in `features/larder/`. Its other modules are among those this rule lists. The voice
domain keeps its contracts in `domain/voice/` and its components in `features/voice/`. Every module
this rule lists sits outside them and predates the rules.

## What Is Placement Rather Than Precedent
- **Every other domain component sits in a flat `components/`**: the item, article, cookbook and importer components alike, `item-table.tsx`, `article-viewer-editor.tsx` and `importer-jobs-tab.tsx` among them.
- **Every other server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`, `env.server.ts`, `portrait.server.ts`, `document-upload.server.ts` and `voice-upload.server.ts`.
- **Every other spec sits beside its subject**, the colocated layout, which stays until the developer asks for a module's specs to move.
- **A new spec goes in the module's `tests/` folder instead**, per `docs/wiki/practices/code-quality/testing/spec-placement.md`.
- **The domain a component or a helper serves decides which feature should own it, and its folder is added when the first of its modules moves there.**

Full rule: .rule-library/workspaces/apps/cookbook/legacy-placement.md
