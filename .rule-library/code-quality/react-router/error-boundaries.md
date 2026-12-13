---
description:
  'Components never define an error state for the data their route loads; a route exports an
  ErrorBoundary at the depth a failure should be contained to, and expected conditions are rendered
  or returned as a status, never thrown'
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  anticipates: ['**/routes/**/*.<typescript-non-jsx>']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors', 'ux.feedback', 'architecture.react-router']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react-router/error-boundaries.md -->

# Route Error Boundaries

A component never defines an error state for the data its route loads. A boundary placed around it
does, and where that boundary sits decides how much of the screen a failure takes with it.

## Export an `ErrorBoundary` at Every Route a Failure Should Be Contained To

- The nearest ancestor route exporting an `ErrorBoundary` survives a throw, and a route with none
  hands its failure to the root, which replaces the whole application with a generic page.
- **Export one at the segment whose chrome should stay on screen.**
- **Which regions stay, and where the message goes when a failure empties several of them, is
  `docs/wiki/practices/ui/design/failed-regions.md`: a message never sits over one region with
  another blank beside it.**

```tsx
// app/routes/history.$conversationId.tsx, a route module showing one transcript.
// Disallowed: the boundary replaces the page frame, so the navigation is lost with the transcript.
export const ErrorBoundary = ({ error }: Pick<Route.ErrorBoundaryProps, 'error'>) => (
  <RouteErrorBoundary error={error} />
);

// Correct: the boundary renders inside the page frame and names the one status it anticipated.
export const ErrorBoundary = ({ error }: Pick<Route.ErrorBoundaryProps, 'error'>) => {
  const content = useIntlayer('settings-history');
  return (
    <Page>
      <PageHeader>{/* ... */}</PageHeader>
      <PageContent>
        <RouteErrorBoundary error={error} responses={{ 404: { title: content.notFound } }} />
      </PageContent>
    </Page>
  );
};
```

## A Boundary Is `RouteErrorBoundary`, Never a Hand-Written One

- **A route's `ErrorBoundary` renders `RouteErrorBoundary` from `@ui/navigation/components/errors`,
  and the site passes the error, the copy and nothing else.**
- **`responses` names each status the route presents, with its own title and description.**
- **A status named `'rethrow'`, and by default every status not named, goes to the next boundary
  up.**
- **A boundary rendering one message for every error is disallowed.**
- **`unexpected='present'` is set only where no ancestor could present the error better: the root
  boundary, a route that owns the whole screen, and a route whose failure stops at its own region.**
- **No boundary shows the reader an error's message, a response's `statusText` or a stack.**
- **Never print the error into the document, development included.**
- `RouteErrorBoundary` and `AwaitErrorBoundary` log through `useLogger`: a status the route names at
  `info`, anything else at `error`. A failure the server saw is recorded by the `handleError` the
  frontend's server entry exports.

```tsx
// Disallowed: a hand-written boundary, which reads the error itself and prints what it finds.
export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) =>
  isRouteErrorResponse(error) ? <p>{error.statusText}</p> : <pre>{String(error)}</pre>;

// Correct: the site passes copy, and the component decides what is presented and what is handed up.
export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => (
  <RouteErrorBoundary error={error} responses={{ 404: { title: content.notFound } }} />
);
```

## Below the Route, a Streamed Promise Pairs Its Boundary in `<Await>`

- **For a promise streamed out of a loader, `<Await errorElement>` inside `<Suspense>` pairs a
  boundary with Suspense, and an `errorElement` that shows a message renders `AwaitErrorBoundary`,
  which offers the retry.**
- The pairing itself, and the boundary for a subtree that is neither a route nor a streamed promise,
  are `docs/wiki/practices/code-quality/react/error-boundaries.md`.

```tsx
// Disallowed: the suspended subtree has no error element, so a rejected secondary query reaches the
// route boundary and takes the route down with it.
<Suspense fallback={<div aria-hidden className='min-h-56' />}>
  <Await resolve={suggestions}>
    {(resolved: Suggestion[]) => <SuggestionPanel suggestions={resolved} />}
  </Await>
</Suspense>

// Correct: secondary content degrades to nothing rather than taking the route down with it.
<Suspense fallback={<div aria-hidden className='min-h-56' />}>
  <Await errorElement={null} resolve={suggestions}>
    {(resolved: Suggestion[]) => <SuggestionPanel suggestions={resolved} />}
  </Await>
</Suspense>
```

## A Route's Expected Condition Is a Rendered State or a Status Response

- **A condition the route anticipated is a rendered state or a status response.**
- **Throw only what nothing planned for.**
- The rendered state, and the ban on an empty result thrown as an error, are
  `docs/wiki/practices/code-quality/react/error-boundaries.md`.
- **Render the empty state where no records match the filter.**
- **Throw `new Response(null, { status: 404 })` where the record does not exist.**
- **Throw `data('Not found', { status: 404 })` where the viewer may not see the record.**
- **Let a failed request, or a broken contract, throw, and let the boundary above catch it.**

| Condition                                 | What the route does                               |
| ----------------------------------------- | ------------------------------------------------- |
| No records match the filter               | Render the empty state                            |
| The record does not exist                 | `throw new Response(null, { status: 404 })`       |
| The viewer may not see it                 | `throw data('Not found', { status: 404 })`        |
| The request failed, or the contract broke | Let it throw, and let the boundary above catch it |

```typescript
const { data } = await fetchTranscript(conversationId);

// Correct: a missing transcript is a 404 the boundary above renders as copy, not a stack trace.
if (!data?.conversationTranscript) {
  throw new Response(null, { status: 404 });
}

// Disallowed: the same miss thrown as an `Error`, so `isRouteErrorResponse` is false and the
// boundary above treats an anticipated miss as a failure nobody planned for.
if (!data?.conversationTranscript) {
  throw new Error('Transcript not found');
}
```
