<!-- Generated from .rule-library/code-quality/react/performance/data-fetching-placement.md by `yarn rules:build` — edit the library file, never this one. Rule body: bc37e9b1d789 -->

# Fetch in Loaders; Query on Interaction With `useSWR`; Mutate and Poll With `useFetcher`

- **Load data needed to render in the route's `loader`.**
- **Load the data a user interaction asks for on the client, with `useSWR`, from a resource route**, as _A Query an Interaction Starts_ sets out.
- **Send a mutation through a route action, with a `Form` or `useFetcher`, and read page data queried on page load with `useFetcher`**, which participates in revalidation.
- **Never read with `useFetcher` the data a dialog, a popover or another surface does not need until it is open and visible.**
- **Never hand-roll `fetch` inside a `useEffect`**: it forfeits revalidation and error handling, and starts a client-side waterfall only after hydration.

## A Query an Interaction Starts
- **The query loads its data on the client, with `useSWR`, from a resource route.**
- **The read goes through the app's typed resource client, never through `fetch`.**
- **A hook named for the read owns the `useSWR` call**, and a component calls the hook.

### The Declarative Read
- **The hook takes an enabled flag, and passes `useSWR` a `null` key until the data is wanted.**
- **The key is built from the interaction's state**, such as the surface's open flag or the typed term, so a change of that state starts the read.
- **No event handler calls an imperative `load()`**, a `fetcher.load()` in `onOpenChange` included.
- **No effect calls `fetcher.load()` either.**

### The Shared Cache Key
- **A read has one key, declared once in the module of the hook that owns the read.**
- **A key that carries an argument is a tuple of the read's name and the argument**, such as `['order-search', term]`.
- **Every consumer of the read calls that hook**, so all of them share one cache entry, and reads that start together are one request.
- **A value several surfaces need is one read**, per `docs/wiki/practices/code-quality/async-concurrency.md`: no consumer reads it again under a key of its own.

### The Resource Route
- **The resource route computes the answer on the server, and the answer's values reach the component as sent**, per `docs/wiki/practices/architecture/server-first.md`.
- **One interaction's query is one request to one resource route.**
- **The hook derives no fact from the answer, and filters and joins nothing.**

Full rule: .rule-library/code-quality/react/performance/data-fetching-placement.md
