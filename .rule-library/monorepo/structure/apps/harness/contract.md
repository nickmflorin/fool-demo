---
description:
  'A harness exercises the deployed apps without being deployed: it roots at tests/, extends the
  base tsconfig, declares no producing task, and depends on no app'
paths:
  - 'packages/e2e/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['workspaces:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.workspace', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/harness/contract.md -->

# Harnesses

A **harness** is a runner that exercises the deployed apps and is never deployed itself. It is an
app because it stands alone rather than being consumed, and
`docs/wiki/practices/monorepo/structure/apps/contract.md` carries what being an app settles.

What a harness changes about the shape every workspace carries:

| Surface      | A harness declares                                                              |
| ------------ | ------------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.base.json` (a bundler-resolved suite, nothing more) |
| Sources root | `tests/`, and no `src/` at all                                                  |
| Producing    | None. A harness is run rather than built                                        |
| `exports`    | None                                                                            |
| Deployment   | None. It runs in CI and on a developer's machine                                |

- **A harness extends `@tooling/tsconfig/tsconfig.base.json` and no other shared config.**
- **A harness roots at `tests/` and has no `src/`.**
- **A harness declares no producing task, no `exports` and no deployment.**

## A Harness Has No Sources

`docs/wiki/practices/monorepo/structure/layout.md` roots every workspace at `src/` and names the
roots a sub-type owns instead; a harness owns `tests/`. Every module in a harness is a spec, a
fixture or a page object, so a harness never grows a `src/`.

A harness extends the base tsconfig and no other shared config: it emits nothing, and its runner
resolves its modules.

## A Harness Depends on No App

- **A harness never imports an app.**
- **A harness reaches a running application over the network, at a URL its configuration names.**
- **A harness reaches a shared contract through a package both it and the application depend on.**

```typescript
// Correct: the harness drives the deployed application the way a person would.
await page.goto(`${config.kitchenUrl}/larder`);

// Disallowed: importing the app under test, which publishes nothing and would not run here.
import { loadCatalog } from 'kitchen/app/server/larder/catalog.server';
```

One import is admitted:

- **A spec checking the running app against a declaration the app's source holds (a map, a list, a
  constant) imports it and derives its expectation, rather than transcribing a copy.**
- **A fixture, a scenario table or an expected page copy is the spec's own data and mirrors nothing,
  so it stays.**
- **The spec imports the declaration and never the behavior under test.**
- **The import goes by relative path, never a `workspace:*` dependency**, which would publish an
  app's internal module to every workspace.

```typescript
// apps/desktop-shell/electron/preload-surface.ts: invented, declared here for the example. The map
// the app's preload bridge builds its methods from.
export const SURFACE = {
  startSession: 'session:start',
  endSession: 'session:end',
} as const;
```

```typescript
// Correct: the spec derives the bridge's methods from the map the preload is built from.
import { SURFACE } from '../../../apps/desktop-shell/electron/preload-surface';

// Disallowed: a dependency on the app, declared to reach one module, which every workspace can now
// import too.
import { SURFACE } from 'desktop-shell/electron/preload-surface';
```
