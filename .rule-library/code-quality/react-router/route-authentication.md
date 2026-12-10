---
description:
  'An auth gate is server middleware on the layout route it protects, never a check in the loader of
  that layout; loaders and actions beneath it read the session the gate publishes, never resolving
  it again'
paths:
  - '**/routes/**/*.<typescript>'
select:
  acts: ['plan', 'design-document']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications: ['security.auth', 'architecture.react-router']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react-router/route-authentication.md -->

# Route Authentication

A gate is a check every request beneath a layout route must pass before it is handled: the session
check, or any check that reads the session, such as a terms attestation.

## A Gate Is the Layout's `middleware`, Never Its Loader

- **A gate is a `middleware` export on the layout route that encloses every route it protects.**
- **A check in the layout's `loader` is not a gate, because four requests reach a route beneath the
  layout without it running first: a child loader (loaders run in parallel), an action (actions run
  before loaders), a resource route (a module exporting a loader or an action and no default
  component runs its own handler alone) and a filtered revalidation (a client navigation's data
  request can leave the layout's loader out).**
- **A child route never repeats the gate's check in its own loader or action.**
- **A gate is server `middleware`, never `clientMiddleware` alone: a document request or a direct
  request to a resource route never meets client middleware.**

```typescript
// app/server/auth/middleware.server.ts — invented, declared here for the example.
export const SessionContext = createContext<Session>();

/**
 * Resolves the request's session once, redirecting to sign-in when there is none.
 */
export const authMiddleware: MiddlewareFunction<Response> = async ({ context, request }, next) => {
  const session = await resolveSession(request);
  if (session === null) {
    throw redirect('/sign-in');
  }
  context.set(SessionContext, session);
  return next();
};
```

```typescript
// app/routes/_protected.tsx
// Disallowed: the check runs beside the child loaders rather than before them, and never runs for
// an action's mutation or for a resource route beneath the layout.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const session = await resolveSession(request);
  if (session === null) {
    throw redirect('/sign-in');
  }
  return { user: session.user };
};

// Correct: the gate completes before any loader or action beneath the layout starts, for every
// request, resource routes included.
export const middleware: Route.MiddlewareFunction[] = [authMiddleware];

export const loader = ({ context }: Route.LoaderArgs) => ({
  user: context.get(SessionContext).user,
});
```

## The Gated Layout Keeps a Loader

- **The layout carrying the gate exports a `loader`, returning `null` where it has nothing to
  load.** The loader forces a server request on every navigation involving the layout, and server
  middleware runs on a client-side navigation only when that navigation makes a server request.

```typescript
// app/routes/_protected.tsx
// Disallowed: with no loader on the layout, a client-side navigation to a child with no loader of
// its own makes no server request, and the gate never runs.
export const middleware: Route.MiddlewareFunction[] = [authMiddleware];

// Correct: the loader forces a server request on every client-side navigation involving the
// layout, so the gate runs on each one.
export const middleware: Route.MiddlewareFunction[] = [authMiddleware];

export const loader = () => null;
```

## Beneath the Gate, the Session Comes From Context

- **A loader or an action beneath the gate reads the session with `context.get`, never resolving it
  from the request a second time.**
- **A gate that reads another gate's result is listed after it in the same `middleware` array, or on
  a route nested beneath it.** Middleware runs in array order, parent before child.

```typescript
// app/routes/_protected.goals.tsx
// Disallowed: the action resolves the session again, repeating the gate's round trip and acting on
// a session other than the one the gate admitted the request on.
export const action = async ({ request }: Route.ActionArgs) => {
  const session = await resolveSession(request);
  return saveGoal(request, session?.user.id);
};

// Correct: the action reads the session the gate published for this request.
export const action = async ({ context, request }: Route.ActionArgs) => {
  const { user } = context.get(SessionContext);
  return saveGoal(request, user.id);
};
```

```typescript
// app/routes/_protected.tsx
// Disallowed: the attestation gate runs first, before the session it reads has been set.
export const middleware: Route.MiddlewareFunction[] = [termsMiddleware, authMiddleware];

// Correct: the session gate publishes the session, and the attestation gate after it reads it.
export const middleware: Route.MiddlewareFunction[] = [authMiddleware, termsMiddleware];
```
