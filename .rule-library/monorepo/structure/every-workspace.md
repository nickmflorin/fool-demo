---
description:
  'The one list of what every yarn workspace carries (its manifest, its root files, its sources
  root, its scripts, its configuration and its documentation), with the page that argues each and
  the check that enforces it'
paths:
  - '**/eslint.config.mjs'
  - '**/package.json'
  - '**/tsconfig*.json'
  - '**/vitest.config.*'
select:
  acts: ['plan', 'design-document']
  design-units: ['code-block', 'tree']
enforcement:
  - type: 'tool'
    by: ['workspaces:check', 'constraints', 'docs:index:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/every-workspace.md -->

# What Every Workspace Carries

Every yarn workspace, app or package, carries each of these, and a workspace missing a row is
defective whether or not a check reports it. The page beside a row holds its detail.

| Every workspace carries                                                                                                                                                 | Stated by                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A declaration in the root `workspaces` array, at its sub-type's target                                                                                                  | `docs/wiki/practices/monorepo/structure/taxonomy.md`, `docs/wiki/practices/monorepo/structure/folder-groups.md`                                                                                                                                                                                                        |
| A `workspace` field: `type`, `subtype`, `target` and `docs`, `delivery` where it is a package, and `dependents` where its sub-type requires them                        | `docs/wiki/practices/monorepo/structure/taxonomy.md`, `docs/wiki/practices/monorepo/dependencies/dependents.md`                                                                                                                                                                                                        |
| The six manifest fields, and the four that legitimately differ                                                                                                          | `docs/wiki/practices/monorepo/structure/manifests.md`                                                                                                                                                                                                                                                                  |
| `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its root                                                                                             | `docs/wiki/practices/monorepo/structure/layout.md`, `docs/wiki/practices/monorepo/guardrails/eslint.md`                                                                                                                                                                                                                |
| Its sources under the root its sub-type declares, and a package's `tests/` beside `src/`                                                                                | `docs/wiki/practices/monorepo/structure/layout.md`                                                                                                                                                                                                                                                                     |
| A `tsconfig.json` over everything internal to it, never emitting, and a separate emit config where it emits (`@tooling/tsconfig` excepted)                              | `docs/wiki/practices/monorepo/structure/typescript.md`                                                                                                                                                                                                                                                                 |
| `~/*` as the alias of its own sources root where it is a compiled package, and under no other name where it declares one by choice                                      | `docs/wiki/practices/monorepo/structure/path-aliases.md`                                                                                                                                                                                                                                                               |
| The formatting scripts and the lint surface                                                                                                                             | `docs/wiki/practices/monorepo/structure/scripts.md`                                                                                                                                                                                                                                                                    |
| A Vitest suite, configured at its root, with `test` and `test:cov` (harness and `@tooling/tsconfig` excepted)                                                           | `docs/wiki/practices/monorepo/structure/testing.md`                                                                                                                                                                                                                                                                    |
| Every ESLint rule at `error`, spread from the shared base                                                                                                               | `docs/wiki/practices/monorepo/guardrails/eslint.md`                                                                                                                                                                                                                                                                    |
| `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier` as devDependencies, each excepting itself, or as dependencies where a tooling package's code imports one | `docs/wiki/practices/monorepo/structure/packages/tooling/contract.md`, `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`, `docs/wiki/practices/monorepo/structure/typescript.md`, `docs/wiki/practices/monorepo/structure/scripts.md`, `docs/wiki/practices/monorepo/dependencies/dependency-direction.md` |
| One delivery model where it is a package, just-in-time or compiled, declared in its manifest                                                                            | `docs/wiki/practices/monorepo/structure/packages/contract.md`                                                                                                                                                                                                                                                          |
| The producing task and `exports` its sub-type admits, and no other                                                                                                      | `docs/wiki/practices/monorepo/structure/taxonomy.md`, and the sub-type's contract                                                                                                                                                                                                                                      |
| A reference module under `docs/wiki/reference/workspaces/`, with a `## Boundary` section on its named page                                                              | `docs/wiki/practices/monorepo/adding-a-workspace.md`                                                                                                                                                                                                                                                                   |

- **Every workspace is declared in the root `workspaces` array, at its sub-type's target.**
- **Every workspace carries a `workspace` field** with `type`, `subtype`, `target` and `docs`,
  `delivery` where it is a package, and `dependents` where its sub-type requires them.
- **Every workspace declares the six manifest fields**, and the four that legitimately differ.
- **Every workspace carries `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its
  root.**
- **Every workspace keeps its sources under the root its sub-type declares**, and a package keeps
  its `tests/` beside `src/`.
- **Every workspace carries a `tsconfig.json` over everything internal to it that never emits**, and
  a separate emit config where it emits (`@tooling/tsconfig` excepted).
- **A compiled package declares `~/*` as the alias of its own sources root**, and a workspace that
  declares an alias by choice declares it under no other name.
- **Every workspace declares the formatting scripts and the lint surface.**
- **Every workspace carries a Vitest suite configured at its root, with `test` and `test:cov`** (a
  harness and `@tooling/tsconfig` excepted).
- **Every workspace sets every ESLint rule at `error`, spread from the shared base.**
- **Every workspace declares `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier` as
  devDependencies**, each excepting itself, or as dependencies where a tooling package's code
  imports one.
- **Every package declares one delivery model, just-in-time or compiled, in its manifest.**
- **Every workspace declares the producing task and `exports` its sub-type admits, and no other.**
- **Every workspace has a reference module under `docs/wiki/reference/workspaces/`**, with a
  `## Boundary` section on its named page.

What a sub-type adds is its contract under `docs/wiki/practices/monorepo/structure/apps/` or
`docs/wiki/practices/monorepo/structure/packages/`, and nothing there removes a row above.

## What Checks It

- `yarn workspaces:check` holds every workspace to its root files, its sources root, its producing
  task, its declared delivery model, its exports root, its tsconfig bases, a compile surface that
  never emits, the dependents it lists and the required scripts.
- `yarn constraints` holds the `workspace` field and the target to the taxonomy, and every
  dependency to the catalog.
- `yarn docs:scripts:check` holds the `docs` field to a reference module that names the workspace's
  own scripts, and `yarn docs:index:check` holds the codebase index to the manifests.

Review holds the rows no check reaches: the alias, the Vitest configuration and the severity of
every rule.
