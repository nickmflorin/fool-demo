<!-- Rule-sync: b3dbd5558de1 -->

# Dependents

<!-- illustrative-names: @larder/api-contract @larder/example @tooling/example @tooling/linter -->

[Dependency Direction](./dependency-direction.md) says which way an edge in the workspace graph
points. This page is how a workspace says which edges into it exist at all.

A package that anything may import accumulates importers one convenient change at a time, and
nothing in the repository records whether any of them was meant. The importing side already has a
record, since a workspace's `dependencies` block lists what it uses. The missing half is a record of
what a package is willing to be used by, and it belongs to the package being depended on: it is the
one that knows what its surface is for, and it is the one whose change a new consumer makes harder.

## A Package Lists Who May Depend on It

Every package declares the workspaces allowed to depend on it as `workspace.dependents`, beside the
rest of its classification:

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
```

```json
// Disallowed: the package declares no list, so any workspace may import it, and nothing records
// whether that edge was meant.
{
  "name": "@tooling/cspell",
  "workspace": {
    "delivery": "just-in-time",
    "subtype": "tooling",
    "type": "package"
  }
}
```

The package is imported and declared only by the workspaces its list admits. An app declares no
list, because nothing depends on an app. No list admits the root either: nothing imports the root,
so no edge it makes can close a cycle, and what it may import is a line of its own in
[Tooling Layers](./tooling-layers.md).

```typescript
// Correct, in a module of @tooling/agents: @tooling/cspell lists it.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

// Disallowed, in a module of @tooling/docs: @tooling/cspell does not list it.
import { ProjectDictionaries } from '@tooling/cspell/dictionaries';
```

### The Owner Grants the Edge

Add a new edge by editing the manifest of the workspace being depended on. Declared on the
dependent's side instead, the list would repeat what its `dependencies` block already says, the two
would drift, and a package would grant itself access in the same diff that uses it. Declared on the
provider's side, the change that lets `@tooling/docs` import `@tooling/cspell` is a change to
`@tooling/cspell`'s manifest, which is where a reviewer asks whether that package should have that
consumer.

## The Sub-Type Decides Whether the List Is Declared

The taxonomy in `tooling/monorepo/src/workspaces/taxonomy.mts` sets, for each sub-type, whether its
workspaces list dependents:

| Requirement | Sub-types                               | Meaning                                            |
| ----------- | --------------------------------------- | -------------------------------------------------- |
| `never`     | `cli`, `frontend`, `harness`, `service` | Nothing depends on an app, so an app lists nothing |
| `required`  | `reusable`, `tooling`, `ui`             | Every package lists them, `[]` where nothing may   |

The field is a property of workspaces in general, and every package sub-type requires it, the
reusable and UI packages as much as tooling, because a product package that anything may import
accumulates importers no review was asked about, and only the lint rule
`larder/no-unlisted-workspace-imports` and the constraint in `yarn.config.cjs` refuse an edge before
it lands.

## An Entry Is a Name or a Selector

Listing every frontend by name in a shared component library's manifest is a second copy of the
workspace list, and it drifts the day a frontend is added. So an entry may select instead of name:

| Entry              | Admits                                                  |
| ------------------ | ------------------------------------------------------- |
| `api`              | The workspace of that name                              |
| `type:app`         | Every workspace whose `workspace.type` is `app`         |
| `subtype:frontend` | Every workspace whose `workspace.subtype` is `frontend` |
| `!subtype:tooling` | Nothing; it removes what `subtype:tooling` would select |

`!` before any entry makes it an exclusion. A list admits every workspace an entry selects, less
every workspace an exclusion selects, and never the listing workspace itself:

```json
// Correct: every workspace but tooling, which is what the foundation package means.
{ "dependents": ["type:app", "type:package", "!subtype:tooling"] }

// Disallowed: the exclusion is missing, so every tooling package is admitted with the rest.
{ "dependents": ["type:app", "type:package"] }

// Correct: every frontend, so a new frontend needs no edit here.
{ "dependents": ["subtype:frontend"] }

// Disallowed: the frontends by name, a second copy of the workspace list that refuses the next
// frontend until someone edits this one.
{ "dependents": ["kitchen", "cookbook"] }
```

A selector reads the type and sub-type the manifest declares, never a path.

<!-- transitional: workspace-migration
     refresh: a frontend or a service enters or leaves packages/
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region; the sentence before it states the rule on its own -->

> **Transitional.** This passage describes the folder-group migration in progress.

Until the folder-group migration finishes, `packages/*` holds frontends and services as well as
packages, so a path selector would classify by the one property the taxonomy says not to read.

<!-- /transitional -->

A selector is the right entry where the rule is the category; names are right where the list is a
set of particular consumers, since a selector there admits every future member of the category
without a review.

## Everything Else Is Derived From the Lists

The lists are the one declaration, and `@tooling/monorepo/workspaces/dependents` is the one resolver
that turns a list into the workspaces it admits. Every consumer reads the lists through it rather
than keeping a copy, so no two of them can disagree about what a selector means:

| Consumer                               | Reads the lists to                                               |
| -------------------------------------- | ---------------------------------------------------------------- |
| `larder/no-unlisted-workspace-imports` | Refuse an import by a workspace the target does not admit        |
| `yarn constraints`                     | Refuse a declared dependency the target does not admit           |
| `yarn workspaces:check`                | Require or refuse the list by sub-type, and forbid a cycle       |
| `yarn docs:layers`                     | Draw the tooling graph and derive the layer each package sits in |

The resolver sits in `@tooling/eslint` because the lint rule is loaded by every workspace's ESLint
config and so may import no workspace, and `yarn.config.cjs` requires it the way it requires the
taxonomy.

### The Allowed Edges Form No Cycle

Two workspaces each admitting the other could come to import each other, whatever they import today,
and the graph would stop having an order to read it in. `yarn workspaces:check` resolves every
selector and treats a cycle among the allowed edges as an error, naming the workspaces around it:

```text
✖ workspace.dependents allows a cycle, @tooling/lib → @tooling/docs → @tooling/lib: each workspace
  would be allowed to depend on the next, so the first could end up depending on itself
```

### Some Dependents Are Refused Whatever the List Says

A list is edited in the same manifest as the package it guards, so a refusal written only as an
exclusion in that list lasts until the next edit to it. Where a dependency must never exist,
`RefusedDependents` in `tooling/monorepo/src/config/workspaces.mts` names, for a workspace, the
selectors its list may never admit, and `yarn workspaces:check` fails a list that admits a workspace
one of them selects. `@larder/api-contract` refuses every reusable and every UI package: the
contract is the api's client surface, and a shared library that depended on it would carry the api's
wire shapes into every workspace that uses the library. Lifting a refusal is an edit to that table,
which a reviewer sees as what it is.

### A Layer Is a Reading of the Lists

Because the allowed edges are acyclic, they have an order. A workspace that may depend on no other
in the graph sits in layer 0, and every other one sits a layer past the highest workspace it may
depend on. The layers are what the generated graph is drawn in, and nothing declares them: a layer
number in a manifest would be a second declaration of what the lists already say, and the two would
disagree the first time a list changed without the number.

## Every Entry Reaches a Workspace, and Appears Once

A name is a workspace the root manifest declares, other than the listing workspace; a selector names
a type or sub-type the taxonomy declares and matches at least one workspace; and no entry appears
twice. A selector matching nothing is the same defect as a name naming nothing, a list entry that
admits no one. `yarn workspaces:check` reports an entry naming or matching nothing, the workspace
itself, a selector over an undeclared member, a repeated entry, and a list that is not a list:

```text
✖ @tooling/example: workspace.dependents names @tooling/linter, which no workspace is called
✖ @larder/example: workspace.dependents selects subtype:cli, which matches no workspace
```

What the list means for the tooling packages, and the lines between tooling and the product that sit
beside it, are [Tooling Layers](./tooling-layers.md).
