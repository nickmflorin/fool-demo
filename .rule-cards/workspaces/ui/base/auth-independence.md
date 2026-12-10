<!-- Generated from .rule-library/workspaces/ui/base/auth-independence.md by `yarn rules:build` — edit the library file, never this one. Rule body: d3fa07cd1a54 -->

# The Shared UI Package Holds No Auth Code

- **No module under `ui/base/` holds auth code**: signing a user in or out, the identity provider's redirects and actions, a session, its tokens and their renewal, the cookies that carry them, and the middleware and routes that guard a request.
- **`ui/base/package.json` exports no auth subpath and declares no dependency that only auth code needs.**
- **Auth code is written in the frontend that needs it, or in a package other than `@ui/base`.**
- **A `@ui/base` component that shows something about the signed-in user takes it as props it declares itself**, such as the fields it renders and the action a button posts to, and imports no auth type.

## What Still Carries Auth Code
- **No new module, export or dependency joins the list.**
- **A listed module leaves when a change already edits it, never in a sweep**, for the frontend that needs it or a package other than `@ui/base`.
- **The specs under `tests/auth/server/` leave with the modules they cover**, and the two `src/components/layout/tests/user-menu*.test.tsx` specs stop importing `AuthUser` once `src/auth/server/server.ts` leaves.
- **The kitchen's `app/domain/auth/account-actions.ts` imports `./auth` and `./auth/server` under the exemption `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` gives it, and the exemption ends when those subpaths leave `@ui/base`.**

## Applying the Convention
- **No lint reports auth code in `ui/base/`, so review holds this rule.**

Full rule: .rule-library/workspaces/ui/base/auth-independence.md
