---
description:
  'What React Router framework mode decides in a frontend: the app/ sources root, the route module,
  and the .server suffix that keeps a module out of the client bundle'
paths:
  - '<react-router-app>/app/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.react-router', 'security.exposure', 'performance.bundle']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/frontend/react-router.md -->

# React Router Frontends

A workspace whose manifest declares `@react-router/dev` is in React Router's framework mode, and
this rule binds it and nothing else. The auth theme does not declare it, because Themekit dictates
its layout. Where every other module goes is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds a frontend whatever
framework it uses.

## The Sources Root Is `app/`

- **React Router resolves `root.tsx`, `routes.ts` and every route module from `app/`, so a React
  Router frontend roots its sources there rather than at `src/`.**
  `docs/wiki/practices/monorepo/structure/layout.md` records it among the roots a sub-type admits.

## A `.server` Suffix Marks a Module the Browser Must Not Load

- **A module under `server/` takes `.server.ts` only when loading it in the browser would break or
  leak: it reads `process.env`, holds a secret, calls the api with the session cookie, or uses a
  Node API.** The Vite plugin fails the build when such a module reaches the client bundle.
- **A module of plain values or pure functions takes no suffix.**

```text
Correct: the suffix on the module that calls the api, and none on the values beside it.
  app/server/larder/catalog.server.ts
  app/server/larder/constants.ts

Disallowed: the suffix on a module holding nothing the browser could not load.
  app/server/larder/constants.server.ts
```

## A `.server` Module Never Sits Inside `features/`

- **A `.server.ts` or `.server.tsx` file never sits under `features/`, whatever it contains.** The
  plugin strips it by name alone, and nothing in the editor stops a component importing a sibling.
- **A feature never imports from `server/` in either form, and never imports a `.server` module by
  value wherever it lives.**
- **A type import of a `.server` module outside `server/` is allowed, because it is erased before
  the browser sees it.**
- **Such an import marks a type that belongs in `domain/<domain>/`, which moves there when a change
  edits it.**

```text
Correct: the loader's resolver lives in the server tree, mirrored by name.
  app/server/larder/catalog.server.ts

Disallowed: a server module inside the feature, one relative import from every component.
  app/features/larder/catalog.server.ts
```

```typescript
// Correct: the component reads the shared contract from the domain, and names a server type only.
import type { TeamBandPage } from '~/domain/larder/types';
import type { Session } from '~/lib/session.server';

// Disallowed: the server half by value, and a server module's value through lib.
import { resolveTeamBand } from '~/server/larder/catalog.server';
import { gql } from '~/lib/api.server';
```

`apps/kitchen/eslint/feature-boundaries.mjs` enforces both boundaries: the `server/` directory
through `import-x/no-restricted-paths`, and the `.server` value import through
`no-restricted-imports` with `allowTypeImports`.

- **`tests/` folders and colocated specs are exempt, because a spec mocks whatever the component
  under test loads.**
- **A React Router workspace whose config carries no equivalent is held to the same boundary by this
  rule.**
