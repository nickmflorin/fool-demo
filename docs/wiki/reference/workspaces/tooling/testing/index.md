# @tooling/testing

`@tooling/testing` holds what every workspace's test runner reads and that depends on no workspace
itself: the test worker cap, the unit test timeouts, the coverage scope and the coverage-hint
plugin, the network and process guards a unit suite runs under, the console guard, the git isolation
an integration suite runs under, the jsdom environment a routed spec runs in, and the scratch
directory a spec writes into.

## Sections

1. [Coverage Check Modules](./coverage-check.md): The three modules the local-verifying coverage
   check reads, and what each one decides
2. [Integration Reach Module](./integration-reach.md): The module CI's integration plan reads to
   tell which changes an integration suite depends on
3. [Spec Isolation Module](./spec-isolation.md): The module that lets specs share a module registry,
   and the rules a config and a spec follow to use it

## Content

It lives at `tooling/testing` and is a yarn workspace of the `tooling` sub-type, so it roots at
`src/`, ships what it holds rather than a build, and is consumed only while developing.

### What Belongs Here

This module describes what the package is, how it is structured, and how its pieces fit together.

### What Does Not

Five neighboring subjects have pages of their own:

| Not this                                               | It goes here instead                                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| The rule every runner config follows                   | [Workspace Test Configuration](../../../../practices/monorepo/structure/testing.md)       |
| The rule about where a tooling module goes             | [Tooling Packages](../../../../practices/monorepo/structure/packages/tooling/contract.md) |
| What every tooling module reads outside a suite        | [@tooling/lib](../lib/index.md)                                                           |
| A module that reads or drives git beyond one probe     | [@tooling/github](../github/index.md)                                                     |
| How an istanbul hint reaches the coverage instrumenter | [Coverage Instrumentation](../../../testing/coverage-instrumentation.md)                  |

## Commands

There is no build script. The package ships what it holds, and its consumers resolve the `.mts`
modules directly.

```bash
yarn workspace @tooling/testing test       # vitest; also: test:cov, test:integration
yarn workspace @tooling/testing lint
yarn workspace @tooling/testing typecheck
```

`lint` is the everyday entry point into a surface every workspace declares identically: `format`,
`lint:errors` and the `eslint` and `prettier` scripts alongside it. What each one costs and when to
reach for it is [Workspace Scripts](../../../monorepo/structure/scripts.md).

## Public Surface

The `exports` map declares one subpath per module, so a consumer names the module it wants. A module
inside a folder of `src/` takes the folder in its subpath, and a new module is a new entry:

```json
{
  "exports": {
    "./test-workers": "./src/test-workers.mts",
    "./istanbul/coverage-report": "./src/istanbul/coverage-report.mts"
  }
}
```

## Boundary

The package answers one question: what does a test runner config, or a spec, need that no workspace
under test owns? A module belongs here when a runner or a suite reads it and it imports no workspace
at all, not `@tooling/lib` and not any other.

That last clause is what lets every workspace take the package, the foundation package included:
`@larder/node-lib` may depend on no product workspace, and it takes `@tooling/testing` on the line
every product workspace follows, as a devDependency nothing under its `src/` imports.
[Dependency Direction](../../../../practices/monorepo/dependencies/dependency-direction.md) carries
that argument. So a helper that reads the repository root, prints through the styled console output
or keeps a ledger belongs to `@tooling/lib`, and one that reads or drives git beyond the one probe
`git-environment.mts` makes belongs to `@tooling/github`.

## Source Layout

```text
tooling/testing/
├── src/     # one module per concern, each a subpath of the exports map; a folder per runner
└── tests/   # the suite
```

A module in `src/` is a single `.mts` file, either beside the others or in a folder named for the
tool or subject it serves (`istanbul/`, `vitest/`, `suite-files/`), and each is registered as a
subpath in the `exports` map. Several mechanisms span workspaces and are worth knowing before
opening any module:

- **The worker cap.** Every Vitest config in the repository reads `test-workers.mts`, this package's
  own config included, because the root `test` script runs several workspaces at once and agent
  sessions run suites beside them. `LARDER_TEST_WORKERS` raises or lowers the cap for one run, and
  `LARDER_GIT_TEST_WORKERS` sets a count of its own for a workspace whose suite spawns real git
  processes, which otherwise equals the cap.
- **The network and process guards.** `process-guard-setup.mts` refuses the `node:child_process`
  entry points (`spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync` and `fork`)
  with `UnitTestProcessError`, and `network-guard-setup.mts` loads it, so `NetworkGuardSetupFile`
  installs both guards. Each guard records every refused call and fails the test in `afterEach`,
  even where the code under test caught the refusal.
- **The console guard.** `console-guard-setup.mts` fails a test that prints a `console.error` or a
  `console.warn` the test did not assert. A workspace opts in by listing `ConsoleGuardSetupFile`,
  from `console-guard.mts` and published as `@tooling/testing/console-guard`, in its Vitest
  `setupFiles`, as the kitchen does.
- **Git isolation.** On a machine whose `checks.config.local.mts` turns `test` on at a push, the
  pre-push hook runs the tooling suites with `GIT_DIR` pointing at the repository being pushed, so a
  scratch repository a spec creates would otherwise resolve to the real one. Every tooling
  `vitest.integration.config.mts` lists `GitIsolationSetupFile`, from `git-environment.mts`, in its
  Vitest `setupFiles`, which clears those variables and shuts out the system and global git
  configuration before any spec loads, and this workspace's own integration suite,
  `test:integration`, holds the real-git cases of `git-environment.mts` and `test-setup.mts`.
- **Spec isolation.** `specIsolationProjects`, published as `@tooling/testing/spec-isolation`,
  returns the Vitest projects of a unit config, so the specs that replace no module share one module
  registry per worker. Which specs share, what a shared spec must not depend on, how a config adopts
  the helper and which suites do not use it are [Spec Isolation Module](./spec-isolation.md).

The remaining modules each serve a runner config or a spec and are documented on their declarations.
How the coverage-hint plugin reaches the instrumenter is
[Coverage Instrumentation](../../../testing/coverage-instrumentation.md), and a runner config names
`jsdom-node-request-globals.config.mts` by absolute path through `import.meta.resolve`, since Vitest
resolves a bare `environment` value as a package name. The modules that serve a reader other than a
runner config are described in [Coverage Check Modules](./coverage-check.md) and
[Integration Reach Module](./integration-reach.md).

## Consumers

Every workspace with a test runner imports this package from its runner config. The local-verifying
skill's coverage-delta script reads the scope variable's name and the three coverage modules from
it, and the `integration:affected` script reads the integration inputs module. A consumer names a
module by its subpath:

```typescript
// Correct: the subpath names the module, and the exports map resolves it to src/.
import { maxTestWorkers } from '@tooling/testing/test-workers';

// Disallowed: a relative path into the package, which breaks when either file moves.
import { maxTestWorkers } from '../../tooling/testing/src/test-workers.mts';
```

The package's own runner config imports the same modules by relative path, since the package takes
no dependency on itself, and wraps the hint plugin so that it rewrites the package's sources and
never its specs, which hand the plugin hint literals and assert on what comes back.

Its workspace dependencies are all development ones: the three every workspace takes. Both
`@tooling/eslint` and `@tooling/prettier` take this package back for their own runner configs, and
that cycle runs through a runner config and a manifest script, never through a module under `src/`.
