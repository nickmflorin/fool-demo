---
description:
  "Where a module lives in a frontend: lib/ for domain-free runtime-universal code, ui/ for
  domain-free React-aware contracts, domain/<domain>/ for a domain's contracts both runtimes read,
  features/<domain>/ for its UI, resources/ for the browser's client of the app's own resource
  routes, server/<domain>/ for its server-only half and queries/<domain>.ts for its GraphQL
  documents"
paths:
  - '<react-router-app>/app/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-domain-boundary-crossing', 'eslint:larder/no-queries-boundary-crossing']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/frontend/layout.md -->

# Frontend Source Layout

<!-- illustrative-names: @larder/lib -->

Where a module lives in a frontend's sources is decided by two questions, asked in this order: **is
it about one domain**, and **which runtime loads it** (the server, the browser, or both).

| The module is                                                                 | It lives in                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Domain-free and loadable on both sides (localization, form readers)           | `lib/<module>/`                                                              |
| Domain-free and React-aware, neither component nor hook (route-handle types)  | `ui/<module>.ts`                                                             |
| One domain's contracts both sides read (types, schemas, params, constants)    | `domain/<domain>/`                                                           |
| One domain's UI (components, hooks, context, frontend-only helpers, UI types) | `features/<domain>/{components,hooks}/`, `context.ts`, `util.ts`, `types.ts` |
| One domain's server-only logic (loaders' resolvers, action handlers)          | `server/<domain>/`                                                           |
| One domain's GraphQL documents (queries, mutations, fragments)                | `queries/<domain>.ts`                                                        |
| App-wide and server-only (auth, the api client, csrf)                         | `server/<concern>/`                                                          |
| The browser's client for the app's own resource routes                        | `resources/`                                                                 |
| The environment (every variable's declaration, exported uninitialized)        | `environment.server.ts`, at the root of the sources root                     |

- **A domain-free module loadable on both sides (localization, form readers) lives in
  `lib/<module>/`.**
- **A domain-free, React-aware module that is neither a component nor a hook (route-handle types)
  lives in `ui/<module>.ts`.**
- **One domain's contracts both sides read (types, schemas, params, constants) live in
  `domain/<domain>/`.**
- **One domain's UI (components, hooks, context, frontend-only helpers, UI types) lives in
  `features/<domain>/{components,hooks}/`, `context.ts`, `util.ts` and `types.ts`.**
- **One domain's server-only logic (loaders' resolvers, action handlers) lives in
  `server/<domain>/`.**
- **One domain's GraphQL documents live in `queries/<domain>.ts`**, per "A Frontend's GraphQL
  Documents in `queries/`" below.
- **App-wide, server-only code (auth, the api client, csrf) lives in `server/<concern>/`.**
- **The browser's client for the app's own resource routes (one typed method per route) lives in
  `resources/`.**
- **The environment (every variable's declaration, exported uninitialized) lives in
  `environment.server.ts`, at the root of the sources root.**

`components/`, `features/` and `lib/` mean what they mean in a UI package, per
`docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`. This rule adds `domain/`,
`resources/`, `server/` and `ui/`, the four folders only an application needs.

```text
app/
├── environment.server.ts        # the app's one environment, server only
├── lib/ui/                      # domain-free, both runtimes
├── ui/page-header.ts            # domain-free and React-aware: a route-handle contract
├── queries/larder.ts           # the domain's GraphQL documents
├── domain/larder/              # the domain's contracts, both runtimes
│   ├── types.ts
│   ├── schemas.ts
│   └── search-params.ts
├── features/larder/            # the domain's UI
│   ├── components/
│   ├── hooks/
│   ├── util.ts                  # frontend-only helpers
│   └── types.ts                 # only the types that name a component's type
└── server/larder/              # the domain's server-only half, mirrored by name
    ├── catalog.server.ts        # calls the api with the session, so it cannot load in a browser
    ├── constants.ts             # plain values, so no suffix
    └── detail.server.ts
```

## `domain/` and `server/` Mirror `features/` by Name

- **A domain keeps one name across `features/<domain>/`, `domain/<domain>/` and `server/<domain>/`,
  and that name is the top-level feature's.**
- **A sub-feature, a feature held in its parent's `features/` folder per
  `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`, never gets a top-level folder
  of its own in `domain/` or `server/`.**
- **A sub-feature's contracts and server-only half, where it has any, sit in a folder of the
  sub-feature's name inside its parent's: `domain/<domain>/<sub-feature>/` and
  `server/<domain>/<sub-feature>/`.**
- **A sub-feature whose contracts, or whose server-only half, fit one module keeps that module in
  its parent's folder, and gets a folder of its own there once it has a second.**

```text
Correct: the sub-feature's contracts and server-only half sit inside its parent's folders.
app/
├── domain/orders/
│   └── refunds/                 # the sub-feature's contracts
├── features/orders/
│   └── features/refunds/        # the sub-feature
└── server/orders/
    └── refunds/                 # the sub-feature's server-only half

Disallowed: the sub-feature takes a top-level folder of its own beside its parent's.
  app/domain/refunds/
  app/server/refunds/
```

- **A top-level folder in `domain/` or `server/` named for a subject that is a sub-feature in
  `features/` is legacy placement, and merges into its parent's folder when a change edits it.**

## The Direction Is One-Way

- **`lib` imports nothing else under the sources root.**
- **`ui` imports `lib` and `config`, and never `features`, `domain` or `server`.**
- **`queries` imports packages and other `queries` modules and nothing else under the sources
  root.**
- **`domain` imports `lib`, `config`, `domain` and `queries`.**
- **`features` and `server` each import `domain`, `config`, `lib` and `queries`, and neither imports
  the other; `features` and `components` import `ui` too.**
- **`resources` imports `lib`, `config`, `domain` and packages, and never `features`, `server` or
  `components`; `features` imports it.**
- **`components` never imports `features`.**
- **No folder but `domain`, `server`, `features`, `queries` and the routes imports `queries`.**
- **The routes import all of them.**
- **`config`, the application's page registry, is read by every layer except `lib`, which stays free
  of anything the application declares.**
- **`environment.server.ts` is read by `server`, the routes and the server entry, and never by
  `features`, `domain` or `lib`.**

```typescript
// Correct: the server half and the component read one contract, declared in the domain.
// app/server/larder/catalog.server.ts
import { loadCatalogSearchParams } from '~/domain/larder/search-params';
// app/features/larder/components/ItemsPager.tsx
import { serializeCatalogSearch } from '~/domain/larder/search-params';

// Disallowed: the server half reading the feature, and the feature reading the server half.
import type { TeamBandPage } from '~/features/larder/types';
import { resolveTeamBand } from '~/server/larder/catalog.server';
```

The `lib`, `features` and `components` edges are enforced by the configs under
`apps/kitchen/eslint/`. In every frontend, `larder/no-domain-boundary-crossing` enforces what
`domain` imports and `larder/no-queries-boundary-crossing` enforces both `queries` edges. The
`server`–`features` edge (a server module reading the feature) and the `resources` edge (what
`resources/` imports) are enforced by nothing, since both compile and run, so they are held by this
rule and the review that reads it.

## `config/` Declares Pages and Renders Nothing

- **`config/` declares the application's pages, and every layer but `lib` reads it.**
- **Under the sources root, `config/` imports from `lib/` and from nothing else, never from
  `components/`, `features/`, `domain/`, `server/` or the routes.**
- **From a package, `config/` may import something React-shaped (a type such as `ReactNode`, a value
  such as `Fragment`, an icon component) and hold it as data for the layer that renders the
  navigation.**
- **`config/` renders none of it: no JSX, and no component declared in `config/`.**

```tsx
import { House } from 'lucide-react';
import { configurePages, createPathRegex } from '@ui/base/site/pages';

// app/config/pages/config.ts
// Correct: the page names its icon as data, and the navigation that reads the registry renders it.
export const Pages = configurePages([
  {
    id: 'home',
    matcher: createPathRegex('/', { isExact: true }),
    navigation: { activeMatcher: null, enabled: true, icon: House, location: 'primary', order: 1 },
    path: '/',
  },
]);

// app/config/pages/config.tsx
// Disallowed: config reaching into the application's UI, and config rendering what it holds.
import { ItemBadge } from '~/features/larder/components/ItemBadge';

const HomeIcon = () => <House className='size-4' />;
```

Nothing lints what `config/` imports, so this section and the review that reads it hold the
boundary.

## `domain/<domain>/` Holds What Both Runtimes Read

- **A domain module holds one business concept's contracts (its types, schemas, URL params,
  constants and pure rules), declared once for both runtimes.**
- **A module here is placed by where it _could_ load, never by where it is imported today: a shape a
  loader produces and a component renders is a domain contract even while only one side reads it.**

| The module is                                                  | It lives in                       |
| -------------------------------------------------------------- | --------------------------------- |
| A record, a loader-data or action-data shape, a wire type      | `domain/<module>/types.ts`        |
| The zod schema a loader proves a payload against               | `domain/<module>/schemas.ts`      |
| A search-param declaration loaders, links and predicates share | `domain/<module>/<capability>.ts` |
| A page size, a limit, an identifier both runtimes use          | `domain/<module>/<capability>.ts` |

- **A record, a loader-data or action-data shape or a wire type lives in
  `domain/<module>/types.ts`.**
- **The zod schema a loader proves a payload against lives in `domain/<module>/schemas.ts`.**
- **A search-param declaration loaders, links and predicates share, and a page size, a limit or an
  identifier both runtimes use, live in `domain/<module>/<capability>.ts`.**
- **A domain module imports from `domain/`, `lib/`, `config/` and `queries/`, and from nowhere else
  under the sources root.**
- **Apart from `config/`, a domain module imports nothing runtime-bound: no `react`, `react-router`
  or `@ui/base`, no `window` or `process.env`, no Node builtin, and no value import of a `.server`
  or `.client` module wherever it lives.**
- **The type import of a `.server` module that
  `docs/wiki/practices/monorepo/structure/apps/frontend/react-router.md` allows is the exception.**

<!-- transitional: ui-base-auth-independence
     refresh: account-actions.ts stops importing @ui/base, or another domain module starts
     expires: @ui/base holds no auth module and its manifest exports no auth subpath
     then: delete this region -->

> **Transitional.** One domain module reads auth from `@ui/base` until auth leaves the package.

- **The kitchen's `domain/auth/account-actions.ts` is exempt from the ban on `@ui/base`**: it
  imports the login contract (`RETURN_TO_PARAM` and the `KcAction` type) from `@ui/base/auth` and
  `@ui/base/auth/server`, which `docs/wiki/practices/workspaces/ui/base/auth-independence.md` lists.
- **The exemption covers that module alone.**

<!-- /transitional -->

- **A consumer imports the concrete module (`~/domain/larder/types`), never the barrel
  (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`), which
  `docs/wiki/practices/code-quality/code-organization/barrels.md` reserves for declaring the API.**
- **`server/<domain>/` and `features/<domain>/` both read their contract from `domain/<domain>/`; a
  server module never imports `features/<domain>/`.**

## What Stays Out of the Domain

- **A type that names a component's type stays in `features/<domain>/types.ts`.**
- **A helper that reads a fetcher or renders is the feature's; a resolver that calls the api is the
  server's; a utility with no feature in it is `lib/`'s.**
- **A constant only the server reads is the server's too: the page sizes a loader asks the api for
  are `server/<domain>/constants.ts`, and a constant the browser also needs is a domain contract.**

## A Frontend's GraphQL Documents in `queries/`

Every frontend keeps its GraphQL documents out of `domain/` and `server/`, in a `queries/` folder of
their own:

- **A query, mutation or fragment written with `graphql()` lives in `queries/<domain>.ts`, one file
  per domain named for it.** The folder holds those files, beside a `README.md` where the
  application documents its folders with one, and no subfolder.

```typescript
// Correct: the document is declared in queries/, in the file named for its domain.
// app/queries/orders.ts
export const OrderSummaryQuery = graphql(`
  query OrderSummary($customerId: String!) {
    myOrders(customerId: $customerId) {
      id
      total
    }
  }
`);

// Disallowed: the same document declared beside the resolver that runs it.
// app/server/orders/summary.server.ts
const OrderSummaryQuery = graphql(`
  query OrderSummary($customerId: String!) {
    myOrders(customerId: $customerId) {
      id
      total
    }
  }
`);
```

- **A `queries/` file holds GraphQL documents alone.** The types derived from them, the schemas that
  read a response and the functions that run a document live outside it.
- **Only `domain/`, `server/`, `features/`, the routes and other `queries/` modules import
  `queries/`, and `lib/` never does.** Test files are outside this limit and the next.
- **A `queries/` module imports packages and other `queries/` modules, nothing else under the
  sources root, and no Node builtin.** `larder/no-queries-boundary-crossing`, on in the shared
  ESLint base, reports a breach of either import limit in every frontend.
- **A consumer imports the concrete module, and `queries/` carries no `index.ts`.**

### The First Typed Document in a Frontend

- **A frontend gains `queries/` with its first typed document, and no application carries an empty
  one.**
- **An existing inline query converts when a change edits it, never in a sweep.**
- **A module in `lib/` that calls the api moves to `server/` in the change that converts its
  query**, because `lib/` never imports `queries/`.

## `lib/` Is App-Wide, Domain-Free and Runtime-Universal

- **A module in `lib/` holds what every feature reaches for and none owns, in a form both runtimes
  can load.**
- **A `lib/` module imports another `lib` module through the alias, a workspace package that is
  itself runtime-universal (`zod`, `@larder/lib`), and nothing else under the sources root.**
- **A `lib/` module imports no `react`, `react-router` or `@ui/base`.**
- **A `lib/` module reads no `window`, `document` or `process.env`.**
- **A `lib/` module imports no Node builtin, bare or `node:`-prefixed.** `URL`, `URLSearchParams`,
  `TextEncoder` and `crypto.subtle` exist on both sides and are used instead.
- **A module in `lib/` named for a domain, or marked `.server.ts`, is placement rather than
  precedent.**
- **New domain logic goes to `domain/`, `features/` or `server/` by the table above, new app-wide
  server-only logic goes to `server/<concern>/`, and a new variable joins `environment.server.ts`.**

## `ui/` Is App-Wide, Domain-Free and React-Aware

- **A module in `ui/` is `lib/`'s React-aware counterpart: app-wide and domain-free like `lib/`, but
  free to import `react`, `react-router` and `@ui/base`, which `lib/` may not.**
- **It holds what renders nothing and is neither a component nor a hook**: a route-handle contract
  and its resolvers, a slot contract, a context object, a UI type guard.
- **`ui/` never holds a component, a provider or a hook, and no `.tsx` file.** A component goes to
  `components/`, a provider to `components/providers/`, and a hook to `hooks/`, each importing the
  contract it shares from `ui/`.
- **It imports `lib/`, `config/` and packages, and never `features/`, `domain/`, `server/` or the
  routes.** `features/`, `components/` and the routes import it.
- **A module that would be `lib/`'s but for a React import belongs here, never in `lib/` with the
  import admitted.** `lib/`'s lint refuses the React import and names `ui/`; nothing lints what
  `ui/` itself imports, so this section and the review that reads it hold that edge.

```typescript
// Correct: a route-handle contract names a React type, so it is ui/'s.
// app/ui/page-header.ts
import type { ComponentType } from 'react';

// Disallowed: the same contract in lib/, which may not import react.
// app/lib/page-header.ts
import type { ComponentType } from 'react';
```

```text
Correct: the contract in ui/, with its provider in components/ and its hook in hooks/.
  app/ui/order-links.ts
  app/components/providers/OrderLinksProvider.tsx
  app/hooks/use-order-links.ts

Disallowed: the provider and the hook beside the contract in ui/.
  app/ui/order-links/OrderLinksProvider.tsx
  app/ui/order-links/use-order-links.ts
```

## Applying the Convention

- **A module outside the folder the table names moves there when a change edits it, and the move
  rewrites import paths across the application for no behavior change.**
- A workspace's own page under `docs/wiki/practices/workspaces/` lists the modules this rule reaches
  in that workspace.
