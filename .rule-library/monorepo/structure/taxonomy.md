---
description:
  'Every workspace declares a type and a sub-type in its manifest, validated as a pair; read the
  classification rather than the path, and create a new workspace at its target'
paths:
  - '**/package.json'
  - 'yarn.config.cjs'
  - 'tooling/monorepo/src/workspaces/taxonomy.mts'
select:
  acts: ['read', 'plan', 'design-document']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'tool'
    by: ['constraints', 'workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'build.workspace']
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/taxonomy.md -->

# Workspace Taxonomy

<!-- illustrative-paths: packages/agents/scanner packages/auth -->

<!-- illustrative-names: @larder/scheduling -->

A **workspace** is a JavaScript or TypeScript project declared in the root `package.json`
`workspaces` array, as `docs/wiki/reference/monorepo/structure/taxonomy.md` defines it. Every
workspace is exactly one of two categories, refined by exactly one sub-type, and the sub-type is
recorded in the workspace's own manifest.

## The Two Categories

- **An app stands alone (deployed, run or executed on its own) and is never a dependency of another
  workspace.**
- **A package exists to be consumed by apps and other packages, and never stands alone.**
- **Nothing depends on an app, and two apps that need the same code share it through a package,
  never by one importing the other.**

`docs/wiki/practices/monorepo/structure/apps/contract.md` states the invariant that nothing depends
on an app.

- **"Package" always means the category, never the manifest file.**

An app's manifest is a `package.json` too. Two more words are fixed so that no sentence reads two
ways:

- **A workspace of the `reusable` sub-type is a reusable package, and one of the `frontend` sub-type
  is a frontend,** since "package" and "app" alone always name the category.

## The Eight Sub-Types

<!-- <--- DEMO ONLY ---> demo: the root-level demo workspace sub-type -->

The first table states what each sub-type is for:

| Sub-type   | Holds                                                       |
| ---------- | ----------------------------------------------------------- |
| `frontend` | A deployed application a person sees and uses               |
| `service`  | A deployed backend: an API, a worker or an agent            |
| `harness`  | A runner exercising the deployed apps, never deployed       |
| `cli`      | A command-line tool run on demand, never deployed           |
| `demo`     | The demo: its scenario, recorder, demo clients and fixtures |
| `reusable` | Shared logic with no UI and no development-only role        |
| `ui`       | A component library or micro-frontend                       |
| `tooling`  | Configuration and support used while developing, unshipped  |

The second table states what each sub-type settles, and it is the table to reach for when placing or
configuring a workspace:

| Sub-type   | Type    | Folder group | Name form         | Delivery                     | Sources root   | Producing task | `exports`             | Test env |
| ---------- | ------- | ------------ | ----------------- | ---------------------------- | -------------- | -------------- | --------------------- | -------- |
| `cli`      | App     | `clis/`      | `<name>`          | -                            | `src`          | -              | -                     | `node`   |
| `demo`     | App     | `demo/`      | `@larder/<name>`  | -                            | -              | -              | -                     | `node`   |
| `frontend` | App     | `apps/`      | `<name>`          | -                            | `app` or `src` | `build`        | -                     | `jsdom`  |
| `harness`  | App     | `apps/`      | `<name>`          | -                            | `tests`        | -              | -                     | -        |
| `service`  | App     | `services/`  | `<name>`          | -                            | `src`          | `build`        | -                     | `node`   |
| `reusable` | Package | `packages/`  | `@larder/<name>`  | `compiled` or `just-in-time` | `src`          | `compile`      | `./dist/` or `./src/` | `node`   |
| `tooling`  | Package | `tooling/`   | `@tooling/<name>` | `just-in-time`               | `src`          | -              | `./src/`              | `node`   |
| `ui`       | Package | `ui/`        | `@ui/<name>`      | `compiled` or `just-in-time` | `src`          | `compile`      | `./dist/` or `./src/` | `jsdom`  |

- **Place and configure a workspace by the second table: its sub-type settles its type, folder
  group, name form, delivery, sources root, producing task, `exports` and test environment.**

A hyphen means the sub-type settles nothing there. A cell naming two values has a condition deciding
between them:

- **A frontend declaring `@react-router/dev` roots at `app/`.**
- **A package admitting both delivery models declares which it is as `workspace.delivery`.**

**Delivery** is `compiled` or `just-in-time`, and
`docs/wiki/practices/monorepo/structure/packages/contract.md` defines both:

- **A package's scripts and `exports` are held to the delivery it declares.**

The **Producing task** column is reserved by type, which
`docs/wiki/practices/monorepo/structure/packages/reusable/contract.md` states.

- **A sub-type's name never repeats its type: `ui`, never `ui-package`.**

The type is its own field, recorded under _Record the Classification in the Manifest_.

`tooling/monorepo/src/config/monorepo.mts` declares every type and sub-type, and the table above
states them by hand. `yarn workspaces:table` fails when the two disagree and prints the table the
declaration produces.

- **A sub-type is added, moved or rescoped in that module and in every table naming it, in one
  change.**
- **Nothing else declares a member: the zod schema and the constraint derive from that module, and
  `yarn.config.cjs` requires it directly.**

## Choose the Sub-Type by What the Workspace Does

Answer in order, and stop at the first yes:

1. **If another workspace imports it, it is a package.** Then:
   - **A package that ships components or a micro-frontend is `ui`.**
   - **A package consumed only while developing (lint, type or test configuration) is `tooling`.**
   - **Any other package is `reusable`.**
2. **If it is deployed, it is an app.** Then:
   - **An app a person sees and uses is a `frontend`.**
   - **An app that serves or works for other units is a `service`.**
3. **If it is a test suite exercising the deployed apps, never deployed itself, it is an app of the
   `harness` sub-type.**
4. **If it is a command someone runs on demand, never deployed and never a test suite, it is an app
   of the `cli` sub-type.** Calling a deployed app from one of its commands does not make it a
   harness, per `docs/wiki/practices/monorepo/structure/apps/cli/contract.md`.

- **A workspace that is both imported and deployed is two workspaces: split the importable surface
  into a package and keep the deployed unit an app.**

## Record the Classification in the Manifest

- **Every workspace declares a `workspace` field naming its type, its sub-type, its target (the path
  and name its sub-type places it at) and the reference module that documents it.**
- **A package also declares its delivery, `compiled` or `just-in-time`; an app declares none.**

```json
{
  "name": "@larder/scheduling",
  "workspace": {
    "delivery": "compiled",
    "docs": "docs/wiki/reference/workspaces/packages/scheduling",
    "subtype": "reusable",
    "target": { "name": "@larder/scheduling", "path": "packages/scheduling" },
    "type": "package"
  }
}
```

- **The type and the sub-type are both written, and `yarn constraints` validates the pair
  together.**

`yarn constraints` fails a manifest with any of these:

- a `type` other than `app` or `package`
- a `subtype` the type does not admit, such as `"type": "package"` beside `"subtype": "frontend"`,
  which is the check the pair exists for
- no `docs`
- a target path outside the sub-type's folder group
- a target name without the sub-type's scope
- a `delivery` absent on a package, present on an app, or one the sub-type never has

`yarn workspaces:check` then holds a package's scripts and `exports` to the delivery it declared, so
declaring one model and behaving as the other fails as well.

- **A package also declares its dependents, the workspaces allowed to depend on it, and the sub-type
  decides whether it must: every package lists them, and an app never does, since nothing depends on
  an app.**

`yarn workspaces:check` fails a manifest that breaks its sub-type's requirement, and
`docs/wiki/practices/monorepo/dependencies/dependents.md` states what the list enforces.

- **The type is written, never derived from the sub-type.**
- **`docs` is the repository-relative full path of the workspace's reference module and the only
  thing that connects a workspace to its page.**
- **A checker resolves the page through this field, never through the page's prose.**
- **Anything else a tool needs to know about a workspace is read the same way, from the root
  `workspaces` array and then each workspace's own manifest.** The `Repository` model in
  `tooling/monorepo/src/model/` is that reader.
- **A new check reads its workspaces rather than walking the docs tree and inferring backwards.**

## Create a New Workspace at Its Target

- **A new workspace goes at its target path, under its target name, from its first commit.**

`yarn constraints` fails one that does not:

```text
Correct: a new reusable package, created at its target.
  packages/scheduling/          name: @larder/scheduling

Disallowed: a new frontend nested under a product directory, with a product scope.
  packages/insights/web/        name: @insights/web
```

<!-- transitional: workspace-migration
     refresh: a workspace named in this region moves or is renamed
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region; the sections around it state the rule with nothing to add -->

> **Transitional.** Every workspace that has not yet reached its target path or name sits in
> `packages/`, so a workspace's path is not evidence of what it is until the last one moves.

## Read the Classification, Never the Path

- **Classify a workspace by the `workspace` field of its manifest, or by the Workspace Taxonomy
  table in `docs/wiki/reference/codebase-index.md`, never by where it sits.**

`packages/auth` holds a frontend and `packages/agents/scanner` holds a service, and neither is a
reusable package.

```text
Disallowed: the inference a legacy path invites.
  packages/auth is under packages/, so it is a reusable package.

Correct: the manifest settles it.
  packages/auth declares "type": "app", so nothing may import it.
```

Where a waiting workspace is headed is the `target` its manifest declares, and the target drops the
grouping directory the legacy path carries. `packages/agents/scanner` declares
`"target": { "path": "services/scanner-agent", "name": "scanner-agent" }`: it moves to
`services/scanner-agent`, with no `agents` directory above it, because a folder group holds its
workspaces one layer deep.

- **An existing workspace outside its group is incorrect and temporary: it moves to its `target`, is
  no template, and never excuses a new workspace outside its group.**

`yarn constraints` exempts from matching their target only the workspaces listed in
`PendingWorkspaceMigrations` in `yarn.config.cjs`.

- **Never add a workspace to that list: it only shrinks, and an entry leaves it in the change that
  moves its workspace.**

<!-- /transitional -->

## Names Follow the Sub-Type

- **Workspace names are hyphen-case.**
- **An app's name is unscoped; a package's name carries its sub-type's scope.**
- **The last segment of a name matches its directory, apart from the deliberate exceptions
  `docs/wiki/practices/monorepo/structure/folder-groups.md` records alongside the one-layer depth
  every directory keeps.**

The model behind these rules is `docs/wiki/reference/monorepo/structure/taxonomy.md`, and the folder
groups are `docs/wiki/reference/monorepo/structure/layout.md`.
