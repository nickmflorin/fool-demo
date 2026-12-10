---
description:
  'A region whose content is unknown at first paint, or swaps between states, sits inside a
  container that keeps the layout steady whatever fills it, and a boundary suspends only on what its
  own subtree renders from; whether a region needs a container is a design judgment'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md -->

# Stable Region Containers

Nothing that arrives or changes later moves what is already on screen. A region whose content is not
known at first paint, or that swaps one state for another, sits inside a container that holds the
layout steady whatever fills it.

## A Region That Can Shift Sits in a Stable Container

- **A region whose content is unknown at first paint, or swaps between states, sits inside a
  container that keeps the layout steady whatever fills it.** The states are such pairs as a loading
  fallback and the content, an empty state and the content, an error and the content, or the steps
  of a flow.
- **Whether a region needs that container is a design judgment, not a rule applied to every
  boundary.** The test is whether the page would shift, jump or reflow as the region resolves or
  changes. Where it would, the container allocates the space, often by filling its parent's flex
  axis with `grow` or by reserving a known height, and each state slots into it; a region that can
  move nothing around it needs none.

```tsx
// Disallowed: the boundary sits straight in the column, so the fallback and the panel each bring
// their own box, and the column's layout changes when the panel arrives.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <Suspense fallback={<Spinner />}>
    <SuggestionPanel suggestions={suggestions} />
  </Suspense>
</div>;

// Correct: a container around the boundary fills the rest of the column, and the fallback and the
// panel each fill the container, so the column's layout is the same in both states.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <div className='flex grow flex-col'>
    <Suspense fallback={<Skeleton className='grow' />}>
      <SuggestionPanel suggestions={suggestions} />
    </Suspense>
  </div>
</div>;
```

- **The sizing in an example is illustrative: what is required is the allocation relationship, in
  which the container owns the space and each state fills it.** Which classes do that depends on
  what the container's ancestors already fix, so a class is never copied from an example into a
  layout whose ancestors already decide that dimension.
  - **Set a width on the container only where nothing above it fixes the width**, as with a dialog,
    whose width stays constant between steps. Otherwise leave the width to the ancestor, and have
    the container occupy only the remaining space on the flex axis.
  - **Set a height on the frame that is constrained (the dialog, the page region), never on the
    content**, and have the frame's children fill what remains.

- **A loading or swapping state never includes the container.** The container renders in every
  state, and only what is inside it changes.

```tsx
// Disallowed: the section, its border and its heading belong to the loaded state, so all of them
// appear at once when the data resolves and everything below is shoved down.
<Suspense fallback={<Spinner />}>
  <section className='rounded-md border p-4'>
    <h2>Suggestions</h2>
    <SuggestionList suggestions={suggestions} />
  </section>
</Suspense>;

// Correct: the section and its heading render at first paint, and the section takes its height
// from its ancestors. A sub-container fills what the heading leaves, the fallback fills the
// sub-container, and the list, not the section, scrolls.
<section className='flex flex-col overflow-y-hidden rounded-md border p-4'>
  <h2>Suggestions</h2>
  <div className='flex min-h-0 grow flex-col'>
    <Suspense fallback={<Skeleton className='grow' />}>
      <SuggestionList className='max-h-full overflow-y-auto' suggestions={suggestions} />
    </Suspense>
  </div>
</section>;
```

- **Where a container holds content of its own beside the region that changes, such as a heading
  before it or a static control after it, the boundary or the state selection sits in a
  sub-container that fills the space that content leaves.** A container is never required to have a
  heading or any other content of its own, and a container with none holds the boundary directly, as
  the container that fills the rest of the column does in this rule's first pair.

```tsx
// Disallowed: the boundary sits straight in the card, so the button after it moves down when the
// list replaces the fallback.
<section className='flex flex-col rounded-md border p-4'>
  <h2>Recent orders</h2>
  <Suspense fallback={<Spinner />}>
    <OrderList orders={orders} />
  </Suspense>
  <Button>View all orders</Button>
</section>;

// Correct: a sub-container between the heading and the button fills what they leave, so the
// button stays where it painted first.
<section className='flex flex-col overflow-y-hidden rounded-md border p-4'>
  <h2>Recent orders</h2>
  <div className='flex min-h-0 grow flex-col'>
    <Suspense fallback={<Skeleton className='grow' />}>
      <OrderList className='max-h-full overflow-y-auto' orders={orders} />
    </Suspense>
  </div>
  <Button>View all orders</Button>
</section>;
```

- **A state larger than its frame scrolls inside the frame, on the element that holds the
  overflowing content, such as the list.** The frame never grows to fit the state, and the container
  that carries the chrome (a border, a heading) never scrolls. The overflow classes in this rule's
  examples illustrate this requirement, and which element takes them depends on the layout, as with
  every other class in an example.

- **Every state a component switches by hand (an error message, a loading state, an empty message)
  slots into the same container as the content.** The container renders whatever the state is, so an
  error or an empty message never brings the box.

```tsx
type OrdersState =
  | { readonly status: 'failed'; readonly error: Error }
  | { readonly status: 'loaded'; readonly orders: readonly Order[] }
  | { readonly status: 'loading'; readonly error?: never; readonly orders?: never };

interface OrderRegionProps {
  readonly state: OrdersState;
}

// Disallowed: each state brings its own box and sits straight in the column, so the column's
// layout changes as the state changes.
const OrderRegion: FC<OrderRegionProps> = ({ state }): ReactElement => {
  switch (state.status) {
    case 'failed':
      return <UserMessage error={state.error} />;
    case 'loaded':
      return state.orders.length > 0 ? <OrderList orders={state.orders} /> : <EmptyMessage />;
    case 'loading':
      return <Spinner />;
  }
};

<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <OrderRegion state={state} />
</div>;

// Correct: one container fills the rest of the column in every state, and the error message, the
// skeleton, the empty message and the list each fill it, so only what is inside it changes. The
// list scrolls inside the container.
const OrderRegion: FC<OrderRegionProps> = ({ state }): ReactElement => {
  switch (state.status) {
    case 'failed':
      return <UserMessage className='grow' error={state.error} />;
    case 'loaded':
      return state.orders.length > 0 ? (
        <OrderList className='grow overflow-y-auto' orders={state.orders} />
      ) : (
        <EmptyMessage className='grow' />
      );
    case 'loading':
      return <Skeleton className='grow' />;
  }
};

<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <div className='flex min-h-0 grow flex-col'>
    <OrderRegion state={state} />
  </div>
</div>;
```

- **A boundary suspends only on the fetches its own subtree renders from.** Headings, navigation,
  filter controls and empty-state copy are known before any request and render outside it; a
  boundary whose fallback replaces them is drawn at the wrong depth, and moves down until it wraps
  only the part that waits.

```tsx
// Disallowed: the filter bar renders from nothing the fetch returns, yet it waits inside the
// boundary, so it blanks and redraws on every navigation.
<section className='flex grow flex-col'>
  <Suspense fallback={<Skeleton className='grow' />}>
    <OrderFilters />
    <OrderTable orders={orders} />
  </Suspense>
</section>;

// Correct: the boundary wraps only the table, the part that waits, and the filter bar stays on
// screen while the rows load.
<section className='flex grow flex-col'>
  <OrderFilters />
  <Suspense fallback={<Skeleton className='grow' />}>
    <OrderTable orders={orders} />
  </Suspense>
</section>;
```

- **An overlay whose content changes is one frame per flow.** A multi-step dialog is sized for its
  largest step with the steps rendering inside it, and a popover whose contents load reserves its
  panel and then fills it.

```tsx
// Disallowed: the dialog sizes to each step, so it resizes between steps and, being centered,
// moves the "Next" button away from the cursor.
<DialogContent>
  <DialogTitle>New order</DialogTitle>
  {step === 'details' ? <DetailsStep /> : <ReviewStep />}
</DialogContent>;

// Correct: the dialog is the frame, with its height set for the largest step and its width set
// because nothing above a dialog fixes it. A body under the title fills what remains and holds
// the step.
<DialogContent className='flex h-[32rem] w-[40rem] flex-col'>
  <DialogTitle>New order</DialogTitle>
  <div className='min-h-0 grow'>{step === 'details' ? <DetailsStep /> : <ReviewStep />}</div>
</DialogContent>;
```
