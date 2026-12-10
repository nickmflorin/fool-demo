---
description:
  '@ui/base holds no auth code, exports no auth subpath and declares no dependency for auth;
  sign-in, session, cookie and identity-provider code lives in the frontend that needs it or in a
  package other than @ui/base'
paths:
  - 'ui/base/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/ui/base/auth-independence.md -->

# The Shared UI Package Holds No Auth Code

- **No module under `ui/base/` holds auth code**: signing a user in or out, the identity provider's
  redirects and actions, a session, its tokens and their renewal, the cookies that carry them, and
  the middleware and routes that guard a request.
- **`ui/base/package.json` exports no auth subpath and declares no dependency that only auth code
  needs.**
- **Auth code is written in the frontend that needs it, or in a package other than `@ui/base`.** In
  a frontend, server-only auth code sits in `server/auth/` and what both runtimes read sits in
  `domain/auth/`, per `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **A `@ui/base` component that shows something about the signed-in user takes it as props it
  declares itself**, such as the fields it renders and the action a button posts to, and imports no
  auth type.

## No Auth Module Joins the Shared Package

```tsx
// Disallowed, in ui/base/src/components/account/AccountBadge.tsx: the badge names the session's
// user type, so the package's surface follows whatever the auth code returns.
import type { AuthUser } from '../../auth/server';

export interface AccountBadgeProps {
  readonly user: AuthUser;
}

// Correct, in the same file: the badge declares the fields it renders, and the frontend maps its
// session onto them.
export interface AccountBadgeUser {
  readonly displayName: string;
  readonly email?: string;
}

export interface AccountBadgeProps {
  readonly user: AccountBadgeUser;
}
```

```text
Disallowed: a new auth module in the shared package, behind its auth subpath.
  ui/base/src/auth/server/sign-out.ts

Correct: the frontend that signs users in holds it, in its app-wide server-only folder.
  apps/storefront/app/server/auth/sign-out.server.ts
```

## What Still Carries Auth Code

<!-- transitional: ui-base-auth-independence
     refresh: a module named here leaves @ui/base, or an auth subpath leaves its exports
     expires: @ui/base holds no auth module and its manifest exports no auth subpath
     then: delete this section -->

> **Transitional.** The modules and exports below still carry auth code, and each is legacy awaiting
> extraction rather than precedent.

`ui/base/package.json` exports `./auth` and `./auth/server`, and declares no dependency that only
auth code needs. These modules hold auth code:

- `src/auth/constants.ts`, `src/auth/login-error.ts` and `src/auth/index.ts`, behind `./auth`
- `src/auth/server/aia.ts`, `cookies.ts`, `middleware.ts`, `redirect.ts`, `renewal.ts`, `routes.ts`,
  `server.ts` and `index.ts`, behind `./auth/server`

Three requirements hold the list until it empties:

- **No new module, export or dependency joins the list.**
- **A listed module leaves when a change already edits it, never in a sweep**, for the frontend that
  needs it or a package other than `@ui/base`.
- **The specs under `tests/auth/server/` leave with the modules they cover**, and the two
  `src/components/layout/tests/user-menu*.test.tsx` specs stop importing `AuthUser` once
  `src/auth/server/server.ts` leaves.

One frontend module reads the listed subpaths from a folder that otherwise imports no UI package:

- **The kitchen's `app/domain/auth/account-actions.ts` imports `./auth` and `./auth/server` under
  the exemption `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` gives it, and the
  exemption ends when those subpaths leave `@ui/base`.**

<!-- /transitional -->

## Applying the Convention

- **No lint reports auth code in `ui/base/`, so review holds this rule.**
- `yarn docs:transitional:check` reports the region above once its condition arrives.
