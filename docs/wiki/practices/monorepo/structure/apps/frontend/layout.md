<!-- Rule-sync: d71ce92e91a9 -->

# Frontend Source Layout

<!-- illustrative-names: @larder/lib -->

This page argues where a module lives inside a frontend, and why the answer turns on two questions
rather than on what the module is called.

The folders a frontend shares with a UI package are [UI Folders](../../ui-workspaces/folders.md),
and what one feature folder holds is [Feature Anatomy](../../ui-workspaces/features.md). This page
adds the two folders that exist only because an application runs a server, and `ui/`, which holds
the application's React-aware contracts.

## Two Questions Decide the Folder

Where a module lives is decided by asking, in this order: **is it about one domain**, and **which
runtime loads it** (the server, the browser, or both). The answers place a module as follows:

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

Laid out by the table, one domain spans four roots beside a domain-free `lib/` module:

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

The runtime question is second rather than first because the domain is the thing a reader is looking
for. A contributor changing how larder are filtered wants every item module in one place; splitting
the tree by runtime first would scatter one domain across three roots and put two unrelated domains'
server code together.

`resources/` holds the one client the browser sends the application's own resource routes through,
one typed method per route. It is its own folder because it needs the page registry for a route's
path and a domain's schema for its answer, and no other folder may read both and still load in a
browser: `lib/` imports neither, `ui/` and `features/` would put a network client beside rendering,
and `server/` never loads in a browser. A caller names a method and never a URL or a schema.

The environment is the one app-wide server module that does not go under `server/<concern>/`. Every
workspace keeps its declaration of variables in a single module at the root of its sources root,
exported uninitialized for the server entry to initialize, per
[Environment Variables](../../../../code-quality/environment-variables.md), so a reader looking for
where a variable is named opens the same file in every workspace. In a React Router frontend that
module keeps the `.server` suffix, because it parses the server's secrets and the framework's guard
is what keeps it out of the browser bundle.

## `domain/` and `server/` Mirror `features/` by Name

A domain keeps one name across `features/<domain>/`, `domain/<domain>/` and `server/<domain>/`, and
that name is the top-level feature's. The mirror is what lets a reader who has found a domain's UI
find its contracts and its server-only half without a search: the three folders answer to one name,
so knowing one path gives the other two.

A feature can hold sub-features in a `features/` folder of its own, as
[Feature Anatomy](../../ui-workspaces/features.md) sets out, and the mirror follows that nesting
rather than flattening it. A sub-feature never gets a top-level folder in `domain/` or `server/`.
Its contracts and its server-only half, where it has any, sit in a folder of its name inside its
parent's, `domain/<domain>/<sub-feature>/` and `server/<domain>/<sub-feature>/`, so the three trees
nest the same way the UI does:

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

A top-level `domain/refunds/` beside `features/orders/features/refunds/` would break the mirror in
the one place it matters: the name a reader carries from the UI would lead to the parent's folder,
and the sub-feature's contracts would sit somewhere the UI's nesting gives no hint of.

### A Sub-Feature's Own Folder Waits Until It Is Needed

A sub-feature whose contracts, or whose server-only half, fit one module keeps that module in its
parent's folder, and gets a folder of its own there once it has a second. A folder holding a single
file is the shape [Modularization](../../../../code-quality/code-organization/modularization.md)
rules out, and the parent's folder already sits on the path a reader takes to the sub-feature, so
one module of its own there costs nothing to find.

### A Flattened Sub-Feature Merges Into Its Parent

A top-level folder in `domain/` or `server/` named for a subject that is a sub-feature in
`features/` is legacy placement rather than precedent. It merges into its parent's folder when a
change edits it, as
[Change Scope](../../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out for every module this page places.

## The Direction Is One-Way

Each folder under the sources root, the directory a frontend's modules sit in, imports in one
direction:

- **`lib`**: nothing else under the sources root
- **`ui`**: `lib` and `config`, and never `features`, `domain` or `server`
- **`queries`**: packages and other `queries` modules, and nothing else under the sources root
- **`domain`**: `lib`, `config`, `domain` and `queries`
- **`features` and `server`**: `domain`, `config`, `lib` and `queries`, and neither imports the
  other
- **`features` and `components`**: `ui` too, and `components` never imports `features`
- **`resources`**: `lib`, `config`, `domain` and packages, never `features`, `server` or
  `components`, and `features` imports it
- **The routes**: all of them

No other folder under the sources root imports `queries`.

`environment.server.ts` is read by `server`, the routes and the server entry, and never by
`features`, `domain` or `lib`, which a browser bundle or both runtimes load.

`config` holds the application's page registry, the one declaration of the pages it serves that
[Internal Paths](./internal-paths.md) builds every path from, and every layer but `lib` reads it. A
path to one of the application's own pages is built from that registry wherever it is needed (a
domain contract that names where a flow lands, a server redirect, a component's link), so refusing
the registry to any of those layers would push the path back into a hand-written string. `lib` is
the exception because it is kept free of anything the application declares, so that it holds only
what any application could use.

```typescript
// Correct: the server half and the component read one contract, declared in the domain.
// app/server/larder/catalog.server.ts
import { loadCatalogSearchParams } from '~/domain/larder/search-params';
// app/features/larder/components/ItemsPager.tsx
import { serializeCatalogSearch } from '~/domain/larder/search-params';

// Disallowed: the server half reading the feature, and the feature reading the server half.
// app/server/larder/catalog.server.ts
import type { TeamBandPage } from '~/features/larder/types';
// app/features/larder/components/ItemsPager.tsx
import { resolveTeamBand } from '~/server/larder/catalog.server';
```

The edge worth naming is the one between `features` and `server`, because the two halves of a domain
are the pair most likely to want each other. They meet in `domain/` instead, which is what stops
them disagreeing about a shape: one declaration of the loader's data type is read by the resolver
that produces it and the component that renders it, so a change to either side fails to compile
rather than arriving as a runtime mismatch.

The `lib`, `features` and `components` edges are enforced by the configs under
`apps/kitchen/eslint/`. In every frontend, `larder/no-domain-boundary-crossing` enforces what
`domain` imports and `larder/no-queries-boundary-crossing` enforces both `queries` edges, so an
application gains both limits with its first module in either folder. The `server`–`features` edge
and the `resources` edge are enforced by nothing, since a server module reading a feature, or
`resources/` reading `features/`, compiles and runs, so both are held by this page and the review
that reads it.

## `config/` Declares Pages and Renders Nothing

Every layer but `lib` reads `config/`, so what `config/` imports is loaded by all of them: a domain
contract, a server resolver and a component alike. So `config/` holds only what any of them may
load. Under the sources root it imports from `lib/` and from nothing else: never from `components/`,
`features/`, `domain/`, `server/` or the routes. An import of the application's UI would reach every
layer that reads the registry, the server half and the domain included, and an import of a layer
that reads `config/` would be a cycle.

What `config/` may take from a package is narrower than it looks. A page names its navigation icon,
so the registry imports an icon component, and a type such as `ReactNode` or a value such as
`Fragment` is the same kind of thing: something React-shaped held as data, for the layer that
renders the navigation. `config/` renders none of it (it writes no JSX and declares no component),
which is what keeps a React import there harmless to a reader in the domain or on the server, both
of which load the registry and render nothing from it.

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

Nothing lints what `config/` imports, so this page and the review that reads it hold the boundary.

## `domain/<domain>/` Holds What Both Runtimes Read

A domain module holds one business concept's contracts (its types, its schemas, its URL params, its
constants, its pure rules), declared once for the server and the browser alike. Each kind of
contract is placed as follows:

| The module is                                                  | It lives in                       |
| -------------------------------------------------------------- | --------------------------------- |
| A record, a loader-data or action-data shape, a wire type      | `domain/<module>/types.ts`        |
| The zod schema a loader proves a payload against               | `domain/<module>/schemas.ts`      |
| A search-param declaration loaders, links and predicates share | `domain/<module>/<capability>.ts` |
| A page size, a limit, an identifier both runtimes use          | `domain/<module>/<capability>.ts` |

A module in `domain/` is placed by where it **could** load, never by where it happens to be imported
today. A shape a loader produces and a component renders is a domain contract even while only one
side reads it, and filing it by today's importers means moving it the first time the other side
needs it, which is exactly when nobody wants to be moving files.

A domain module imports from `domain/`, `lib/`, `config/` and `queries/`, and from nowhere else
under the sources root. `config/` is admitted although it imports from `react` and `@ui/base`,
because it renders nothing it imports and both runtimes already load it, and
[`config/` Declares Pages and Renders Nothing](#config-declares-pages-and-renders-nothing) bounds
what it may hold. Apart from `config/`, a domain module imports nothing runtime-bound: no `react`,
`react-router` or `@ui/base`, no `window` or `process.env`, no Node builtin, and no **value** import
of a `.server` or `.client` module wherever it lives. The **type** import of a `.server` module that
[React Router Frontends](./react-router.md) allows is the exception, and it marks a type that
belongs in `domain/`, which moves there when a change edits it.

A consumer imports the concrete module (`~/domain/larder/types`), never the barrel
([Browser Bundle Imports](../../../../code-quality/code-organization/browser-bundle-imports.md)),
which [Barrels](../../../../code-quality/code-organization/barrels.md) reserves for declaring the
API.

### The One Domain Module That Imports `@ui/base`

<!-- transitional: ui-base-auth-independence
     refresh: account-actions.ts stops importing @ui/base, or another domain module starts
     expires: @ui/base holds no auth module and its manifest exports no auth subpath
     then: delete this section -->

> **Transitional.** One domain module reads auth from `@ui/base` until auth leaves the package.

The kitchen's `domain/auth/account-actions.ts` is exempt from the ban on `@ui/base`. It builds the
login link that starts an account action, and it imports the login contract (`RETURN_TO_PARAM` and
the `KcAction` type) from `@ui/base/auth` and `@ui/base/auth/server`, which
[The Shared UI Package Holds No Auth Code](../../../../workspaces/ui/base/auth-independence.md)
lists. Both runtimes read the builder, so `domain/` is its layer, and the two facts it reads are
declared only in `@ui/base`, where a second declaration in the app would let the link and the loader
that reads it drift apart. The exemption covers that module alone.

<!-- /transitional -->

## What Stays Out of the Domain

A type that names a component's type stays in `features/<domain>/types.ts`. A helper that reads a
fetcher or renders is the feature's; a resolver that calls the api is the server's; a utility with
no feature in it is `lib/`'s.

A constant only the server reads is the server's too. The page sizes a loader asks the api for are
`server/<domain>/constants.ts`, because no component names them; a constant the browser also needs
is a domain contract. The dividing line is the same one the whole tree turns on (which runtime could
load it) rather than how important the value looks.

## A Frontend's GraphQL Documents in `queries/`

In every frontend, a query, mutation or fragment written with `graphql()` lives in
`queries/<domain>.ts`, one file per domain named for it. The folder holds those files, beside a
`README.md` where the application documents its folders with one, and no subfolder. A domain's
documents are few enough to read as one file, and a folder holding a single file is the shape
[Modularization](../../../../code-quality/code-organization/modularization.md) rules out. A
`queries/` file holds documents alone, and the types derived from them, the schemas that read a
response and the functions that run a document live outside it.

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

// Disallowed: the same document declared beside the resolver that runs it, out of the domain's
// reach.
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

The documents have a folder of their own because a typed document is read across its domain. The
resolver in `server/<domain>/` runs it, `domain/<domain>/` derives the loader's data type from its
`ResultOf`, and a feature or a route can name the same type. Declared in `server/`, the document
would be out of the domain's reach, since `domain/` never imports the server tree; declared in
`domain/`, it would sit among the contracts as the one module that is a request rather than a shape.
A folder of its own lets every reader take it without any of them importing another.

That reach sets the folder's imports. Only `domain/`, `server/`, `features/`, the routes and other
`queries/` modules import it, and `lib/` never does, since `lib/` imports nothing the application
declares. A `queries/` module imports packages and other `queries/` modules, nothing else under the
sources root and no Node builtin, so each of its readers can import it without taking on anything
runtime-bound. A consumer imports the concrete module, and `queries/` carries no `index.ts`, while
`larder/no-queries-boundary-crossing`, on in the shared ESLint base, holds both import limits in
every frontend.

### The First Typed Document in a Frontend

A frontend gains the folder with its first typed document, so no application carries an empty one. A
query already written inline converts when a change edits it, never in a sweep, per
[Change Scope](../../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep).
A module in `lib/` that calls the api cannot run a document it may not import, so it moves to
`server/` in the change that converts its query. An application with no `domain/`, `features/` or
`server/` folder yet gains each one the same way, when a module first belongs there.

## `lib/` Is App-Wide, Domain-Free and Runtime-Universal

A module in `lib/` holds what every feature reaches for and none owns, in a form both runtimes can
load. It sits at the bottom of the dependency graph, so it imports nothing else under the sources
root: another `lib` module through the alias, a workspace package that is itself runtime-universal
(`zod`, `@larder/lib`), and nothing more.

A `lib` module imports no `react`, `react-router` or `@ui/base`, reads no `window`, `document` or
`process.env`, and imports no Node builtin, bare or `node:`-prefixed. The Node ban is the one that
surprises people, because a builtin silently breaks the module for the browser bundle even when it
looks environment neutral. `URL`, `URLSearchParams`, `TextEncoder` and `crypto.subtle` exist on both
sides and are used instead:

```typescript
// app/lib/urls/with-search.ts
// Correct: `URLSearchParams` exists in both runtimes, so the module loads on either side.
export const withSearch = (path: string, search: Readonly<Record<string, string>>): string =>
  `${path}?${new URLSearchParams(search).toString()}`;

// Disallowed: the Node builtin reads the same, and breaks the module for the browser bundle.
import { stringify } from 'node:querystring';

export const withSearch = (path: string, search: Readonly<Record<string, string>>): string =>
  `${path}?${stringify(search)}`;
```

A module in `lib/` named for a domain, or marked `.server.ts`, is placement rather than precedent.
New domain logic goes to `domain/`, `features/` or `server/` by the table under
[Two Questions Decide the Folder](#two-questions-decide-the-folder), new app-wide server-only logic
goes to `server/<concern>/`, and a new variable joins `environment.server.ts`.

## `ui/` Is App-Wide, Domain-Free and React-Aware

`lib/`'s ban on `react`, `react-router` and `@ui/base` leaves a gap. A route-handle contract names a
React component type, a slot contract names a `ReactNode`, a UI type guard narrows to one: each is
app-wide and domain-free like a `lib/` module, renders nothing, and is neither a component nor a
hook, yet each imports React. Without a folder of its own, such a module either breaks `lib/`'s rule
or lands in `components/` or `hooks/`, where a reader looking for a contract does not look. `ui/` is
that folder: `lib/`'s React-aware counterpart, free to import what `lib/` may not.

It sits one step above `lib/` in the graph. It imports `lib/`, `config/` and packages, and never
`features/`, `domain/`, `server/` or the routes, so a contract every surface reads stays free of any
one domain; `features/`, `components/` and the routes import it. The name was chosen over `react/`,
which names a library rather than the role.

```typescript
// Correct: a route-handle contract names a React type, so it is ui/'s.
// app/ui/page-header.ts
import type { ComponentType } from 'react';

// Disallowed: the same contract in lib/, which may not import react.
// app/lib/page-header.ts
import type { ComponentType } from 'react';
```

`ui/` never holds a component, a provider or a hook, and so no `.tsx` file. A folder that held them
would be a second `components/` and a second `hooks/`, and a reader could no longer tell from the
folder whether a module renders. A mechanism with a provider and a hook is therefore split by kind:
the contract they share, such as the context object and its types, stays in `ui/`, the provider goes
to `components/providers/`, and the hook goes to `hooks/`.

```text
Correct: the contract in ui/, with its provider in components/ and its hook in hooks/.
  app/ui/order-links.ts
  app/components/providers/OrderLinksProvider.tsx
  app/hooks/use-order-links.ts

Disallowed: the provider and the hook beside the contract in ui/.
  app/ui/order-links/OrderLinksProvider.tsx
  app/ui/order-links/use-order-links.ts
```

A module that would be `lib/`'s but for a React import belongs in `ui/`, never in `lib/` with the
import admitted. The configs under `apps/kitchen/eslint/` refuse a React import in `lib/` and name
`ui/` in the message, but nothing lints what `ui/` itself imports, so this page and the review that
reads it hold that edge.

## Applying the Convention

This page's layout governs new modules and modules already being edited, and it does not reach a
test file: a `*.test.*` or `*.spec.*` file is outside it. A module outside the folder the table
names moves there as
[Change Scope](../../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out, and a move rewrites import paths across the application for no behavior change. A
workspace's own page under [workspaces/](../../../../workspaces/index.md) lists the modules this
rule reaches in that workspace.
