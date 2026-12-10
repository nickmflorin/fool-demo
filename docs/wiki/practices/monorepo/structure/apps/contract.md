<!-- Rule-sync: cdc58b999f4b -->

# The App Contract

<!-- illustrative-names: @larder/scheduling -->

This page argues what binds every app whatever its sub-type, and why the one-way edge (a dependency
leaves an app and never arrives at one) is the whole of it. Which sub-type an app is, and what each
one settles, is [Workspace Taxonomy](../taxonomy.md); the pages in each sub-type's directory state
what that sub-type changes.

## Content

An **app** stands alone (deployed, run or executed on its own) and is **never a dependency** of
another workspace. Everything else on this page is a consequence of that sentence, which is why the
sentence sits on this page rather than being restated in each app sub-type.

### What Belongs Here

This page sets what holds for an app of any sub-type and would be wrong applied to a package. It
does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                 | It goes here instead                               |
| ---------------------------------------- | -------------------------------------------------- |
| Which sub-type an app is                 | [Workspace Taxonomy](../taxonomy.md)               |
| What one sub-type changes                | The pages in that sub-type's directory             |
| What binds a package rather than an app  | [The Package Contract](../packages/contract.md)    |
| What every workspace carries, either way | The pages at the root of [structure/](../index.md) |

## Nothing Imports an App

An app publishes no surface, so it has no `exports` map to keep honest, no consumers whose
compilation it can break, and no reason to consider what a caller might want. It answers to its
deployment and to nothing else. That holds against other apps as it holds against packages: an app
never depends on an app, a harness included, as [Harnesses](./harness/contract.md) argues.

```json
// Disallowed: a package depending on an app. There is nothing to resolve, and the edge points the
// wrong way through the graph.
{
  "name": "@larder/scheduling",
  "dependencies": { "insights-console": "workspace:*" }
}
```

That nothing imports an app is worth stating as a freedom rather than only as a restriction. A
package changing its surface has to ask who is already compiling against the old one; an app never
does, so it can restructure its internals as aggressively as it likes. That asymmetry is most of why
the app-versus-package split earns its keep.

## A Surface Worth Importing Becomes a Package

Where something inside an app turns out to be worth importing, the answer is a package the app
depends on, never an edge pointing at the app and never a second copy in the workspace that wanted
it.

```text
Correct: the shared half moves down, and both workspaces depend on it.
  packages/scheduling        @larder/scheduling
  apps/insights-console      depends on @larder/scheduling
  services/scheduling-api    depends on @larder/scheduling

Disallowed: the app stays the owner, so something now imports a deployable.
  apps/insights-console      exports ./scheduling
  services/scheduling-api    depends on insights-console
```

The tempting middle option is the copy, and it is the one that costs most. It compiles, it ships,
and the two versions differ on the first edit with nothing reporting it. The package, by contrast,
costs one move and is then a single place.

An app depending on a package is the direction
[Dependency Direction](../../dependencies/dependency-direction.md) fixes for the graph as a whole:
an edge points from the more specific workspace to the more general one, and an app is the most
specific thing there is.
