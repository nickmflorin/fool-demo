<!-- Rule-sync: 8ec97b8b80ae -->

# Route Error Boundaries

A component never defines an error state for the data its route loads. A boundary placed around it
does, and the depth of that boundary is the blast radius of the failure.

## Content

Why a component leaves its error state to a boundary, and which failures it keeps for itself, is
[Error Boundaries](../react/error-boundaries.md). This page applies that argument to the boundaries
React Router supplies.

React Router makes the decision unusually concrete. A route module may export an `ErrorBoundary`,
and a throw anywhere beneath it (in the loader, in the action, in a component during render) is
caught by the nearest ancestor route that exports one. Choosing which routes export one is choosing,
literally, how much of the application a failure takes down.

### What Belongs Here

This page sets where an `ErrorBoundary` is exported, how a boundary decides what it can present, how
a streamed promise pairs its boundary in `<Await>`, and which status a route throws for a condition
it anticipated. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **Pairing a boundary with Suspense below the route, the boundary for a subtree that is neither a
  route nor a streamed promise, and why an anticipated condition is not an error**:
  [Error Boundaries](../react/error-boundaries.md)
- **What shows while data is pending rather than failed**:
  [Loading, Presence and Emptiness](../react/loading-presence-emptiness.md)
- **How the failing unit is split out so a boundary can wrap it**:
  [Capability Seams](../react/capability-seams.md)

## Export an `ErrorBoundary` at Every Route a Failure Should Be Contained To

A route with no boundary hands its failure to the nearest ancestor that has one. In both web
workspaces that ancestor is the root, whose boundary replaces the entire application with a generic
message, which is correct as a last resort and wrong as the routine outcome of a single panel's
query failing.

```tsx
// app/routes/history.$conversationId.tsx — invented, a route module showing one transcript.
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

Two things are worth naming in the boundary that route exports. It renders inside the page frame, so
the navigation survives a missing transcript and the reader can go somewhere else without using the
back button. And it names the one status it anticipated, so anything else is handed up.

Which regions stay, and where the message goes when a failure empties several of them, is
[Failed Regions](../../ui/design/failed-regions.md): a message never sits over one region with
another blank beside it.

## A Boundary Is `RouteErrorBoundary`, Never a Hand-Written One

A route's `ErrorBoundary` renders `RouteErrorBoundary` from `@ui/navigation/components/errors`, and
the site passes the error, the copy and nothing else. `responses` names each status the route
presents, with its own title and description. A status it names as `'rethrow'`, and, by default,
every status it does not name, goes to the next boundary up.

Handing up is part of the contract, not a detail. A boundary that renders one message for every
error converts a broken contract into a not-found, the root boundary never hears about it, and the
only signal that something is wrong is a reader reporting that a transcript they can see in their
history "does not exist". A boundary sets `unexpected='present'` only where no ancestor could
present the error better: the root boundary, a route that owns the whole screen, and a route whose
failure stops at its own region, since handing up there would take the regions that still loaded
down with it.

```tsx
// Disallowed: a hand-written boundary, which reads the error itself and prints what it finds.
export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) =>
  isRouteErrorResponse(error) ? <p>{error.statusText}</p> : <pre>{String(error)}</pre>;
```

The shape exists so that no boundary decides what the reader sees of an error, because hand-written
boundaries decide differently from one another. One that prints the error's own text, a response's
`statusText` or a stack can put a stack or a database message in the document, and that is a
disclosure rather than help.

The copy is what the site passes, and the error goes to the log: `RouteErrorBoundary` and
`AwaitErrorBoundary` log through `useLogger`, a status the route names at `info` and anything else
at `error`, so every presented error is on record and the `error` level stays reserved for a failure
nobody anticipated. A boundary logs from an effect, which does not run during server rendering, so
its record is made in the browser after hydration. A failure the server saw is recorded by the
`handleError` the frontend's server entry exports, and the error is never printed into the document,
not even in development.

## Below the Route, a Streamed Promise Pairs Its Boundary in `<Await>`

A unit that fetches below the route pairs a boundary with Suspense around the same subtree, per
[Error Boundaries](../react/error-boundaries.md), which also names the boundary for a subtree that
is neither a route nor a streamed promise. For a promise streamed out of a loader,
`<Await errorElement>` inside `<Suspense>` is that pairing already built, and an `errorElement` that
shows a message renders `AwaitErrorBoundary`, which offers the retry.

```tsx
// A rejection degrades to no panel rather than reaching the route boundary, because suggestions are
// secondary content.
<Suspense fallback={<div aria-hidden className='min-h-56' />}>
  <Await errorElement={null} resolve={suggestions}>
    {(resolved: Suggestion[]) => <SuggestionPanel suggestions={resolved} />}
  </Await>
</Suspense>
```

`errorElement={null}` is a deliberate claim: this content is secondary, and its absence is a better
outcome than an error message where a recommendation should be. The `errorElement={null}` claim is
only available because the panel is its own unit with its own boundary: fused into the page, its
failure would have been the page's failure.

Where the content is not secondary, the same pairing shows the message and the retry, and
`AwaitErrorBoundary` reads the rejection itself, so the site passes copy and no error:

```tsx
<Await
  errorElement={
    <AwaitErrorBoundary
      description={content.unavailableBody}
      retryLabel={content.unavailableRetry}
      title={content.unavailableTitle}
    />
  }
  resolve={moments}
>
  {(resolved: TimelineMoment[]) => <JourneyList moments={resolved} />}
</Await>
```

The retry revalidates the route, which redraws the promise, so it is the right recovery for a read
that can be repeated. Wrapping the `Await` in a subtree boundary instead would reset the boundary
and redraw the same rejected promise.

## A Route's Expected Condition Is a Rendered State or a Status Response

A condition the route anticipated is a rendered state or a status response. Throw only what nothing
planned for. The rendered half, and why an empty result is never thrown, is
[Error Boundaries](../react/error-boundaries.md). Each condition a route meets has one response:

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

Throwing a status rather than an `Error` is what lets the boundary tell the two apart:
`isRouteErrorResponse` is true for the first and false for the second, which is exactly the test
every boundary above performs before deciding whether it can present the failure.

Both spellings are in use and both are correct. `throw new Response(...)` is the plain form, and
`throw data('Locale not supported', { status: 404 })` is the same thing with a serialized body
attached.
