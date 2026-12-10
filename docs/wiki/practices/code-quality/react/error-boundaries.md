<!-- Rule-sync: ea391beb994a -->

# Error Boundaries

A component never defines an error state for the data it fetches. A boundary placed around it does,
and the depth of that boundary is the blast radius of the failure.

## Content

The same argument that moves loading states up the tree moves error states with them: a component
cannot know how much of the screen should survive its own failure. How much survives is a layout
decision, made by whoever composed the page.

The scope is the same as well. A failure of something the component's own interaction started (an
upload the server rejected, a submission whose action returned an error) is returned to the
component rather than thrown, so no boundary sees it. It is the `failed` member of the lifecycle
union the component renders, per [State Modeling](./state-modeling.md).

### What Belongs Here

This page sets how a boundary is paired with Suspense around a unit that fetches, which boundary
wraps a subtree no route or streamed promise covers, and which conditions a component treats as
errors at all. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Two neighboring subjects have pages of their own:

- **Where a route exports its `ErrorBoundary`, what a route's boundary renders, the `<Await>`
  pairing for a streamed promise and the status a route throws**:
  [Route Error Boundaries](../react-router/error-boundaries.md)
- **What shows while data is pending rather than failed**:
  [Loading, Presence and Emptiness](./loading-presence-emptiness.md)

## Pair a Boundary With Suspense

Not every containment decision lines up with a route segment. A panel that fetches independently of
its page wants its own boundary, and it wants a pending state scoped the same way. Otherwise a
failure is contained to the panel while the pending state blanks the page, or the reverse.

A subtree that is neither a route nor a streamed promise is wrapped in `ErrorBoundary` from
`@ui/base/components/errors`. A route and a streamed promise each have a boundary built for them,
which [Route Error Boundaries](../react-router/error-boundaries.md) sets.

## Expected Conditions Are Not Errors

A condition the component anticipated is a rendered state. Throw only what nothing planned for.

The recurring defect is the opposite direction: an empty result thrown as an error. It converts a
normal state into a page the reader cannot act on, it loses the distinction between "your filter
matched nothing" and "this failed", and it buries the failures that genuinely need attention among
the ones that do not.
