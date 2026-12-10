<!-- Generated from .rule-library/ui/components/layout.md by `yarn rules:build` — edit the library file, never this one. Rule body: ae88c8b7620f -->

# The Layout Module

These rules govern composing the shared layout module, `@ui/base/components/layout/frame` and
`@ui/base/components/layout/pages`. How the module is built is
`docs/wiki/reference/ui/components/layout.md`.

## The Module Is React 19 Only, and the Peer Does Not Say So
- **The subpaths the Themekit theme imports never reach `./components/layout/*`.**
- **Never re-export anything from this module through `./components/react-18`, `./lib` or `./components/icons`.**
- **Never adopt a React 19 idiom inside a module any of those three reaches on the strength of this module using one.**

## A Route Inside the Frame Renders No `main` of Its Own
- **A route inside the `AppLayout` frame renders no `main` of its own.**

## An Obliged Line Goes in the Footer Slot, Never in the Content Column
- **Content a document is obliged to carry goes to `AppLayout`'s `footer` slot, which draws it below `main`, and never in the content column.**
- **A routed page reaches either `AppLayout` slot through its route's `handle`**: the route publishes the band or rail there, and the layout rendering `AppLayout` reads `useMatches()` for the deepest match declaring one.

## `SidebarLayout` Wraps the Content, Never the Page
- **`SidebarLayout` wraps the content region and never the page, so the title still spans the full width.**

## Which Sidebar Slot a Rail Belongs In
- **A rail unique to the page it renders on goes to `SidebarLayout`'s `sidebar`, one layer down inside the content region.**
- **A rail that belongs to the application, rendered once per document, goes to `AppLayout`'s `sidebar`.**
- **Navigation repeated across a set of pages goes to `AppLayout`, which draws it beside `main` rather than inside it.**
- **A nested route needing its own rail still reaches `AppLayout`'s slot, through its `handle`.**

## Never Put `min-w-0` and `min-w-full` on One Element
- **A row item takes `min-w-0`, and a column item keeps `min-w-full` for the pin-all-three constraint, the three classes `w-full max-w-full min-w-full` together.**

## Scroll Belongs to the Page
- **`AppRoot`, `AppLayout`, `Main` and `SidebarLayout` never scroll and take no scroll prop.**
- **Anything rendered into `Main` that needs to scroll is a `Page`.**
- **Never add a scroll flag to a frame region, not even one defaulting to off: set once, it leaves two scroll containers on one axis.**
- **`PageContext` is one flag, `{ isScrollable: boolean }`, and is never "completed" into the `state`/`actions`/`meta` context shape.**

## Declare a Responsive Gutter Above the Page, Not by Zeroing It
- **A surface whose insets change with the viewport declares them with classes above the page.**

## Never Pass a Heading Into `PageHeader`
- **Pass `PageHeader` text or phrasing elements only, never a heading and never a component.**

Full rule: .rule-library/ui/components/layout.md
