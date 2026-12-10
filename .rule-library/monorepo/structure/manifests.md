---
description:
  'The six fields every workspace manifest declares, the fields that are inert here and are left
  out, and the four whose correct value differs between workspaces'
paths:
  - '**/package.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/manifests.md -->

# Workspace Manifest Fields

<!-- illustrative-names: @larder/scheduling -->

This rule governs what a workspace's `package.json` declares. The scripts it declares are
`docs/wiki/practices/monorepo/structure/scripts.md`, its classification is
`docs/wiki/practices/monorepo/structure/taxonomy.md`, and which versions its dependencies carry is
`docs/wiki/practices/monorepo/dependencies/single-version-policy.md`.

## Every Workspace Declares These Six

| Field             | Holds                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `name`            | The workspace's package name, scoped by its sub-type                                                       |
| `description`     | One sentence naming what the workspace is, read by `yarn docs:index`                                       |
| `private`         | `true`, always                                                                                             |
| `workspace`       | The sub-type, the target, the reference module and the dependents it admits                                |
| `scripts`         | The formatting scripts and the lint surface, plus whatever the workspace adds                              |
| `devDependencies` | At minimum `@tooling/tsconfig`, `@tooling/eslint` and `@tooling/prettier`, apart from any its code imports |

- **Every workspace manifest declares `name`, `description`, `private`, `workspace`, `scripts` and
  `devDependencies`.**
- **`private` is `true`, always.**
- **`devDependencies` holds at minimum `@tooling/tsconfig`, `@tooling/eslint` and
  `@tooling/prettier`, apart from any its code imports.**
- **A tooling package whose code imports one of the three declares that one in `dependencies`
  instead**, per `docs/wiki/practices/monorepo/dependencies/tooling-layers.md`.

`yarn workspaces:check` reports a workspace missing any of the six.

## A Field That Describes Publishing Is Left Out

Every workspace is private, so `version`, `license`, `files`, `module`, `repository` and
`publishConfig` describe nothing here.

- **A new workspace declares none of `version`, `license`, `files`, `module`, `repository` and
  `publishConfig`.**
- **The one exception is a workspace whose packager reads `version`**, which _A Packager That Reads
  a Field Is the Reason to Keep It_ covers.

`yarn workspaces:check` reports a workspace that declares one of them.

```json
// Correct: neither field is declared, since nothing in the repository reads either.
{ "name": "@larder/scheduling", "private": true }

// Disallowed: a version and a license on a package nobody downloads, and nothing reads either.
{ "name": "@larder/scheduling", "version": "1.2.0", "license": "MIT", "private": true }
```

## Where the Workspaces Diverge, and Why Not to Normalize Them

Four fields legitimately differ.

- **A workspace declares each of the four to match its own kind, never the majority.**
- **`exports` points at sources or at `dist/`, depending on who compiles.** A just-in-time package
  declares its subpaths straight into `./src/`; a compiled package declares `import` and `require`
  conditions over `./dist/esm/` and `./dist/cjs/`. An app declares no `exports` map. A UI package
  declares no root `.` export, as `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`
  requires.
- **`type` is `module`, `commonjs`, or absent.** A service that omits it is implicitly CommonJS, and
  `@tooling/tsconfig` omits it because it ships no JavaScript at all; a library emitting to `dist/`
  declares `commonjs`, and the rest declare `module`. A new workspace states it explicitly.
- **`engines` belongs to a workspace with a runtime of its own**, a deployed or run app. A library
  never declares one. The root manifest is the one other place it goes: its `engines.node` is the
  floor the repository's own tooling runs on, which `node:check` enforces at install, and it says
  nothing about an app's runtime, which each app still declares.
- **`sideEffects` belongs to a source-delivered package whose modules have them.** A just-in-time UI
  package declares `["**/*.css"]`, per
  `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`.

## A Packager That Reads a Field Is the Reason to Keep It

- **A tool that reads a field earns it, and a tool that defaults to what the field would have said
  does not.**
- **Read the packager before adding a field for it.**

`pantry-console` declares a `version`, because electron-builder reads `metadata.version` with no
default and fails the packaging without it. The auth theme declares none, because Themekit falls
back to `0.0.0` and builds the same jar either way.
