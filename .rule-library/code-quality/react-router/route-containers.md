---
description:
  "A route's containers render with its first response, and the boundary that streams a loader's
  deferred data sits inside them"
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.layout', 'architecture.react-router']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react-router/route-containers.md -->

# Route Containers

A route's containers are known before its loader's deferred data is, so they render with the route's
first response. The general requirement, that a container renders in every state of the region it
holds and when a region needs one, is
`docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`. This rule places React
Router's streaming constructs relative to that container.

## The Container Renders With the First Response

- **A route's containers render in the route component with its first response, never from an
  `Await`'s render function or its `errorElement`.**
- **The `Suspense` and `Await` that stream a loader's deferred data, and the `Await`'s
  `errorElement`, sit inside the container**, so the fallback, the resolved data and the error each
  fill the frame the first response drew.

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
