<!-- Rule-sync: b4c00daa6c30 -->

# Stable Region Containers

Nothing that arrives or changes later moves what is already on screen. A region whose content is not
known at first paint, or that swaps one state for another, sits inside a container that holds the
layout steady whatever fills it.

## Content

A container is knowable before its contents are. The section exists, its heading is known, and its
place in the page is fixed by the layout, and none of that waits on data. The cost of ignoring that
is paid by the reader: content that appears late or changes size pushes everything below it, and the
push lands at the moment attention has settled on something, such as a link about to be clicked or a
paragraph mid-sentence.

### What Belongs Here

This page sets when a region needs a container that keeps the layout steady, what that container
owns, how deep a boundary is drawn, and how an overlay whose content changes is framed.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                             | It goes here instead                                                       |
| ---------------------------------------------------- | -------------------------------------------------------------------------- |
| How a route's containers render with its loader data | [Route Containers](../../../code-quality/react-router/route-containers.md) |
| What stays on screen while loaded content refetches  | [Refetch Continuity](./refetch-continuity.md)                              |
| A region whose size follows its content on an axis   | [Content-Sized Regions](./content-sized-regions.md)                        |
| An element left on the page with nothing inside it   | [Empty Element Wrappers](./empty-element-wrappers.md)                      |

## A Region That Can Shift Sits in a Stable Container

A region whose content is unknown at first paint, or that swaps one thing for another, changes the
layout around it whenever each state brings its own box. A loading fallback and the content, an
empty state and the content, an error and the content, and the steps of a flow are each such a swap:
the states differ in size, so the siblings beside them jump when the region resolves or changes, and
every state has to be sized to match the others by hand.

A container drawn around the region removes that work. It is laid out once, often filling the rest
of its parent's flex axis with `grow` or reserving a known height, and it owns the size, the gap and
the spacing. Each state slots into it, so a change of state changes what is inside the container and
nothing outside it. The container is never empty, because it always holds one of the states.

This is a design principle rather than a mechanical rule, and applying it takes judgment. Not every
Suspense boundary or conditional needs a container of its own: the question is whether the page
would visibly shift, jump or reflow as the region loads or changes, and a region at the end of a
scroll, or one whose states are already the same size, may move nothing. Where the page would jump,
the container is the fix.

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

### The Sizing in an Example Is Illustrative

What this page requires is an allocation relationship: the container owns the space, and each state
fills it. The classes in an example are one way to build that relationship in the layout the example
draws, and they are not the requirement. Which classes build it elsewhere depends on what the
container's ancestors already fix, because a dimension an ancestor decides is no longer the
container's to set. A class copied from an example into a layout whose ancestors already decide that
dimension either does nothing or overrides the ancestor, and an override is the instability this
page exists to remove.

A width is set on the container only where nothing above it fixes the width. A dialog is such a
case: nothing above it decides how wide it is, and its width has to stay constant between steps, so
the dialog sets it. Everywhere else the width is left to the ancestor, and the container occupies
only the remaining space on the flex axis.

A height is set on the frame that is constrained, such as the dialog or the page region, and never
on the content. The frame's children fill what remains of it, so a state that needs more room than
the frame has scrolls inside the frame instead of resizing it.

### The Container Is Never Part of a State

A loading or swapping state never includes the container. Where the section, its border and its
heading belong to the loaded state, all of them appear at once when the data resolves, which is the
largest shift the region could cause. The container renders in every state, and a region with
nothing to say collapses its reserved space once, on resolution, rather than twice.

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

### A Container With Content of Its Own Holds the Region in a Sub-Container

A container is never required to have a heading or any other content of its own. A container with
none holds the boundary directly, as the container that fills the rest of the column does in this
page's first example. Only where a container does hold content of its own beside the region that
changes, such as the heading in the section example, does the boundary or the state selection sit in
a sub-container that fills the space that content leaves. Without the sub-container, each state has
to be sized against the heading by hand. With it, the fallback and the list occupy the same box,
whatever the heading takes.

Content after the region needs the sub-container as much as content before it. A static control that
follows a boundary, such as a card's closing button, sits wherever the state above it ends, so it
moves each time the fallback gives way to content of another height. The sub-container fills the
space between the heading and the button, so the button stays where it painted first.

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

### A State Larger Than Its Frame Scrolls Inside the Frame

A state can need more room than its frame has, as a long list does. The frame never grows to fit it,
because a frame that grows moves everything around it, which is the shift the container exists to
prevent. The state scrolls instead, on the element that holds the overflowing content, such as the
list. The container that carries the chrome never scrolls: where the section with the border and the
heading scrolls, the heading scrolls out of view with the list. In the section example the section
hides its overflow and the list takes the scroll. Those overflow classes illustrate this
requirement, and which element takes them depends on the layout, as with every other class in an
example.

### Every State Switched by Hand Fills the Same Container

A Suspense boundary is one way a region changes state, and a conditional a component writes itself
is another. An error message, a loading state and an empty message are states of the region exactly
as its content is, so each of them slots into the same container the content does. Where each branch
brings its own box, the error or the empty message is the thing that decides how much room the
region takes, and the column around it is laid out again every time the state changes. With one
container that renders whatever the state is, the selection sits inside it, every state fills it,
and the list scrolls inside it.

The example holds the region's state as one typed value and dispatches it with a `switch`, the form
[State Modeling](../../../code-quality/react/state-modeling.md) and
[Exhaustiveness](../../../code-quality/typescript/exhaustiveness.md) prescribe, so the two halves
differ only in where the box comes from.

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

### A Boundary Suspends Only on What Its Own Subtree Renders From

The container is one case of a wider rule: nothing known before a request waits inside the boundary
that wraps the request. A boundary suspends only on the fetches its own subtree renders from.
Headings, navigation, filter controls, action buttons and empty-state copy are known before any
request, so a boundary whose fallback replaces them is drawn at the wrong depth, and the symptom is
a page that blanks and redraws on every navigation instead of updating one region.

Move the boundary down until it wraps only the part that waits. Where that leaves several small
boundaries rather than one large one, that is the correct outcome: each region resolves on its own
schedule, and a slow request delays only what depends on it.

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

## An Overlay Gets One Frame Per Flow

A multi-step dialog is one frame, sized for its largest step, with the steps rendering inside it.
Sizing each step to itself makes the dialog resize between steps. Because a dialog is centered,
resizing moves it in both directions at once, so the "Next" button lands somewhere different from
where the cursor left it. The same applies to a popover whose contents load: reserve the panel, then
fill it.

The frame is the dialog itself. Its height is set for the largest step and its width is set as well,
because nothing above a dialog fixes its width and that width has to stay constant between steps.
The title sits at the top of the frame, and a body beneath the title fills what remains and holds
the step, so the title and the frame stay where they are while the step changes.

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
