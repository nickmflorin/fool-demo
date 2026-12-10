<!-- Generated from .rule-library/monorepo/structure/packages/ui/contract.md by `yarn rules:build` — edit the library file, never this one. Rule body: b0be8d5e54e2 -->

# UI Packages

A **UI package** is a component library or micro-frontend other workspaces render. It is a package,
so it never stands alone, and `docs/wiki/practices/monorepo/structure/packages/index.md` carries
what that settles. How it splits its sources is
`docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`, which it shares with every
frontend.

What a UI package changes about the shape every workspace carries:

- **A UI package's `tsconfig.json` extends `@tooling/tsconfig/tsconfig.react-app.json`, and a compiled one adds an emit config over `src/`.**
- **A UI package's sources root is `src/`.**
- **A compiled UI package declares `compile`, a just-in-time one declares none, and no UI package declares `build`.**
- **A UI package declares no deployment, because it reaches production inside whatever renders it.**

## A UI Package Is Just-in-Time or Compiled
- **A UI package is one of the two delivery models `docs/wiki/practices/monorepo/structure/packages/contract.md` defines, declared as `workspace.delivery` in its manifest and held by that rule to the scripts and `exports` in the table above.**
- **Just-in-time is the one to reach for unless a consumer outside a bundler needs the package.**
- **A compiled UI package follows the emit contract in `docs/wiki/practices/monorepo/structure/packages/reusable/contract.md`.**
- **A just-in-time UI package points its `exports` into `src/`, because every application that renders it compiles it with its own bundler.**
- **A just-in-time UI package declares `sideEffects` where its modules have them: a bundler told a package is side-effect-free drops its stylesheet imports as unused, and the components arrive unstyled.**

## No Root Entry Point
- **The `exports` map declares one subpath per module or per domain and no `.` entry, so a consumer cannot import through a barrel even by accident** (`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`).
- **A domain is exported once, as `./features/<domain>`,** which `docs/wiki/practices/monorepo/structure/ui-workspaces/features.md` states.

## UI Packages Form a Star Around `@ui/base`
- **`@ui/base` is the hub: it depends on no other UI package, and every other UI package depends on it.**
- **Every other UI package is a satellite, which exists for the runtime libraries the hub may not take (a router, an i18n runtime).**
- **A satellite depends on the hub, those libraries and no other UI package.**
- **A frontend depends on the hub and on whichever satellites it needs.**
- **The edges are `@ui/base` → one satellite → a frontend, and never satellite → satellite.**
- **Libraries that need each other share one satellite: a locale-prefixed link needs the router and an i18n runtime, so one satellite holds both.**
- **The hub lists `subtype:ui` beside `subtype:frontend`, and a satellite lists `subtype:frontend` alone.**

## A Satellite Holds the Mechanical Half Only
- **A satellite holds what cannot be written without its dependency: the hook that reads the router, the wrapper that hands what the router knew to a `@ui/base` component as props, the server helper that builds a redirect.**
- **The markup, the styling, the copy slots and the component the reader sees live in `@ui/base`.**
- **A module in a satellite renders a `@ui/base` component with the values its dependency supplied, declares no class list and no element of its own beyond that render, and is as short as its dependency allows.**
- **The test is deletion: remove the dependency's import from the module, and whatever still compiles and is worth keeping belonged in `@ui/base`.**

## A UI Package Cannot See the Window
- **A component in a UI package reads the box it was handed, never the viewport,** as `docs/wiki/practices/monorepo/structure/packages/zones-of-responsibility.md` binds it.
- **A component that changes shape with its width does so through a container query on a container it declares itself, and sizes that container in its own stylesheet.**

Full rule: .rule-library/monorepo/structure/packages/ui/contract.md
