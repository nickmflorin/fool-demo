<!-- Generated from .rule-library/workspaces/apps/pantry-console/legacy-placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: d24967362fc6 -->

# Legacy Placement

Where a module goes under `apps/pantry-console/app/` is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds every frontend. This
rule lists the modules an earlier layout placed, so a reader meeting one does not take it as
precedent.

Nothing in the console is laid out to the shape the structure rules state. It has no `domain/`, no
`features/` and no `server/`, and every module this rule lists predates them.

## What Is Placement Rather Than Precedent
- **Every domain component sits in a flat `components/`**, under two spellings (`MicLostBanner.tsx` beside `address-combobox.tsx`), with `dashboard/` and `shell/` the only groups.
- **Every server-only module sits in `lib/`**: `api.server.ts`, `auth.server.ts`, `env.server.ts`, `consent-grants.server.ts`, `personas.server.ts` and `script.server.ts`.
- **Hooks and contexts sit in `lib/`**: `use-operator-keys.ts`, `use-prompt-gate.ts`, `console-context.ts`, `chrome-locale-context.ts` and their kin.
- **Every spec sits beside its subject**, the colocated layout, which stays until the developer asks for a module's specs to move.
- **A new spec goes in the module's `tests/` folder instead**, per `docs/wiki/practices/code-quality/testing/spec-placement.md`.
- **Until then, neither `ipc/` nor `machines/` is precedent for a new folder.**

Full rule: .rule-library/workspaces/apps/pantry-console/legacy-placement.md
