---
description:
  'Siblings are spaced by a gap on the container that holds them, never by space-* or a margin on
  the children'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/styling/spacing.md -->

# Spacing

Siblings are spaced by a gap on the container that holds them, never by a margin on the children.
That rules out `space-x-*` and `space-y-*` as well as a hand-placed `mt-*` or `ml-*`.

Neighboring subjects:

- A class list's grouping and splitting: `docs/wiki/practices/code-quality/style/strings.md`.
- Whether a class list is extracted into a name:
  `docs/wiki/practices/code-quality/react/class-name-abstraction.md`.
- The page-level gutter and the ownership of scroll: `docs/wiki/practices/ui/components/layout.md`.

## The Rule

- **A `flex` or `grid` container carries `gap-*`, and its children carry no spacing utility of their
  own.**
- **`space-x-*` and `space-y-*` are never written to space siblings apart, and a margin never
  separates two siblings.**
- **The one exception is the negative forms that make siblings overlap, under _What a Margin Is
  Still For_ below.**

```tsx
// Correct: the container owns the rhythm, and each child is only itself.
<div className='flex flex-col gap-4'>
  <ItemCard item={primary} />
  <ItemCard item={secondary} />
  <SessionCallout session={session} />
</div>

// Disallowed: a margin on every child but the last, applied by a selector that knows nothing about
// which children take part in the layout.
<div className='space-y-4'>
  <ItemCard item={primary} />
  <ItemCard item={secondary} />
  <SessionCallout session={session} />
</div>

// Disallowed: three spacing decisions on three nodes, and nothing says that they are one decision.
<div>
  <ItemCard item={primary} />
  <ItemCard item={secondary} className='mt-4' />
  <SessionCallout session={session} className='mt-4' />
</div>
```

## A Margin Selector Cannot See Who Is in the Layout

`space-y-*` selects every DOM child but the last, where `gap` spaces only the flex or grid items. An
absolutely positioned child (a badge pinned to a corner, a popover rendered inside its trigger's
parent, a tooltip anchor) is out of flow, so `gap` ignores it and the margin selector counts it:
pinned last, it takes the `:last-child` slot and the last visible sibling gains a trailing margin.
Nothing reports it.

```tsx
// Correct: the pinned badge is out of flow, and `gap-3` spaces the two cards as if it were absent.
<div className='relative flex flex-col gap-3'>
  <ItemCard item={primary} />
  <ItemCard item={secondary} />
  <UnreadBadge className='absolute top-2 right-2' count={unread} />
</div>

// Disallowed: the badge is the last DOM child, so `secondary` is no longer `:last-child` and
// carries a margin below it. The column is 12px taller than its content, and nothing says why.
<div className='relative space-y-3'>
  <ItemCard item={primary} />
  <ItemCard item={secondary} />
  <UnreadBadge className='absolute top-2 right-2' count={unread} />
</div>
```

## A Gap Forces the Group Into a Node

`gap` works only on a container, so the siblings it spaces share one node, and a group of siblings
is spaced by one `gap-*` on that node rather than a margin on each member.

- **A group of siblings is spaced by one `gap-*` on the node that holds them, never by a margin on
  each member.**

```tsx
// Correct: the actions are a group, so they have a node, and the node carries their spacing.
<footer className='flex items-center justify-end gap-2'>
  <Button variant='ghost'>Cancel</Button>
  <Button>Save changes</Button>
</footer>

// Disallowed: two adjacent buttons with a margin between them are not a group anything can address.
<>
  <Button variant='ghost'>Cancel</Button>
  <Button className='ml-2'>Save changes</Button>
</>
```

## What a Margin Is Still For

A margin between two siblings is a container that has not been written. Wrap the siblings and give
the wrapper the gap, never keep the margin because the wrapper would be one more element.

- **Wrap the siblings and give the wrapper the gap, never keep the margin because the wrapper would
  be one more element.**

Two margins survive, because each is the effect rather than the rhythm:

- **A margin may be an optical correction, such as a negative `-ml-1` pulling an icon's built-in
  padding back into alignment with the text beside it, or a `mt-px` nudging a baseline.**
- **A margin may be a deliberate overlap, such as a stack of portraits or a fan of cards, where a
  negative `-space-x-2` on the stack or a `-ml-2` on every member after the first is the overlap
  itself.** `gap` has no negative form.
- **Write an overlap as the overlap it is, never as a stand-in for a gap that could have been
  positive.**

```tsx
// Correct: the members are meant to cover one another, and a gap cannot go negative.
<div className='flex -space-x-2'>
  <Portrait item={primary} className='ring-2 ring-background' />
  <Portrait item={secondary} className='ring-2 ring-background' />
  <Portrait item={observer} className='ring-2 ring-background' />
</div>

// Disallowed: the portraits sit apart rather than covering one another, so `space-x-2` stands in
// for the positive `gap-2` the stack could carry.
<div className='flex space-x-2'>
  <Portrait item={primary} className='ring-2 ring-background' />
  <Portrait item={secondary} className='ring-2 ring-background' />
  <Portrait item={observer} className='ring-2 ring-background' />
</div>
```

## Applying the Convention

The web workspaces carry `space-x-*` and `space-y-*` throughout, and those are not precedent: one is
rewritten when the markup around it is edited.

- **A `space-x-*` or `space-y-*` is rewritten when the markup around it is edited.**
