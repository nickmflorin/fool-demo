<!-- Rule-sync: 230c8c9c83f9 -->

# Workspace Test Configuration

This page argues why Vitest is the only runner a workspace declares, what every workspace's config
holds in common, and what its sub-type decides. Where a spec file sits is
[Spec Placement](../../code-quality/testing/spec-placement.md), and how one is written is
[Spec Structure](../../code-quality/testing/spec-structure.md); this page is the configuration those
specs run under.

## Content

A test runner is the kind of configuration that is easy to defer and expensive to retrofit. A
workspace created without one accumulates code nothing can test. By the time someone wants a spec,
the decision about the environment, the coverage provider and the thresholds is being made under
pressure to get one test written, and that is how a repository ends up with four runners configured
four ways.

### What Belongs Here

This page sets the runner a workspace declares, where its config sits, and which of the config's
settings are fixed and which the workspace chooses.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                                | It goes here instead                                             |
| ------------------------------------------------------- | ---------------------------------------------------------------- |
| Where a spec file goes                                  | [Spec Placement](../../code-quality/testing/spec-placement.md)   |
| How a spec is structured, and what it asserts           | [Spec Structure](../../code-quality/testing/spec-structure.md)   |
| Which checks run on whose initiative                    | [Verification Commands](../../workflow/verification-commands.md) |
| What `test`, `test:cov` and `test:integration` each run | [Workspace Script Requirements](./scripts.md)                    |

## Vitest Is the Runner

Every workspace declares Vitest, configures it at the workspace root, and carries a `test` script
that runs it, apart from two with nothing for Vitest to run: a harness, which runs Playwright, and
`@tooling/tsconfig`, which ships no TypeScript. There is no per-workspace choice of runner, and the
reason is not that Vitest is better in the abstract but that a repository with one runner has one
vocabulary.

```json
// Correct, in a workspace's package.json: Vitest runs the suite, as it does in every workspace.
{
  "scripts": { "test": "vitest run" },
  "devDependencies": { "vitest": "catalog:" }
}
```

```json
// Disallowed, in the same package.json: a second runner, so a pragma, a mock and a failure report
// each mean something different in this workspace.
{
  "scripts": { "test": "jest" },
  "devDependencies": { "jest": "catalog:" }
}
```

A spec written in one workspace reads the same in another. A coverage pragma means the same thing
everywhere. A developer moving between workspaces carries their knowledge of the mocking API with
them. Someone reading a failure in CI does not first have to work out which runner produced it. Each
of these four is small; together they are the whole argument, and none of them survives a second
runner adopted for a locally good reason.

The corollary matters more than the rule: a new workspace carries its runner from the change that
creates it, as _A New Workspace Declares the Runner and Its First Spec_ argues.

## The Config Sits at the Workspace Root

The config is TypeScript and sits beside `package.json`, never inside `src/` or `tests/`. It is
`vitest.config.ts`, or `.mts` in a workspace whose modules carry that extension or whose manifest
declares `"type": "commonjs"` or declares no `type` at all. Runner configuration is workspace
configuration, and it belongs where the rest of it is ([Workspace Contents](./layout.md)).

The `commonjs` case is the compiled packages, which declare it for the consumers that `require`
them, and the api, whose manifest declares no `type` and which Node therefore reads as CommonJS.
Under `nodenext` the manifest's `type` decides the format of every `.ts` file in the package, so a
`vitest.config.ts` there is a CommonJS module, and TypeScript refuses `import.meta` in one with
TS1470 (at the `import.meta.url` the config's alias is resolved through). Vite would load the file
regardless, since it substitutes `import.meta.url` when it bundles a config; the refusal is the
typecheck's, and the config is in the compile surface precisely so the typecheck reads it. The
`.mts` extension makes the config an ES module whatever the manifest says:

```text
Correct, in a package declaring "type": "commonjs": the config is an ES module by its extension.
  packages/scheduling/vitest.config.mts

Disallowed, in the same package: the typecheck reports TS1470 at `import.meta.url`.
  packages/scheduling/vitest.config.ts
```

The config is TypeScript rather than `.mjs` because the workspace's `tsconfig.json` covers
everything internal to it, the config included. Vitest ships the types for its own options, so a
misspelled key or a value of the wrong shape is a type error at the config rather than a setting
that reads as applied and does nothing: a coverage threshold under the wrong key is the case that
costs the most, since the gate it was meant to raise reports a pass. Vitest loads either extension,
so nothing is bought by the untyped form.

```text
Correct, in a package declaring "type": "module": the config is TypeScript, so the workspace's
tsconfig.json checks it against Vitest's own types.
  packages/rostering/vitest.config.ts

Disallowed, in the same package: the config is untyped, so a threshold under a misspelled key reads
as applied and raises nothing.
  packages/rostering/vitest.config.mjs
```

The following config is complete, with the settings the next sections require:

```typescript
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    coverage: {
      include: scopedCoverageInclude(['src/**/*.ts'], import.meta.url),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
    },
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    maxWorkers: maxTestWorkers(),
  },
});
```

Three of the config's settings are the same in every workspace, and each one closes a specific
failure:

- **A set `coverage.include`** counts a source file that no spec imports. Without it, a module
  nothing tests is absent from the report rather than sitting at zero, so adding an untested module
  makes the coverage percentage go **up**, the one direction the number must never move for that
  reason.
- **`provider: 'istanbul'`** fixes the instrumentation, so an `/* istanbul ignore next -- … */`
  pragma means the same thing in every workspace. Two providers would make a pragma correct in one
  workspace and inert in another, with nothing reporting the difference.
- **`globals: true`** puts `describe`, `it` and `expect` in scope. That is what lets a spec move
  between workspaces without its import block changing, and it keeps the specs readable as the thing
  they are rather than as modules with a preamble.

A barrel is a source file like any other, so `coverage.include` holds it to the bar: some spec
imports every `index.ts`, or that barrel reports zero. A spec imports the module under test through
its barrel (`~/client` rather than `~/client/api-client`), and the root barrel, which no module spec
reaches, gets a spec of its own that loads it and asserts what it exposes. A barrel that fails the
bar reads as untested code, when what it lacks is an importer: the modules behind it are covered,
and the barrel is the one file no spec ever named.

```typescript
// Correct: the spec imports the module through its barrel, so the barrel is covered with it.
import { createApiClient } from '~/client';

// Disallowed: the spec reaches past the barrel, so `client/index.ts` reports zero.
import { createApiClient } from '~/client/api-client';
```

A declaration file holds no code for a spec to run, and nothing leaves it out unasked. Vitest has no
default coverage exclusions or extension list, so a config whose `coverage.include` reaches
declaration files excludes them itself:

```typescript
// Correct: the pattern reaches the declaration files, so the config excludes them.
export default defineConfig({
  test: {
    coverage: {
      exclude: ['**/*.d.{cts,mts}'],
      include: scopedCoverageInclude(['src/**'], import.meta.url),
    },
  },
});

// Disallowed: nothing excludes a `.d.mts` file under `src/`, so coverage takes it in as a source.
export default defineConfig({
  test: { coverage: { include: scopedCoverageInclude(['src/**'], import.meta.url) } },
});
```

## The Worker Cap Comes From the Shared Helper

Every runner config sets `maxWorkers` from `maxTestWorkers()`, imported from
`@tooling/testing/test-workers`, and none of them computes the number itself:

```typescript
// Correct: the cap has one declaration, and a machine overrides it without editing source.
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  test: { maxWorkers: maxTestWorkers() },
});
```

```typescript
// Disallowed: the config computes the cap itself, one more copy of an expression the next change
// to the cap has to find in every config.
import { availableParallelism } from 'node:os';

export default defineConfig({
  test: { maxWorkers: Math.min(4, Math.max(1, availableParallelism() - 1)) },
});
```

Unset, the helper resolves the smaller of four and one fewer than the machine's logical CPUs. The
cap is deliberately low: the root `test` script limits how many workspaces run at once with
`--jobs`, agent sessions run suites of their own beside them, and each runner would otherwise fork a
worker per core.

`LARDER_TEST_WORKERS` replaces the whole expression, the cap included, for the shell that sets it:

```bash
# A machine with cores to spare trades a louder run for a shorter one, for itself alone.
export LARDER_TEST_WORKERS=12
```

A developer sets the variable and nothing in the repository does, by design: a default raised for
everyone would oversubscribe whichever machine has the fewest cores. A value that is absent,
unparseable or below one falls back to the cap, so CI and every unset shell behave as they did
before the variable existed.

The override is honoured past the machine's own core count, because a suite that spends its time
waiting on the filesystem or a socket finishes sooner with more workers than cores. It stops at
twice that count, where the request is an order of magnitude out rather than deliberate (a `120`
typed for `12`) and forking it would starve the machine it was meant to use. Crossing the ceiling
says so on stderr, since a request that is quietly reduced looks like one that had no effect.

A workspace whose suite spawns real git processes sets `maxWorkers` from `maxGitTestWorkers()`,
imported from the same module, in place of `maxTestWorkers()`:

```typescript
// Correct: a suite that spawns git takes the count a machine can lower for those suites alone.
import { maxGitTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  test: { maxWorkers: maxGitTestWorkers() },
});
```

```typescript
// Disallowed: the same suite takes the general count, so lowering its workers lowers every suite's.
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  test: { maxWorkers: maxTestWorkers() },
});
```

Each of those specs starts real processes, and starting a process is what slows most on a loaded
machine, so they are the first to pass their timeout when several suites run side by side. One count
lowered far enough to protect them would slow every other suite on a machine with cores to spare,
which is why they read a count of their own.

`LARDER_GIT_TEST_WORKERS` sets that count, under the same ceiling, for the shell that sets it:

```bash
# A machine whose git-spawning suites time out under load lowers their workers, and no others.
export LARDER_GIT_TEST_WORKERS=2
```

A value that is absent, unparseable or below one falls back to what `maxTestWorkers()` resolves, so
the two counts are equal until a machine sets the variable, and CI runs those suites with the count
it gives every other suite. Nothing in the repository sets it.

## The Worker Pool

A Vitest pool is what runs a spec file. The api and kitchen suites run on the VM pool, `vmThreads`,
which keeps a worker's natively loaded `node_modules` across spec files and gives each file a fresh
VM context. `@ui/base`, cookbook and `@tooling/agents` stay on `threads`. The pool constants come
from `@tooling/testing/test-workers`, where `TestWorkerPool` names `threads`.

The VM pool trades memory for processor time: a suite on it spends less CPU time and reaches a
higher peak of memory. The shared jsdom environment serves the pool through its `setupVM`, which
adds Node's `ReadableStream` and `crypto` to the VM window.

A config on the VM pool names it with `VmTestWorkerPool` and sets
`vmMemoryLimit: VmWorkerMemoryLimit`, which bounds the memory the pool holds. The limit sits at the
config root, because Vitest reads it only there:

```typescript
// Correct: the limit sits at the config root.
export default defineConfig({
  test: { pool: VmTestWorkerPool, vmMemoryLimit: VmWorkerMemoryLimit },
});

// Disallowed: the limit sits in a project, where Vitest never reads it.
export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'vm', pool: VmTestWorkerPool, vmMemoryLimit: VmWorkerMemoryLimit },
      },
    ],
  },
});
```

### Specs on a Threads List

A spec that cannot run in a VM context goes on a threads list, whose own project runs it on
`threads`. Each list belongs to one config:

| Workspace | Threads list       | Its project    | The project that excludes the list |
| --------- | ------------------ | -------------- | ---------------------------------- |
| `api`     | `OwnRealmSpecs`    | `threads`      | `vm`                               |
| `kitchen` | `DomThreadsSpecs`  | `dom-threads`  | `dom`                              |
| `kitchen` | `NodeThreadsSpecs` | `node-threads` | `node`                             |

A spec belongs on a threads list in either of two cases:

- **A comparison across realms**: the spec compares, with `toStrictEqual` or `instanceof`, a value
  built by Node's own realm (a parsed `Response` body, an `fs` result, a Node-thrown error) with one
  built in the spec
- **A redefined window**: the spec redefines `window.location` or `window`

## The Coverage Include Is Scoped Through the Shared Helper

Every Vitest config passes its `coverage.include` through `scopedCoverageInclude()`, imported from
`@tooling/testing/coverage-scope`, and reports coverage as text alone:

```typescript
// Correct: the patterns stay the workspace's, and a scoped run narrows them rather than replacing.
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';

export default defineConfig({
  test: {
    coverage: {
      include: scopedCoverageInclude(['src/**/*.ts'], import.meta.url),
      reporter: ['text'],
      skipFull: true,
    },
  },
});
```

```typescript
// Disallowed: literal patterns ignore the scope, so a scoped run instruments the whole workspace.
export default defineConfig({
  test: {
    coverage: {
      include: ['src/**/*.ts'],
      reporter: ['text'],
      skipFull: true,
    },
  },
});
```

The local-verifying skill measures coverage over the files a change can move rather than over the
whole workspace, because instrumenting every module a suite loads is most of what a coverage run
costs, and a fix loop pays it on every round. It names those files in `LARDER_COVERAGE_SCOPE`, and
the helper keeps only the ones the patterns already match. Passing the same list as
`--coverage.include` would replace the patterns instead, and hold a file the workspace never
measured (a setup module, a config beside `src/`) to a 100% bar it was never meant to meet. The
patterns stay the one declaration of what the workspace measures, and a scoped run can only ask for
less of it. With the variable unset the helper returns the patterns as written, so CI and every
ordinary run measure the whole workspace.

`reporter: ['text']` with `skipFull: true` prints only the files below the bar. Vitest's default
also writes an HTML, a Clover and a JSON report on every run, and nothing in the repository reads
any of them. With `skipFull`, a failure's log tail lists the files that missed rather than ending a
table of every file. A run that consumes a machine-readable report (the local-verifying skill reads
one to name the lines a file misses) names that reporter on its own command line rather than making
every run write it.

```typescript
// Disallowed: Vitest's default reporters write an HTML, a Clover and a JSON report nobody reads,
// and a failure's log ends on a table of every file.
export default defineConfig({
  test: {
    coverage: {
      include: scopedCoverageInclude(['src/**/*.ts'], import.meta.url),
    },
  },
});
```

## The Environment Follows the Sub-Type

`environment` is the one setting a workspace genuinely chooses, and the sub-type decides it rather
than the author:

| Sub-type              | `environment` | `include`                         |
| --------------------- | ------------- | --------------------------------- |
| `reusable`, `tooling` | `node`        | `tests/**/*.test.ts`              |
| `ui`, `frontend`      | `jsdom`       | `tests/**/*.test.{ts,tsx}`        |
| `service`             | `node`        | `tests/**/*.test.ts`              |
| `cli`                 | `node`        | `tests/**/*.test.mts`             |
| `harness`             | -             | The harness runs no Vitest at all |

A workspace that renders takes `jsdom` and a setup file registering the DOM matchers; one that does
not takes `node` and registers nothing. A cli's specs are `.mts` because its modules are: Node runs
them as written, so every import names the `.mts` file, and a spec importing them that way is an ES
module under the same extension.

```typescript
// Correct: a workspace that renders declares the environment and the matchers together.
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
  },
});
```

```typescript
/* Disallowed: the same workspace renders under `node`, so its specs fail with "ReferenceError:
   document is not defined", which reads as a bug in the component. */
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
});
```

Either wrong environment is cheap to choose and annoying to diagnose. `jsdom` where nothing renders
pays the environment's setup cost on every run for nothing. `node` where something does renders a
failure about `document` being undefined, which reads as a bug in the component rather than as a
missing line in a config file nobody was looking at.

### Splitting a `ui` or `frontend` Suite Into DOM and Node Projects

A `ui` or `frontend` workspace may split its suite into two Vitest projects, `dom` and `node`,
declared under `test.projects` in its one `vitest.config.ts`, each with `extends: true`. `dom` takes
the sub-type's `jsdom` environment and `node` takes `node`. The split exists because a spec that
touches no DOM otherwise pays, in every file, for constructing a jsdom window and loading the DOM
matchers. The workspaces that split today are `apps/kitchen` and `ui/base`.

A spec's extension and one list in the config decide whether it runs in `dom` or in `node`:

- **A `.test.tsx` spec**: runs in `dom`
- **A `.test.ts` spec**: runs in `node`, unless the config's `DomSpecs` list names it
- **A hook spec (`use-*.test.ts`)**: sits in `DomSpecs` by glob, while every other entry is named by
  path

A suite on the VM pool also declares `dom-threads` and `node-threads`, which take the settings of
`dom` and `node` and run the specs on its threads lists, as
[Specs on a Threads List](#specs-on-a-threads-list) describes.

A `.test.ts` spec that comes to need a DOM is added to `DomSpecs`, and is never given a
`@vitest-environment` docblock:

```typescript
// Correct, in vitest.config.ts: the list names the spec, so it stays the record of every DOM spec.
const DomSpecs = ['src/**/use-*.test.ts', 'tests/orders/print-receipt.test.ts'];

// Disallowed, atop tests/orders/print-receipt.test.ts: the spec switches its own environment, so
// the list no longer names every DOM spec.
/** @vitest-environment jsdom */
```

`include`, `exclude`, `setupFiles`, `environment` and `deps` are declared per project and never at
root, because a project that extends the root has its arrays concatenated with the root's: an
`include` at root would put the `.tsx` specs in `node` as well. `coverage`, `maxWorkers`, `globals`
and `vmMemoryLimit` stay at root, so the thresholds are judged over all the projects' merged
coverage rather than over each one alone. `pool` is set at root too, and only a project that runs on
another pool sets its own. The DOM matchers and DOM stubs sit in `vitest.dom.setup.ts`, which only
the projects running under `jsdom` list, and `vitest.setup.ts` holds what every project needs.

```typescript
// Correct: each project declares its own files, environment and setup, and coverage stays at root.
const DomSpecs = ['src/**/use-*.test.ts', 'tests/orders/print-receipt.test.ts'];

export default defineConfig({
  test: {
    globals: true,
    maxWorkers: maxTestWorkers(),
    projects: [
      {
        extends: true,
        test: {
          environment: 'jsdom',
          include: ['src/**/*.test.tsx', ...DomSpecs],
          name: 'dom',
          setupFiles: ['./vitest.setup.ts', './vitest.dom.setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          environment: 'node',
          exclude: [...configDefaults.exclude, ...DomSpecs],
          include: ['src/**/*.test.ts'],
          name: 'node',
          setupFiles: ['./vitest.setup.ts'],
        },
      },
    ],
  },
});
```

```typescript
// Disallowed: `include` and `setupFiles` at root concatenate with each project's, so `node` also
// collects the `.tsx` specs and loads the DOM setup.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    projects: [
      { extends: true, test: { environment: 'jsdom', name: 'dom' } },
      { extends: true, test: { environment: 'node', include: ['src/**/*.test.ts'], name: 'node' } },
    ],
    setupFiles: ['./vitest.setup.ts', './vitest.dom.setup.ts'],
  },
});
```

## A Harness Declares Its Own Runner

A harness exercises the deployed apps through a browser, so its runner is Playwright and its config
is `playwright.config.ts`. A harness is no carved-out exception: it has no units to test, so there
is nothing for Vitest to run, and [Harnesses](./apps/harness/contract.md) states what it declares
instead. No other sub-type declares a second runner, and "our situation is a bit like the harness"
is not the argument for one.

## A New Workspace Declares the Runner and Its First Spec

The change that creates a workspace adds the Vitest dependency, the config this page shows with the
environment its sub-type takes, the `test` script and at least one spec, rather than waiting for the
first time someone writes one. A workspace with no runner has no way to refuse an untested change.
One that reaches `main` with a suite and no runner declared is a suite nothing runs in CI, and the
failure is silent, because a fan-out skips a workspace with no `test` script rather than reporting
it.

No config sets `passWithNoTests`. The setting lets `test` pass having run nothing, before the first
spec or after a glob stopped matching the specs that exist. A `test` that passes having run nothing
is the stub [Workspace Script Requirements](./scripts.md) refuses. A gate that reports a suite as
run when none ran is worse than one that fails. A run scoped to a change can legitimately match no
spec, and it carries the flag itself: Vitest defaults it on for `vitest related` and `--changed`,
and the local-verifying skill passes it on its command line.
