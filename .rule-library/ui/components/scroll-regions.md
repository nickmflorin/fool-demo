---
description:
  'A region that scrolls beneath a fixed part is a Section with the fixed part as its header, or a
  Panel, never overflow classes written by hand'
paths:
  - '**/routes/**/*.tsx'
  - '**/features/**/*.tsx'
  - '**/components/**/*.tsx'
select:
  acts: ['read']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.layout']
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/scroll-regions.md -->

# Scroll Regions

A body that scrolls beneath a fixed part is built from `Section` and `Panel`, from
`@ui/base/components/layout/sections`, never from `overflow` and `min-h-0` classes written by hand.

| The region is                                     | It takes                                                      |
| ------------------------------------------------- | ------------------------------------------------------------- |
| A small top region over a growing body            | `Section`, with the top region as its `header`                |
| A small fixed region under a growing body         | `Section`, with the region as its `footer`                    |
| A growing region with nothing above it            | `Panel` alone                                                 |
| A page's title, then one scrolling body           | `Page` with a `PageHeader` and a `PageContent`                |
| A region whose descendants own the scroll         | `PageContent` or `Panel` with `isScrollable={false}`          |
| A custom component standing as a `Section`'s body | `markPanel`, supplying its own `grow`, `min-h-0` and overflow |
| A region's large title                            | `PanelTitle`                                                  |

- **A fixed region is any small part that does not scroll: a title strip, a search or filter bar,
  tabs, a toolbar, a summary, a banner or a pager.**
- **`PageContent` is `Panel` under the page's name, so both scroll by default.**
- **A smaller title inside a dense region, such as the heading of a list, is a plain heading
  element**, because `PanelTitle` renders an `h2` in `text-xl`.

## A Fixed Part Stays Out of the Scroll

- **Never place a fixed part inside a scrolling `PageContent`, `Panel` or `Section` body**, which
  takes it along when it scrolls.
- **On a page with controls under the header, a non-scrolling `PageContent` holds a `Section` whose
  `header` is the controls.**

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

## A Scroll Region Is Never Built by Hand

- **Never write `overflow-y-auto` with `min-h-0` and `grow` on a region the shared components
  already build.**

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

- **Never nest a scrolling `Panel` inside another scrolling `Panel`**: only a scrollable `Page`
  turns a `Panel`'s scroll off, so two default panels are two scroll containers.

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

- **`Section` recognizes a `Panel` only as its single direct child.** A fragment, a context provider
  or an unmarked wrapper component around it gets a second scrolling `Panel`, so the wrapper is
  marked with `markPanel` or sits outside the `Section`.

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

- **Never give a `Page` with a `header` more than one child**, since it wraps them together in one
  scrolling `Panel`.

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
