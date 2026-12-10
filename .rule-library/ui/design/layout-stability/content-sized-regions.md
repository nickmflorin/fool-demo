---
description:
  'A list or table page does not grow with its rows, and two regions that size to their content
  never share one axis'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['ux.layout']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/layout-stability/content-sized-regions.md -->

# Content-Sized Regions

A region whose size follows its content moves whatever shares its axis as the content changes. A
page frame owns the height a collection would otherwise take, and no two content-sized regions share
an axis.

## The Page Frame Owns the Height

- **A list or table page does not grow with its rows: the frame is a column that fills the viewport,
  and the row region is the one part that scrolls, so the page height is the same at 0 rows and
  at 500.**
- **`min-h-0` on both the frame and the row region is required.** A flex child's default
  `min-height` is `auto`, so without it the row region grows to its content and the whole page
  scrolls.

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

## Regions of Unknown Size Never Compete for One Axis

- **Two siblings that both size to their content on the same axis are disallowed.** Resolve it one
  of three ways, in order of preference: partition the axis into fixed shares, cap one region and
  let it scroll, or recompose so only one region is content-sized.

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
