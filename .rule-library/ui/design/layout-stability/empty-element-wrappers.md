---
description:
  'An element with nothing to show is never rendered: a wrapper renders only where its content does,
  unless it shows content of its own, so no empty box takes a gap, a padding or a place in the
  layout'
paths:
  - '<frontend-workspace>/**/*.tsx'
  - '<ui-workspace>/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/empty-element-wrappers.md -->

# Empty Element Wrappers

An element with nothing to show is never rendered. Where the content an element exists to hold
renders nothing, the element is left out with it, so no empty box takes a gap, a padding, a border
or a place in the layout.

Five neighboring subjects have rules of their own:

- How code decides whether a node renders:
  `docs/wiki/practices/code-quality/react/renderable-node-checks.md`.
- How a condition is written in JSX:
  `docs/wiki/practices/code-quality/react/conditional-rendering.md`.
- A slot prop wrapped in its part: `docs/wiki/practices/code-quality/react/slot-props.md`.
- A container that keeps the layout steady while a region loads or swaps states:
  `docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`.
- What a region shows when it fails: `docs/wiki/practices/ui/design/failed-regions.md`.

## What Renders Nothing

- **`null`, `undefined`, `true`, `false`, a blank string, an empty array, a fragment whose children
  all render nothing, and a component that returns `null` each render nothing.**
- **`0` renders its digit, so it is content.**
- **A value may render nothing wherever its type admits one of those**: a `ReactNode`, an optional
  prop, a string that may be blank, an array that may be empty, a lookup that may miss.

## The Element Follows Its Content

- **An element whose only content may render nothing renders only where that content does.** The
  element is any node drawn around the content, such as a wrapper, a card, an alert, a list, a row,
  a label or a cell.

```tsx
interface NoteCardProps {
  readonly note?: ReactNode;
}

// Disallowed: the note is the card's only content, so without one the card's border and padding
// still draw around nothing, and the card takes its place in the layout.
export const NoteCard: FC<NoteCardProps> = ({ note }) => (
  <div className='rounded-md border p-3'>{note}</div>
);

// Correct: the card renders only where the note does.
export const NoteCard: FC<NoteCardProps> = ({ note }) =>
  nodeHasRenderableContent(note) ? <div className='rounded-md border p-3'>{note}</div> : null;
```

- **An element that shows content of its own renders whatever its optional part holds, and leaves
  out only the part that is empty.** Content of its own is text, an icon, a control or media the
  reader sees beside the optional part. A border, a background, a padding, a minimum size and a role
  are never content of its own: they are what makes an empty element visible, or announced.

```tsx
interface FieldProps {
  readonly children: ReactNode;
  readonly hint?: ReactNode;
  readonly label: string;
}

// Disallowed: the field leaves the empty part in, so without a hint the paragraph is still a flex
// item, the column's gap is applied below the control, and the field reads as carrying extra
// padding.
export const Field: FC<FieldProps> = ({ children, hint, label }) => (
  <div className='flex flex-col gap-2'>
    <span>{label}</span>
    {children}
    <p className='text-sm'>{hint}</p>
  </div>
);

// Correct: the field shows its label and its control whatever the hint holds, and leaves out only
// the paragraph, which renders where the hint does.
export const Field: FC<FieldProps> = ({ children, hint, label }) => (
  <div className='flex flex-col gap-2'>
    <span>{label}</span>
    {children}
    {nodeHasRenderableContent(hint) ? <p className='text-sm'>{hint}</p> : null}
  </div>
);
```

- **A caller never draws an element of its own around a component that may render nothing.** The
  element moves into the component, so whether anything renders is decided in one place, beside the
  content, and never again by a caller.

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

- **A list, a grid or a table body with no item renders no container.** It renders its empty state,
  or nothing.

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

- **Where the element must always appear, as the alert for a failed action must, its content falls
  back to content that always renders.**

```tsx
interface ActionAlertProps {
  readonly fallback: string;
  readonly message?: ReactNode;
}

// Disallowed: the alert must appear, and its content has no fallback, so a failure that carries no
// message draws the alert's border and padding around nothing, announced with no text.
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

- **An empty element is left out of the tree, never hidden by a class.** `hidden` and `empty:hidden`
  leave it in the document, and `invisible` or a zero size still takes the gap.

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

- **An element whose box is what the reader sees is not empty**: a divider, a skeleton, an image or
  a control.
- **A placeholder for a part a region cannot show is not empty**, per
  `docs/wiki/practices/ui/design/failed-regions.md`.
- **A container that holds a region's swapping states is not empty**, because one state always fills
  it, per `docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`.
