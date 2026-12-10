<!-- Generated from .rule-library/monorepo/structure/apps/frontend/react-router.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1ea7b12250af -->

# React Router Frontends

A workspace whose manifest declares `@react-router/dev` is in React Router's framework mode, and
this rule binds it and nothing else. The auth theme does not declare it, because Themekit dictates
its layout. Where every other module goes is
`docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`, which binds a frontend whatever
framework it uses.

## The Sources Root Is `app/`
- **React Router resolves `root.tsx`, `routes.ts` and every route module from `app/`, so a React Router frontend roots its sources there rather than at `src/`.**

## A `.server` Suffix Marks a Module the Browser Must Not Load
- **A module under `server/` takes `.server.ts` only when loading it in the browser would break or leak: it reads `process.env`, holds a secret, calls the api with the session cookie, or uses a Node API.**
- **A module of plain values or pure functions takes no suffix.**

## A `.server` Module Never Sits Inside `features/`
- **A `.server.ts` or `.server.tsx` file never sits under `features/`, whatever it contains.**
- **A feature never imports from `server/` in either form, and never imports a `.server` module by value wherever it lives.**
- **A type import of a `.server` module outside `server/` is allowed, because it is erased before the browser sees it.**
- **Such an import marks a type that belongs in `domain/<domain>/`, which moves there when a change edits it.**
- **`tests/` folders and colocated specs are exempt, because a spec mocks whatever the component under test loads.**
- **A React Router workspace whose config carries no equivalent is held to the same boundary by this rule.**

Full rule: .rule-library/monorepo/structure/apps/frontend/react-router.md
