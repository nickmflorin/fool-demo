---
description:
  'A failure replaces only the regions it stops; a region that can render does, and a failure that
  empties several regions is shown once above them, never beside a blank'
paths:
  - '<frontend-workspace>/**/*.tsx'
  - '<ui-workspace>/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.feedback', 'ux.layout']
  - type: 'hold'
    severity: 'warn'
    when:
      'adding or changing an error boundary, an error message view, or what a page shows when a
      request fails'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/failed-regions.md -->

# Failed Regions

A failure replaces only the regions it stops. An error message never sits over one region with
another region blank beside it, at any width, whether the failure came from the server or the
client.

## Decide From What the Other Regions Still Have

A region is any part of a page that renders apart from the others: a pane, a column, a module in a
grid, a card that loads its own data. Each region beside the failed one takes one of three outcomes:

| The region beside the failure            | The page shows                                             |
| ---------------------------------------- | ---------------------------------------------------------- |
| Can render, and means something alone    | That region, with the message in the failed region's place |
| Can render, and means nothing without it | The message above both, and neither region                 |
| Cannot render                            | The message above both, and neither region                 |

- **Which outcome applies is a design decision for each page.** The test is whether the region still
  means anything to the person reading it.
- **A blank region beside a message is never an outcome.** It means the region could have rendered
  and should, or the message belongs higher up.
- **A region that collapses away is not a blank**, provided the layout closes up with no hole where
  it was, as `errorElement={null}` does for secondary content.
- **A region that can render except for one part keeps its shape.** The part it cannot show becomes
  a placeholder or a disabled control, never a gap, and every other part stays live.

## Place the Message Where the Failure Stops

- **In place**: the message fills the failed region's own box, so the layout around it holds still.
- **Above**: the boundary sits on the nearest ancestor of every region the failure empties, above
  the split or the grid, and that ancestor draws no split or grid. The message is centered over all
  of those regions, never over the half that failed.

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

- A record the whole page is about, when it is not found, takes the page, however many other regions
  could still draw something.
- A region reading an empty list that belongs to a missing record is not in an empty state. It
  renders nothing, and the message sits above it.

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

- A layout that an ancestor's data can fill reads that data, and never keys what it draws on the
  failed route's loader data.
- A loader reading data for several regions never lets an optional region's failure throw through
  the route: that read returns its absence or streams, so the failure stops at the region.
- A trail, a header or other chrome above a boundary never throws for want of the failed route's
  data, because nothing above that boundary would catch it short of the root.
- The mechanics of each boundary are two pages: a route's `ErrorBoundary` and `<Await errorElement>`
  are `docs/wiki/practices/code-quality/react-router/error-boundaries.md`, and a subtree's
  `ErrorBoundary` is `docs/wiki/practices/code-quality/react/error-boundaries.md`. This rule decides
  where each one goes.
