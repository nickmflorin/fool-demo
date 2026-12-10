<!-- Rule-sync: 57cc9fdc994f -->

# The Package Contract

<!-- illustrative-names: @larder/lib -->

This page argues what binds every package whatever its sub-type, and why one question (who compiles
it) decides most of the rest of its shape. Which sub-type a package is, and what each one settles,
is [Workspace Taxonomy](../taxonomy.md).

## Content

A **package** exists to be consumed by apps and other packages, and **never stands alone**. What
follows from that is sharper here than the app contract's equivalent, because a package has
consumers and an app does not.

### What Belongs Here

This page sets what holds for a package of any sub-type and would be wrong applied to an app.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                 | It goes here instead                               |
| ---------------------------------------- | -------------------------------------------------- |
| Which sub-type a package is              | [Workspace Taxonomy](../taxonomy.md)               |
| What one sub-type changes                | The `contract.md` in that sub-type's directory     |
| What binds an app rather than a package  | [The App Contract](../apps/contract.md)            |
| What every workspace carries, either way | The pages at the root of [structure/](../index.md) |

## The Surface Is a Promise to Consumers It Cannot See

There are no versions inside this repository. `workspace:*` resolves to whatever is in the tree, so
a change to a package's `exports` map or its types reaches every importer at their **next build**
rather than when someone chooses to upgrade.

Resolving to the tree rather than to a version is the difference between this repository and a
published package, and it cuts both ways. A fix propagates immediately, with no release to cut and
no consumer left behind on an old major. A mistake propagates just as fast, and the first sign of it
is somebody else's build failing in a workspace the author was not thinking about.

So the question before changing a package's surface is not whether the change is correct: it is who
is already compiling against the old one. [Change Scope](../../../workflow/change-scope.md) holds
the search that counts them across every workspace and the thresholds that count answers, and every
shared library in this repository is already past the one that asks for a plan before the first
edit.

## Every Package Is Just-in-Time or Compiled

A package reaches its consumers in exactly one of two ways, and the two are its **delivery model**:

- A **compiled package** compiles or bundles itself to `dist/`, through its `compile` script, and
  exports the emit.
- A **just-in-time package** exports its source, has no producing task, and is compiled by each
  consumer's bundler along with everything else.

[Reference → The Workspace Model](../../../../reference/monorepo/structure/taxonomy.md) defines the
two and weighs them against each other.

The two are mutually exclusive: no package is both, and none is neither. Which a sub-type admits is
the taxonomy's to say, and the rest of the package's shape follows from the answer rather than being
decided separately:

| Sub-type   | Delivery model           | So its `exports` point at                             |
| ---------- | ------------------------ | ----------------------------------------------------- |
| `reusable` | Compiled or just-in-time | `./dist/` where compiled, `./src/` where just-in-time |
| `ui`       | Compiled or just-in-time | `./dist/` where compiled, `./src/` where just-in-time |
| `tooling`  | Just-in-time, always     | `./src/`                                              |

Every package declares which it is, as `delivery` in the `workspace` field of its manifest, so the
model is a statement of intent rather than something a reader infers from the scripts or the
directory. The declaration is what the checks read: `yarn constraints` fails a package declaring
none, or one its sub-type never has, and `yarn workspaces:check` holds the scripts and the exports
to it. A compiled package declares `compile` with both format halves and exports `./dist/`, and a
just-in-time package declares no emitting task and exports `./src/`. A package that declares one
model and behaves as the other is a check failure rather than a half-state nothing names. A tooling
package is always just-in-time because its product is configuration a tool reads before anything
could be built. Nothing about being a UI package rules out compiling one.

```json
// Correct: the model is declared, and the scripts and exports are held to it.
{
  "workspace": { "delivery": "compiled", "subtype": "reusable", "type": "package" }
}

// Disallowed: no model is declared, so a reader infers it from the scripts, and `yarn constraints`
// fails the manifest.
{
  "workspace": { "subtype": "reusable", "type": "package" }
}
```

Exports that disagree with the delivery model are worth calling out because the failure is quiet
rather than loud. A just-in-time package exporting `dist/` installs, resolves and works. It is stale
for every consumer the moment its source changes, until someone runs a build nobody knew was
required. A compiled package exporting `src/` also installs and resolves, and then hands raw
TypeScript to a consumer with no compiler configured to read it, failing at a point far from the
manifest that caused it. Neither failure is caught by the thing that usually catches a packaging
error, which is the package's own build, and `yarn workspaces:check` reads the sub-type and the
`exports` map together for exactly that reason.

Which model each package follows today is the Package Delivery table in the
[Codebase Index](../../../../reference/codebase-index.md#package-delivery), generated from the
manifests by `yarn docs:index` and held to them by `yarn docs:index:check`. It is generated rather
than written here because a hand-written list of who compiles is the kind of table that is right on
the day it is written and wrong the first time a package changes its scripts, with nothing to say
so. Read it rather than a package's directory.

## A Compiled Package Emits ES Modules and CommonJS

A compiled package emits both formats, always, in the shape below. The reason is who chooses the
module system: not the package. A consumer loads a package through `import` or `require` by its own
module system (a service is CommonJS, a bundled frontend and an agent are ES modules, and a test
runner is whichever its config says), and an emit carrying one format fails the first consumer on
the other side with a resolution error that names neither the package nor the reason. Emitting both
costs a second config and a second output tree, once, and it buys every present and future consumer
resolving without the package having to know which side each one is on.

The shape has four parts, and a compiled package carries all four:

| Part                | What a compiled package declares                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| Two emit configs    | `tsconfig.build.json` to `dist/cjs`, and `tsconfig.build.esm.json` extending it to `dist/esm`                |
| Three scripts       | `compile:cjs`, `compile:esm`, and `compile` running both                                                     |
| The ESM marker      | `compile:esm` writes `{"type":"module"}` to `dist/esm/package.json`, so Node reads that tree as ES modules   |
| Conditional exports | Each subpath carries `import` and `require`, and each of those carries `types` and `default` into its format |

```json
// Correct: one subpath, both formats, types beside each.
{
  "exports": {
    "./typeguards": {
      "import": {
        "types": "./dist/esm/typeguards/index.d.ts",
        "default": "./dist/esm/typeguards/index.js"
      },
      "require": {
        "types": "./dist/cjs/typeguards/index.d.ts",
        "default": "./dist/cjs/typeguards/index.js"
      }
    }
  },
  "scripts": {
    "compile": "yarn compile:cjs && yarn compile:esm",
    "compile:cjs": "tsc -b tsconfig.build.json && tsc-alias -p tsconfig.build.json",
    "compile:esm": "tsc -b tsconfig.build.esm.json && tsc-alias -p tsconfig.build.esm.json --resolve-full-paths && echo '{\"type\":\"module\"}' > dist/esm/package.json"
  }
}
```

```json
// Disallowed: one emit, exported under a bare `types` and `default`, so a consumer on the other
// module system resolves nothing.
{
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": { "compile": "tsc -b tsconfig.build.json" }
}
```

Two of the four parts look optional and are not. The `types` entry sits under each condition rather
than once at the top because TypeScript resolves declarations by the same condition Node resolves
code by, and a single `types` beside `import` and `require` hands the CommonJS declarations to an
ES-module consumer, whose `export =` and `import` semantics then disagree with the JavaScript it
loads. The ESM config overrides `module` and `moduleResolution` rather than inheriting them because
the shared node base resolves both as `nodenext`, which decides the emitted format from the nearest
`package.json` to the **source** (`commonjs`, for the sake of a consumer that requires it) and would
emit CommonJS into `dist/esm` whatever the `outDir` says.
[Workspace TypeScript Configuration](../typescript.md) carries the two configs, and
[Workspace Path Aliases](../path-aliases.md) carries why the ES-module half passes
`--resolve-full-paths` to `tsc-alias` and the CommonJS half does not.

## A Compiled Package Is Never Watched

A compiled package declares no `dev` script and no script that watches its sources, and no app's
`dev`, `start:dev` or `start:debug` builds or watches one. An app's development script watches the
app's own sources and nothing else, and a change to a compiled package reaches the running app when
the developer recompiles it with `yarn libs:compile:fast`, which compiles every stale library, or
only those in a named workspace's scope.

```json
// Correct, in a compiled package: the emit runs when the developer asks, and nothing watches it.
{ "scripts": { "compile": "yarn compile:cjs && yarn compile:esm" } }

// Disallowed, in a compiled package: a watcher an app's dev loop would start beside itself.
{ "scripts": { "dev": "tsc -b tsconfig.build.json --watch --preserveWatchOutput" } }
```

The app's half of the rule is its development script, which watches the app and checks that the
libraries exist rather than building them:

```json
// Correct, in an app: the app watches itself, and checks the libraries exist.
{ "scripts": { "start:dev": "yarn workspace @tooling/monorepo libs:check api && yarn workspace @tooling/monorepo dev:guard api nest start --builder swc --watch" } }

// Disallowed, in an app: the development loop builds a compiled package before its own watcher.
{ "scripts": { "start:dev": "yarn workspace @larder/lib compile && nest start --builder swc --watch" } }
```

A watcher per library is a cost paid on every app start, whether or not anyone touches a library
that session. A dual-emit library needs three of them (one `tsc -b --watch` and a `tsc-alias`
watcher per format), and a root `yarn dev` fanning out to every compiled package would run a
compiler for code nobody is editing. Watchers also fail quietly: a shell construct the package
manager's shell cannot parse, or a watcher that dies, leaves the app running against a stale `dist/`
with nothing on screen to say so, which is worse than no watcher at all, because the developer
believes the edit was picked up.

Recompiling by hand makes the moment a library change reaches the app explicit. The command is the
one CI and the git hooks run, so the `dist/` the app reads is built exactly as it will be everywhere
else, and `libs:check` at the head of the app's scripts still stops a start against a library that
was never built. The package's own `compile` script is not the route, because `libs:check` reads a
library as fresh only while its sources and build-info files match the stamp, `dist/.sources.json`,
that the tooling's compile writes. That script alone emits a correct `dist/` and writes no stamp, so
after an edit the check keeps reading the library as stale.

```bash
# Correct: the root script recompiles the stale libraries in the workspace's scope and stamps them.
yarn libs:compile:fast <workspace>

# Disallowed: the package's own script writes no stamp, so `libs:check` reads the edit as stale.
yarn workspace <workspace> compile
```

`yarn workspaces:check` reports a compiled package declaring `dev`, or a script running a compiler,
a bundler or `tsc-alias` with `--watch` or `-w`. A test runner's watch mode rebuilds no emit, so it
is not reported. A just-in-time package has no emit (its consumer's bundler reads the source
directly), so the ban on watching does not reach it.

## Every Package Roots at `src/`, and Never Publishes the Name

Whichever delivery model it is, a package roots at `src/` and never publishes the name, as
[Workspace Contents](../layout.md) states and argues. The delivery-model table in _Every Package Is
Just-in-Time or Compiled_ is about where an export's target points, which is the package's own
business; the key a consumer writes never says, so a package can change its delivery model without a
single importer changing.

## A Package Never Depends on an App

An app publishes no surface, so an edge from a package to one resolves to nothing and points the
wrong way through the graph. [The App Contract](../apps/contract.md) is the other half of that rule,
and [Dependency Direction](../../dependencies/dependency-direction.md) governs the graph as a whole.

```json
// This manifest declares `kitchen` an app.
{ "name": "kitchen", "workspace": { "subtype": "frontend", "type": "app" } }

// Correct, in a reusable package's manifest: the dependency is another package.
{ "dependencies": { "@larder/lib": "workspace:*" } }

// Disallowed, in a reusable package's manifest: `kitchen` declares itself an app, so the edge
// reaches no surface.
{ "dependencies": { "kitchen": "workspace:*" } }
```
