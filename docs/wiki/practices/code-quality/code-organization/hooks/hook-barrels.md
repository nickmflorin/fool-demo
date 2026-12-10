<!-- Rule-sync: 673d8881ce4c -->

# Hook Barrels

This page argues why a hooks folder carries an index only where its hooks need exposing outside it
and what the index exports is light, and why a hook with a heavy dependency stays out.

## Content

An index over hooks is a question of dependencies. A barrel costs nothing where everything in it is
already bundled, and one heavy hook in it drags that library into every importer's chunk, including
the importer that wanted a light hook beside it.

### What Belongs Here

This page decides when `hooks/`, or a folder under it, carries an `index.ts`, what that index
exports, and which path a consumer imports a hook by. These rules do not reach a test file.

### What Does Not

Three neighboring subjects have pages of their own:

- **What one hook file exports**: [Hook Files](./hook-files.md)
- **Where any other barrel may be imported**: [Browser Bundle Imports](../browser-bundle-imports.md)
- **How a package publishes what it exports**:
  [Explicit Exports](../../../monorepo/structure/explicit-exports.md)

## A Hooks Folder Carries an Index Over What Is Light

`hooks/`, or a folder under it, carries an `index.ts` where its hooks need exposing outside that
folder and what the index exports is light. An index whose hooks all import the same heavy
dependency is correct too, because no importer then pays for something its own hook did not need,
but that case is rare, and a folder favors the light index with the heavy hook left out.

Heavy means a third-party UI library, or a similar dependency, that is not already in the bundle.
`react`, `react-router` and anything else already bundled regardless do not count, because importing
them again adds nothing. A hook's weight includes what it imports in turn, since a heavy import one
file away reaches the chunk the same way.

## A Mixed Folder Splits at the Index

A folder holding both kinds of hook is correct, and the index is what marks the split:

```text
Correct: the index holds the light hooks, and the hook importing the charting library stays out.
  features/sessions/hooks/
  ├── index.ts                  # re-exports use-session-clock and use-session-search
  ├── use-engagement-chart.ts   # imports the charting library
  ├── use-session-clock.ts
  └── use-session-search.ts

Disallowed: the index holds the hook that imports the charting library.
  features/sessions/hooks/
  ├── index.ts                  # re-exports all three hooks
  ├── use-engagement-chart.ts   # imports the charting library
  ├── use-session-clock.ts
  └── use-session-search.ts
```

## A Consumer Imports Through the Index That Exports the Hook

A consumer imports a hook through the index that exports it, and an excluded hook by its concrete
path. A concrete path then says something: the hook behind it costs more than the ones in the index.

```typescript
// Correct: the light hook comes through the index, and the excluded hook by its concrete path.
import { useSessionClock } from '~/features/sessions/hooks';
import { useEngagementChart } from '~/features/sessions/hooks/use-engagement-chart';

// Disallowed: the index exports this hook, so a consumer does not reach past it.
import { useSessionClock } from '~/features/sessions/hooks/use-session-clock';
```

A package has one more step. Its consumers reach only what its `exports` map names, and
[Explicit Exports](../../../monorepo/structure/explicit-exports.md) refuses a wildcard there, so an
excluded heavy hook needs an entry of its own.

## Applying the Convention

The rule governs an index written now and one a change already edits, per
[Change Scope](../../../workflow/change-scope.md). An index of light hooks that also exports a heavy
one is migration debt rather than precedent. Nothing lints the rule, so authorship and the Claude
review hold it.
