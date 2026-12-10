<!-- Rule-sync: 3bcabfad22fa -->

# Loader Waterfalls

This page decides which region a request is allowed to block.

## Content

[Async Concurrency](../async-concurrency.md) owns `Promise.all` in a loader, and
[Loader Payloads](../react/performance/loader-payloads.md) owns the server-side rendering (SSR)
serialization boundary. Those pages answer "how do I run two requests at once".

The mechanics those pages own leave a placement question open, and placement is where the latency
actually goes. Two requests correctly wrapped in `Promise.all` still block the whole page if the
loader that issues them sits three segments too high. This page is the placement half.

### What Belongs Here

This page sets the blocking scope of a request, where a dependent chain lives, why chains never run
on the client, and how a link preloads the route it points at. The rule does not reach a test file:
a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **Running independent requests together**: [Async Concurrency](../async-concurrency.md)
- **Which module a chunk rides in**: [Bundle Splitting](../react/performance/bundle-splitting.md)
- **What the reader sees while a deferred region resolves**:
  [Loading, Presence and Emptiness](../react/loading-presence-emptiness.md)

## A Fetch Gates Only the Content That Renders From It

The blocking scope of a request is exactly the subtree behind it. An `await` above bystander content
is misplaced, and the repair is to return the promise unresolved and let a boundary deeper in the
tree wait on it.

```typescript
// Disallowed: the suggestions are awaited with the grid's data, so the whole page waits on a panel
// that renders below the fold.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const [larder, roster, suggestions] = await Promise.all([
    loadItems(request),
    loadMyRoster(request),
    loadSuggestions(request),
  ]);
  return { larder, roster, suggestions };
};

// Correct: the grid's data is awaited because the grid cannot render without it; the suggestion
// panel's promise carries a branch handler and is returned unresolved, so it never delays the
// first paint.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const suggestions = loadSuggestions(request);
  void suggestions.catch(() => undefined);
  const [larder, roster] = await Promise.all([loadItems(request), loadMyRoster(request)]);
  return { larder, roster, suggestions };
};
```

The correct loader makes three placements, each chosen by what depends on the result. `loadItems`
and `loadMyRoster` are awaited together because the grid renders from both. `loadSuggestions` is
started in the same tick but never awaited, because the only thing that renders from it is a
secondary panel below the fold.

The `.catch` on a branch is what makes the unresolved promise safe to hold across the `await`. Until
every matched loader settles, nothing else has attached a handler to `suggestions`, and Node ends
the process on a rejection that has none. The branch marks the rejection handled while the returned
promise still rejects for the boundary that awaits it, as
[Async Concurrency](../async-concurrency.md) sets out.

At any `await`, name what cannot render until it resolves. If the answer includes content that does
not read the result, the `await` is in the wrong place.

## Dependent Chains Are Confined to the Smallest Region That Needs Them

Two requests where the second needs the first's result cost both round trips end to end, and no
amount of `Promise.all` fixes that, because the dependency is real. What is negotiable is how much
of the page waits for it.

A chain belongs in the loader of the deepest route segment that consumes it. Ancestor and sibling
loaders run in parallel in React Router, so a chain hoisted into a layout route stalls every panel
beneath it on data that one of them needs, while the same chain in the leaf segment's loader blocks
only that leaf. A chain with no sibling request has nothing to start alongside its hops, so it
awaits them in sequence, the case [Async Concurrency](../async-concurrency.md) admits under _Where
Sequential Awaits Are Correct_.

Take an item page whose engagement tab is a segment beneath a `$slug` layout route. The chain that
resolves the item's id from the slug and then queries the engagement range belongs in the engagement
segment's own loader, not in the `$slug` layout's, so the tab bar and the item header render without
waiting for either hop:

```typescript
// Disallowed: the chain sits in the layout's loader, so the tab bar and the item header wait on
// both hops, although only the engagement tab reads the result.
// app/routes/larder.$slug.tsx
export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const itemId = await resolveItemId(request, params.slug);
  return { engagement: await loadEngagementRange(request, itemId) };
};

// Correct: the same chain sits in the engagement segment's loader, so only that tab waits on it.
// app/routes/larder.$slug.engagement.tsx
export const loader = async ({ params, request }: Route.LoaderArgs) => {
  const itemId = await resolveItemId(request, params.slug);
  return { engagement: await loadEngagementRange(request, itemId) };
};
```

## No Client-Side Dependent Query Chains

A chain that starts after hydration pays hydration plus every hop, on a connection nobody controls
and after the point at which the reader expects the page to be finished. There is no fallback
treatment that makes it acceptable.

A client-side chain has two ways out, tried in this order:

1. **Resolve the dependency server-side**, in the loader, where the hops are datacenter-local.
2. **Collapse the two requests into one**, so the dependency is the server's problem rather than a
   network round trip at all.

The shape to look for is a `useEffect` that fetches and sets state, and a second `useEffect` that
fetches from that state:

```tsx
// Disallowed: the second fetch starts only once the first resolves after hydration, so the panel
// pays hydration plus both round trips.
const EngagementPanel: FC<EngagementPanelProps> = ({ slug }) => {
  const [itemId, setItemId] = useState<string>();
  const [engagement, setEngagement] = useState<EngagementRange>();

  useEffect(() => {
    void fetchItemId(slug).then(setItemId);
  }, [slug]);

  useEffect(() => {
    if (itemId !== undefined) {
      void fetchEngagementRange(itemId).then(setEngagement);
    }
  }, [itemId]);
  /* ... */
};
```

The shape is also already disallowed on other grounds:
[Data Fetching Placement](../react/performance/data-fetching-placement.md) bans hand-rolled `fetch`
inside `useEffect` outright, because it forfeits revalidation and error handling on top of the
waterfall.

## A Link to Another Route Preloads on Intent

A link to another route preloads through React Router's `<Link prefetch="intent">`, which fetches
the target route's modules and data on hover and focus. A hand-written `import()` of a route module
duplicates what the router already does, and fetches the module without the route's data.

```tsx
// Disallowed: the link imports the target route's module by hand, duplicating what the router
// already fetches.
<Link to='/orders' onPointerEnter={() => void import('~/routes/orders')}>
  Orders
</Link>;

// Correct: the router fetches the target route's modules and data on the same hover and focus.
<Link to='/orders' prefetch='intent'>
  Orders
</Link>;
```
