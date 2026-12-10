<!-- Generated from .rule-library/monorepo/structure/packages/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: 57cc9fdc994f -->

# The Package Contract

A **package** exists to be consumed by apps and other packages, and **never stands alone**. Which
sub-type a package is, and what each settles, is
`docs/wiki/practices/monorepo/structure/taxonomy.md`. This rule states what binds all three
sub-types.

## The Surface Is a Promise to Consumers It Cannot See
- **Count the importers before changing a package's surface**, with the search and thresholds `docs/wiki/practices/workflow/change-scope.md` sets; every shared library here is already past the one that asks for a plan first.

## Every Package Is Just-in-Time or Compiled
- **A compiled package compiles or bundles itself to `dist/`, through its `compile` script, and exports the emit.**
- **A just-in-time package exports its source, has no producing task, and is compiled by each consumer's bundler along with everything else.**
- **No package is both compiled and just-in-time, and none is neither.**
- **A reusable or UI package points its `exports` at `./dist/` where compiled and at `./src/` where just-in-time.**
- **A tooling package is always just-in-time and points its `exports` at `./src/`.**
- **Every package declares its delivery model as `delivery` in the `workspace` field of its manifest.**
- **A compiled package declares `compile` with both format halves and exports `./dist/`.**
- **A just-in-time package declares no emitting task and exports `./src/`.**

## A Compiled Package Emits ES Modules and CommonJS
- **A compiled package always emits ES modules and CommonJS.**
- **A compiled package declares `tsconfig.build.json` emitting to `dist/cjs` and `tsconfig.build.esm.json` extending it and emitting to `dist/esm`.**
- **A compiled package declares the scripts `compile:cjs`, `compile:esm` and `compile` running both.**
- **`compile:esm` writes `{"type":"module"}` to `dist/esm/package.json`**, so Node reads that tree as ES modules.
- **Each subpath of a compiled package carries `import` and `require` conditions**, and each of those carries `types` and `default` into its format.
- **The ESM config overrides `module` and `moduleResolution` rather than inheriting them**, or the shared node base would emit CommonJS into `dist/esm`.

## A Compiled Package Is Never Watched
- **A compiled package declares no `dev` script and no script running a compiler, a bundler or `tsc-alias` with `--watch`.**
- **No app's `dev`, `start:dev` or `start:debug` builds or watches a compiled package.**
- **After editing a compiled package, the developer recompiles it** with `yarn libs:compile:fast`, which compiles every stale library, or only those in a named workspace's scope, and never with the package's own `compile` script, whose emit `libs:check` reads as stale.

## Every Package Roots at `src/`, and Never Publishes the Name
- **Whichever delivery model it is, a package roots at `src/` and never publishes the name**, as `docs/wiki/practices/monorepo/structure/layout.md` states.

## A Package Never Depends on an App
- **A package never depends on an app.**

Full rule: .rule-library/monorepo/structure/packages/contract.md
