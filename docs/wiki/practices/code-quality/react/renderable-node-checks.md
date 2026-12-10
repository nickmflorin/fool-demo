<!-- Rule-sync: 91c5335fc104 -->

# Renderable Node Checks

A check that decides whether something renders asks whether it puts anything on the page, never
whether a value is present. The two questions have different answers for the values a wrapper
depends on, and every difference between them is an empty box or a dropped piece of content.

## Content

A wrapper renders only where its content does, as
[Empty Element Wrappers](../../ui/design/layout-stability/empty-element-wrappers.md) requires. This
page sets how code finds out whether the content does.

### What Belongs Here

This page sets which test decides whether a node, a string or an array renders, and where a
component that may render nothing is tested.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                                 | It goes here instead                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| What renders nothing, and which element a check decides  | [Empty Element Wrappers](../../ui/design/layout-stability/empty-element-wrappers.md) |
| Whether a condition is written as a ternary or with `&&` | [Conditional Rendering](conditional-rendering.md)                                    |

## Deciding Whether a Node Renders

A presence check answers a different question from the one a wrapper depends on.
`hint !== undefined` is true for `null`, for a blank string and for an empty fragment, and each of
those renders nothing. `nodeHasRenderableContent` from `@ui/base/lib` reports whether the node puts
anything on the page.

```tsx
// Disallowed: `hint={null}`, `hint=''` and an empty fragment each pass this, and each draws an
// empty paragraph.
const hasHint = hint !== undefined;

// Correct: the node is tested for renderable content.
const hasHint = nodeHasRenderableContent(hint);
```

### A Truthy Guard Is Wrong in Both Directions

The shortest guard on an optional `ReactNode` prop is its truthiness, as in
`prop ? <div>{prop}</div> : null`, and it fails both ways. An empty array and an empty fragment are
truthy and render nothing, so the wrapper draws empty. `0` is falsy and renders its digit, so the
wrapper and the count inside it are dropped. A `ReactNode` is not a boolean, and the guard on it is
`nodeHasRenderableContent`.

```tsx
interface CalloutProps {
  readonly footer?: ReactNode;
}

// Disallowed: `footer={[]}` and `footer={<></>}` draw an empty bordered footer, and `footer={0}`
// drops a count the reader should see.
export const Callout: FC<CalloutProps> = ({ footer }) =>
  footer ? <div className='border-t pt-2'>{footer}</div> : null;

// Correct: the node is tested for renderable content.
export const Callout: FC<CalloutProps> = ({ footer }) =>
  nodeHasRenderableContent(footer) ? <div className='border-t pt-2'>{footer}</div> : null;
```

### A Component's Element Is Never Tested

The function reads the node and never what a component returns, because finding that out would mean
rendering the component. A component's element is therefore a node however the component renders,
and testing it is always true. A component that may render nothing draws its own wrapper, as
[Empty Element Wrappers](../../ui/design/layout-stability/empty-element-wrappers.md) requires, so
its caller has nothing to test.

```tsx
// Disallowed: the box draws for an order with no tag, where `TagList` returns `null`.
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

### A String or an Array Needs No Function

A value typed as a string is tested for a blank, and an array for its length, since neither can hold
a node the function would have to read. A string of spaces is not empty, and renders a text node
with nothing to read.

```tsx
interface SectionProps {
  readonly title?: string;
}

// Disallowed: a title of spaces passes, and the heading draws with nothing to read.
const hasTitle = title !== undefined && title !== '';

// Correct: the string is tested for a blank.
const hasTitle = title !== undefined && title.trim() !== '';
```
