# The Workspace Model

<!-- illustrative-names: @larder/scheduling -->

This page defines how this repository divides itself into units. It covers what a monorepo is, which
directories count as workspaces, the two categories every workspace belongs to, and the sub-types
that decide where one lives and what it is called.

Which directory holds which kind of workspace is [Workspace Layout](./layout.md); the rules that
follow from the model — how a workspace is classified, where a new one goes — are
[Practices → Workspace Taxonomy](../../../practices/monorepo/structure/taxonomy.md).

## A Monorepo Is One Repository Holding Many Units

A monorepo keeps several independently meaningful units — deployed applications, shared libraries,
development configuration — in one version-controlled tree. A change that spans them lands as one
commit, is reviewed as one diff, and is tested against every unit it touches before it merges, which
is the whole reason to keep them together.

What the arrangement costs is structure. Nothing in git says which directory is a unit, what a unit
may depend on, or how one is built, so a monorepo has to declare all three for itself, and the
declarations have to be checked, because nothing else will notice when they drift. The root
`workspaces` array, each workspace's `workspace` field and
`tooling/monorepo/src/config/monorepo.mts` are the declarations, and this page states the model they
encode. `yarn constraints` and the generated
[Codebase Index](../../codebase-index.md#workspace-taxonomy) are the checks.

## A Project Carries a Manifest, and a Workspace Is a Project Yarn Manages

Two words are interchangeable in ordinary use, and this documentation keeps them apart:

- **Project**: any directory carrying a manifest of its own: a `package.json`, a `pyproject.toml`, a
  `go.mod`, a `Cargo.toml`, or a bare `Dockerfile`. The [Codebase Index](../../codebase-index.md)
  lists every project, and [Reference → Workspaces](../../workspaces/index.md) gives each one a
  page.
- **Workspace**: a project whose path is declared in the `workspaces` array of the root
  `package.json`. Yarn installs it, links it to the workspaces it depends on, and runs its scripts
  in the root fan-outs.

```json
{
  "workspaces": ["packages/units", "tooling/tsconfig", "services/api"]
}
```

How the array names its entries is
[Practices → Folder Groups](../../../practices/monorepo/structure/folder-groups.md).

Only a JavaScript or TypeScript project can be a workspace, and everything below — categories,
sub-types, names, pipelines — applies to workspaces alone. A JavaScript project with a lockfile of
its own is one too, because yarn does not manage it, whatever its manifest says about it.

The structure checks walk declared workspaces only, so a project that is not a workspace carries its
own toolchain and CI job, and the codebase index lists it by its manifest. A directory carrying no
manifest is not a project at all.

## Every Workspace Is an App or a Package

The monorepo world uses two words for the two kinds of unit, and this repository keeps their general
meaning:

|                    | App                                                     | Package                                  |
| ------------------ | ------------------------------------------------------- | ---------------------------------------- |
| **Is**             | A standalone unit: deployed, run or executed on its own | A unit that exists to be consumed        |
| **Depends on**     | Packages                                                | Other packages                           |
| **Depended on by** | Nothing                                                 | Apps and packages                        |
| **Produces**       | A deployable artifact, or a run                         | A module surface other workspaces import |

The table reduces to one invariant: **an app is never a dependency, and a package never stands
alone.** Because nothing imports an app, every edge in the workspace graph points from an app or a
package toward a package, and the graph has a direction that affected-detection, build ordering and
the dependency rules all read rather than configure.

```json
{
  "name": "api",
  "dependencies": {
    "@larder/pantry": "workspace:*"
  }
}
```

An app depending on a package, as that manifest does, is the graph working as intended. The reverse
— a package declaring `"api": "workspace:*"` — has no meaning, since an app publishes no surface to
import, and the dependency rules reject it.

Every workspace carries a `package.json`, apps included. "Package" in this documentation means the
category, never the manifest file: a frontend is an app whose manifest is a `package.json`.

## Sub-Types Refine the Category and Decide the Folder

The category is the contract — what a workspace provides and what may depend on it. The **sub-type**
is the finer grain inside a category, and it decides two things the category leaves open: the
**folder group** at the repository root the workspace lives under, and the **scope** its name
carries. Each sub-type settles both:

<!-- <--- DEMO ONLY ---> demo: the root-level demo workspace sub-type -->

| Sub-type | Category | Folder group | Name form          | Holds                                                                  |
| -------- | -------- | ------------ | ------------------ | ---------------------------------------------------------------------- |
| frontend | App      | `apps/`      | `<name>`, unscoped | A deployed application a person sees and uses                          |
| service  | App      | `services/`  | `<name>`, unscoped | A deployed backend: an API, a worker or an agent                       |
| harness  | App      | `apps/`      | `<name>`, unscoped | A runner that exercises the deployed apps and is never deployed itself |
| cli      | App      | `clis/`      | `<name>`, unscoped | A command-line tool run on demand, neither deployed nor a test runner  |
| demo     | App      | `demo/`      | `@larder/<name>`   | The demo: its scenario, recorder, demo clients and fixtures            |
| reusable | Package  | `packages/`  | `@larder/<name>`   | Shared logic with no UI and no development-only role                   |
| ui       | Package  | `ui/`        | `@ui/<name>`       | A component library or micro-frontend                                  |
| tooling  | Package  | `tooling/`   | `@tooling/<name>`  | Configuration and support consumed while developing, and never shipped |

A sub-type names what the workspace is and never repeats its category, so the package sub-types are
`reusable`, `ui` and `tooling` rather than `ui-package` and its siblings. The category is a field of
its own in the manifest, and the pair is validated together.

The sub-types themselves are declared in `tooling/monorepo/src/config/monorepo.mts`, and the
sub-type table states them for a reader. `yarn docs:index` compares the two and fails on a row that
disagrees, so the table is evidence rather than a copy that can drift.

A frontend and a service share a category and sit in different groups, as do a reusable and a UI
package; [Practices → Workspace Taxonomy](../../../practices/monorepo/structure/taxonomy.md) argues
where the groups split. No group weakens its category: a service is an app in every contract sense,
and a UI package is a package in every contract sense.

Two vocabulary choices follow from the table, and the documentation holds to both:

- **A workspace in `packages/` is a reusable package.** "Package" alone is always the category, so a
  UI package and a tooling package are packages too.
- **A workspace in `apps/` is a frontend.** "App" alone is always the category, so a service is an
  app too.

App names carry no scope, and package names carry the scope of their sub-type.

## The Classification Lives in the Manifest

Each workspace records its type, its sub-type, and its **target** — the path and name its sub-type
places it at — in a `workspace` field of its own `package.json`:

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

The category is written beside the sub-type and the pair is validated together, against
`tooling/monorepo/src/workspaces/taxonomy.mts`, whose declaration in
`tooling/monorepo/src/config/monorepo.mts` also holds each sub-type's folder group, scope and
delivery models. `yarn constraints` reads the field and that declaration together, and the Workspace
Taxonomy table in the [Codebase Index](../../codebase-index.md#workspace-taxonomy) is generated from
them.

A package also records its `dependents` there, the workspaces allowed to depend on it, by name or by
a `type:` or `subtype:` selector; every package does, and an app never does.
[Tooling Layers](../../architecture/tooling-layers.md) draws the tooling graph and the layers
derived from it, generated from that field.

## Just-in-Time and Compiled Packages

A package reaches its consumers in one of two ways:

- **Just-in-Time**: the package exports its TypeScript source, and each consumer compiles it along
  with everything else: an app's bundler, or Node stripping the types where a tooling script runs
  the source directly. The package has no build step of its own.
- **Compiled**: the package compiles itself, emitting JavaScript and declarations to `dist/`, and
  exports the output.

The two models differ in where the compilation happens and what that costs:

|                           | Just-in-Time                             | Compiled                                      |
| ------------------------- | ---------------------------------------- | --------------------------------------------- |
| **`exports` points at**   | TypeScript source                        | Built JavaScript, with declarations beside it |
| **Compiled by**           | Every consumer, every time               | The package, once                             |
| **Compiled under**        | The consumer's compiler options          | The package's own, its strictness included    |
| **Consumable from**       | A bundler, or Node stripping the types   | Any consumer, plain Node included             |
| **A type error surfaces** | In the consumer, in code it does not own | At the package boundary                       |
| **An edit reaches**       | The consumer immediately                 | The consumer after a recompile or a watch     |

Neither is correct in general. Just-in-Time suits a small package with bundler consumers that
changes alongside them; compiled suits a package with several consumers, a consumer outside a
bundler, or a compilation expensive enough that repeating it per consumer is waste. A compiled
package emits both ES modules and CommonJS, from two emit configs into `dist/esm` and `dist/cjs`,
with each subpath exported under an `import` and a `require` condition —
[The Package Contract](../../../practices/monorepo/structure/packages/contract.md) states the shape.

Which model each package follows today, and which formats its emit carries, is the
[Package Delivery](../../codebase-index.md#package-delivery) table of the Codebase Index, generated
from the manifests: each package declares its model as `delivery` in its `workspace` field, and the
table reports the declaration beside the formats its scripts produce.

The producing tasks are named apart: **build** is an app's and **compile** is a compiled package's,
as [The Terms This Page Defines](#the-terms-this-page-defines) states them, and
[Reusable Packages](../../../practices/monorepo/structure/packages/reusable/contract.md) reserves
each to its type.

## The Terms This Page Defines

The terms this page defines, in the order it introduces them:

| Term                 | Meaning                                                                             |
| -------------------- | ----------------------------------------------------------------------------------- |
| Monorepo             | One repository holding many independently meaningful units                          |
| Project              | A directory carrying a manifest of its own, in any toolchain                        |
| Workspace            | A JavaScript or TypeScript project declared in the root `workspaces` array          |
| App                  | A workspace that stands alone and is never a dependency                             |
| Package              | A workspace that exists to be consumed and never stands alone                       |
| Sub-type             | The refinement of a category that decides a workspace's folder group and name scope |
| Folder group         | A root directory holding the workspaces of one or two sub-types                     |
| Target               | The path and name a workspace's sub-type places it at                               |
| Just-in-Time package | A package that exports source and is compiled by each consumer's bundler            |
| Compiled package     | A package that emits `dist/` itself and exports the output                          |
| build                | The task that produces an app's deployable artifact                                 |
| compile              | The task that emits a compiled package's `dist/`                                    |
