<!-- Generated from .rule-library/monorepo/structure/typescript.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4c403c1ebf03 -->

# Workspace TypeScript Configuration

This rule governs which TypeScript configuration a workspace extends and how its compile surface is
kept apart from its emit surface. What the workspace's directory holds is
`docs/wiki/practices/monorepo/structure/layout.md`, and the descriptive account of the shared
configs is `docs/wiki/reference/monorepo/structure/typescript.md`.

## Every tsconfig Extends a Shared Base
- **Each of a workspace's configs extends exactly one of the shared configs, or a sibling config that does, rather than restating a baseline.**
- **`tsconfig.base.json` is extended directly only by a bundler-resolved suite.**
- **A tooling workspace's `tsconfig.json` extends `tsconfig.tooling.json`.**
- **Any other Node workspace's `tsconfig.json` extends `tsconfig.node.json`.**
- **A Node app's `tsconfig.build.json`, the emit surface, extends `tsconfig.node.build.json`.**
- **A package's `tsconfig.build.json`, the emit surface, extends `tsconfig.package.json`.**
- **Browser code a bundler emits, where tsc only typechecks, extends `tsconfig.react-app.json`.**
- **Add `"@tooling/tsconfig": "workspace:*"` to the workspace's `devDependencies` and keep each local file to `extends` plus genuinely local settings.**
- **A setting that would help other workspaces is promoted into the shared config instead of copied into a second one.**

## `tsconfig.json` Compiles Everything Internal to the Workspace, and Never Emits
- **A workspace's `tsconfig.json` is the compile surface: it includes every TypeScript file internal to the workspace (its sources, its suite, and the runner and tool configs at its root) under one set of settings, and it never emits.**
- **A `tests/` directory never carries a `tsconfig.json` of its own.**

## A Package That Emits Does So From a Separate Config Over `src/` Alone
- **The emit surface is two files: `tsconfig.build.json`, extending `tsconfig.package.json` and emitting CommonJS to `dist/cjs`, and `tsconfig.build.esm.json`, extending the first and emitting ES modules to `dist/esm`.**
- **Both halves are required, because a compiled package emits both formats,** per `docs/wiki/practices/monorepo/structure/packages/contract.md`.
- **The two files are always separate, however small either is.**
- **A `compile` script points at the emit config and never at `tsconfig.json`.**
- **An app that emits (a service, a worker) splits the same way, with its emit config extending `tsconfig.node.build.json` rather than `tsconfig.package.json`.**
- **Copy the shapes above rather than inventing a variant.**

Full rule: .rule-library/monorepo/structure/typescript.md
