---
description:
  'Every package lists, as workspace.dependents, the workspaces allowed to depend on it, by name or
  by type and sub-type selector; one resolver feeds lint, the constraint, the cycle check and the
  layers page'
paths:
  - '**/package.json'
  - '**/yarn.config.cjs'
  - 'tooling/eslint/src/plugins/**'
  - 'tooling/monorepo/src/**'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block']
enforcement:
  - type: 'tool'
    by:
      - 'constraints'
      - 'workspaces:check'
      - 'eslint:larder/no-unlisted-workspace-imports'
      - 'docs:layers:check'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/dependencies/dependents.md -->

# Dependents

<!-- illustrative-names: @larder/example @tooling/example @tooling/linter -->

Every package lists the workspaces allowed to depend on it, as `workspace.dependents` in its
manifest, and is imported and declared only by the workspaces the list admits. No list admits the
root, which is held to a line of its own in
`docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.

```json
// Correct: the package decides who may depend on it, and nobody else does.
{
  "name": "@tooling/cspell",
  "workspace": {
    "delivery": "just-in-time",
    "dependents": ["@tooling/agents"],
    "subtype": "tooling",
    "type": "package"
  }
}

// Disallowed: the package declares no list, so any workspace may import it.
{
  "name": "@tooling/cspell",
  "workspace": {
    "delivery": "just-in-time",
    "subtype": "tooling",
    "type": "package"
  }
}
```

```typescript
// Correct, in a module of @tooling/agents: @tooling/cspell lists it.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

// Disallowed, in a module of @tooling/docs: @tooling/cspell does not list it.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';
```

- **Add a new edge by editing the manifest of the workspace depended on, never the dependent's.**

## The Sub-Type Decides Whether the List Is Declared

`tooling/monorepo/src/workspaces/taxonomy.mts` sets, per sub-type, whether its workspaces list
dependents:

| Requirement | Sub-types                               | Meaning                                            |
| ----------- | --------------------------------------- | -------------------------------------------------- |
| `never`     | `cli`, `frontend`, `harness`, `service` | Nothing depends on an app, so an app lists nothing |
| `required`  | `reusable`, `tooling`, `ui`             | Every package lists them, `[]` where nothing may   |

- **A workspace of sub-type `cli`, `frontend`, `harness` or `service` lists no dependents, and a
  workspace of sub-type `reusable`, `tooling` or `ui` lists them, `[]` where nothing may.**
- **A sub-type's requirement changes in the taxonomy and nowhere else.**

## An Entry Is a Name or a Selector

An entry names a workspace, or selects every workspace of a type or a sub-type. `!` before any entry
makes it an exclusion. The list admits every workspace an entry selects, less every workspace an
exclusion selects, and never the listing workspace itself:

| Entry              | Admits                                                  |
| ------------------ | ------------------------------------------------------- |
| `api`              | The workspace of that name                              |
| `type:app`         | Every workspace whose `workspace.type` is `app`         |
| `subtype:frontend` | Every workspace whose `workspace.subtype` is `frontend` |
| `!subtype:tooling` | Nothing; it removes what `subtype:tooling` would select |

```json
// Correct: every workspace but tooling, written once rather than as every name.
{ "dependents": ["type:app", "type:package", "!subtype:tooling"] }

// Disallowed: the exclusion is missing, so every tooling package is admitted with the rest.
{ "dependents": ["type:app", "type:package"] }

// Correct: every frontend, so a new frontend needs no edit here.
{ "dependents": ["subtype:frontend"] }

// Disallowed: the frontends by name, a second copy of the workspace list that refuses the next
// frontend until someone edits this one.
{ "dependents": ["kitchen", "cookbook"] }
```

- **Write an entry as a workspace name or as a `type:` or `subtype:` selector, and put `!` before it
  to make it an exclusion.**
- **A selector reads the type and sub-type the manifest declares, never a path.**
- **Use a selector where the rule is the category, and names where it is a set of particular
  consumers.**

## Everything Else Is Derived From the Lists

The lists are the one declaration, and `@tooling/monorepo/workspaces/dependents` is the one resolver
that turns a list into the workspaces it admits. Each consumer reads the lists through it, never
keeping a copy:

| Consumer                               | Reads the lists to                                               |
| -------------------------------------- | ---------------------------------------------------------------- |
| `larder/no-unlisted-workspace-imports` | Refuse an import by a workspace the target does not admit        |
| `yarn constraints`                     | Refuse a declared dependency the target does not admit           |
| `yarn workspaces:check`                | Require or refuse the list by sub-type, and forbid a cycle       |
| `yarn docs:layers`                     | Draw the tooling graph and derive the layer each package sits in |

- **Every consumer reads the lists through `@tooling/monorepo/workspaces/dependents`, the one
  resolver, and never keeps a copy.**
- **The allowed edges, every selector resolved, must form no cycle.** `yarn workspaces:check` names
  the cycle it finds.
- **A list never admits a dependent `RefusedDependents` in
  `tooling/monorepo/src/config/workspaces.mts` refuses it**, whatever its own exclusions say.
- **Never add a layer number to a manifest.** `yarn docs:layers` derives each workspace's layer from
  the lists.

## Every Entry Reaches a Workspace, and Appears Once

- **A name is a workspace the root manifest declares, other than the listing workspace.**
- **A selector names a type or sub-type the taxonomy declares and matches at least one workspace.**
- **No entry appears twice.**

`yarn workspaces:check` reports an entry naming or matching nothing, the workspace itself, a
selector over an undeclared member, a repeated entry, and a list that is not a list:

```text
✖ @tooling/example: workspace.dependents names @tooling/linter, which no workspace is called
✖ @larder/example: workspace.dependents selects subtype:cli, which matches no workspace
```

What the list means for the tooling packages, and the lines between tooling and the product that sit
beside it, are `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.
