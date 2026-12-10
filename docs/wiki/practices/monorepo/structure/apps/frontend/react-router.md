<!-- Rule-sync: 1ea7b12250af -->

# React Router Frontends

This page argues what React Router's framework mode decides about a frontend's layout, and why those
decisions are filed apart from the ones this repository made.

Where a module goes for reasons of our own is [Frontend Source Layout](./layout.md), which binds a
frontend whatever framework it runs on.

## Framework Mode Is Read From the Manifests

A workspace is bound by this page when its `package.json` declares `@react-router/dev`, which is
what puts an application in React Router's framework mode, and by nothing else. The auth theme is
the frontend that does not: Themekit dictates its layout instead, so a rule about route modules
would be a rule it cannot follow. The page does not reach a test file: a `*.test.*` or `*.spec.*`
file is outside it.

Deriving the set rather than listing it is the point. A list goes stale the first time a frontend
adopts or drops the framework, and nothing reports a stale list, whereas the dependency is in the
manifest either way, and a checker can read it.

## The Sources Root Is `app/`

React Router resolves `root.tsx`, `routes.ts` and every route module from `app/`, so a React Router
frontend roots its sources there rather than at `src/`. That is the framework owning the name rather
than a preference of ours, which is why [Workspace Contents](../../layout.md) records it among the
roots a sub-type admits rather than as an exception someone chose.

## A `.server` Suffix Marks a Module the Browser Must Not Load

A module under `server/` takes the `.server.ts` suffix only when loading it in the browser would
break or leak: it reads `process.env`, holds a secret, calls the api with the session cookie, or
uses a Node API. React Router's Vite plugin fails the build when a `.server` module reaches the
client bundle, and that guard is what those modules need.

A module of plain values or pure functions takes no suffix.

```text
Correct: the suffix on the module that calls the api, and none on the values beside it.
  app/server/larder/catalog.server.ts
  app/server/larder/constants.ts

Disallowed: the suffix on a module holding nothing the browser could not load.
  app/server/larder/constants.server.ts
```

Suffixing everything under `server/` looks safer and is not. A browser import of a constants module
leaks nothing, the feature boundary already keeps a feature out of `server/` whatever the file is
named, and once every file carries the suffix it stops telling a reader which modules are the
dangerous ones. The suffix is a warning, and a warning on everything is a warning on nothing.

## A `.server` Module Never Sits Inside `features/`

A `.server.ts` or `.server.tsx` file never sits under `features/`, whatever it contains.

```text
Correct: the loader's resolver lives in the server tree, mirrored by name.
  app/server/larder/catalog.server.ts

Disallowed: a server module inside the feature, one relative import from every component.
  app/features/larder/catalog.server.ts
```

The plugin strips a `.server` module from the client bundle by name, and that is the whole of the
protection. Nothing in the editor stops a component from importing a sibling, so a server module
sitting beside the components that render its output is one relative import away from a failure that
arrives from the build rather than from the type checker, at which point the message is about a
bundle, not about the import somebody wrote.

A feature never imports from `server/` in either form, and never imports a `.server` module by
**value** wherever it lives. A **type** import of a `.server` module outside `server/` is allowed,
because it is erased before the browser sees it. Such an import marks a type that belongs in
`domain/<domain>/`, which moves there when a change edits it.

```typescript
// app/features/larder/components/ItemsPager.tsx
// Correct: the component reads the shared contract from the domain, and names a server type only.
import type { TeamBandPage } from '~/domain/larder/types';
import type { Session } from '~/lib/session.server';

// Disallowed: the server half by value, and a server module's value through lib.
import { resolveTeamBand } from '~/server/larder/catalog.server';
import { gql } from '~/lib/api.server';
```

`apps/kitchen/eslint/feature-boundaries.mjs` enforces both boundaries in the kitchen: the `server/`
directory through `import-x/no-restricted-paths`, and the `.server` value import through
`no-restricted-imports` with `allowTypeImports`. `tests/` folders and colocated specs are exempt,
because a spec mocks whatever the component under test loads. A React Router workspace whose config
carries no equivalent is held to the same boundary by this page.

## Applying the Convention

A module carrying a suffix it has not earned, or sitting on the wrong side of the feature boundary,
converts as
[Change Scope](../../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
