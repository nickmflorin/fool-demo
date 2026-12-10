<!-- Rule-sync: 4c70bf5b4c7b -->

# Scroll Regions

<!-- illustrative-paths: docs/wiki/reference/ui/components/layout.md -->

A region that scrolls beneath a fixed part is a `Section` with the fixed part as its `header`, or a
`Panel`, and is never built from `overflow` classes written by hand.

## Why the Shared Components Build the Region

A reader who scrolls a long list keeps the search, the filters and the pager within reach only when
they sit outside the region that moves. A region built by hand gets that wrong in two ways: the
fixed part lands inside the scroller and leaves the screen with the first rows, or the scroller is
written without the pieces `Panel` carries. Those pieces are the containing block that clips
absolutely positioned children, the scrollbar clearance that keeps an overlay bar off a bordered
card, the page's block-end gutter that scrolls with the content, and the header's clearance when the
page scroller overflows.

## Which Component a Region Takes

Each shape of region has one component, or one marker, that builds it:

| The region is                                     | It takes                                             | What follows from the choice                                                                           |
| ------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A small top region over a growing body            | `Section`, with the top region as its `header`       | The `header` renders first as given, and the body is a `Panel` that grows and scrolls beneath it       |
| A small fixed region under a growing body         | `Section`, with the region as its `footer`           | The page's block-end gutter stays under the footer, so the body neither bleeds into it nor pulls it up |
| A growing region with nothing above it            | `Panel` alone                                        | A `Section` with no `header` would only add an element                                                 |
| A page's title, then one scrolling body           | `Page` with a `PageHeader` and a `PageContent`       | `PageContent` is `Panel` under the page's name                                                         |
| A region whose descendants own the scroll         | `PageContent` or `Panel` with `isScrollable={false}` | The region clips the inline axis, keeps `min-h-0` and passes the page's block-end gutter inward        |
| A custom component standing as a `Section`'s body | `markPanel`                                          | The component supplies its own `grow`, `min-h-0` and overflow                                          |
| A region's large title                            | `PanelTitle`                                         | The title is an `h2` in `text-xl`                                                                      |

`Section` is the header-over-body shape, in or out of a page, and nothing in it is specific to
controls. A title strip, a summary, a banner, a tab strip, a toolbar and a pager are therefore all
fixed regions to it. A split and a set of routed lanes are examples of a region whose descendants
own the scroll.

A smaller title inside a dense region, such as the heading of a list, is a plain heading element.
`PanelTitle` renders at a large size, which suits the title of a whole region and would crowd a
heading inside one.

## A Fixed Part Stays Out of the Scroll

`PageContent` and `Panel` scroll by default, so anything placed inside one scrolls with the content.
A page with controls under its header therefore holds a `Section` in a non-scrolling `PageContent`,
so the controls are the section's header and only the list scrolls.

```tsx
// Correct: the search is the Section's header, so only the list scrolls.
<Page>
  <PageHeader>Orders</PageHeader>
  <PageContent isScrollable={false}>
    <Section header={<SearchForm />}>
      <OrderList />
    </Section>
  </PageContent>
</Page>

// Disallowed: the search sits inside the scrolling PageContent, so it scrolls away with the list.
<Page>
  <PageHeader>Orders</PageHeader>
  <PageContent>
    <SearchForm />
    <OrderList />
  </PageContent>
</Page>
```

The controls stay inside `PageContent`, never beside it, because `PageContent` is the page's region
under the header and the page's gutters and clearance are arranged around it.

## A Scroll Region Is Never Built by Hand

The same arrangement written with classes is a second implementation of what `Section` and `Panel`
already carry, and it drifts from them in the details listed above.

```tsx
// Correct: a title strip over a growing body is a Section.
<Section header={<PanelTitle>Orders</PanelTitle>}>
  <OrderList />
</Section>

// Disallowed: the same arrangement written with classes.
<div className='flex min-h-0 grow flex-col gap-3'>
  <h2>Orders</h2>
  <div className='min-h-0 grow overflow-y-auto'>
    <OrderList />
  </div>
</div>
```

## Scrolling Panels Do Not Nest

Only a scrollable `Page` turns a `Panel`'s scroll off, so a scrolling `Panel` inside another is a
second scroll container on the same axis, which gives two scrollbars and a wheel event that scrolls
the wrong one.

```tsx
// Correct: the outer Panel does not scroll, so the inner Panel is the one scroll container.
<Panel isScrollable={false}>
  <OrderSummary />
  <Panel>
    <OrderList />
  </Panel>
</Panel>

// Disallowed: both panels scroll, so one scroll container sits inside another.
<Panel>
  <OrderSummary />
  <Panel>
    <OrderList />
  </Panel>
</Panel>
```

`Section` avoids a second panel by recognizing a `Panel` as its single direct child, but it looks no
deeper. A fragment, a context provider or an unmarked wrapper component around the `Panel` is
wrapped in another one, so the wrapper is marked with `markPanel` or sits outside the `Section`.

```tsx
// Correct: the provider sits outside the Section, so the Panel is the Section's direct child.
<OrdersProvider>
  <Section header={<OrderFilters />}>
    <Panel>
      <OrderList />
    </Panel>
  </Section>
</OrdersProvider>

// Disallowed: the provider is the Section's only child, so a second scrolling Panel wraps it.
<Section header={<OrderFilters />}>
  <OrdersProvider>
    <Panel>
      <OrderList />
    </Panel>
  </OrdersProvider>
</Section>
```

A `Page` given a `header` is a `Section` in this respect, so a second child is wrapped with the
first in one scrolling `Panel`.

```tsx
// Correct: the one child is a non-scrolling PageContent, so only the list inside it scrolls.
<Page header={<PageHeader>Orders</PageHeader>}>
  <PageContent isScrollable={false}>
    <Section header={<OrderSummary />}>
      <OrderList />
    </Section>
  </PageContent>
</Page>

// Disallowed: two children share one scrolling Panel, and the PageContent scrolls inside it.
<Page header={<PageHeader>Orders</PageHeader>}>
  <OrderSummary />
  <PageContent>
    <OrderList />
  </PageContent>
</Page>
```

## Related Pages

The route owns the frame and its scroll regions, per
`docs/wiki/practices/ui/components/page-structure.md`. The page frame owns the height a list would
otherwise take, per `docs/wiki/practices/ui/design/layout-stability/content-sized-regions.md`. How
each component behaves, case by case, is `docs/wiki/reference/ui/components/layout.md`.
