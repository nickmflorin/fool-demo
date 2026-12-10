<!-- Rule-sync: 6f570ee30cbd -->

# Failed Regions

A failure replaces only the regions it stops. An error message never sits over one region with
another region blank beside it, because that layout tells the reader two things are broken when at
most one is, and it withholds whatever the blank region could have shown.

## Content

A page is rarely one thing. It is a pane beside a column, or a grid of modules, and each of those
can fail apart from the others. Where the page puts the message therefore decides how much of the
page the failure costs. An error boundary answers how far a throw travels, and this page answers the
question that comes first: how far it should.

### What Belongs Here

This page sets what a page shows when part of it fails: which regions stay, where the message goes,
and when the failure takes the whole page.

### What Does Not

How a boundary is built and exported, and which conditions are errors at all, are
[Error Boundaries](../../code-quality/react/error-boundaries.md) and
[Route Error Boundaries](../../code-quality/react-router/error-boundaries.md), because those
mechanics hold whichever region is chosen.

## Decide From What the Other Regions Still Have

A region is any part of a page that renders apart from the others: a pane, a column, a module in a
grid, a card that loads its own data. Each region beside the failed one takes one of three outcomes:

| The region beside the failure            | The page shows                                             |
| ---------------------------------------- | ---------------------------------------------------------- |
| Can render, and means something alone    | That region, with the message in the failed region's place |
| Can render, and means nothing without it | The message above both, and neither region                 |
| Cannot render                            | The message above both, and neither region                 |

Which outcome applies is a design decision, made for each page by whoever composes it, because the
test is what a reader can still use and no mechanism can answer that. What the decision never
produces is a blank region beside a message. A blank there has only two explanations: the region
could have rendered and should have, or it could not, and the message belonged higher up.

A region that collapses away is a different thing. Where secondary content fails and the layout
closes up with no hole, as `errorElement={null}` does, the reader sees a complete page with one less
thing on it.

A region that can render except for one part keeps its shape. The part it cannot show becomes a
placeholder or a disabled control, because a control that vanishes moves everything around it and
leaves the reader unsure whether it ever existed, and every other part of the region stays live.

## Place the Message Where the Failure Stops

The message goes in one of two places, and each keeps the page coherent in its own way. In place, it
fills the failed region's own box, so the layout around it holds still and nothing shifts when a
retry succeeds. Above, the boundary sits on the nearest ancestor of every region the failure
empties, above the split or the grid, and that ancestor draws no split or grid, so the message is
centered over the page rather than over the half that failed.

```tsx
interface OrderPageProps {
  readonly customer: Customer;
  readonly error: unknown;
}

// Correct: the items failed and the customer beside them still means something, so the customer
// pane stays and the message takes the items' place.
const OrderPage: FC<OrderPageProps> = ({ customer, error }) => (
  <Split pane={<CustomerPane customer={customer} />}>
    <ItemsError error={error} />
  </Split>
);

// Disallowed: the customer loaded, but the pane is blank, so the message sits over the half that
// failed and the page reads as broken in two places.
const OrderPage: FC<OrderPageProps> = ({ error }) => (
  <Split pane={null}>
    <ItemsError error={error} />
  </Split>
);
```

## A Failure That Removes the Subject Takes the Whole Page

Granularity is not the goal for its own sake. Take a detail page for one order, divided into four
modules in a grid. When the order is not found, the two modules that read it fail, and the two that
read its lists can still render, because a list request for a missing order returns an empty list.
Showing them would be wrong: an empty state claims the order exists and has nothing in it. A record
the whole page is about therefore takes the page when it is missing, however many other regions
could still draw something.

```tsx
interface OrderDetailProps {
  readonly error: unknown;
}

// Correct: the order does not exist, so nothing on the page means anything, and one message sits
// above where the grid would be.
const OrderDetail: FC<OrderDetailProps> = ({ error }) => <OrderNotFound error={error} />;

// Disallowed: the order returned a 404 and its two lists returned empty, so two modules show a
// message and two show an empty state for an order that does not exist.
const OrderDetail: FC<OrderDetailProps> = ({ error }) => (
  <ModuleGrid>
    <OrderSummaryError error={error} />
    <OrderTotalsError error={error} />
    <EmptyShipments />
    <EmptyReturns />
  </ModuleGrid>
);
```

## Keep What Still Loaded on Screen

A region survives a failure only if nothing it depends on went with the failure, which takes three
things on the server and the client alike. A layout that an ancestor's data can fill reads that data
rather than keying what it draws on the failed route's loader data, because a route under its own
error boundary has no loader data at all. A loader reading data for several regions does not let an
optional region's failure throw through the route: that read returns its absence or streams, so the
failure stops at the region. And chrome above a boundary, such as a trail or a header, never throws
for want of the failed route's data, because nothing above that boundary would catch it short of the
root, which replaces the application.
