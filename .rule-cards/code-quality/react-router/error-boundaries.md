<!-- Generated from .rule-library/code-quality/react-router/error-boundaries.md by `yarn rules:build` — edit the library file, never this one. Rule body: 8ec97b8b80ae -->

# Route Error Boundaries

A component never defines an error state for the data its route loads. A boundary placed around it
does, and where that boundary sits decides how much of the screen a failure takes with it.

## Export an `ErrorBoundary` at Every Route a Failure Should Be Contained To
- **Export one at the segment whose chrome should stay on screen.**
- **Which regions stay, and where the message goes when a failure empties several of them, is `docs/wiki/practices/ui/design/failed-regions.md`: a message never sits over one region with another blank beside it.**

## A Boundary Is `RouteErrorBoundary`, Never a Hand-Written One
- **A route's `ErrorBoundary` renders `RouteErrorBoundary` from `@ui/navigation/components/errors`, and the site passes the error, the copy and nothing else.**
- **`responses` names each status the route presents, with its own title and description.**
- **A status named `'rethrow'`, and by default every status not named, goes to the next boundary up.**
- **A boundary rendering one message for every error is disallowed.**
- **`unexpected='present'` is set only where no ancestor could present the error better: the root boundary, a route that owns the whole screen, and a route whose failure stops at its own region.**
- **No boundary shows the reader an error's message, a response's `statusText` or a stack.**
- **Never print the error into the document, development included.**

## Below the Route, a Streamed Promise Pairs Its Boundary in `<Await>`
- **For a promise streamed out of a loader, `<Await errorElement>` inside `<Suspense>` pairs a boundary with Suspense, and an `errorElement` that shows a message renders `AwaitErrorBoundary`, which offers the retry.**

## A Route's Expected Condition Is a Rendered State or a Status Response
- **A condition the route anticipated is a rendered state or a status response.**
- **Throw only what nothing planned for.**
- **Render the empty state where no records match the filter.**
- **Throw `new Response(null, { status: 404 })` where the record does not exist.**
- **Throw `data('Not found', { status: 404 })` where the viewer may not see the record.**
- **Let a failed request, or a broken contract, throw, and let the boundary above catch it.**

Full rule: .rule-library/code-quality/react-router/error-boundaries.md
