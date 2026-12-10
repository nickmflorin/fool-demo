<!-- Rule-sync: e7f640c172d8 -->

# Browser Bundle Imports

This page argues why a browser-bound import names a concrete module rather than a barrel, and which
modules are exempt. What a barrel declares, and that it still exists, is [Barrels](./barrels.md),
and what a folder or file is named is [File Names](./file-names.md).

## Content

Importing through a barrel loads every module the barrel re-exports. Where the importing module runs
on a server, that costs nothing a reader notices. Where it ships to the browser, each of those
modules enters the route's module graph and the bundle the user downloads, so the import path is a
bundle-size decision made one line at a time.

### What Belongs Here

This page sets which import path a module writes where the module it imports has a barrel, and who
may use the barrel's path.

### What Does Not

Neighboring subjects have pages of their own:

| Not this                                         | It goes here instead                                     |
| ------------------------------------------------ | -------------------------------------------------------- |
| What a barrel declares, and that it still exists | [Barrels](./barrels.md)                                  |
| What a folder or file is named                   | [File Names](./file-names.md)                            |
| The bundle-size reasoning in full                | [Barrel Imports](../react/performance/barrel-imports.md) |
| Whether a hooks folder declares a barrel         | [Hook Barrels](./hooks/hook-barrels.md)                  |

## Imports Through a Barrel and Into the Bundle

Server-only code (NestJS providers in a service, node scripts, migrations) may import through a
barrel freely, because the barrel's other re-exports cost nothing at runtime.

An app's code that ships to the browser imports the concrete path. Under server-side rendering
(SSR), everything in a web app's `app/` directory is browser-bound except a `.server.ts` module,
which React Router keeps out of every client bundle, so a barrel import there pulls every module the
barrel re-exports into that route's module graph:

```tsx
// ~/lib/scheduling/index.ts — invented, declared here for the example.
export { buildSessionCalendar } from './session-calendar';
export { formatSessionLength } from './format-session-length';
export { toItemTimeZone } from './time-zones';

// Disallowed: the import goes through the barrel, so all three modules enter the bundle to obtain
// one.
import { formatSessionLength } from '~/lib/scheduling';

// Correct: only the module actually used.
import { formatSessionLength } from '~/lib/scheduling/format-session-length';
```

The one exception is a hooks barrel under [Hook Barrels](./hooks/hook-barrels.md). It holds only
what is light, or hooks that all import one heavy dependency, so importing through it brings no
heavy module the imported hook would not bring alone.

A module inside a package may import its own package's barrel. A package is a workspace whose
`workspace` field in `package.json` has `type` `package`, which is sub-type `reusable`, `ui` or
`tooling`, and an app is sub-type `frontend`, `service`, `harness` or `cli`. The sub-type decides,
never the folder.

<!-- transitional: workspace-migration
     refresh: an app enters or leaves packages/
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region; the sentence before it states the rule on its own -->

> **Transitional.** This passage describes the folder-group migration in progress.

An app that still sits under `packages/` is an app and imports concrete paths.

<!-- /transitional -->

```tsx
// ui/base/src/components/portraits/UserPortrait.tsx — invented, a module of a package.
// Correct: the package's own barrel, which a module of the package may import.
import { cn } from '../../lib';

// apps/example-app/app/components/UserPortrait.tsx — invented, a module of an app.
// Disallowed: the app's own barrel of helpers, which an app's module never imports.
import { cn } from '~/lib';

// apps/example-app/app/components/SessionTimer.tsx: invented, a module of an app.
// Correct: a hooks barrel that holds only light hooks, the one barrel an app's module imports.
import { useSessionClock } from '~/features/sessions/hooks';
```

## A Package's Consumers

A package's consumers are still held to the concrete path. A UI package's declared subpath is the
concrete path its consumers have: the package exports one per component group or domain, and one per
submodule of a bucket it splits for size, so the ban reaches its root, never a subpath it declares.
The subpath resolves to a barrel of its own, but that barrel is the narrowest surface the package
publishes, so there is no more concrete path for a consumer to write.

```tsx
// Disallowed: the package index re-exports every component, and all of them enter the bundle in
// order to obtain one.
import { SessionCard } from '@ui/base';

// Correct: the subpath the package declares for the domain, the narrowest surface it publishes.
import { SessionCard } from '@ui/base/features/sessions';
```

A just-in-time UI package, which every consuming application compiles from source, applies the
concrete-path rule at its package boundary, and it matters more there than anywhere else: the
package has no build step, so every application that compiles it from source would pay for a root
barrel separately. That is why its `exports` map publishes no root entry, and
[UI Packages](../../monorepo/structure/packages/ui/contract.md) sets the map's shape.

See [Barrel Imports](../react/performance/barrel-imports.md) for the bundle-size reasoning in full.

## Related

- [Barrels](./barrels.md): what a barrel declares, and why it still exists
- [Barrel Imports](../react/performance/barrel-imports.md): the bundle-size reasoning in full
- [Hook Barrels](./hooks/hook-barrels.md): the one barrel an app's module imports
- [UI Packages](../../monorepo/structure/packages/ui/contract.md): the `exports` map of a UI package
