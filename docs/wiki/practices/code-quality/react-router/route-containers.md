<!-- Rule-sync: 39ceeff4bb3d -->

# Route Containers

A route's containers render with its first response, and the `Suspense` and `Await` that stream a
loader's deferred data, with the `Await`'s `errorElement`, sit inside them.

## Content

A route module knows its containers before its loader's deferred data resolves: the layout fixes
where each section sits, and the section's heading is a string in the module. React Router streams
that deferred data after the first response, so where the route draws its containers relative to the
`Suspense` and `Await` that receive the data decides whether the containers are in that response at
all. Why a container has to outlive every state of the region it holds, and when a region needs one,
is argued in
[Stable Region Containers](../../ui/design/layout-stability/stable-region-containers.md). This page
settles where React Router's streaming constructs go relative to that container.

### What Belongs Here

This page sets where a route's containers render relative to the `Suspense` and `Await` that stream
its deferred data.

### What Does Not

Two neighboring subjects have pages of their own:

- **What the fallback contains and who supplies it**:
  [Capability Seams](../react/capability-seams.md#skeletons-are-scoped-and-colocated)
- **How a component is split so the frame can render separately from the data**:
  [Capability Seams](../react/capability-seams.md)

## The Container Renders With the First Response

The `Suspense` and `Await` that stream a loader's deferred data, and the `Await`'s `errorElement`,
sit inside the route's containers, never around them. Everything inside an `Await` renders only once
its promise settles: the render function when the promise resolves, and the `errorElement` when it
rejects. A container drawn there is missing from the first response, and it is drawn once for each
outcome, so the two copies can drift apart. Drawn in the route component above the boundary, the
container is in the first response, and the fallback, the resolved data and the error each fill the
one frame it drew.

```tsx
// Disallowed: the Await's render function and its errorElement each draw the section, so it is
// missing from the first response and arrives with whichever outcome the promise settles on.
<Suspense fallback={<Spinner />}>
  <Await
    errorElement={
      <section className='rounded-md border p-4'>
        <SuggestionsError />
      </section>
    }
    resolve={suggestions}
  >
    {(resolved: Suggestion[]) => (
      <section className='rounded-md border p-4'>
        <SuggestionPanel suggestions={resolved} />
      </section>
    )}
  </Await>
</Suspense>;

// Correct: the route draws the section with its first response, and the fallback, the resolved
// data and the errorElement each render inside it.
<section className='rounded-md border p-4'>
  <Suspense fallback={<Skeleton />}>
    <Await errorElement={<SuggestionsError />} resolve={suggestions}>
      {(resolved: Suggestion[]) => <SuggestionPanel suggestions={resolved} />}
    </Await>
  </Suspense>
</section>;
```

Rendering the container early has a second effect. React Router reuses the DOM of components that
survive a navigation, so a container rendered high in the tree persists across route changes while
its contents swap, with no remount, no re-measure and no shift.
