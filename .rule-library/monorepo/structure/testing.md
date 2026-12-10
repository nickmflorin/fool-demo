---
description:
  'Vitest is the runner every workspace but a harness and @tooling/tsconfig declares, configured at
  the workspace root from its first commit'
paths:
  - '**/vitest.config.*'
  - '**/package.json'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['testing.setup']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/testing.md -->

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

- **The config is TypeScript, named `vitest.config.ts`, and sits beside `package.json`, never inside
  `src/` or `tests/`.**
- **The config is never `.mjs`.**
- **The config is `vitest.config.mts` in a workspace whose modules carry that extension, or whose
  manifest declares `"type": "commonjs"` or declares no `type` at all.** Under `nodenext` such a
  manifest makes a `.ts` file a CommonJS module, where TypeScript refuses the `import.meta.url` the
  alias below resolves through; the `.mts` extension makes the config an ES module whatever the
  manifest says.

```text
Correct, in a package declaring "type": "commonjs": the config is an ES module by its extension.
  vitest.config.mts

Disallowed, in the same package: the typecheck reports TS1470 at `import.meta.url`.
  vitest.config.ts
```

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

Three settings are the same in every workspace:

- **A set `coverage.include`** counts a source file that no spec imports.
- **`provider: 'istanbul'`** fixes the instrumentation, so an `/* istanbul ignore next -- … */`
  pragma means the same thing everywhere.
- **`globals: true`** puts `describe`, `it` and `expect` in scope.

`coverage.include` holds a barrel to the bar like any source file, so some spec imports every
`index.ts`.

- **A spec imports the module under test through its barrel.**
- **The root barrel, which no module spec reaches, gets a spec of its own that loads it and asserts
  what it exposes.**

```typescript
// Correct: the spec imports the module through its barrel, so the barrel is covered with it.
import { createApiClient } from '~/client';

// Disallowed: the spec reaches past the barrel, so `client/index.ts` reports zero.
import { createApiClient } from '~/client/api-client';
```

- **A config whose `coverage.include` reaches declaration files excludes them itself, because Vitest
  has no default coverage exclusions or extension list.**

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

- **Every runner config sets `maxWorkers` from `maxTestWorkers()`, imported from
  `@tooling/testing/test-workers`, and none of them computes the number itself.**

```typescript
// Correct: the cap has one declaration, and a machine overrides it without editing source.
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  test: { maxWorkers: maxTestWorkers() },
});
```

```typescript
// Disallowed: the config computes the cap itself, one more copy of an expression.
export default defineConfig({
  test: { maxWorkers: Math.min(4, Math.max(1, availableParallelism() - 1)) },
});
```

- **A workspace whose suite spawns real git processes sets `maxWorkers` from `maxGitTestWorkers()`,
  imported from the same module, in place of `maxTestWorkers()`.**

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

- Unset, the helper resolves the smaller of four and one fewer than the machine's logical CPUs.
- `LARDER_TEST_WORKERS` replaces the whole expression, the cap included, for the shell that sets it.
  A value that is absent, unparseable or below one falls back to the cap. Nothing in the repository
  sets it.
- The override is honoured past the machine's core count and stops at twice that count; crossing the
  ceiling says so on stderr.

- `LARDER_GIT_TEST_WORKERS` sets the count `maxGitTestWorkers()` resolves, under the same ceiling,
  for the shell that sets it. A value that is absent, unparseable or below one falls back to what
  `maxTestWorkers()` resolves, so the two counts are equal until a machine sets it. Nothing in the
  repository sets it.

```bash
# A machine with cores to spare trades a louder run for a shorter one, for itself alone.
export LARDER_TEST_WORKERS=12

# A machine whose git-spawning suites time out under load lowers their workers, and no others.
export LARDER_GIT_TEST_WORKERS=2
```

## The Worker Pool

A Vitest pool is what runs a spec file. The api and kitchen suites run on the VM pool, `vmThreads`,
which gives each spec file a fresh VM context, and `@ui/base`, cookbook and `@tooling/agents` stay
on `threads`. The pool constants come from `@tooling/testing/test-workers`, where `TestWorkerPool`
names `threads`.

- **A config on the VM pool names it with `VmTestWorkerPool` and sets
  `vmMemoryLimit: VmWorkerMemoryLimit` at the config root, because Vitest reads the limit only
  there.**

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

- **A spec that cannot run in a VM context goes on a threads list, whose own project runs it on
  `threads`.**

Each threads list belongs to one config:

| Workspace | Threads list       | Its project    | The project that excludes the list |
| --------- | ------------------ | -------------- | ---------------------------------- |
| `api`     | `OwnRealmSpecs`    | `threads`      | `vm`                               |
| `kitchen` | `DomThreadsSpecs`  | `dom-threads`  | `dom`                              |
| `kitchen` | `NodeThreadsSpecs` | `node-threads` | `node`                             |

- **A spec belongs on a threads list when it compares, with `toStrictEqual` or `instanceof`, a value
  built by Node's own realm (a parsed `Response` body, an `fs` result, a Node-thrown error) with one
  built in the spec.**
- **A spec that redefines `window.location` or `window` belongs on a threads list.**

## The Coverage Include Is Scoped Through the Shared Helper

- **Every Vitest config passes its `coverage.include` through `scopedCoverageInclude()`, imported
  from `@tooling/testing/coverage-scope`, and reports coverage as text alone.**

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
  test: { coverage: { include: ['src/**/*.ts'] } },
});
```

- With `LARDER_COVERAGE_SCOPE` unset, the helper returns the patterns as written, so CI and every
  ordinary run measure the whole workspace.
- The local-verifying skill sets the variable to the files a change can move, and the helper keeps
  only those the patterns already match.
- **Never pass such a list as `--coverage.include`: it replaces the patterns and holds a file the
  workspace never measures to the bar.**
- `reporter: ['text']` with `skipFull: true` prints only the files below the bar and writes no HTML,
  Clover or JSON report.
- **A run that consumes a machine-readable report names that reporter on its own command line.**

## The Environment Follows the Sub-Type

`environment` is the one setting a workspace chooses, and the sub-type decides it:

| Sub-type              | `environment` | `include`                         |
| --------------------- | ------------- | --------------------------------- |
| `reusable`, `tooling` | `node`        | `tests/**/*.test.ts`              |
| `ui`, `frontend`      | `jsdom`       | `tests/**/*.test.{ts,tsx}`        |
| `service`             | `node`        | `tests/**/*.test.ts`              |
| `cli`                 | `node`        | `tests/**/*.test.mts`             |
| `harness`             | -             | The harness runs no Vitest at all |

- **A workspace of the `reusable`, `tooling`, `service` or `cli` sub-type takes `node`, and one of
  the `ui` or `frontend` sub-type takes `jsdom`.**
- **A workspace takes the `include` pattern its sub-type's row gives.**
- **A harness runs no Vitest at all.**
- **A workspace that renders takes `jsdom` and a setup file registering the DOM matchers; one that
  does not takes `node` and registers nothing.**
- **A cli's specs are `.mts` because its modules are: every import names the `.mts` file.**

```typescript
// Correct: a workspace that renders declares the environment and the matchers together.
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
  },
});

// Disallowed: the same workspace renders under `node`, so its specs fail on `document` rather than
// on the component.
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
  },
});
```

### Splitting a `ui` or `frontend` Suite Into DOM and Node Projects

- **A `ui` or `frontend` workspace may split its suite into two Vitest projects, `dom` and `node`,
  declared under `test.projects` in its one `vitest.config.ts`, each with `extends: true`.** The
  workspaces that split today are `apps/kitchen` and `ui/base`.
- **`dom` takes the sub-type's `jsdom` environment, and `node` takes `node`.**
- **A `.test.tsx` spec runs in `dom`, and a `.test.ts` spec runs in `node` unless the config's
  `DomSpecs` list names it.** A hook spec (`use-*.test.ts`) is in `DomSpecs` by glob, and every
  other entry by path.
- A suite on the VM pool also declares `dom-threads` and `node-threads`, which take the settings of
  `dom` and `node` and run the specs on its threads lists, per _The Worker Pool_.
- **A `.test.ts` spec that comes to need a DOM is added to `DomSpecs`, and never given a
  `@vitest-environment` docblock.**

```typescript
// Correct, in vitest.config.ts: the list names the spec, so it stays the record of every DOM spec.
const DomSpecs = ['src/**/use-*.test.ts', 'tests/orders/print-receipt.test.ts'];

// Disallowed, atop tests/orders/print-receipt.test.ts: the spec switches its own environment, so
// the list no longer names every DOM spec.
/** @vitest-environment jsdom */
```

- **`include`, `exclude`, `setupFiles`, `environment` and `deps` are declared per project and never
  at root**, because a project that extends the root has its arrays concatenated with the root's.
- **`coverage`, `maxWorkers`, `globals` and `vmMemoryLimit` stay at root**, so the thresholds are
  judged over all the projects' merged coverage.
- **`pool` is set at root, and only a project that runs on another pool sets its own.**
- **The DOM matchers and DOM stubs sit in `vitest.dom.setup.ts`, which only the projects running
  under `jsdom` list, and `vitest.setup.ts` holds what every project needs.**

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

- **A harness's runner is Playwright and its config is `playwright.config.ts`.**
- **No other sub-type declares a second runner.**

`docs/wiki/practices/monorepo/structure/apps/harness/contract.md` states what a harness declares.

## A New Workspace Declares the Runner and Its First Spec

- **The change that creates a workspace adds the Vitest dependency, the config above with the
  environment its sub-type takes, the `test` script and at least one spec.**
- **No config sets `passWithNoTests`.**

The setting lets a `test` that matches nothing pass having run nothing, and
`docs/wiki/practices/monorepo/structure/scripts.md` refuses that stub.

- **A run scoped to a change passes the flag on its own command line.**
