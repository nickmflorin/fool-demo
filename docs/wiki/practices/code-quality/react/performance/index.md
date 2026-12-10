# Performance

This module sets the part of React performance that bites in this stack, React Router 8 with
server-side rendering (SSR), React 19 and Vite: what a route ships to the browser, and what it
serializes and shares on the server.

## Sections

1. [Barrel Imports](./barrel-imports.md): An app's client code and a package's consumers import
   concrete module paths, never a barrel
2. [Lazy Loaded Components](./lazy-loaded-components.md): A route module needs no `lazy()`, and code
   deferred inside a route loads through `lazy()` behind `Suspense`, mapping the named export
3. [Bundle Splitting](./bundle-splitting.md): Anything invisible at first paint loads lazily, a
   floating panel sits in its own file and is preloaded on intent, and nothing small or visible is
   split
4. [Client Only Components](./client-only-components.md): A component that cannot render on the
   server goes in a `.client.tsx` module, never suppressed at each call site
5. [Loader Payloads](./loader-payloads.md): A loader returns the fields its route renders, never a
   whole record
6. [Data Fetching Placement](./data-fetching-placement.md): Data a route renders is loaded in its
   loader, a query an interaction starts loads on the client through a keyed `useSWR` read of a
   resource route, `useFetcher` carries mutations and page data queried on page load, and nothing is
   fetched in an effect
7. [Server Module State](./server-module-state.md): Request-scoped data is never staged in mutable
   module-level state on the server

## Content

The first four pages decide what reaches the browser's bundle, and the last three what crosses the
server's boundary on every request.

### What Belongs Here

This module sets the rules about the bundle a route ships, the payload its loader serializes, and
the state a server module may hold between requests.

### What Does Not

Three neighboring subjects have pages of their own:

- **Render cost inside a component**: [Re-renders](../re-renders/index.md)
- **Which region a request blocks**: [Loader Waterfalls](../../react-router/loader-waterfalls.md)
- **Sequencing the awaits in a loader, an action or a service**:
  [Async Concurrency](../../async-concurrency.md)
