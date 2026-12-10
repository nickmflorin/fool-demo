<!-- Rule-sync: ae88c8b7620f -->

# The Layout Module

<!-- illustrative-paths: packages/auth -->

This page holds the rules for composing the shared layout module: `@ui/base/components/layout/frame`
and `@ui/base/components/layout/pages`. The rules do not reach a test file: a `*.test.*` or
`*.spec.*` file is outside them.

Most of what follows exists because the failures are silent. A second landmark, a dropped width pin
and a nested scroll container are failures of that kind: none throws, none fails a build, and each
surfaces later as a layout nobody can explain.

## The Module Is React 19 Only, and the Peer Does Not Say So

`pages/context.ts` calls `use(PageContext)`, which does not exist in React 18. The Themekit theme
compiles `@ui/base` under React 18, and the subpaths it imports must never reach
`./components/layout/*`. Which subpaths those are, why the package peer stays `react: ">=18"`, and
what checks the boundary are in `docs/wiki/practices/workspaces/ui/base/react-versions.md`.

Two obligations follow:

- Never re-export anything from this module through `./components/react-18`, `./lib` or
  `./components/icons`.
- Never adopt a React 19 idiom inside a module any of those three reaches on the strength of this
  module using one.

A type import counts as much as a value import: `auth`, the workspace in `packages/auth` that holds
the Themekit theme, imports only `BrandIconProps` from `./components/icons`, but its typecheck still
compiles every module that subpath reaches.

```typescript
// src/components/react-18/index.ts
// Correct: the barrel auth imports re-exports components that run on React 18.
export { Button } from '../buttons/Button';

// Disallowed: the same barrel re-exports a layout component, which calls React 19's `use`.
export { PageContent } from '../layout/pages';
```

The theme's typecheck catches a violation of either, and why it does is argued in
`docs/wiki/practices/workspaces/ui/base/react-versions.md`.

## A Route Inside the Frame Renders No `main` of Its Own

`Main` draws the document's one `main` landmark, and `AppLayout` renders `Main` on every page. A
route that adds its own gives the document two:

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

A `footer` element descending from `main` maps to role `generic` rather than `contentinfo`, so a
page rendering a disclosure inside its own content column loses the landmark. The component's own
suite cannot see it, because testing-library maps the tag without consulting the scoping constraint.
Content a document is obliged to carry therefore goes to `AppLayout`'s `footer` slot, which draws it
below `main`:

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

A routed page reaches the slot through its route's `handle`: the route publishes the band there, and
the layout rendering `AppLayout` reads `useMatches()` for the deepest match declaring one. A nested
route reaches `AppLayout`'s sidebar slot the same way.

## `SidebarLayout` Wraps the Content, Never the Page

A page splitting a rail from its content composes `SidebarLayout`, which creates no landmark and
nests at any depth. It wraps the content region so the title still spans the full width:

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

Two slots take a rail, and what decides between them is whether the rail's content is unique to the
page it renders on:

| The rail belongs to                                | Pass it to                  |
| -------------------------------------------------- | --------------------------- |
| The application, rendered once per document        | `AppLayout`'s `sidebar`     |
| One page, one layer down inside the content region | `SidebarLayout`'s `sidebar` |

Navigation repeated across a set of pages goes to `AppLayout`, which draws it beside the `main`
landmark rather than inside it. Content repeated across documents is content `main` is not meant to
hold, and a skip link would otherwise deposit the reader in front of a rail they have already
passed:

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

A nested route needing its own rail still reaches `AppLayout`'s slot: the route declares the rail on
its `handle`, and the layout rendering `AppLayout` reads `useMatches()` for the deepest match
declaring one, so the header stays mounted across a section change while the rail changes with the
route.

`Main` is not a third option. It is unexported precisely so a consumer cannot render a second
landmark: the single-landmark rule holds by construction rather than by anyone remembering it.

## Never Put `min-w-0` and `min-w-full` on One Element

`min-w-0` is a row-item rule: the automatic content-based minimum applies on the main axis, so a
content region inside a horizontal row needs it to be narrower than a wide child. A column item's
main axis is height (already escaped by `min-h-0`), so `min-w-full` keeps its width pinned there
instead. The pin is three classes, `w-full max-w-full min-w-full`, which hold an element's width to
its parent's from both sides.

`cn` is tailwind-merge, whose `min-w` conflict group silently keeps whichever class comes last, so a
collision does not fail. It quietly unpins the width:

```tsx
// Disallowed: tailwind-merge keeps only the last min-w class, so min-w-full is silently dropped
// from the row and the width pin is gone with no error anywhere.
<div className={cn('flex w-full max-w-full min-w-full', 'min-h-0', 'min-w-0')}>
  <div className={cn('min-w-0', 'grow')} />
</div>

// Correct: each element carries the one min-w its axis needs — min-w-0 on the row item, and
// min-w-full on the row, which is a column item whose width is pinned.
<div className={cn('flex w-full max-w-full min-w-full', 'min-h-0')}>
  <div className={cn('min-w-0', 'grow')} />
</div>
```

The `Main` and `SidebarLayout` specs assert the exact class strings, which is the only mechanism
that catches this at all.

## Scroll Belongs to the Page

`AppRoot`, `AppLayout`, `Main` and `SidebarLayout` never scroll, and none of them takes a scroll
prop. Anything rendered into `Main` that needs to scroll is a `Page`.

Do not add a scroll flag to a frame region, not even one defaulting to off. A prop that is always
`false` is an invitation to set it `true`, and the moment it is set there are two scroll containers
on one axis, two scrollbars, and a wheel event moving the wrong one:

```tsx
// Disallowed: a scroll flag added to a frame region, so the region and the content inside it are
// two scroll containers on one axis.
<Page>
  <PageHeader>Transcript</PageHeader>
  <SidebarLayout isScrollable sidebar={<TranscriptOutline />}>
    <PageContent isScrollable>{children}</PageContent>
  </SidebarLayout>
</Page>

// Correct: the frame region never scrolls, and the page's content region is the one container
// that does.
<Page>
  <PageHeader>Transcript</PageHeader>
  <SidebarLayout sidebar={<TranscriptOutline />}>
    <PageContent isScrollable>{children}</PageContent>
  </SidebarLayout>
</Page>
```

`Page` and `PageContent` arbitrate between themselves through `PageContext`: when the enclosing
`Page` declares itself scrollable, `PageContent` treats its own `isScrollable` as `false` whatever
was passed. `PageContext` is deliberately one flag, `{ isScrollable: boolean }`, rather than the
`state`/`actions`/`meta` context shape: one provider, no actions, no refs. Do not "complete" that
pattern later.

## Declare a Responsive Gutter Above the Page, Not by Zeroing It

`Page` writes `--page-gutter` only when its `gutter` prop is passed, so an unset gutter inherits
from whatever ancestor declared one and falls back to `1.5rem`. An inline style carries no
breakpoint, so a surface whose insets change with the viewport declares them with classes above the
page:

```tsx
// Correct: one declaration above the routed pages, and every page below inherits it.
<div className='[--page-gutter:1rem] min-[860px]:[--page-gutter:3rem]'>
  <Outlet />
</div>

// Disallowed: a page cancelling the default so an ancestor can hand-roll the insets it wanted.
// The zeroing prop is the tell that the gutter is being declared in the wrong place.
<Page gutter='0px'>{children}</Page>
```

A page passing `gutter` still wins for its own subtree, which is the right precedence for one
surface that genuinely differs from everything around it.

## Never Pass a Heading Into `PageHeader`

`PageHeader` wraps its `children` into `PageTitle`, which renders an `h1`, only where the wrapping
is safe. The wrapping predicate is the check that decides it: an `h1`'s content model is phrasing
content, so text and the phrasing elements are wrapped, and anything that could be a heading is left
as it is. A heading passed in is therefore never nested inside the `h1`. It replaces the `h1`, so
the page renders with no `h1` at all and its title loses the title's type scale:

```tsx
// Disallowed: the h2 is left unwrapped rather than nested in the h1, so the page has no h1 and the
// title renders at the h2's level without PageTitle's type scale.
<PageHeader>
  <h2>Profile</h2>
</PageHeader>

// Correct: the string is the title, and PageHeader supplies the heading element.
<PageHeader>Profile</PageHeader>
```

An element the wrapping predicate cannot vouch for (any component, since none can be seen through)
is assumed to bring its own heading and is left unwrapped, so it silently loses the title's type
scale rather than producing invalid markup. That direction is deliberate: the rule has to fail one
way, and losing a type scale is recoverable where invalid markup and a doubled heading are not.
