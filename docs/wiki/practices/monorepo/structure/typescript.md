<!-- Rule-sync: 4c403c1ebf03 -->

# Workspace TypeScript Configuration

This page argues which TypeScript configuration a workspace extends, why a workspace's
`tsconfig.json` compiles everything internal to it and never emits, and why the emit is always a
separate file over the sources alone. What the workspace's own directory holds is
[Workspace Contents](./layout.md).

The account of the shared configs is descriptive and lives in
[Reference → Shared TypeScript Configurations](../../../reference/monorepo/structure/typescript.md),
which this page does not restate.

## Every tsconfig Extends a Shared Base

`@tooling/tsconfig` publishes the shared configs below, and each of a workspace's configs extends
exactly one, or a sibling config that does, rather than restating a baseline:

| Shared config              | Extend it for                                           | What it supplies                                                                     |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `tsconfig.base.json`       | Nothing directly, except a bundler-resolved suite       | `target ES2023`, `strict`, `noEmit`, `skipLibCheck`, `isolatedModules`, the excludes |
| `tsconfig.node.json`       | A Node workspace's `tsconfig.json`, tooling's excepted  | `module`/`moduleResolution` `nodenext`, `types: ["node"]`                            |
| `tsconfig.tooling.json`    | A tooling workspace's `tsconfig.json`                   | `tsconfig.node.json` and `erasableSyntaxOnly`, since Node strips its types           |
| `tsconfig.node.build.json` | A Node app's `tsconfig.build.json`, the emit surface    | The emit switched on, `src/` → `dist/`, the specs left out                           |
| `tsconfig.package.json`    | A package's `tsconfig.build.json`, the emit surface     | The emit switched on, `composite`, declarations and maps, `src/` → `dist/`           |
| `tsconfig.react-app.json`  | Browser code a bundler emits, where tsc only typechecks | DOM libs, `module ES2022`, `moduleResolution bundler`, `jsx`                         |

Declare `"@tooling/tsconfig": "workspace:*"` in the workspace's `devDependencies` and keep each
local file to `extends` plus genuinely local settings. A setting that would help other workspaces
belongs in the shared config rather than copied into a second workspace's: the bases are small
because every extender pays for every addition to one.

```json
// Correct, a Node workspace's tsconfig.json: the baseline comes from the shared config, and only
// the local setting is written.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": { "noUncheckedIndexedAccess": true }
}
```

```json
// Disallowed, the same tsconfig.json: the baseline is restated, so a change to the shared config
// never reaches this workspace.
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "noUncheckedIndexedAccess": true,
    "strict": true,
    "target": "ES2023"
  }
}
```

The shared configs resolve their paths against the extending package through `${configDir}`, which
[Reference → Shared TypeScript Configurations](../../../reference/monorepo/structure/typescript.md)
describes. Resolving paths through `${configDir}` is what lets an emit config declare an entire
build in a few lines, and it is also what makes a one-line emitting `tsconfig.json` tempting. The
next two sections argue against that temptation.

A tooling workspace has a base of its own because Node runs its modules as they are written, by
stripping their types, and stripping cannot run syntax that has to be compiled, such as a parameter
property or an enum. `tsconfig.tooling.json` sets `erasableSyntaxOnly`, so the typecheck fails on
that syntax rather than the command that loads the file. The setting stays out of
`tsconfig.node.json`, which workspaces that compile their sources also extend.

## `tsconfig.json` Compiles Everything Internal to the Workspace, and Never Emits

A workspace's `tsconfig.json` is the **compile surface**: every TypeScript file internal to the
workspace (the sources, the suite, and the runner and tool configs sitting at the package root)
under one set of settings. The editor, `yarn typecheck` and the type-aware linter all resolve a file
through the nearest project that includes it, and the compile surface is that project. It never
emits.

```json
// Correct, a package's tsconfig.json: sources, suite and runner config, one project, no emit.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "paths": { "~/*": ["./src/*"] },
    "types": ["node"]
  },
  "include": ["src/**/*", "tests/**/*", "vitest.config.mts"]
}
```

```json
// Disallowed, the same tsconfig.json: the suite and the runner config are in no project, so the
// type-aware linter refuses every spec.
{
  "extends": "@tooling/tsconfig/tsconfig.node.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "paths": { "~/*": ["./src/*"] },
    "types": ["node"]
  },
  "include": ["src/**/*"]
}
```

Two things go wrong when the suite is not in this project, and both are quiet. A file no project
includes is a file the type-aware ESLint rules refuse to lint (the error names the file and says no
project contains it), so a suite outside the project is a suite the linter never reads. And a suite
checked under settings of its own is checked under different settings from its subject: a spec can
compile against a looser `strict`, a different `types` allowlist or a wider `rootDir` and pass on
code the package's own build would reject. One project for everything internal is what makes "it
typechecks" mean the same thing for a source file and for the spec that exercises it.

For that reason a `tests/` directory never carries a `tsconfig.json` of its own. The suite is
internal to the workspace, so the workspace's `tsconfig.json` includes it, and a second config for
it is a second set of settings for the same package that nothing keeps in step with the first.

The shared base sets `noEmit`, which makes the compile surface safe by default rather than by care.
A compile surface that can emit is one bare `tsc` away from writing JavaScript beside the sources it
checks, and Node and some bundlers resolve that copy ahead of the TypeScript everyone edits, so a
stale emit silently shadows the code. With the default in the base, a config emits only by switching
the emit back on, and the two emit bases are the only configs that do.

`yarn workspaces:check` resolves each workspace's `tsconfig.json` through everything it extends and
refuses one that emits, and it holds every `tsconfig*.json` at the workspace's root or one directory
below to extending a shared base or a sibling config that does, so a config written from scratch
cannot slip back in beside them.

## A Package That Emits Does So From a Separate Config Over `src/` Alone

The **emit surface** is two files: `tsconfig.build.json`, extending `tsconfig.package.json` and
emitting CommonJS to `dist/cjs`, and `tsconfig.build.esm.json`, extending the first and emitting ES
modules to `dist/esm`. The base includes `src/` and nothing else, so nothing but sources reaches
`dist/`, and no spec, fixture or config is compiled into what a consumer installs. Both halves are
required, because a compiled package emits both formats
([The Package Contract](./packages/contract.md) argues why).

```json
// Correct, a package's tsconfig.build.json: the emit, and only the emit.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json",
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "outDir": "dist/cjs",
    "paths": { "~/*": ["./src/*"] }
  }
}
```

```json
// Disallowed: one config doing both. Either the suite is in no project, or it is in the emit.
{
  "extends": "@tooling/tsconfig/tsconfig.package.json"
}
```

The single-config form is one line, and it looks like the right answer for a compiled package: the
shared base declares `src/` in, `dist/` out, declarations and maps, and the package adds nothing.
That base is an emit config, and its `include` is `src/` alone because an emit config carrying
`tests/` would ship the suite to every consumer. A `tsconfig.json` that is the emit config therefore
leaves the suite in no project, and the two surfaces genuinely differ (what is checked is wider than
what is shipped), so one file cannot be both.

The ES-module half extends the CommonJS one and overrides only what differs between the two formats:

```json
// Correct, a package's tsconfig.build.esm.json: the ES-module half, overriding the module
// settings the node base would otherwise resolve as nodenext, which emits CommonJS whatever the
// outDir says.
{
  "extends": "./tsconfig.build.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "outDir": "dist/esm"
  }
}
```

```json
// Disallowed, the same tsconfig.build.esm.json: the module settings stay nodenext, so the files
// emitted to dist/esm are CommonJS.
{
  "extends": "./tsconfig.build.json",
  "compilerOptions": {
    "outDir": "dist/esm"
  }
}
```

`tsconfig.json` and the emit config are always separate files, however small either is.
`tsconfig.json` is the one every tool that checks reads, and the emit config is the one only
`compile` reads, so a `compile` script points at the emit config and never at `tsconfig.json`:

```json
{
  "scripts": {
    "compile:cjs": "tsc -b tsconfig.build.json && tsc-alias -p tsconfig.build.json",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  }
}
```

An app that emits (a service, a worker) splits the same way, with its emit config extending
`tsconfig.node.build.json`, which switches the emit on, roots it at `src/` and leaves the specs out
of `dist/`. An app has no consumer and no `exports` for `tsconfig.package.json` to serve, so it
takes the app base instead, and the output paths that would otherwise be written by hand in every
app live in one shared file:

```json
// Correct, a service's tsconfig.build.json: the shared app base carries every emit setting.
{
  "extends": "@tooling/tsconfig/tsconfig.node.build.json"
}
```

```json
// Disallowed: the service restates the output paths and the spec exclusion the shared app base
// already carries, so a change to either is made once per app rather than once.
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "noEmit": false, "outDir": "dist", "rootDir": "src" },
  "include": ["src/**/*.ts"],
  "exclude": ["dist", "node_modules", "src/**/*.test.ts"]
}
```

The hand-written form also makes a layout look like build configuration. `rootDir` is a directory,
so the emit preserves the tree beneath it, and a literal `rootDir` in an app's own config reads as a
constraint on where its modules may sit when the shared base imposes none.

Copy the shapes this page shows rather than inventing a variant.
