<!-- Generated from .rule-library/code-quality/react-router/route-authentication.md by `yarn rules:build` — edit the library file, never this one. Rule body: 8e09ae48d3a4 -->

# Route Authentication

A gate is a check every request beneath a layout route must pass before it is handled: the session
check, or any check that reads the session, such as a terms attestation.

## A Gate Is the Layout's `middleware`, Never Its Loader
- **A gate is a `middleware` export on the layout route that encloses every route it protects.**
- **A check in the layout's `loader` is not a gate, because four requests reach a route beneath the layout without it running first: a child loader (loaders run in parallel), an action (actions run before loaders), a resource route (a module exporting a loader or an action and no default component runs its own handler alone) and a filtered revalidation (a client navigation's data request can leave the layout's loader out).**
- **A child route never repeats the gate's check in its own loader or action.**
- **A gate is server `middleware`, never `clientMiddleware` alone: a document request or a direct request to a resource route never meets client middleware.**

## The Gated Layout Keeps a Loader
- **The layout carrying the gate exports a `loader`, returning `null` where it has nothing to load.**

## Beneath the Gate, the Session Comes From Context
- **A loader or an action beneath the gate reads the session with `context.get`, never resolving it from the request a second time.**
- **A gate that reads another gate's result is listed after it in the same `middleware` array, or on a route nested beneath it.**

Full rule: .rule-library/code-quality/react-router/route-authentication.md
