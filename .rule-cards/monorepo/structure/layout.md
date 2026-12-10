<!-- Generated from .rule-library/monorepo/structure/layout.md by `yarn rules:build` — edit the library file, never this one. Rule body: 28b212caf78a -->

# Workspace Contents

This rule governs what a workspace's own directory holds. Which TypeScript configuration it extends
is `docs/wiki/practices/monorepo/structure/typescript.md`, and which manifest fields it declares is
`docs/wiki/practices/monorepo/structure/manifests.md`. The inventory of every workspace is
`docs/wiki/reference/codebase-index.md`, generated from the manifests.

## Every Package Has a `src/`, and `tests/` Beside It
- **Every package puts its sources under `src/` and its suite under `tests/`, beside `src/` and never inside it.**
- **A package's root is left to manifests, configs and the README.**
- **`tests/` mirrors `src/`.**
- **A spec is never compiled into the output.**
- **A tooling package follows the same layout although nothing compiles it.**

## An App Roots Where Its Framework Says
- **A frontend declaring `@react-router/dev` roots at `app/`**, which React Router owns: `root.tsx`, `routes.ts` and the route modules resolve from it.
- **A harness roots at `tests/` and has no sources at all**; it is a suite, not a library.
- **No package roots elsewhere than `src/`.**

## `src/` Is Internal to the Package
- **`dist/` never contains `src`.**
- **No `exports` key names `src`.**
- **Nothing outside the package names its `src/`** in an import, a script or a configuration value.

## Every Workspace Carries Its Configuration at the Root
- **Every workspace carries `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its root.**
- **Runner configuration sits at the workspace root too** (`vitest.config.ts`, `playwright.config.ts`), and the compile tsconfig includes it, on the terms `docs/wiki/practices/monorepo/structure/typescript.md` sets.

Full rule: .rule-library/monorepo/structure/layout.md
