<!-- Rule-sync: c0a18393fef6 -->

# Content-Sized Regions

A region whose size follows its content moves whatever shares its axis as the content changes. A
page frame owns the height a collection would otherwise take, and no two content-sized regions share
an axis.

## Content

### What Belongs Here

This page sets how a list or table page fixes its height, and how two regions of unknown size are
kept from competing for one axis.

### What Does Not

| Not this                                              | It goes here instead                                        |
| ----------------------------------------------------- | ----------------------------------------------------------- |
| A region that loads late or swaps between states      | [Stable Region Containers](./stable-region-containers.md)   |
| Media and fonts whose size is unknown until they load | [Declared Media Dimensions](./declared-media-dimensions.md) |

## The Page Frame Owns the Height

A list or table page does not grow with its rows. The frame is a column filling the viewport, and
the row region is the one part that scrolls, so the page is the same height at 0 rows and at 500.

```tsx
// Disallowed: the container grows with its rows, so the whole page scrolls and its height changes
// with the record count.
<div className='mx-auto max-w-7xl'>
  <header>{/* title, filters */}</header>
  <div>{/* rows */}</div>
</div>;

// Correct: the frame fills the viewport and only the row region scrolls.
<div className='flex h-full min-h-0 flex-col'>
  <header className='shrink-0'>{/* title, filters */}</header>
  <div className='min-h-0 flex-1 overflow-y-auto'>{/* rows */}</div>
</div>;
```

`min-h-0` on both elements is the part that is routinely omitted and is the reason the pattern
otherwise fails. A flex child's default `min-height` is `auto`, meaning "at least my content", so
without it the row region refuses to shrink below its content, `overflow-y-auto` never engages, and
the page scrolls as one, which is the exact behavior the frame was written to prevent.

The header keeps `shrink-0` for the mirror-image reason: without it, a long filter bar shrinks
instead of the scroll region, and the controls compress as rows are added.

The page frame is a convention new pages adopt rather than a description of every existing page. A
list page rendering an `mx-auto max-w-7xl` container that grows with its contents is legacy rather
than precedent.

## Regions of Unknown Size Never Compete for One Axis

Two siblings that both size to their content on the same axis cannot both be right, and whichever
resolves second moves the other. A sidebar sized by its longest entry beside a main column sized by
its longest row is the recurring case: neither has a width until both have data.

Two such regions are resolved one of three ways, in order of preference:

1. **Partition the axis**: give each region a fixed share, such as a `w-64` sidebar or a grid with
   declared column tracks, so neither region's content decides the split.
2. **Cap one region**: let it scroll inside its cap, so its content cannot influence the other.
3. **Recompose**: make only one region content-sized. Two unknowns on one axis are the signal to
   check whether the two belong in a stack rather than a row.

```tsx
// Disallowed: the sidebar and the main column both size to their content on one row, so whichever
// resolves second moves the other.
<div className='flex'>
  <aside>{/* item list */}</aside>
  <main>{/* conversation */}</main>
</div>;

// Correct: the sidebar takes a fixed share and the main column fills the rest.
<div className='flex'>
  <aside className='w-64 shrink-0'>{/* item list */}</aside>
  <main className='min-w-0 flex-1'>{/* conversation */}</main>
</div>;
```
