---
description:
  'Code deciding whether a node renders uses nodeHasRenderableContent, never a presence or
  truthiness check; a string is tested for a blank and an array for its length, and a component that
  may render nothing is never tested by its caller'
paths:
  - '<frontend-workspace>/**/*.tsx'
  - '<ui-workspace>/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/renderable-node-checks.md -->

# Renderable Node Checks

A check that decides whether something renders asks whether it puts anything on the page, never
whether a value is present. What renders nothing, and the elements such a check decides, are
`docs/wiki/practices/ui/design/layout-stability/empty-element-wrappers.md`.

## Deciding Whether a Node Renders

- **Code deciding whether a `ReactNode` renders uses `nodeHasRenderableContent` from `@ui/base/lib`,
  never a presence check.**

```tsx
// Disallowed: a presence check, which `hint={null}`, `hint=''` and an empty fragment each pass, and
// each draws an empty paragraph.
const hasHint = hint !== undefined;

// Correct: the node is tested for renderable content.
const hasHint = nodeHasRenderableContent(hint);
```

- **An optional `ReactNode` prop is never conditioned on its truthiness, as in
  `prop ? <div>{prop}</div> : null`.** The guard is `nodeHasRenderableContent`, because an empty
  array and an empty fragment are truthy and render nothing, and `0` is falsy and renders.

```tsx
interface CalloutProps {
  readonly footer?: ReactNode;
}

// Disallowed: a truthy guard on a `ReactNode`, so `footer={[]}` and `footer={<></>}` draw an empty
// bordered footer, and `footer={0}` drops a count the reader should see.
export const Callout: FC<CalloutProps> = ({ footer }) =>
  footer ? <div className='border-t pt-2'>{footer}</div> : null;

// Correct: the node is tested for renderable content.
export const Callout: FC<CalloutProps> = ({ footer }) =>
  nodeHasRenderableContent(footer) ? <div className='border-t pt-2'>{footer}</div> : null;
```

- **`nodeHasRenderableContent` is never handed a component's element.** The element is a node
  however the component renders, so a component that may render nothing draws its own wrapper and
  its caller tests nothing.

```tsx
// Disallowed: the function is handed a component's element, so the box draws for an order with no
// tag, where `TagList` returns `null`.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  {nodeHasRenderableContent(<TagList tags={order.tags} />) ? (
    <div className='rounded-md border p-3'>
      <TagList tags={order.tags} />
    </div>
  ) : null}
</div>;

// Correct: `TagList` draws the box itself, so the caller tests nothing and renders it as it is.
<div className='flex flex-col gap-4'>
  <OrderSummary order={order} />
  <TagList tags={order.tags} />
</div>;
```

- **A value typed as a string is tested for a blank, and an array for its length.**

```tsx
interface SectionProps {
  readonly title?: string;
}

// Disallowed: the string is tested for presence rather than a blank, so a title of spaces passes
// and the heading draws with nothing to read.
const hasTitle = title !== undefined && title !== '';

// Correct: the string is tested for a blank.
const hasTitle = title !== undefined && title.trim() !== '';
```
