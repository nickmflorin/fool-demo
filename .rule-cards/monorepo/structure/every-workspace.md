<!-- Generated from .rule-library/monorepo/structure/every-workspace.md by `yarn rules:build` — edit the library file, never this one. Rule body: 9593d6a05a61 -->

# What Every Workspace Carries

Every yarn workspace, app or package, carries each of these, and a workspace missing a row is
defective whether or not a check reports it. The page beside a row holds its detail.

What a sub-type adds is its contract under `docs/wiki/practices/monorepo/structure/apps/` or
`docs/wiki/practices/monorepo/structure/packages/`, and nothing there removes a row above.

- **Every workspace is declared in the root `workspaces` array, at its sub-type's target.**
- **Every workspace carries a `workspace` field** with `type`, `subtype`, `target` and `docs`, `delivery` where it is a package, and `dependents` where its sub-type requires them.
- **Every workspace declares the six manifest fields**, and the four that legitimately differ.
- **Every workspace carries `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its root.**
- **Every workspace keeps its sources under the root its sub-type declares**, and a package keeps its `tests/` beside `src/`.
- **Every workspace carries a `tsconfig.json` over everything internal to it that never emits**, and a separate emit config where it emits (`@tooling/tsconfig` excepted).
- **A compiled package declares `~/*` as the alias of its own sources root**, and a workspace that declares an alias by choice declares it under no other name.
- **Every workspace declares the formatting scripts and the lint surface.**
- **Every workspace carries a Vitest suite configured at its root, with `test` and `test:cov`** (a harness and `@tooling/tsconfig` excepted).
- **Every workspace sets every ESLint rule at `error`, spread from the shared base.**
- **Every workspace declares `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier` as devDependencies**, each excepting itself, or as dependencies where a tooling package's code imports one.
- **Every package declares one delivery model, just-in-time or compiled, in its manifest.**
- **Every workspace declares the producing task and `exports` its sub-type admits, and no other.**
- **Every workspace has a reference module under `docs/wiki/reference/workspaces/`**, with a `## Boundary` section on its named page.

Full rule: .rule-library/monorepo/structure/every-workspace.md
