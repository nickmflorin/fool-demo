<!-- Rule-sync: 28466a645e3b -->

# Harnesses

This page argues why a harness is classified as an app despite shipping nowhere, and why the two
things it may not do (hold sources, and import what it tests) are the same constraint.

A **harness** is a runner that exercises the deployed apps and is never deployed itself. What it
shares with every app is [the apps contract](../contract.md).

## What a Harness Declares

A harness changes five surfaces of the shape every workspace carries:

| Surface      | A harness declares                                                              |
| ------------ | ------------------------------------------------------------------------------- |
| tsconfig     | `@tooling/tsconfig/tsconfig.base.json` (a bundler-resolved suite, nothing more) |
| Sources root | `tests/`, and no `src/` at all                                                  |
| Producing    | None. A harness is run rather than built                                        |
| `exports`    | None                                                                            |
| Deployment   | None. It runs in CI and on a developer's machine                                |

## A Harness Is an App Because Nothing Imports It

The [workspace taxonomy](../../taxonomy.md), which sorts every workspace into an app or a package,
turns on being consumed rather than on being deployed. A harness is therefore an app on the same
grounds as an api: it stands alone, it is run on its own, and no workspace has any reason to import
it. Classifying it as a package would put it on the other side of the one invariant the workspace
graph rests on, that nothing depends on an app, for the sake of a word.

```json
// Correct: the harness is classified as an app, which no workspace may depend on.
{
  "name": "smoke",
  "workspace": { "subtype": "harness", "type": "app" }
}
```

```json
// Disallowed: classified as a package because it ships nowhere, so any workspace may depend on it.
{
  "name": "smoke",
  "workspace": { "subtype": "reusable", "type": "package" }
}
```

## A Harness Has No Sources

[Workspace Contents](../../layout.md) roots every workspace at `src/` and names the roots a
framework or a sub-type owns instead; the harness sub-type owns `tests/`, because a harness is a
suite rather than a library. There is nothing for a `src/` to hold (every module a harness carries
is a spec, a fixture or a page object), so a harness that grew a `src/` would be a harness that had
started being something else.

```text
Correct: every module belongs to the suite, so the workspace roots at tests/.
  apps/smoke/
  ├── tests/
  │   ├── fixtures/
  │   ├── pages/
  │   └── catalog.spec.ts
  ├── package.json
  ├── playwright.config.ts
  └── tsconfig.json

Disallowed: a src/ beside the suite holds a module the specs import, so the harness has started
being a library.
  apps/smoke/
  ├── src/
  │   └── catalog-client.ts
  ├── tests/
  │   └── catalog.spec.ts
  ├── package.json
  ├── playwright.config.ts
  └── tsconfig.json
```

A harness extends the base tsconfig for the same reason. Each of the other shared configs settles
something a harness does not need: Node's module resolution, the emit of a Node app or of a package,
or the DOM libraries and JSX of browser code. A harness emits nothing and its runner resolves its
modules, so the config's job is the strictness settings and the excludes and no more.

```json
// Correct: the base supplies the strictness settings and the excludes, and nothing that emits.
{
  "extends": "@tooling/tsconfig/tsconfig.base.json",
  "compilerOptions": { "module": "ESNext", "moduleResolution": "bundler", "noEmit": true },
  "include": ["**/*.ts"]
}
```

```json
// Disallowed: the Node app's emit base switches the emit on and roots it at a src/ a harness lacks.
{
  "extends": "@tooling/tsconfig/tsconfig.node.build.json",
  "include": ["**/*.ts"]
}
```

## A Harness Depends on No App

The apps a harness exercises are apps, so it cannot import them. It reaches a running application
over the network, at a URL its configuration names, and reaches a shared contract through a package
both it and the application depend on. Take an app under test whose manifest declares it a frontend:

```json
// apps/catalog-web/package.json — invented, declared here for the example.
{
  "name": "catalog-web",
  "workspace": { "subtype": "frontend", "type": "app" }
}
```

A spec in the harness reaches that app over the network:

```typescript
// tests/catalog.spec.ts
import { expect, test } from '@playwright/test';

import { config } from './config';

// Correct: the spec drives the deployed application the way a person would.
test('lists the larder in the catalog', async ({ page }) => {
  await page.goto(`${config.catalogUrl}/larder`);
  await expect(page.getByRole('listitem').first()).toBeVisible();
});
```

The same spec written against the app's own module imports what it should have visited:

```typescript
// tests/catalog.spec.ts
import { expect, test } from '@playwright/test';

// Disallowed: the spec imports a module of the app under test, which publishes nothing.
import { loadCatalog } from 'catalog-web/app/server/catalog.server';

test('lists the larder in the catalog', async () => {
  const catalog = await loadCatalog();
  expect(catalog.length).toBeGreaterThan(0);
});
```

Depending on no app is what keeps a harness honest, and it is the same constraint as having no
sources of its own. A suite that reaches inside the application tests the code it imported rather
than the thing that was deployed, and the two stop being the same on the first build-time difference
between them: a bundler transform, an environment variable read at startup, a route the framework
generates. A harness that can only reach the application over the network cannot make that mistake.

### A Declaration the App Holds Is the One Import Admitted

One import does not cost a harness its honesty. A spec checking the running app often asserts
against a list the app's source declares (the methods its preload bridge may carry, the channels it
allows), and a spec that types that list out holds a second copy nothing compares against the first.
The harness runs only in CI, so the copy drifts the day a channel is added and the drift surfaces
there rather than where the channel was added. Importing the declaration removes the copy without
importing the behavior: the spec still launches the built app and drives it, and the import supplies
only what the spec expects to find. So a spec derives such a list rather than typing it out, and a
fixture, a scenario table or an expected page copy, which is the spec's own data and mirrors
nothing, stays as it is.

The import goes by relative path. A `workspace:*` dependency on the app would publish its internal
module to every workspace to serve one spec, which reopens the invariant that nothing depends on an
app.

Take an app whose preload bridge is built from a map of its methods:

```typescript
// apps/desktop-shell/electron/preload-surface.ts: invented, declared here for the example. The map
// the app's preload bridge builds its methods from.
export const SURFACE = {
  startSession: 'session:start',
  endSession: 'session:end',
} as const;
```

A spec checking the bridge imports that map by relative path, and a `workspace:*` dependency on the
app is the form it avoids:

```typescript
// Correct: the spec derives the bridge's methods from the map the preload is built from.
import { SURFACE } from '../../../apps/desktop-shell/electron/preload-surface';

// Disallowed: a dependency on the app, declared to reach one module, which every workspace can now
// import too.
import { SURFACE } from 'desktop-shell/electron/preload-surface';
```

The admission covers a declaration and nothing that runs. The invariant that nothing depends on an
app still refuses a function of the app imported to be called, whatever the spec says it checks.
