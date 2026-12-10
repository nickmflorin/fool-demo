# Spec Isolation Module

This page describes the module that splits a unit config's specs into projects by how much module
state they may share, the state a spec in the shared project sees, and how a config adopts the
module.

## What the Module Holds

`spec-isolation.mts`, published as `@tooling/testing/spec-isolation`, exports
`specIsolationProjects({ configUrl, exclude, include })`. It returns the Vitest projects of a unit
config, and a config puts the result in its `test.projects`.

Vitest's default isolation evaluates every module again for every spec file. The helper lets the
specs that can share a module registry do so, so a module is evaluated once per worker instead of
once per spec file.

## Which Specs Share a Module Registry

The helper reads each spec file that `include` and `exclude` match, and sorts it into one of two
projects:

1. **The `isolated` project**: runs with file isolation on, for a spec whose text calls `vi.mock`,
   `vi.doMock`, `vi.unmock`, `vi.doUnmock`, `vi.importMock` or `vi.resetModules`
2. **The `shared` project**: runs with `isolate: false`, for every other spec, so the files a worker
   runs share one module registry

A spec that replaces a module stays isolated because the replacement would otherwise stay in place
for the next file the worker runs. Where no spec replaces a module, the helper returns the `shared`
project alone.

The helper computes the split when the config loads, by reading each spec's text. In watch mode, a
spec that gains or loses a `vi.mock` call therefore moves to the other project only after the run is
restarted.

## Module State a Shared Spec Sees

The `shared` project carries `shared-spec-cleanup-setup.mts` in its `setupFiles`, which
`@tooling/testing` exports as `@tooling/testing/shared-spec-cleanup-setup`. After each spec file's
tests, it removes stubbed environment variables and globals, restores mocks and restores real
timers. Those four kinds of state therefore never reach the next spec file the worker runs.

Module-level state that a spec's imports hold is still shared, such as a module-level cache or a
patched global that the spec set without a stub. A spec in the shared project sees the state an
earlier spec file on the same worker left in those modules. A spec that resets that state, or
replaces a module and so runs in the `isolated` project, does not.

### Running Every Spec Isolated

`LARDER_TEST_ISOLATE=1` runs every spec isolated for one run, in a single `isolated` project. A
failure that disappears under it confirms that shared state caused the failure:

```bash
LARDER_TEST_ISOLATE=1 yarn workspace @tooling/lib test
```

## Adopting the Helper in a Config

A config adopts the helper by calling it for its `test.projects`. Three rules follow from how Vitest
builds a project:

1. **Globs**: the config declares its spec globs only in the helper's `include` and `exclude`
2. **A reused `test` block**: an integration config that reuses the unit config's `test` block drops
   its `projects`
3. **The config's URL**: `configUrl` is the config's own `import.meta.url`

### Spec Globs

The config sets no root `test.include` or `test.exclude`. A project extends the root config and
Vitest concatenates the two lists, so a root list would run every spec twice:

```typescript
// Correct: the globs reach Vitest only through the helper, so each spec runs in one project.
export default defineConfig({
  test: {
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude],
      include: ['tests/**/*.test.mts'],
    }),
  },
});
```

```typescript
// Disallowed: a root `include` is concatenated into each project's, so every spec runs twice.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.mts'],
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude],
      include: ['tests/**/*.test.mts'],
    }),
  },
});
```

### An Integration Config That Reuses the Unit Config

An integration config spreads the unit config's `test` block, so it would inherit the unit projects
and run the unit specs. It sets `projects: undefined` to drop them:

```typescript
export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    include: ['tests/**/*.integration.test.mts'],
    projects: undefined,
  },
});
```

A workspace whose `tsconfig.json` turns on `exactOptionalPropertyTypes` cannot write
`projects: undefined`. Its integration config destructures `projects` out of the block it reuses
instead:

```typescript
const { projects, ...unitTest } = unit.test ?? {};

export default defineConfig({
  ...unit,
  test: {
    ...unitTest,
    include: ['tests/**/*.integration.test.mts'],
  },
});
```

### The Config's URL

`configUrl` is the config's own `import.meta.url`, and the helper resolves the globs against that
file's directory.

## Suites That Do Not Use the Helper

Four kinds of suite run without it, each for its own reason:

- **The api and kitchen suites**: they run in the `vmThreads` pool, which the helper has no effect
  on.
- **A suite that runs in jsdom**: each spec file gets a window of its own, and a shared module keeps
  objects of the window it first loaded under. `@ui/base` ends its run on an unhandled error from
  `@testing-library/user-event` when its specs share modules.
- **The `@tooling/eslint` suite**: several spec files fail when sharing, from a module-level cached
  repository root.
- **The cookbook suite**: several spec files fail when sharing.
