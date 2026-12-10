<!-- Rule-sync: 7ab50be26aed -->

# Workspace Manifest Fields

<!-- illustrative-names: @larder/scheduling -->

This page argues which fields a workspace's `package.json` declares, why the fields that describe
publishing are left out of a repository that publishes nothing, and why four fields legitimately
differ between workspaces rather than being normalized.

The scripts a manifest declares are [Workspace Script Requirements](./scripts.md), its
classification is [Workspace Taxonomy](./taxonomy.md), and the versions its dependencies carry are
[Single Version Policy](../dependencies/single-version-policy.md).

## The Six Fields Every Workspace Declares

Every workspace manifest declares these six fields:

| Field             | Holds                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `name`            | The workspace's package name, scoped by its sub-type                                                       |
| `description`     | One sentence naming what the workspace is, read by `yarn docs:index`                                       |
| `private`         | `true`, always: nothing here is published                                                                  |
| `workspace`       | The sub-type, the target, the reference module and the dependents it admits                                |
| `scripts`         | The formatting scripts and the lint surface, plus whatever the workspace adds                              |
| `devDependencies` | At minimum `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier`, apart from any its code imports |

A workspace that only lints, formats and type-checks with one of the three declares it in
`devDependencies`. A tooling package whose code imports one declares that one in `dependencies`
instead, so that the manifest records the edge its code makes;
[Tooling Layers](../dependencies/tooling-layers.md) argues the split.

The six are what something else in the repository reads. `description` feeds the generated codebase
index, `workspace` feeds `yarn constraints` and the taxonomy table, `scripts` feeds every root
fan-out, and `private` is the invariant the rest of this page rests on. A field nothing reads is a
field nothing keeps honest, which is why the fields that describe publishing are left out.

`yarn workspaces:check` reports a workspace missing any of the six, so the list is held rather than
believed.

## A Field That Describes Publishing Is Left Out

Every workspace here is private and none is published to a registry. `version`, `license`, `files`,
`module`, `repository` and `publishConfig` all exist to describe a package somebody downloads, so in
this repository each one describes a situation that does not arise. A new workspace declares none of
them, never for symmetry with a public package elsewhere, and `yarn workspaces:check` reports one
that does. The one exception is a field a workspace's packager reads, which _A Packager That Reads a
Field Is the Reason to Keep It_ argues.

```json
// Disallowed: a version and a license on a package nobody downloads, and nothing reads either.
{ "name": "@larder/scheduling", "version": "1.2.0", "license": "MIT", "private": true }
```

```json
// Correct: neither field is declared, since nothing in the repository reads either.
{ "name": "@larder/scheduling", "private": true }
```

The cost of keeping such a field is not the line it occupies. It is that nothing can ever be wrong
about it, so nothing is ever right about it either: an unread field drifts without a symptom, and
the drift stays invisible until someone tries to use the field and finds it means nothing. Two
authors each picking a plausible `version` for a package nobody installs do not produce a version
scheme; they produce two values, and no way to tell which one was meant.

`license` is the sharper case, because a wrong one is a claim rather than noise. A private package
grants no license to anyone, so a `license` field on one states a distribution term that does not
apply, and two workspaces stating different terms is a contradiction no reader of the code can
resolve. What this repository ships under is a business question, and its answer does not belong in
a manifest.

## Where the Workspaces Diverge, and Why Not to Normalize Them

Four fields genuinely differ between workspaces, and each difference carries information. Match the
workspace's kind rather than the majority:

- **`exports` points at sources or at `dist/`, depending on who compiles.** A just-in-time package
  declares its subpaths straight into `./src/`, because its consumers compile it from source; a
  compiled package declares `import` and `require` conditions over `./dist/esm/` and `./dist/cjs/`,
  because it is built first. An app declares no `exports` map, since nothing imports it and a map
  would publish a surface no consumer may use. A new package picks by which of the two it is. A UI
  package declares no root `.` export, as [UI Packages](./packages/ui/contract.md) requires.
- **`type` is `module`, `commonjs`, or absent.** A service that omits it is implicitly CommonJS, and
  `@tooling/tsconfig` omits it because it ships no JavaScript for the field to classify; a library
  emitting to `dist/` declares `commonjs`, and the rest declare `module`. Declare it explicitly in a
  new workspace: the absent case is a property of the workspace, not a style.
- **`engines` belongs to a workspace with a runtime of its own.** A deployed or run app runs
  somewhere, and it says what it runs on. A library inherits the runtime of whatever imports it, so
  an `engines` block on one constrains every consumer to satisfy a requirement the library itself
  does not have. The root manifest is the one other place it goes, because the repository's own
  tooling is a runtime too: every hook, validator and generator runs on the Node the developer's
  shell has. Its `engines.node` states that floor once, `@tooling/monorepo`'s `node:check` fails an
  install below it, and the hook Claude Code runs as a session starts reports a session below it,
  since Yarn itself ignores `engines`. It binds the tooling and nothing else, so an app that ships
  on another Node still declares its own.
- **`sideEffects` belongs to a source-delivered package whose modules have them.** A just-in-time UI
  package declares `["**/*.css"]`, and it is the field most easily mistaken for a publishing one. It
  is read by the **consumer's** bundler rather than by a registry, because the package ships as
  source, and [UI Packages](./packages/ui/contract.md) says what that bundler does without it.
  Wherever a downstream build reads a field, that field is doing work.

## A Packager That Reads a Field Is the Reason to Keep It

One workspace keeps a publishing field. `pantry-console` declares `"version": "0.0.0"` because
electron-builder reads it: `app-builder-lib` takes `metadata.version` and splits it into major,
minor and patch, with no default and no fallback, so a console without one fails to package rather
than packaging as unversioned.

The auth theme looks like exactly the same case and is not, which is why the test is reading the
packager rather than reasoning about it. Themekit resolves its theme version as
`buildOptions.themeVersion ?? parsedPackageJson.version ?? '0.0.0'`. The theme therefore builds a
byte-identical jar whether the field is present at `0.0.0` or absent, and a field that changes
nothing is a publishing field like any other, left out.

The two tools are one line apart in behavior and opposite in consequence. Establish which kind a
packager is by opening it (the fallback is either there or it is not) rather than by assuming a
build step must need the field it conventionally reads.
