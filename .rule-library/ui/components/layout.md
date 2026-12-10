---
description:
  'The layout module: which sidebar slot a rail belongs in, where min-w-0 goes, who owns scroll, and
  where the page gutter is declared'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.layout', 'ux.accessibility', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/layout.md -->

# The Layout Module

<!-- illustrative-paths: docs/wiki/reference/ui/components/layout.md -->

These rules govern composing the shared layout module, `@ui/base/components/layout/frame` and
`@ui/base/components/layout/pages`. How the module is built is
`docs/wiki/reference/ui/components/layout.md`.

## The Module Is React 19 Only, and the Peer Does Not Say So

`pages/context.ts` calls `use(PageContext)`, which React 18 lacks. The Themekit theme compiles
`@ui/base` under React 18, and the subpaths it imports must never reach `./components/layout/*`:
`docs/wiki/practices/workspaces/ui/base/react-versions.md` owns which subpaths those are and what
checks them.

- **The subpaths the Themekit theme imports never reach `./components/layout/*`.**
- **Never re-export anything from this module through `./components/react-18`, `./lib` or
  `./components/icons`.**
- **Never adopt a React 19 idiom inside a module any of those three reaches on the strength of this
  module using one.**

## A Route Inside the Frame Renders No `main` of Its Own

`AppLayout` renders `Main`, the document's one `main` landmark, on every page. A route that adds its
own gives the document two. `Main` is unexported so a consumer cannot render a second.

- **A route inside the `AppLayout` frame renders no `main` of its own.**

```tsx
// Disallowed: the frame already emitted `main`, so this is a second landmark.
<Page>
  <main>{children}</main>
</Page>

// Correct: the content is already inside the landmark the frame drew.
<Page>
  <PageContent>{children}</PageContent>
</Page>
```

## An Obliged Line Goes in the Footer Slot, Never in the Content Column

A `footer` descending from `main` maps to role `generic` rather than `contentinfo`, and the
component's own suite cannot see it, because testing-library maps the tag without the scoping
constraint.

- **Content a document is obliged to carry goes to `AppLayout`'s `footer` slot, which draws it below
  `main`, and never in the content column.**

```tsx
// components/RecordingDisclosure.tsx — invented, declared here for the example.
export const RecordingDisclosure: FC = () => (
  <footer>This session is recorded and kept for 30 days.</footer>
);

// Disallowed: the footer descends from `main`, so it is a generic div to a screen reader and
// landmark navigation never reaches the one line the page is obliged to carry.
<Page>
  <PageContent>{children}</PageContent>
  <RecordingDisclosure />
</Page>

// Correct: the page contributes the band and the frame places it, outside `main`.
<AppLayout footer={<RecordingDisclosure />}>
  <Page>
    <PageContent>{children}</PageContent>
  </Page>
</AppLayout>
```

- **A routed page reaches either `AppLayout` slot through its route's `handle`**: the route
  publishes the band or rail there, and the layout rendering `AppLayout` reads `useMatches()` for
  the deepest match declaring one.

## `SidebarLayout` Wraps the Content, Never the Page

`SidebarLayout` creates no landmark and nests at any depth. It wraps the content region so the title
still spans the full width.

- **`SidebarLayout` wraps the content region and never the page, so the title still spans the full
  width.**

```tsx
// Correct: the title spans, and the rail sits beside the content beneath it.
<Page>
  <PageHeader>Transcript</PageHeader>
  <SidebarLayout sidebar={<TranscriptOutline />}>
    <PageContent>{children}</PageContent>
  </SidebarLayout>
</Page>

// Disallowed: wrapping the page puts its title inside the split, so the heading is squeezed beside
// the rail rather than spanning the region.
<SidebarLayout sidebar={<TranscriptOutline />}>
  <Page>
    <PageHeader>Transcript</PageHeader>
    <PageContent>{children}</PageContent>
  </Page>
</SidebarLayout>
```

## Which Sidebar Slot a Rail Belongs In

What decides is whether the rail's content is unique to the page it renders on:

| The rail belongs to                                | Pass it to                  |
| -------------------------------------------------- | --------------------------- |
| The application, rendered once per document        | `AppLayout`'s `sidebar`     |
| One page, one layer down inside the content region | `SidebarLayout`'s `sidebar` |

- **A rail unique to the page it renders on goes to `SidebarLayout`'s `sidebar`, one layer down
  inside the content region.**
- **A rail that belongs to the application, rendered once per document, goes to `AppLayout`'s
  `sidebar`.**
- **Navigation repeated across a set of pages goes to `AppLayout`, which draws it beside `main`
  rather than inside it.**
- **A nested route needing its own rail still reaches `AppLayout`'s slot, through its `handle`.**

```tsx
// Correct: an outline of the transcript on screen is unique to this page, so it belongs inside the
// content region.
<Page>
  <SidebarLayout sidebar={<TranscriptOutline />}>
    <PageContent>{children}</PageContent>
  </SidebarLayout>
</Page>

// Disallowed: a section's navigation repeats across every page of that section, so it belongs in
// AppLayout's slot, beside the landmark rather than within it.
<Page>
  <SidebarLayout sidebar={<SettingsNav />}>
    <PageContent>{children}</PageContent>
  </SidebarLayout>
</Page>
```

## Never Put `min-w-0` and `min-w-full` on One Element

`min-w-0` is a row-item rule: a content region inside a horizontal row needs it to be narrower than
a wide child. A column item keeps `min-w-full` for the pin-all-three constraint instead, the three
classes `w-full max-w-full min-w-full` together. `cn` is tailwind-merge, whose `min-w` group keeps
only the last class without an error, so a collision quietly unpins the width.

- **A row item takes `min-w-0`, and a column item keeps `min-w-full` for the pin-all-three
  constraint, the three classes `w-full max-w-full min-w-full` together.**

```tsx
// Disallowed: tailwind-merge keeps only the last min-w class, so min-w-full is silently dropped
// and the width pin is gone with no error anywhere.
<div className={cn('min-w-full', 'min-w-0')} />

// Correct: each element carries the one min-w its axis needs — min-w-0 on a row item, min-w-full
// on a column item whose width is pinned.
<div className='min-w-0 grow' />
```

## Scroll Belongs to the Page

- **`AppRoot`, `AppLayout`, `Main` and `SidebarLayout` never scroll and take no scroll prop.**
- **Anything rendered into `Main` that needs to scroll is a `Page`.**
- **Never add a scroll flag to a frame region, not even one defaulting to off: set once, it leaves
  two scroll containers on one axis.**
- When the enclosing `Page` is scrollable, `PageContent` treats its own `isScrollable` as `false`,
  through `PageContext`.
- **`PageContext` is one flag, `{ isScrollable: boolean }`, and is never "completed" into the
  `state`/`actions`/`meta` context shape.**

## Declare a Responsive Gutter Above the Page, Not by Zeroing It

`Page` writes `--page-gutter` only when its `gutter` prop is passed, so an unset gutter inherits
from the nearest ancestor that declared one and falls back to `1.5rem`. An inline style carries no
breakpoint, so a surface whose insets change with the viewport declares them with classes above the
page. A page passing `gutter` still wins for its own subtree, for one surface that genuinely
differs.

- **A surface whose insets change with the viewport declares them with classes above the page.**

```tsx
// Correct: one declaration above the routed pages, and every page below inherits it.
<div className='[--page-gutter:1rem] min-[860px]:[--page-gutter:3rem]'>
  <Outlet />
</div>

// Disallowed: a page cancelling the default so an ancestor can hand-roll the insets it wanted.
// The zeroing prop is the tell that the gutter is being declared in the wrong place.
<Page gutter='0px'>{children}</Page>
```

## Never Pass a Heading Into `PageHeader`

`PageHeader` wraps its `children` into `PageTitle`, which renders an `h1`, only where its wrapping
predicate finds the wrapping safe: text and phrasing elements are wrapped, and anything that could
be a heading is left as it is. A heading passed in therefore replaces the `h1` rather than nesting
in it, so the page has no `h1` and its title loses the title's type scale. Any component is assumed
to bring its own heading, is left unwrapped and loses the type scale the same way.

- **Pass `PageHeader` text or phrasing elements only, never a heading and never a component.**

```tsx
// Disallowed: the h2 is left unwrapped rather than nested in the h1, so the page has no h1 and the
// title renders at the h2's level without PageTitle's type scale.
<PageHeader>
  <h2>Profile</h2>
</PageHeader>

// Correct: the string is the title, and PageHeader supplies the heading element.
<PageHeader>Profile</PageHeader>
```
