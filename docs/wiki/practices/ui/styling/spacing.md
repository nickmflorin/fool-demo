<!-- Rule-sync: e0aac51875a5 -->

# Spacing

Siblings are spaced by a gap on the container that holds them, never by a margin on the children.
That rules out `space-x-*` and `space-y-*` as well as a hand-placed `mt-*` or `ml-*`.

## Content

Two utilities put the same visible distance between two siblings. `gap-4` on a flex or grid
container asks the layout to leave 16px between its items; `space-y-4` on any container puts a
margin on every child but the last. On a static column of block elements they render identically,
and that is the last moment they behave the same: one is a property of the layout, the other a
selector over the DOM, and the two disagree the moment the container holds something that is not
laid out with its siblings.

### What Belongs Here

This page sets where the distance between siblings comes from, argues why the margin form is
disallowed even where it renders correctly today, and names what a margin is still for. The rule
does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a class list is grouped and split**: [Strings](../../code-quality/style/strings.md)
- **Whether a class list is extracted into a name**:
  [Class Name Abstractions](../../code-quality/react/class-name-abstraction.md)
- **The page-level gutter and the ownership of scroll**:
  [The Layout Module](../components/layout.md)

## The Rule

A `flex` or `grid` container carries `gap-*`, and its children carry no spacing utility of their
own. `space-x-*` and `space-y-*` are never written to space siblings apart, and a margin never
separates two siblings; the negative forms that make siblings overlap are the one exception, at the
foot of this page.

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

Tailwind, at the version `.yarnrc.yml` pins, compiles `space-y-4` to a rule on
`:where(& > :not(:last-child))` that sets `margin-block-end`, and sets `margin-block-start` under
`space-y-reverse` through the `--tw-space-y-reverse` variable the same rule reads. The selector's
subject is the DOM: every child except the last in document order. A gap's subject is the layout:
the flex or grid items, which excludes anything the container holds that is not laid out with them.

The difference lands the moment a container holds an absolutely positioned child (a badge pinned to
a corner, a popover rendered inside its trigger's parent so it can be positioned against it, a
tooltip anchor). That child is out of flow, so `gap` neither spaces it nor lets it disturb its
siblings. The margin selector counts it. Pinned last, it takes the `:last-child` slot, so the last
visible sibling receives a trailing margin and the column ends in a distance nobody asked for.
Pinned anywhere else, the child receives a margin of its own, which offsets a box positioned with
`bottom` and is dead weight otherwise. None of this reports: the column is a few pixels off, and the
cause is a selector no author wrote.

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

`gap` only works on a container, so the siblings it spaces have to share one, and that constraint is
the second thing it buys. A group with a container is one DOM node: it can be measured, hidden,
given a `data-*` attribute, found by a test, handed a `className` from a parent and moved as a unit.
A group spaced by margins on its members has no node of its own: it is whichever elements happen to
sit next to each other, and the spacing is the only evidence that they belong together.

The rhythm is also stated once. One `gap-4` on one node is the decision; four `mt-4` on four nodes
are four copies of it, and the copy that is missed, or edited to `mt-3` in isolation, produces the
uneven column that margin-spaced layouts are known for.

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

A margin between two siblings is a container that has not been written. The repair is to wrap the
siblings and give the wrapper the gap, never to keep the margin because the wrapper would be one
more element, because the element is the point.

What survives is a margin that is the effect rather than the rhythm, and there are two of those. The
first is the optical correction, such as a negative `-ml-1` pulling an icon's built-in padding back
into alignment with the text beside it, or a `mt-px` nudging a baseline. The second is the
deliberate overlap, such as a stack of portraits or a fan of cards each covering the edge of the one
before it, where a negative `-space-x-2` on the stack or a `-ml-2` on every member after the first
is the overlap itself. `gap` has no negative form, so overlap is the one distance between siblings a
margin is written for, and it is written as the overlap it is, never as a stand-in for a gap that
could have been positive.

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

This page governs new markup and deliberate rewrites. The web workspaces carry `space-x-*` and
`space-y-*` throughout, and those occurrences are not precedent. Rewrite one when the markup around
it is already being edited, and leave the rest to the change that touches them.
