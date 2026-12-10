<!-- Rule-sync: 9593d6a05a61 -->

# What Every Workspace Carries

This page is the one list of what every yarn workspace carries, app or package, whatever its
sub-type. Each row names the page that argues it and holds the detail; this page argues nothing.

## Content

The requirements a workspace has to meet are argued one subject per page (its classification, its
layout, its manifest, its configuration, its scripts), because each is a different question a reader
arrives at separately. That division serves the reader who has one question and fails the reader who
has all of them: someone creating a workspace, or auditing one, has to assemble the whole
requirement from a page per subject and cannot tell whether the assembly is complete. This page is
the assembly, kept short enough to check against a directory listing.

### What Belongs Here

This page lists one row per thing every workspace carries, beside the page that argues it, and names
the check that enforces each row a check reaches.

### What Does Not

This page carries no argument: a row that needs explaining is explained on the page it cites. Two
neighboring subjects have pages of their own:

- **A requirement that holds for one sub-type and not another**: that sub-type's contract under
  [apps/](./apps/index.md) or [packages/](./packages/index.md)
- **The act of creating a workspace, and every surface outside it that has to learn about it**:
  [Adding a Workspace](../adding-a-workspace.md)

## The Requirements, Row by Row

Each row names one thing every workspace carries and the page that argues it:

| Every workspace carries                                                                                                                                                 | Stated by                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A declaration in the root `workspaces` array, at its sub-type's target                                                                                                  | [Workspace Taxonomy](./taxonomy.md), [Folder Groups](./folder-groups.md)                                                                                              |
| A `workspace` field: `type`, `subtype`, `target` and `docs`, `delivery` where it is a package, and `dependents` where its sub-type requires them                        | [Workspace Taxonomy](./taxonomy.md), [Dependents](../dependencies/dependents.md)                                                                                      |
| The six manifest fields, and the four that legitimately differ                                                                                                          | [Workspace Manifest Fields](./manifests.md)                                                                                                                           |
| `README.md`, `eslint.config.mjs` and `eslint.config.format.mjs` at its root                                                                                             | [Workspace Contents](./layout.md), [ESLint](../guardrails/eslint.md)                                                                                                  |
| Its sources under the root its sub-type declares, and a package's `tests/` beside `src/`                                                                                | [Workspace Contents](./layout.md)                                                                                                                                     |
| A `tsconfig.json` over everything internal to it, never emitting, and a separate emit config where it emits (`@tooling/tsconfig` excepted)                              | [Workspace TypeScript Configuration](./typescript.md)                                                                                                                 |
| `~/*` as the alias of its own sources root where it is a compiled package, and under no other name where it declares one by choice                                      | [Workspace Path Aliases](./path-aliases.md)                                                                                                                           |
| The formatting scripts and the lint surface                                                                                                                             | [Workspace Script Requirements](./scripts.md)                                                                                                                         |
| A Vitest suite, configured at its root, with `test` and `test:cov` (harness and `@tooling/tsconfig` excepted)                                                           | [Workspace Test Configuration](./testing.md)                                                                                                                          |
| Every ESLint rule at `error`, spread from the shared base                                                                                                               | [ESLint](../guardrails/eslint.md)                                                                                                                                     |
| `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier` as devDependencies, each excepting itself, or as dependencies where a tooling package's code imports one | [Workspace TypeScript Configuration](./typescript.md), [Workspace Script Requirements](./scripts.md), [Dependency Direction](../dependencies/dependency-direction.md) |
| One delivery model where it is a package, just-in-time or compiled, declared in its manifest                                                                            | [The Package Contract](./packages/contract.md)                                                                                                                        |
| The producing task and `exports` its sub-type admits, and no other                                                                                                      | [Workspace Taxonomy](./taxonomy.md), and the sub-type's contract                                                                                                      |
| A reference module under `docs/wiki/reference/workspaces/`, with a `## Boundary` section on its named page                                                              | [Adding a Workspace](../adding-a-workspace.md)                                                                                                                        |

What a sub-type adds is its contract under [apps/](./apps/index.md) or
[packages/](./packages/index.md), and nothing there removes a row of this table.

## The Checks That Enforce the Rows

Most rows are enforced, and knowing which check reports which row is what makes a passing run mean
something:

- **`yarn workspaces:check`** holds every workspace to its root files, its sources root, its
  producing task, its declared delivery model, its exports root, its tsconfig bases, a compile
  surface that never emits, the dependents it lists and the required scripts. It is the check that
  reads the sub-type from the manifest and applies the contract, so a workspace misclassified fails
  it for the wrong reasons before it fails for the right ones.
- **`yarn constraints`** holds the `workspace` field and the target to the taxonomy, and every
  dependency to the catalog.
- **`yarn docs:scripts:check`** holds the `docs` field to a reference module that names the
  workspace's own scripts, and **`yarn docs:index:check`** holds the codebase index to the
  manifests.

Review holds the rows no check reaches (the alias, the Vitest configuration, the severity of every
rule), and a workspace failing one is no less defective for having passed the checked rows, so the
list is written down rather than left to the checks.
