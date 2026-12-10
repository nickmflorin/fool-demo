<!-- Rule-sync: 8e09ae48d3a4 -->

# Route Authentication

This page decides where a route's authentication gate runs, and how the routes beneath it read the
session the gate establishes.

## Content

A gate is a check every request beneath a layout route must pass before it is handled. The session
check is the first, and any check that reads the session, such as a terms attestation, is a gate of
the same kind.

The obvious home for a gate is the layout's loader, since the layout already encloses every route
the gate protects, and that home leaves holes. React Router treats a loader as one handler among
several rather than as a step every request passes through: loaders run in parallel, actions run
before them, and a resource route, a route module with no default component, runs nothing but its
own handler. A gate in a loader therefore covers the requests that happen to run that loader, and
the requests that mutate are among the ones it misses. Route `middleware` is the one export React
Router runs, in order, before any loader or action beneath it, which is what a gate needs.

### What Belongs Here

This page sets where a gate is declared, why the layout carrying it keeps a loader, and how the
loaders, actions and gates beneath it read the session.

### What Does Not

Two neighboring subjects have pages of their own:

- **Where a loader's dependent requests sit, given that loaders run in parallel**:
  [Loader Waterfalls](./loader-waterfalls.md)
- **How a route presents a status it throws, such as a session that could not be established**:
  [Error Boundaries](./error-boundaries.md)

## A Gate Is the Layout's `middleware`, Never Its Loader

A gate is a `middleware` export on the layout route that encloses every route it protects. A check
in that layout's `loader` looks equivalent and is not, because four kinds of request reach a route
beneath the layout without the check having run first:

1. **A child loader**: matched loaders run in parallel, so a child loader starts before the layout's
   check or token refresh completes, and fetches with whatever session the request arrived carrying
2. **An action**: actions run before loaders, so a submission has already mutated by the time the
   layout's loader runs, and a submission whose revalidation is skipped runs no loader at all
3. **A resource route**: a route module that exports a loader or an action and no default component
   runs its own handler alone, so the layout's loader never runs for it
4. **A filtered revalidation**: a client navigation's data request names only the loaders it needs,
   and can leave the layout's out

Actions and resource routes are the costly gaps. Every mutation a protected section offers is an
action or a resource route, so a loader gate guards the pages that display data and leaves the
handlers that change it open.

Middleware covers all four kinds of request. React Router runs it as a nested chain, parent before
child, and calls the loaders or the action only from the innermost `next()`, so nothing beneath the
layout starts until the gate has passed the request on:

```typescript
// app/server/auth/middleware.server.ts: invented, declared here for the example.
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

One layout carries the gate for every route beneath it. A child route repeating the check in its own
loader or action adds a second copy that drifts from the first, and protects nothing the layout's
middleware does not already protect.

The gate is server `middleware`. `clientMiddleware` runs in the browser during client-side
navigations, so a document request (the full page load a browser makes for a URL), or a request made
straight to a resource route's URL, never meets it; a client gate can shape what a signed-out
visitor sees, and it cannot stand in for the server one.

## The Gated Layout Keeps a Loader

The layout carrying the gate exports a `loader`, and one that returns `null` is enough where the
layout has nothing to load. React Router runs server middleware on a client-side navigation only
when that navigation makes a request to the server, so that a navigation needing no data costs no
round trip. A protected layout with no loader, above a child with no loader, therefore lets a
navigation into the child happen without the gate. The React Router middleware guide prescribes the
loader as the way to force a server request on every navigation involving the route.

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

The gate resolves the session once per request and publishes it on the router context, the
per-request store React Router hands to every middleware, loader and action. A loader or an action
beneath it reads that value with `context.get` and never resolves the session from the request
again. A second resolution repeats, in every handler that does it, the round trip the gate already
made for the request, and it gives the handler a session of its own, which can differ from the one
the gate admitted the request on.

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

### A Gate That Reads the Session Runs After the Gate That Sets It

Middleware runs in array order within a route, and a parent route's middleware runs before a
child's. A gate that reads another gate's result, such as an attestation gate reading the session,
is listed after the gate that sets it, or declared on a route nested beneath it. Listed first, it
reads the context before anything has been written to it. An attestation gate that redirects a user
who has not accepted the current terms reads the session from the router context, so it depends on
the session gate having run before it:

```typescript
// app/server/auth/middleware.server.ts: invented, declared here for the example.
/**
 * Redirects a signed-in user who has not accepted the current terms to the page that asks for them.
 */
export const termsMiddleware: MiddlewareFunction<Response> = ({ context }, next) => {
  const { user } = context.get(SessionContext);
  if (!user.hasAcceptedTerms) {
    throw redirect('/terms');
  }
  return next();
};
```

```typescript
// app/routes/_protected.tsx
// Disallowed: the attestation gate runs first, before the session it reads has been set.
export const middleware: Route.MiddlewareFunction[] = [termsMiddleware, authMiddleware];

// Correct: the session gate publishes the session, and the attestation gate after it reads it.
export const middleware: Route.MiddlewareFunction[] = [authMiddleware, termsMiddleware];
```
