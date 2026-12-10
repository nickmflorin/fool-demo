# React Router

This module sets the React Router 8 framework-mode conventions: what a route settles before and
during its first render, and how its route modules, loaders, `middleware` and `ErrorBoundary` export
are written.

## Sections

1. [Route Authentication](./route-authentication.md): An auth gate is server `middleware` on the
   layout it protects, never a check in that layout's loader; loaders and actions beneath it read
   the session from context
2. [Route Error Boundaries](./error-boundaries.md): A route exports an `ErrorBoundary` at the depth
   a failure should be contained to; expected conditions are rendered or returned as a status, never
   thrown
3. [Route Containers](./route-containers.md): A route's containers render with its first response,
   and the boundary that streams a loader's deferred data sits inside them
4. [Loader Waterfalls](./loader-waterfalls.md): A loader's request blocks only the region that
   renders from it, a chain of dependent requests is confined to the smallest region that needs it,
   and a link to another route preloads on intent
5. [Search Param Writes](./search-param-writes.md): How a route declares its search params once with
   nuqs, reads them and its preference cookie in the loader, builds links from the declaration, and
   how an input writes them: one client leaf per input, the functional form, a replace for
   keystroke-level writes, and a pagination reset where the listing changes
6. [Route Component Names](./route-component-names.md): A component a route module declares is named
   for what it renders, never with a `Route` suffix, and takes `Page` where the plain name belongs
   to a component it renders

## Content

Every page in this module is written against a React Router primitive: a route module, a loader, a
route `middleware`, the `ErrorBoundary` export, `Await`, `Link` or `useSearchParams`. The concept
each one serves, where it holds in any React app or is a design decision, has a page of its own
outside this module, and the page here sets only how React Router carries it out.

### What Belongs Here

This module holds the rules that exist because React Router is the router: who may reach a route,
what a route renders while it waits and when it fails, what a loader blocks, and how its search
params are read and written.

### What Does Not

The neighboring subjects in this table have pages of their own:

| Not this                                                    | It goes here instead                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| Which state lives in the URL, a cookie or storage           | [URL-Resolvable State](../../ui/design/url-state.md)                      |
| Keeping the layout steady while a region loads or swaps     | [Layout Stability](../../ui/design/layout-stability/index.md)             |
| Loading, presence and emptiness as separate questions       | [Loading, Presence and Emptiness](../react/loading-presence-emptiness.md) |
| How a component is split into frame, data and interactivity | [Capability Seams](../react/capability-seams.md)                          |
| Which module a chunk rides in, and preloading a lazy panel  | [Bundle Splitting](../react/performance/bundle-splitting.md)              |
