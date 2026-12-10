<!-- Rule-sync: b7e747fe10a1 -->

# Empty Element Wrappers

An element with nothing to show is never rendered. An empty element is not invisible to the layout:
it is still a child of its parent, so the parent spaces it, sizes it and counts it, and the reader
sees the result as padding nobody asked for, a border around nothing or a shift in what sits beside
it. Where the content an element exists to hold renders nothing, the element is left out with it.

## Content

A component decides two things when it renders: what content to show, and what to draw around that
content. The two decisions sit on different lines, and the second is written as if the first always
produced something. This page is about the case where it does not.

### What Belongs Here

This page sets when an element renders at all: what counts as rendering nothing, which component
draws a wrapper that may be empty, which empty boxes are deliberate, and the container a swap of
states slots into.

### What Does Not

Five neighboring subjects have pages of their own:

| Not this                                                   | It goes here instead                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------- |
| How code decides whether a node renders                    | [Renderable Node Checks](../../../code-quality/react/renderable-node-checks.md) |
| Whether a condition is written as a ternary or with `&&`   | [Conditional Rendering](../../../code-quality/react/conditional-rendering.md)   |
| How a slot prop is wrapped in its part                     | [Slot Props](../../../code-quality/react/slot-props.md)                         |
| What keeps the layout steady while a region loads or swaps | [Stable Region Containers](./stable-region-containers.md)                       |
| What a region shows when it fails                          | [Failed Regions](../failed-regions.md)                                          |

## What Renders Nothing

React puts nothing on the page for `null`, `undefined`, `true`, `false`, an empty array, and a
fragment whose children all render nothing. A blank string renders a text node with nothing to read,
and a component that returns `null` renders nothing however it is written at the call site. `0` is
the one falsy value that renders, as its digit, so it is content.

The question that matters is what a value's type admits, because the value itself is known only when
the component runs. A `ReactNode` prop admits every value in that list. So do an optional prop, a
string that may be blank, an array that may be empty, and a lookup that may miss. Each is content
that may render nothing, and an element drawn around it unconditionally is an element that may be
empty.

## The Element Follows Its Content

An element whose only content may render nothing renders only where that content does, because an
empty element costs the reader in three ways that no compiler or linter reports:

1. **Spacing**: a `gap` on a flex or grid container applies between every item the container holds,
   and an element with no content is still an item, so the reader sees a doubled gap where a sibling
   appears to be missing
2. **The box**: a padding, a border, a background and a minimum size all draw whether or not
   anything sits inside them, so an empty card is a visible rectangle and an empty alert is a
   colored band with no message
3. **Meaning**: an element with a role is announced by a screen reader whether or not it holds text,
   a list with no item is announced as a list, and a selector such as `:last-child` counts the empty
   element as the child it is

The diagram shows the first cost on a field whose hint paragraph renders without a hint:

```text
  With a hint            Without one, the paragraph still drawn

  ┌─────────────┐        ┌─────────────┐
  │ Label       │        │ Label       │
  │   gap       │        │   gap       │
  │ Control     │        │ Control     │
  │   gap       │        │   gap       │   the gap spaces a paragraph of no height,
  │ Hint        │        │             │   so the field reads as padded at the bottom
  └─────────────┘        └─────────────┘
```

The properties in the second cost are what makes an empty element visible, which is why none of them
exempts an element from this rule. What exempts one is content of its own: text, an icon, a control
or media the reader sees beside the optional part. Such an element still renders, and leaves out
only the part that is empty, as the field does with its hint.

```tsx
interface FieldProps {
  readonly children: ReactNode;
  readonly hint?: ReactNode;
  readonly label: string;
}

// Disallowed: without a hint the paragraph is still a flex item, so the column's gap is applied
// below the control and the field reads as carrying extra padding.
export const Field: FC<FieldProps> = ({ children, hint, label }) => (
  <div className='flex flex-col gap-2'>
    <span>{label}</span>
    {children}
    <p className='text-sm'>{hint}</p>
  </div>
);

// Correct: the field shows its label and its control whatever the hint holds, and the paragraph
// renders only where the hint does.
export const Field: FC<FieldProps> = ({ children, hint, label }) => (
  <div className='flex flex-col gap-2'>
    <span>{label}</span>
    {children}
    {nodeHasRenderableContent(hint) ? <p className='text-sm'>{hint}</p> : null}
  </div>
);
```

### A Component That May Render Nothing Owns Its Wrapper

A component that returns `null` when it has nothing to show is correct, and rendering it as it is
leaves nothing behind. The empty box appears when a caller draws an element of its own around it:
the component renders nothing, and the caller's box stays on the page. The question that wrapper
raises is whether it belongs inside the component. Moved there, the one check that leaves out the
content leaves out the box with it. Kept in the caller, the box needs a second check, and two checks
on the same data drift apart the first time the component narrows what it shows.

```tsx
// Disallowed: the caller draws a box around a component that returns `null` for an order with no
// tag, so the bordered box stays on the page with nothing in it.
export const TagList: FC<TagListProps> = ({ tags }) =>
  tags.length > 0 ? (
    <ul className='flex gap-2'>
      {tags.map(tag => (
        <li key={tag.id}>{tag.label}</li>
      ))}
    </ul>
  ) : null;

<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <div className='rounded-md border p-3'>
    <TagList tags={order.tags} />
  </div>
</div>;

// Correct: the box is part of what `TagList` renders, so the one check that leaves out the tags
// leaves out the box with them, and the caller renders the component as it is.
export const TagList: FC<TagListProps> = ({ tags }) =>
  tags.length > 0 ? (
    <ul className='flex gap-2 rounded-md border p-3'>
      {tags.map(tag => (
        <li key={tag.id}>{tag.label}</li>
      ))}
    </ul>
  ) : null;

<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <TagList tags={order.tags} />
</div>;
```

A collection is the same case at a larger size. A list, a grid or a table body with no item renders
no container: the page shows the collection's empty state, which is content, or nothing.

```tsx
// Disallowed: an order with no line still renders the list container, which the column's gap
// spaces and a screen reader announces as a list of no items.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <ul className='flex flex-col gap-2'>
    {order.lines.map(line => (
      <OrderLine key={line.id} line={line} />
    ))}
  </ul>
</div>;

// Correct: the list renders only where it has an item, and the empty state stands in for it inside
// the one container that holds either state.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <div className='flex grow flex-col'>
    {order.lines.length > 0 ? (
      <ul className='flex flex-col gap-2'>
        {order.lines.map(line => (
          <OrderLine key={line.id} line={line} />
        ))}
      </ul>
    ) : (
      <p>No lines yet.</p>
    )}
  </div>
</div>;
```

### An Element That Must Appear Has Content That Always Renders

Leaving the element out is wrong where the design requires it. A failed action has to tell the
reader it failed, so removing the alert because its message is missing trades an empty box for
silence. There the content is what gets fixed: it falls back to content that always renders, so the
element is never the empty case.

```tsx
interface ActionAlertProps {
  readonly fallback: string;
  readonly message?: ReactNode;
}

// Disallowed: a failure that carries no message draws the alert's border and padding around
// nothing, and the alert is announced with no text.
export const ActionAlert: FC<ActionAlertProps> = ({ message }) => (
  <p className='rounded-md border p-3' role='alert'>
    {message}
  </p>
);

// Correct: a failed action always shows its alert, so the message falls back to text that always
// renders.
export const ActionAlert: FC<ActionAlertProps> = ({ fallback, message }) => (
  <p className='rounded-md border p-3' role='alert'>
    {nodeHasRenderableContent(message) ? message : fallback}
  </p>
);
```

### Hiding an Empty Element Is Not Leaving It Out

A class does not repair an empty element. `invisible` and a zero size keep the element in the
layout, so the gap still applies to it. `hidden` and `empty:hidden` take it out of the layout and
leave it in the document, where a structural selector still counts it and the next reader of the
markup finds an element with no purpose. The element is left out of the tree.

```tsx
// Disallowed: a class hides the empty paragraph instead of leaving it out, so it stays in the
// document, where a `:last-child` selector still counts it.
<div className='flex flex-col gap-2'>
  {children}
  <p className='text-sm empty:hidden'>{hint}</p>
</div>;

// Correct: the paragraph is left out of the tree where the hint renders nothing.
<div className='flex flex-col gap-2'>
  {children}
  {nodeHasRenderableContent(hint) ? <p className='text-sm'>{hint}</p> : null}
</div>;
```

## A Box That Is Its Own Content

Some elements are meant to be seen with nothing inside them, and they are not what this page rules
out. A divider, a skeleton, an image and a control are each a box the reader sees. A placeholder for
a part a region cannot show keeps the region's shape, which [Failed Regions](../failed-regions.md)
requires. A container that holds a region's swapping states is never empty either, because one state
always fills it, as [Stable Region Containers](./stable-region-containers.md) sets out. What
separates these from an empty element is intent: each was written to occupy its space, and an empty
element occupies space only because no code decided whether it should.
