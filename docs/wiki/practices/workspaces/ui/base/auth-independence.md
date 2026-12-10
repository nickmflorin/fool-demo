<!-- Rule-sync: d3fa07cd1a54 -->

# The Shared UI Package Holds No Auth Code

This page argues why `@ui/base` holds no auth code, exports no auth subpath and declares no
dependency for auth, where auth code goes instead, and which modules still carry it.

## Content

`@ui/base` is compiled from source by every frontend, so what it holds is what each of them
compiles, whether or not that frontend signs anyone in. Auth is a decision each application makes
for itself: which identity provider it trusts, which cookies carry its session, how long a token
lives and where a request goes when the session has lapsed. A component package that answers those
questions answers them for every consumer at once, which
[Zones of Responsibility](../../../monorepo/structure/packages/zones-of-responsibility.md) rules out
for any value the consumer must also know.

The cost is concrete. Auth code is server code: it reads cookies, calls the identity provider and
guards requests, so it brings the router's middleware, a server runtime and secrets handling into a
package whose job is to render. Its specs test token renewal and open-redirect payloads beside the
specs of a button, and a change to the session's shape becomes a change to the shared package that
every frontend picks up. Keeping auth out keeps `@ui/base` a package that renders what it is handed.

So no module under `ui/base/` holds auth code (signing a user in or out, the identity provider's
redirects and actions, a session, its tokens and their renewal, the cookies that carry them, and the
middleware and routes that guard a request), and `ui/base/package.json` exports no auth subpath and
declares no dependency that only auth code needs. Auth code is written in the frontend that needs
it, or in a package other than `@ui/base`. In a frontend, server-only auth code sits in
`server/auth/` and what both runtimes read sits in `domain/auth/`, as
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md) places them.

### A Component Takes the User as Props

The package can still render what the signed-in user sees. The dividing line is the type: a
component declares the fields it renders and the actions it offers, and the frontend maps its
session onto them. A component that imports the session's user type has tied the package's surface
to the auth code, so a field the auth code adds or renames reaches every consumer of the component:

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

### A New Auth Module Goes to the Frontend

A module that would join the package's auth folder is written where the session it serves lives, in
the frontend that signs users in:

```text
Disallowed: a new auth module in the shared package, behind its auth subpath.
  ui/base/src/auth/server/sign-out.ts

Correct: the frontend that signs users in holds it, in its app-wide server-only folder.
  apps/storefront/app/server/auth/sign-out.server.ts
```

### What Still Carries Auth Code

<!-- transitional: ui-base-auth-independence
     refresh: a module named here leaves @ui/base, or an auth subpath leaves its exports
     expires: @ui/base holds no auth module and its manifest exports no auth subpath
     then: delete this section -->

> **Transitional.** The modules and exports below still carry auth code, and each is legacy awaiting
> extraction rather than precedent.

`ui/base/package.json` exports `./auth` and `./auth/server`, and declares no dependency that only
auth code needs. These modules hold auth code:

- **`./auth`**: `src/auth/constants.ts`, `src/auth/login-error.ts` and `src/auth/index.ts`
- **`./auth/server`**: `src/auth/server/aia.ts`, `cookies.ts`, `middleware.ts`, `redirect.ts`,
  `renewal.ts`, `routes.ts`, `server.ts` and `index.ts`

No new module, export or dependency joins the list. Each listed module leaves for the frontend that
needs it, or a package other than `@ui/base`, when a change already edits it and never in a sweep,
as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out. The specs under `tests/auth/server/` leave with the modules they cover, and the two
`src/components/layout/tests/user-menu*.test.tsx` specs stop importing `AuthUser` once
`src/auth/server/server.ts` leaves.

One frontend module reads the listed subpaths from a folder that otherwise imports no UI package.
The kitchen's `app/domain/auth/account-actions.ts` builds the login link that starts an account
action, and both runtimes read it, so it belongs in `domain/`. It reads the link's parameter name
and the type of the actions the login loader forwards from `./auth` and `./auth/server`, because
restating either would let the link and the loader drift apart.
[Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md) therefore exempts that
one module from the domain folder's ban on `@ui/base`, and the exemption ends when those subpaths
leave the package.

<!-- /transitional -->

### Applying the Convention

The convention governs every new module and every module already being edited. No lint reports auth
code in `ui/base/`, because auth is a subject rather than an import a rule could match, so review
holds the rule. `yarn docs:transitional:check` reports the transitional region on this page once its
condition arrives.
