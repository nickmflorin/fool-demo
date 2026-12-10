<!-- Rule-sync: b5f58be1494e -->

# Slot Props

Some components take a slot's content as a node or a string, usually typography, and style it
through a separate part component. Take an invented `Notice` that takes `title: ReactNode` and
renders it in a `NoticeTitle` part, which carries the title's type and its place in the layout. The
prop is a shorthand for the part, so the component wraps whatever node it receives in that part.

```tsx
// Notice/NoticeTitle.tsx — invented for the example.
export const NoticeTitle: FC<SlotProps> = ({ children }) => (
  <h2 className='text-title-sm text-foreground'>{children}</h2>
);
```

The rule reaches only a prop that already has such a part. It never asks for a part component to be
created for every `ReactNode` prop: a prop the component renders as it is, such as a free content
area or an icon it places, needs no wrapper, and a part is added only where styling has to be
applied on top of the content.

## Why Every Node Is Wrapped

A prop typed `ReactNode` accepts an element as readily as a string, and copy often arrives as an
element: a localized title is a component rendering the copy, per
[Prefer Content Text](prefer-content-text.md). A component that wraps only a node it can prove is a
string leaves that element outside its part, and the failure is silent: the copy renders, only
without the part's type. Passing a string at each call site to dodge it would move the defect into
every caller, so the fix is made once, in the component.

## Why Some Nodes Are Not

Two nodes are left unwrapped, and each guards against a defect the wrap would cause:

- **A node that renders nothing**: `null`, `false`, an empty string and an empty fragment would draw
  an empty part, which still takes its row and its gap.
- **A node that already is the part**: a caller that needs the part's own props, such as an `id`,
  passes `<NoticeTitle>` directly, and wrapping it again would nest one title inside another. The
  part itself is recognized by identity, so it needs no mark.

## The Helpers Make the Decision

`slotNode` and `slotAnyNode`, exported from `@ui/base/lib`, encode both cases, so a component does
not restate them. `slotNode` serves a part whose content model is restricted, such as a heading: it
wraps text, phrasing elements, the components a caller names as rendering phrasing content and the
components marked with `markPhrasingContent`, and leaves an unmarked opaque component unwrapped,
because a heading nested in a heading is invalid markup and a screen reader announces two headings
for one title. `slotAnyNode` serves a part that admits any content, such as an icon's box, where
declining would leave a component outside the box that positions it.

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

### A Phrasing Component Marks Itself

<!-- forward-ref: #3595: markPhrasingContent exported from @ui/base/lib -->

> **Forward reference.** `@ui/base/lib` exports no `markPhrasingContent` today, and a caller names
> such a component in `slotNode`'s `alwaysWrapped` argument.

No predicate can see through an opaque component to learn what it renders, so `slotNode` cannot tell
a component rendering a span of copy from one rendering a block. A component that always renders
phrasing content therefore marks itself with `markPhrasingContent`, and every slot wraps it without
its caller naming it. The call marks the component in place and returns nothing, so it runs once
beside the declaration and every use renders the component as declared. Under `asChild`, the
decision follows the element it is given as its child, so a heading child is not wrapped in a second
heading.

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
