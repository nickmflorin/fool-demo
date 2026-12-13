<!-- Rule-sync: b8a5a7674229 -->

# Workspace Taxonomy

<!-- illustrative-paths: packages/agents/scanner packages/auth -->

<!-- illustrative-names: @larder/lib @larder/scheduling @ui/charts -->

Every workspace is an app or a package, refined by one of eight sub-types, and the sub-type is
recorded in the workspace's own manifest. A workspace's classification is read from that manifest
rather than inferred from where the workspace sits, and a new workspace is created at the location
and under the name its sub-type implies.

## Content

A monorepo's layout is only worth something if it is information. When a path says what a workspace
is (deployed or imported, frontend or backend, shipped or development-only), a reader, a CI filter
and an agent can each derive what they need from the path alone. When it does not, each of them
keeps a list, and the lists drift apart.

The rules here make the classification the source of truth and hold every new workspace to the
layout the classification implies. The terms are defined in
[Reference → The Workspace Model](../../../reference/monorepo/structure/taxonomy.md), and the folder
groups are [Reference → Workspace Layout](../../../reference/monorepo/structure/layout.md).

### What Belongs Here

This page governs what a workspace is classified as, how the classification is chosen and recorded,
where a new workspace goes, and what it is named.

### What Does Not

Three neighboring subjects have pages of their own:

- **What a new workspace must declare, and which surfaces it has to reach**:
  [Adding a Workspace](../adding-a-workspace.md)
- **Which packages a workspace may depend on**:
  [Dependency Direction](../dependencies/dependency-direction.md)
- **Where a workspace's sources and configs sit inside it**: [Workspace Contents](./layout.md)

## Two Categories, One Invariant

A **workspace** is a JavaScript or TypeScript project declared in the root `workspaces` array, as
[Reference → The Workspace Model](../../../reference/monorepo/structure/taxonomy.md) defines it.

Every workspace is one of two categories, and the difference between them is a contract rather than
a description:

- **App** stands alone (deployed, run or executed on its own) and is never a dependency of another
  workspace.
- **Package** exists to be consumed by apps and other packages, and never stands alone.

The invariant that falls out is short: **an app is never imported, and a package never stands
alone.** It is what gives the workspace graph a direction. Every edge points toward a package, so
affected-detection, build ordering and the dependency rules can all read the graph rather than be
told about it. Code two apps share is a package, never an edge from one app to the other.
[The App Contract](./apps/contract.md) states the invariant and the edges it refuses.
[Harness Apps](./apps/harness/contract.md) argues the harness's case, and
[Command-Line Tools](./apps/cli/contract.md) argues the cli's.

"Package" is the category throughout this corpus, never the file. Every workspace has a
`package.json`, and a frontend is an app whose manifest happens to carry that name.

## Eight Sub-Types, Each With a Folder and a Scope

The category settles what a workspace provides. It leaves open where the workspace lives and what
its name looks like, and the sub-type settles both:

<!-- <--- DEMO ONLY ---> demo: the root-level demo workspace sub-type -->

<!-- additions: closed — the members are declared in tooling/monorepo/src/config/monorepo.mts, and a ninth is a decision rather than a row -->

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

<!-- /additions -->

The first table says what each sub-type is for. What each one **settles** is the second, the table
to reach for when placing a workspace or configuring one, and it holds the same eight rows seen
along the other axis:

<!-- additions: closed — every column is read from tooling/monorepo/src/config/monorepo.mts, and yarn workspaces:table fails when the two disagree -->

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

<!-- /additions -->

A hyphen means the sub-type settles nothing in that column, and each one is a consequence of what
the sub-type is rather than an omission:

- **A harness** produces no artifact and runs no Vitest, because it is a suite that drives deployed
  apps through a browser.
- **A cli** has no producing task either, because Node runs its `.mts` modules directly and a build
  would only copy what is already runnable.
- **A tooling package** is always just-in-time, so it has no producing task. It still roots its
  sources at `src/` like every other package.
- **An app** delivers nothing to a consumer, so it has no delivery model and no `exports` map to
  keep honest.

**Delivery** is the column the three package rows turn on, and every package is exactly one of its
two values, `compiled` or `just-in-time`. [The Package Contract](./packages/contract.md) defines
both and holds a package's scripts and exports to the one it declares.

A cell naming two values has a condition deciding between them. A frontend declaring
`@react-router/dev` roots at `app/`, because the framework resolves its route modules from there,
and one that does not keeps `src/` like everything else. A package admitting both delivery models
declares which it is, as `workspace.delivery` in its manifest.

The **Producing task** column is reserved by type, and being compiled is a choice a reusable or UI
package makes, not a requirement of being one. [Reusable Packages](./packages/reusable/contract.md)
argues the reservation, and points at the list of packages still to be renamed.

Every column is read from `tooling/monorepo/src/config/monorepo.mts`, and `yarn workspaces:table`
fails when the table and the declaration disagree, printing the table the declaration produces. That
check is what lets the rest of this page argue about a value without becoming a second place it is
stated.

A sub-type's name says what the workspace is and never repeats its type. `ui-package` would carry
the word twice and, worse, would put the type in two places that can disagree: a manifest could then
declare `"type": "app"` beside `"subtype": "ui-package"` and read as though it meant something. The
type is its own field, and the pair is validated together.

Every table that restates the eight is checked rather than trusted. `yarn workspaces:table` holds
this table and the rule library's copy to `tooling/monorepo/src/config/monorepo.mts`, and
`yarn docs:index` holds the one in
[Reference → The Workspace Model](../../../reference/monorepo/structure/taxonomy.md) to the same
module, so a sub-type any of the three has wrong, missing or invented fails a check, and a new
sub-type lands in the declaration and in all three tables at once.

`tooling/monorepo/src/config/monorepo.mts` is the only place a member is spelled. Its declaration is
`as const`, so the type checker knows the eight literal names rather than `string`, and the zod
schema that parses a manifest, the pair validation and every checker over the taxonomy are all
derived from it. `yarn.config.cjs` requires the module directly, CommonJS though it is, because Node
strips the module's types on `require`; there is no rendered copy for it to drift from. A JSON file
could not do the declaring: an imported JSON value widens to `string`, which is exactly the property
that would let a misspelled sub-type compile.

```typescript
// Correct: the members are literal types, so a misspelled sub-type is a compile error.
const SubTypes = [
  'cli',
  'demo',
  'frontend',
  'harness',
  'reusable',
  'service',
  'tooling',
  'ui',
] as const;
type SubType = (typeof SubTypes)[number];

// Disallowed: the imported JSON array widens each member to `string`, so a misspelling compiles.
import SubTypes from './sub-types.json';
type SubType = (typeof SubTypes)[number];
```

The folders split each category where its members genuinely differ. A frontend and a service share
the app contract and little else (their bundlers, runtimes, test kinds and deploy targets all
diverge), so they live apart. A UI package carries conventions ordinary shared logic does not, so it
has a folder of its own and `packages/` keeps meaning ordinary shared logic. A cli and a harness
share the app contract and never being deployed, and nothing else: a harness is a suite whose every
module is a spec, and a cli is a tool whose modules are production code, so a cli has a folder of
its own and `apps/` keeps meaning what a person or a test suite reaches.

Two words are fixed so that no sentence can be read two ways: a workspace of the `reusable` sub-type
is a **reusable package**, and one of the `frontend` sub-type is a **frontend**, since "package" and
"app" alone always name the category.
[Reference → The Workspace Model](../../../reference/monorepo/structure/taxonomy.md) defines both.

## Choosing a Sub-Type

The sub-type follows from what the workspace does, and four questions settle it in order:

1. **Does another workspace import it?** Then it is a package:
   - a `ui` if it ships components or a micro-frontend
   - a `tooling` if it is consumed only while developing
   - a `reusable` otherwise
2. **Is it deployed?** Then it is an app: a `frontend` if a person sees and uses it, and a `service`
   if it serves or works for other units.
3. **Is it a test suite exercising the deployed apps, never deployed itself?** Then it is a
   `harness`.
4. **Is it a command someone runs on demand, never deployed and never a test suite?** Then it is a
   `cli`.

The third and fourth questions are the pair most easily confused, because a command-line tool often
calls a deployed app. Calling an app is something the tool does rather than what it is: a workspace
whose commands scale a deployment, write to a bucket or train a model is a cli whatever it calls,
and a workspace whose every module is a spec is a harness.

A workspace that seems to be both imported and deployed is two workspaces wearing one manifest. The
answer is to split the importable surface into a package the deployed app depends on, rather than to
pick whichever category the first consumer needed, because a deployed unit something imports is
exactly the edge the invariant exists to forbid.

## The Classification Is a Manifest Field

Each workspace records its type, its sub-type, its target (the path and name its sub-type places it
at) and the reference module that documents it, in a `workspace` field of its `package.json`. A
package records its delivery model there too, and an app records none, because an app delivers
nothing to a consumer:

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

The type is written rather than derived from the sub-type, and the pair is validated together. It is
the field most code branches on (a reader scanning a manifest, a checker deciding which rules apply
and a rule stating what it binds all want the answer without a lookup), and a derived value goes
quietly wrong the moment the table behind it moves. Writing both costs one line and buys a check:
`"type": "app"` beside `"subtype": "ui"` fails, where a single encoded `ui-package` could only be
misspelled, never contradicted.

The field is where the classification lives because the manifest is the one file every tool and
every reader already opens, where a table in a document would be one more copy to keep current.
`yarn docs:index` reads the field to generate the Workspace Taxonomy and Package Delivery tables in
[Reference → Codebase Index](../../../reference/codebase-index.md#workspace-taxonomy), and
`yarn constraints` reads it and fails a workspace with any of these:

- no `workspace` field
- a type that is neither `app` nor `package`
- a sub-type that type does not admit
- no `docs`
- a target outside the sub-type's folder group
- a target name without the sub-type's scope
- a `delivery` absent on a package, present on an app, or one the sub-type never has

The delivery is declared for the same reason the type is. It could be inferred from the scripts (a
package with a `compile` script emits), but an inference states what a package does rather than what
it means to do, so a package that dropped its `compile:esm` or pointed an export at `src/` would
read as a different kind of package rather than a defective one. With the model declared,
`yarn workspaces:check` holds the scripts and the exports to it, and a compiled package missing half
its emit fails rather than being reclassified.

A package declares one more key, `dependents`: the workspaces allowed to depend on it. Whether it
must is the sub-type's to decide, so the field reaches any sub-type that needs it without a new key:
every package sub-type lists them, and an app never does, since nothing depends on an app.
`yarn workspaces:check` fails a manifest that breaks its sub-type's requirement, and
[Dependents](../dependencies/dependents.md) argues what the list enforces.

### The Mapping to the Docs Is Declared, Never Inferred

`docs` is the repository-relative path of the workspace's reference module, and it exists because
nothing else connects the two. The directory names do not follow from the workspace paths (a package
whose name and directory differ is documented under one of them, and nothing says which), so a
checker either reads a declaration or guesses.

Inferring the mapping from the pages themselves is worse than a guess. A checker that resolves each
page's package by matching the sentence the page opens with needs no table, but one rewrite of that
sentence severs every page at once, and the check goes on reporting a pass because a page it cannot
resolve looks the same as a page with nothing to report. A mapping that a rewording can silently
sever is not derived from the data; it is derived from the phrasing.

```text
Correct: the page a workspace documents, declared in its manifest and read as data.
  workspace.docs

Disallowed: the same mapping, resolved by matching the sentence each page opens with.
  /lives at `([^`]+)`/i.exec(page)
```

The value is a full path rather than a bare name, so a reader of the manifest sees where it points
without knowing the convention.

Anything else a tool needs to know about a workspace is read the same way: from the root
`workspaces` array, then from each workspace's own manifest. The `Repository` model in
`tooling/monorepo/src/model/` is that reader, and a new check reads its workspaces rather than
walking the docs tree and inferring backwards.

## A New Workspace Starts at Its Target

A new workspace is created at its target, under its target name, in its first commit, and
`yarn constraints` fails one that is not:

```text
Correct: a new reusable package, created at its target.
  packages/scheduling/          name: @larder/scheduling

Disallowed: a new frontend nested under a product directory, with a product scope.
  packages/insights/web/        name: @insights/web
```

The workspace written first and classified afterward takes the shape of whichever sibling was
copied, and a sibling's shape is not a classification. Choosing the sub-type first is what gives the
new workspace a path and a name that mean something.

<!-- transitional: workspace-migration
     refresh: a workspace named in this region moves or is renamed
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region; the sections around it state the rule with nothing to add -->

> **Transitional.** Every workspace that has not yet reached its target path or name sits in
> `packages/`, so a workspace's path is not evidence of what it is until the last one moves.

## A Path Is Not Evidence

Until the last workspace moves, the ones still waiting sit where their sub-type would not put them.
The Themekit auth theme is at `packages/auth` and the Scanner voice agent at
`packages/agents/scanner`, and neither is a reusable package. Reading the path is therefore the one
move that reliably produces the wrong answer:

```text
Disallowed: the inference a legacy path invites.
  packages/auth is under packages/, so it is a reusable package.

Correct: the manifest settles it.
  packages/auth declares "type": "app", so nothing may import it.
```

The mistake compounds. An agent that concludes the auth theme is a reusable package will import from
it into another workspace, and a developer copying its layout for a new frontend will create the
next legacy location. The manifest field exists so that neither has to guess.

Where a waiting workspace is headed is the `target` its manifest declares, and the target drops the
grouping directory the legacy path carries. `packages/agents/scanner` declares
`"target": { "path": "services/scanner-agent", "name": "scanner-agent" }`: it moves to
`services/scanner-agent`, with no `agents` directory above it, because
[a folder group holds its workspaces one layer deep](./folder-groups.md). The `agents` segment is
the part most likely to be copied, since it reads like a convention (`agents/<name>` beside a future
`agents/<other-name>`), and it is exactly the nesting the target removes.

Two different statements are made about a location, and they are never the same one. The first is a
description of debt: an existing workspace outside its group is incorrect and temporary, moves to
its `target`, and is no template. The second is the refusal _A New Workspace Starts at Its Target_
states, of a new workspace anywhere but its target.

Keeping the two apart is what stops the first from excusing the second. "The auth theme is there" is
true and explains nothing about where a new frontend goes, and a reviewer who accepts it has let one
piece of debt justify another.

Legacy locations are migration debt: they exist because moving a workspace touches CI filters,
Dockerfiles, deploy triggers and references across the repository, and that work lands a workspace
or a group at a time. They are never precedent. `yarn constraints` exempts from matching their
target only the workspaces listed in `PendingWorkspaceMigrations` in `yarn.config.cjs`. That list is
a burn-down: nothing new joins it, and an entry leaves it in the same change that moves its
workspace, so the number of legacy locations can fall and never rise.

<!-- /transitional -->

## Names Follow the Sub-Type

A name is hyphen-case, and its form is the sub-type's. An app's name is unscoped, because nothing
imports an app and a scope would protect a name no import ever spells. A package's name carries its
sub-type's scope, which tells the reader of an import specifier where the package lives:

```typescript
import { formatDuration } from '@larder/lib/datetimes';
import { LineChart } from '@ui/charts/line-chart';
```

The last segment of a name matches its directory, so the name and the path read the same.
[Folder Groups](./folder-groups.md) records the exceptions, which are decisions rather than drift,
and the one-layer depth that keeps app directories flat.
