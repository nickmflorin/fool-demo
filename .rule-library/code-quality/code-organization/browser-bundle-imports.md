---
description:
  "An app's browser-bound code imports concrete paths, never a barrel, a hooks barrel apart; a
  package's own modules may import the package's barrel, and its consumers use the concrete path or
  a declared subpath"
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:no-restricted-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['performance.bundle']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md -->

# Browser Bundle Imports

This rule sets which import path a module writes where the module it imports has a barrel, decided
by whether the importing module reaches the browser. What a barrel declares, and that it still
exists, is `docs/wiki/practices/code-quality/code-organization/barrels.md`, and what a folder or
file is named is `docs/wiki/practices/code-quality/code-organization/file-names.md`.

## Imports Through a Barrel and Into the Bundle

- **Server-only modules may import through a barrel freely**: NestJS providers in a service, node
  scripts, migrations, anything that never reaches a client bundle.
- **An app's modules that ship to the browser import the concrete module path instead.** Everything
  under a web app's `app/` directory is browser-bound under SSR, except a `.server.ts` module, which
  React Router keeps out of every client bundle.
- **The one exception is a hooks barrel** under
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`: it holds only what is
  light, or hooks that all import one heavy dependency, so importing through it brings no heavy
  module the imported hook would not bring alone.

```tsx
// Disallowed: `~/lib/ui/index.ts` re-exports every module in `lib/ui/`, and all of them enter the
// bundle to obtain one.
import { readTextField } from '~/lib/ui';

// Correct: only the module actually used.
import { readTextField } from '~/lib/ui/form-fields';
```

- **A module inside a package may import its own package's barrel.** A package is a workspace whose
  `workspace` field in `package.json` has `type` `package`, which is sub-type `reusable`, `ui` or
  `tooling`; an app is sub-type `frontend`, `service`, `harness` or `cli`. The sub-type decides,
  never the folder.

<!-- transitional: workspace-migration
     refresh: an app enters or leaves packages/
     expires: every yarn workspace sits at its target path under its target name
     then: delete this region; the sentence before it states the rule on its own -->

> **Transitional.** This passage describes the folder-group migration in progress.

- **An app still under `packages/` is an app and imports concrete paths.**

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

- **A package's consumers are still held to the concrete path.**
- **A UI package's declared subpath is the concrete path its consumers have**: the package exports
  one per component group or domain, and one per submodule of a bucket it splits for size, so the
  ban reaches its root, never a subpath it declares.

```tsx
// Disallowed: the package index re-exports every component, and all of them enter the bundle in
// order to obtain one.
import { SessionCard } from '@ui/base';

// Correct: the subpath the package declares for the domain, the narrowest surface it publishes.
import { SessionCard } from '@ui/base/features/sessions';
```

- **A just-in-time UI package makes the same choice at its own boundary**: its `exports` map
  publishes no root entry, and the map's shape is
  `docs/wiki/practices/monorepo/structure/packages/ui/contract.md`.

The bundle-size reasoning is in
`docs/wiki/practices/code-quality/react/performance/barrel-imports.md`.
