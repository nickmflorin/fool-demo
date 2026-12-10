---
description:
  'A component that styles a slot prop through a separate part, as a title prop is styled by a title
  part, wraps every node the prop receives in that part, unless it renders nothing or already is the
  part'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/slot-props.md -->

# Slot Props

Where a component takes a slot's content as a node or a string, usually typography, and styles it
through a separate part component, it wraps whatever node the prop receives in that part. The
examples use an invented `Notice`, which takes `title: ReactNode` and styles it with a `NoticeTitle`
part:

```tsx
// Notice/NoticeTitle.tsx — invented for the example.
export const NoticeTitle: FC<SlotProps> = ({ children }) => (
  <h2 className='text-title-sm text-foreground'>{children}</h2>
);
```

This rule reaches only a prop that already has such a part. A `ReactNode` prop the component renders
as it is never needs a part component to wrap it.

- **The component wraps the node whatever it is: a string, a number, an element, a fragment or an
  array.** Wrapping only a node proven to be a string leaves every element unstyled.
- **A node that renders nothing renders nothing: the component draws no empty part for `null`,
  `false`, an empty string or an empty fragment.**
- **A node that already is the part is left as it is, so the component never wraps a caller's
  `<NoticeTitle>` twice.** The part itself is recognized by identity, so it needs no mark.
- **`slotNode` and `slotAnyNode` from `@ui/base/lib` make the decision.** `slotNode` serves a part
whose content model is restricted, such as a heading, and leaves an unmarked opaque component
unwrapped rather than nest a block in it. `slotAnyNode` serves a part that admits any content.
<!-- forward-ref: #3595: markPhrasingContent exported from @ui/base/lib -->

- **A component that always renders phrasing content marks itself with `markPhrasingContent` from
  `@ui/base/lib`, so `slotNode` wraps it.** The call marks the component in place and returns
  nothing, so it runs once beside the declaration and every use renders the component as declared.
  Under `asChild`, the decision follows the element the marked component is given as its child.
  Today `@ui/base/lib` exports no `markPhrasingContent`, and a caller names such a component in
  `slotNode`'s `alwaysWrapped` argument.

```tsx
// Correct: the title is wrapped in its part unless it renders nothing or already is the part.
export const Notice: FC<NoticeProps> = ({ title, children }) => (
  <section className='grid gap-2'>
    {slotNode(title, 'title', NoticeTitle)}
    {children}
  </section>
);

// Disallowed: only a string is wrapped, so an element passed as the title renders unstyled.
export const Notice: FC<NoticeProps> = ({ title, children }) => (
  <section className='grid gap-2'>
    {typeof title === 'string' ? <NoticeTitle>{title}</NoticeTitle> : title}
    {children}
  </section>
);

// Disallowed: every node is wrapped, so a caller's `NoticeTitle` is nested in a second one.
export const Notice: FC<NoticeProps> = ({ title, children }) => (
  <section className='grid gap-2'>
    <NoticeTitle>{title}</NoticeTitle>
    {children}
  </section>
);
```

```tsx
// LocalizedText.tsx — invented for the example: it always renders a span of copy, and its own
// module marks it once, directly after the declaration.
export const LocalizedText: FC<LocalizedTextProps> = ({ copyKey }) => {
  const copy = useCopy(copyKey);
  return <span>{copy}</span>;
};

markPhrasingContent(LocalizedText);
```

```tsx
// Correct: `LocalizedText`'s own module marks it, so `Notice` wraps it in `NoticeTitle`.
<Notice title={<LocalizedText copyKey='invoice.overdue' />}>{body}</Notice>;

// Disallowed: `LocalizedText`'s module leaves it unmarked, so `slotNode` cannot see that it renders
// phrasing content and leaves the title outside `NoticeTitle`, unstyled.
<Notice title={<LocalizedText copyKey='invoice.overdue' />}>{body}</Notice>;
```

- **Where a consumer leaves a part unstyled, fix the component, and never work around it at the call
  site.**
