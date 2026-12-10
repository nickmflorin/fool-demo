<!-- Generated from .rule-library/monorepo/structure/testing.md by `yarn rules:build` — edit the library file, never this one. Rule body: 230c8c9c83f9 -->

# Workspace Test Configuration

**Vitest is the repository's test runner.** Every workspace declares it, configures it at the
workspace root, and carries a `test` script that runs it, from the change that creates the workspace
onward, a harness and `@tooling/tsconfig` excepted: the first because it runs Playwright, below, and
the second because it ships no TypeScript. What `test`, `test:cov` and `test:integration` each run
is `docs/wiki/practices/monorepo/structure/scripts.md`.

Where a spec file sits and how it is structured are
`docs/wiki/practices/code-quality/testing/spec-placement.md` and
`docs/wiki/practices/code-quality/testing/spec-structure.md`. This page is the configuration the
runner reads.

## The Config Sits at the Workspace Root
- **The config is TypeScript, named `vitest.config.ts`, and sits beside `package.json`, never inside `src/` or `tests/`.**
- **The config is never `.mjs`.**
- **The config is `vitest.config.mts` in a workspace whose modules carry that extension, or whose manifest declares `"type": "commonjs"` or declares no `type` at all.**
- **A set `coverage.include`** counts a source file that no spec imports.
- **`provider: 'istanbul'`** fixes the instrumentation, so an `/* istanbul ignore next -- … */` pragma means the same thing everywhere.
- **`globals: true`** puts `describe`, `it` and `expect` in scope.
- **A spec imports the module under test through its barrel.**
- **The root barrel, which no module spec reaches, gets a spec of its own that loads it and asserts what it exposes.**
- **A config whose `coverage.include` reaches declaration files excludes them itself, because Vitest has no default coverage exclusions or extension list.**

## The Worker Cap Comes From the Shared Helper
- **Every runner config sets `maxWorkers` from `maxTestWorkers()`, imported from `@tooling/testing/test-workers`, and none of them computes the number itself.**
- **A workspace whose suite spawns real git processes sets `maxWorkers` from `maxGitTestWorkers()`, imported from the same module, in place of `maxTestWorkers()`.**

## The Worker Pool
- **A config on the VM pool names it with `VmTestWorkerPool` and sets `vmMemoryLimit: VmWorkerMemoryLimit` at the config root, because Vitest reads the limit only there.**
- **A spec that cannot run in a VM context goes on a threads list, whose own project runs it on `threads`.**
- **A spec belongs on a threads list when it compares, with `toStrictEqual` or `instanceof`, a value built by Node's own realm (a parsed `Response` body, an `fs` result, a Node-thrown error) with one built in the spec.**
- **A spec that redefines `window.location` or `window` belongs on a threads list.**

## The Coverage Include Is Scoped Through the Shared Helper
- **Every Vitest config passes its `coverage.include` through `scopedCoverageInclude()`, imported from `@tooling/testing/coverage-scope`, and reports coverage as text alone.**
- **Never pass such a list as `--coverage.include`: it replaces the patterns and holds a file the workspace never measures to the bar.**
- **A run that consumes a machine-readable report names that reporter on its own command line.**

## The Environment Follows the Sub-Type
- **A workspace of the `reusable`, `tooling`, `service` or `cli` sub-type takes `node`, and one of the `ui` or `frontend` sub-type takes `jsdom`.**
- **A workspace takes the `include` pattern its sub-type's row gives.**
- **A harness runs no Vitest at all.**
- **A workspace that renders takes `jsdom` and a setup file registering the DOM matchers; one that does not takes `node` and registers nothing.**
- **A cli's specs are `.mts` because its modules are: every import names the `.mts` file.**

### Splitting a `ui` or `frontend` Suite Into DOM and Node Projects
- **A `ui` or `frontend` workspace may split its suite into two Vitest projects, `dom` and `node`, declared under `test.projects` in its one `vitest.config.ts`, each with `extends: true`.**
- **`dom` takes the sub-type's `jsdom` environment, and `node` takes `node`.**
- **A `.test.tsx` spec runs in `dom`, and a `.test.ts` spec runs in `node` unless the config's `DomSpecs` list names it.**
- **A `.test.ts` spec that comes to need a DOM is added to `DomSpecs`, and never given a `@vitest-environment` docblock.**
- **`include`, `exclude`, `setupFiles`, `environment` and `deps` are declared per project and never at root**, because a project that extends the root has its arrays concatenated with the root's.
- **`coverage`, `maxWorkers`, `globals` and `vmMemoryLimit` stay at root**, so the thresholds are judged over all the projects' merged coverage.
- **`pool` is set at root, and only a project that runs on another pool sets its own.**
- **The DOM matchers and DOM stubs sit in `vitest.dom.setup.ts`, which only the projects running under `jsdom` list, and `vitest.setup.ts` holds what every project needs.**

## A Harness Declares Its Own Runner
- **A harness's runner is Playwright and its config is `playwright.config.ts`.**
- **No other sub-type declares a second runner.**

## A New Workspace Declares the Runner and Its First Spec
- **The change that creates a workspace adds the Vitest dependency, the config above with the environment its sub-type takes, the `test` script and at least one spec.**
- **No config sets `passWithNoTests`.**
- **A run scoped to a change passes the flag on its own command line.**

Full rule: .rule-library/monorepo/structure/testing.md
