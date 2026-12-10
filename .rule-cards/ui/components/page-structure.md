<!-- Generated from .rule-library/ui/components/page-structure.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0fd7238b8abc -->

# Page Structure Belongs to the Route

A route module owns the structure of the page it renders, whatever the framework calls it: a React
Router route module, a Next.js `page` or `layout` file. The components it imports fill that
structure.

- **The route renders the page's structure**: its frame, its splits and panes, its columns, its scroll regions, and the box each region sits in.
- **The route supplies the page's chrome**: the trail (the page's breadcrumb trail) and any other page-level navigation, handed as a slot to the component that places it.
- **A feature component fills a space the route allocated.**
- **A layout route holds what its child routes share**: a pane every child fills renders around the `Outlet`, once, never in each child.
- **Structure one route uses stays in that route**: inline, or as a module-local component where it needs a name.
- **A frame several routes render, such as the application's `Page`, is declared in `components/layout/` and rendered by each route**, which is the route rendering its structure rather than a feature holding it.
- **A route may choose a feature's variant**, such as `density='compact'` beside `density='comfortable'`: the variant names how the feature draws itself, and the route picks the one that fits the space it gave.

## A Feature Holds Structure Only as a Shared Slot Layout
- **Several routes render it exactly**: the same arrangement, never one that is merely similar.
- **No route module can hold it**: the routes share no layout route it could sit in, or the arrangement renders inside something only a feature opens, such as a client-only lazily loaded boundary or a provider's context.
- **The shared structure is a layout component that only arranges what its caller passes, as slot props and `children`, named for the arrangement and filed in the `layout` bucket of `docs/wiki/practices/ui/components/placement.md`: the feature's where it names a domain, `components/layout/` where it names none.**
- **The component that fills the slots is separate from the layout, and each route still renders its own frame around both and supplies the content the slots take from the page, such as the trail.**

Full rule: .rule-library/ui/components/page-structure.md
