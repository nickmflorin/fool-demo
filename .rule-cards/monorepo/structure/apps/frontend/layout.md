<!-- Generated from .rule-library/monorepo/structure/apps/frontend/layout.md by `yarn rules:build` — edit the library file, never this one. Rule body: d71ce92e91a9 -->

# Frontend Source Layout

Where a module lives in a frontend's sources is decided by two questions, asked in this order: **is
it about one domain**, and **which runtime loads it** (the server, the browser, or both).

`components/`, `features/` and `lib/` mean what they mean in a UI package, per
`docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`. This rule adds `domain/`,
`resources/`, `server/` and `ui/`, the four folders only an application needs.

- **A domain-free module loadable on both sides (localization, form readers) lives in `lib/<module>/`.**
- **A domain-free, React-aware module that is neither a component nor a hook (route-handle types) lives in `ui/<module>.ts`.**
- **One domain's contracts both sides read (types, schemas, params, constants) live in `domain/<domain>/`.**
- **One domain's UI (components, hooks, context, frontend-only helpers, UI types) lives in `features/<domain>/{components,hooks}/`, `context.ts`, `util.ts` and `types.ts`.**
- **One domain's server-only logic (loaders' resolvers, action handlers) lives in `server/<domain>/`.**
- **One domain's GraphQL documents live in `queries/<domain>.ts`**, per "A Frontend's GraphQL Documents in `queries/`" below.
- **App-wide, server-only code (auth, the api client, csrf) lives in `server/<concern>/`.**
- **The browser's client for the app's own resource routes (one typed method per route) lives in `resources/`.**
- **The environment (every variable's declaration, exported uninitialized) lives in `environment.server.ts`, at the root of the sources root.**

## `domain/` and `server/` Mirror `features/` by Name
- **A domain keeps one name across `features/<domain>/`, `domain/<domain>/` and `server/<domain>/`, and that name is the top-level feature's.**
- **A sub-feature, a feature held in its parent's `features/` folder per `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`, never gets a top-level folder of its own in `domain/` or `server/`.**
- **A sub-feature's contracts and server-only half, where it has any, sit in a folder of the sub-feature's name inside its parent's: `domain/<domain>/<sub-feature>/` and `server/<domain>/<sub-feature>/`.**
- **A sub-feature whose contracts, or whose server-only half, fit one module keeps that module in its parent's folder, and gets a folder of its own there once it has a second.**
- **A top-level folder in `domain/` or `server/` named for a subject that is a sub-feature in `features/` is legacy placement, and merges into its parent's folder when a change edits it.**

## The Direction Is One-Way
- **`lib` imports nothing else under the sources root.**
- **`ui` imports `lib` and `config`, and never `features`, `domain` or `server`.**
- **`queries` imports packages and other `queries` modules and nothing else under the sources root.**
- **`domain` imports `lib`, `config`, `domain` and `queries`.**
- **`features` and `server` each import `domain`, `config`, `lib` and `queries`, and neither imports the other; `features` and `components` import `ui` too.**
- **`resources` imports `lib`, `config`, `domain` and packages, and never `features`, `server` or `components`; `features` imports it.**
- **`components` never imports `features`.**
- **No folder but `domain`, `server`, `features`, `queries` and the routes imports `queries`.**
- **The routes import all of them.**
- **`config`, the application's page registry, is read by every layer except `lib`, which stays free of anything the application declares.**
- **`environment.server.ts` is read by `server`, the routes and the server entry, and never by `features`, `domain` or `lib`.**

## `config/` Declares Pages and Renders Nothing
- **`config/` declares the application's pages, and every layer but `lib` reads it.**
- **Under the sources root, `config/` imports from `lib/` and from nothing else, never from `components/`, `features/`, `domain/`, `server/` or the routes.**
- **From a package, `config/` may import something React-shaped (a type such as `ReactNode`, a value such as `Fragment`, an icon component) and hold it as data for the layer that renders the navigation.**
- **`config/` renders none of it: no JSX, and no component declared in `config/`.**

## `domain/<domain>/` Holds What Both Runtimes Read
- **A domain module holds one business concept's contracts (its types, schemas, URL params, constants and pure rules), declared once for both runtimes.**
- **A module here is placed by where it _could_ load, never by where it is imported today: a shape a loader produces and a component renders is a domain contract even while only one side reads it.**
- **A record, a loader-data or action-data shape or a wire type lives in `domain/<module>/types.ts`.**
- **The zod schema a loader proves a payload against lives in `domain/<module>/schemas.ts`.**
- **A search-param declaration loaders, links and predicates share, and a page size, a limit or an identifier both runtimes use, live in `domain/<module>/<capability>.ts`.**
- **A domain module imports from `domain/`, `lib/`, `config/` and `queries/`, and from nowhere else under the sources root.**
- **Apart from `config/`, a domain module imports nothing runtime-bound: no `react`, `react-router` or `@ui/base`, no `window` or `process.env`, no Node builtin, and no value import of a `.server` or `.client` module wherever it lives.**
- **The type import of a `.server` module that `docs/wiki/practices/monorepo/structure/apps/frontend/react-router.md` allows is the exception.**
- **The kitchen's `domain/auth/account-actions.ts` is exempt from the ban on `@ui/base`**: it imports the login contract (`RETURN_TO_PARAM` and the `KcAction` type) from `@ui/base/auth` and `@ui/base/auth/server`, which `docs/wiki/practices/workspaces/ui/base/auth-independence.md` lists.
- **The exemption covers that module alone.**
- **A consumer imports the concrete module (`~/domain/larder/types`), never the barrel (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`), which `docs/wiki/practices/code-quality/code-organization/barrels.md` reserves for declaring the API.**
- **`server/<domain>/` and `features/<domain>/` both read their contract from `domain/<domain>/`; a server module never imports `features/<domain>/`.**

## What Stays Out of the Domain
- **A type that names a component's type stays in `features/<domain>/types.ts`.**
- **A helper that reads a fetcher or renders is the feature's; a resolver that calls the api is the server's; a utility with no feature in it is `lib/`'s.**
- **A constant only the server reads is the server's too: the page sizes a loader asks the api for are `server/<domain>/constants.ts`, and a constant the browser also needs is a domain contract.**

## A Frontend's GraphQL Documents in `queries/`
- **A query, mutation or fragment written with `graphql()` lives in `queries/<domain>.ts`, one file per domain named for it.**
- **A `queries/` file holds GraphQL documents alone.**
- **Only `domain/`, `server/`, `features/`, the routes and other `queries/` modules import `queries/`, and `lib/` never does.**
- **A `queries/` module imports packages and other `queries/` modules, nothing else under the sources root, and no Node builtin.**
- **A consumer imports the concrete module, and `queries/` carries no `index.ts`.**

### The First Typed Document in a Frontend
- **A frontend gains `queries/` with its first typed document, and no application carries an empty one.**
- **An existing inline query converts when a change edits it, never in a sweep.**
- **A module in `lib/` that calls the api moves to `server/` in the change that converts its query**, because `lib/` never imports `queries/`.

## `lib/` Is App-Wide, Domain-Free and Runtime-Universal
- **A module in `lib/` holds what every feature reaches for and none owns, in a form both runtimes can load.**
- **A `lib/` module imports another `lib` module through the alias, a workspace package that is itself runtime-universal (`zod`, `@larder/lib`), and nothing else under the sources root.**
- **A `lib/` module imports no `react`, `react-router` or `@ui/base`.**
- **A `lib/` module reads no `window`, `document` or `process.env`.**
- **A `lib/` module imports no Node builtin, bare or `node:`-prefixed.**
- **A module in `lib/` named for a domain, or marked `.server.ts`, is placement rather than precedent.**
- **New domain logic goes to `domain/`, `features/` or `server/` by the table above, new app-wide server-only logic goes to `server/<concern>/`, and a new variable joins `environment.server.ts`.**

## `ui/` Is App-Wide, Domain-Free and React-Aware
- **A module in `ui/` is `lib/`'s React-aware counterpart: app-wide and domain-free like `lib/`, but free to import `react`, `react-router` and `@ui/base`, which `lib/` may not.**
- **It holds what renders nothing and is neither a component nor a hook**: a route-handle contract and its resolvers, a slot contract, a context object, a UI type guard.
- **`ui/` never holds a component, a provider or a hook, and no `.tsx` file.**
- **It imports `lib/`, `config/` and packages, and never `features/`, `domain/`, `server/` or the routes.**
- **A module that would be `lib/`'s but for a React import belongs here, never in `lib/` with the import admitted.**

## Applying the Convention
- **A module outside the folder the table names moves there when a change edits it, and the move rewrites import paths across the application for no behavior change.**

Full rule: .rule-library/monorepo/structure/apps/frontend/layout.md
