<!-- Rule-sync: 0fd7238b8abc -->

# Page Structure Belongs to the Route

This page argues why a page's structure (its frame, its splits and panes, its columns and its scroll
regions) belongs to the route module that renders the page, and why a feature component fills the
spaces the route allocates rather than drawing them. Which folder a component sits in once that is
settled is [Component Placement and Naming](./placement.md), and how a route's body stays a table of
contents is [Decomposition](../../code-quality/react/decomposition.md).

## Content

A route module is where a reader goes to learn what a page is. It is named for the address, it holds
the page's data, and it is the one file the framework hands the page to. A feature is named for a
domain, and the name has to survive the domain's components moving between pages, as
[Features](../../monorepo/structure/ui-workspaces/features.md) argues: a page is a composition of
features, and none of them reads the route.

Structure drawn inside a feature breaks both the route's role and the feature's. The route renders a
component and cannot see the page's shape behind it, so changing the page's layout means editing the
domain. And the feature now carries one page's frame, so it is no longer something another page can
drop into a space of its own.

The principle holds for any routed frontend: a React Router route module, a Next.js `page` or
`layout` file, or a framework's equivalent.

### What Belongs Here

This page sets which file renders a page's structure, which structure a feature may still hold, and
what shape that shared structure takes. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                             | It goes here instead                                            |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| Which bucket and name a component takes              | [Component Placement and Naming](./placement.md)                |
| What a route's body holds besides its structure      | [Decomposition](../../code-quality/react/decomposition.md)      |
| Whether a module is a primitive or a feature         | [UI Folders](../../monorepo/structure/ui-workspaces/folders.md) |
| The shared frame's slots, landmarks and scroll owner | [The Layout Module](./layout.md)                                |

## The Route Renders the Page's Structure

The route renders its page's frame, its splits and panes, its columns, its scroll regions and the
box each region sits in, and it supplies the page's chrome: the trail (the page's breadcrumb trail),
and any other page-level navigation, handed as a slot to the component that places it. A feature
component renders its own content and its own internal layout (a card's rows, a detail's width cap)
inside a space the route allocated.

The line between the two is whose layout it is. A detail capping its own width below a breakpoint is
laying out the detail, and stays with it. A two-column grid that decides where the detail sits on
the page is laying out the page, and belongs to the route.

```tsx
// routes/settings/billing.tsx — invented, declared here for the example.
// Disallowed: the route imports one feature component that draws the page's two columns and their
// scroll regions, so the route renders a page whose shape it cannot see or change.
import { Page } from '~/components/layout/Page';
import { BillingOverview } from '~/features/billing/components/BillingOverview';

const BillingSettings: FC = () => (
  <Page>
    <BillingOverview />
  </Page>
);

// Correct: the route imports the feature's parts, allocates the columns and fills them.
import { Page } from '~/components/layout/Page';
import { InvoiceList } from '~/features/billing/components/InvoiceList';
import { PlanSummary } from '~/features/billing/components/PlanSummary';

const BillingSettings: FC = () => (
  <Page>
    <div className='grid h-full grid-cols-[18rem_minmax(0,1fr)]'>
      <aside className='min-h-0 overflow-y-auto'>
        <PlanSummary />
      </aside>
      <section className='min-h-0 overflow-y-auto'>
        <InvoiceList />
      </section>
    </div>
  </Page>
);
```

Five consequences follow:

- **A layout route holds what its child routes share.** A pane every child route fills renders once,
  around the `Outlet`. Where each child draws the pane instead, every child, its loading fallback
  and its error boundary draw the same box, and nothing keeps the copies alike.
- **Structure one route uses stays in that route**, inline or as a module-local component where it
  needs a name. Moving it into `features/` to shorten the route module trades a longer route for a
  feature that knows one page, which is the coupling the rule exists to prevent.
- **A frame several routes render**, such as the application's `Page`, is declared in
  `components/layout/`, and each route renders it. That is still the route rendering its structure:
  the frame is a component the route chooses, never a feature the route cannot see past. It is
  outside the two conditions in the next section, which govern structure a feature holds.
- **A route may choose a feature's variant**, such as `density='compact'` beside
  `density='comfortable'`: the variant names how the feature draws itself, and the route picks the
  one that fits the space it gave. The variant's naming follows
  [Component Awareness](../../code-quality/react/component-awareness.md).
- **The trail is the route's.** The route knows the address and its parents, so it builds the trail
  and hands it to whatever places it, rather than a feature choosing the page's way back.

## A Feature Holds Structure Only as a Shared Slot Layout

Some arrangements cannot live in a route. Structure leaves the route only where both of these hold:

- **Several routes render it exactly**: the same arrangement, never one that is merely similar,
  because two similar arrangements diverge on the first page that changes.
- **No route module can hold it**: the routes share no layout route it could sit in, or it renders
  inside something only a feature opens, such as a client-only, lazily loaded boundary or a
  provider's context.

A live session rendered by several surfaces, inside a real-time room loaded only in the browser, is
the case the exception exists for. Each surface's route renders the frame, and the arrangement
inside the room is written once.

Where both hold, the shared structure is a layout component that only arranges what its caller
passes, as slot props and `children`, named for the arrangement and filed in the `layout` bucket
[Component Placement and Naming](./placement.md) reserves: the feature's where it names a domain,
`components/layout/` where it names none. The component that fills the slots is separate from it,
and each route still renders its own frame around both and supplies what the slots take from the
page, such as the trail.

Keeping the arrangement and its contents apart is what keeps the exception narrow. A shared
component that renders its own contents makes every surface take the same contents, and the first
surface that needs one region filled differently either forks the component or grows a flag for it.

```tsx
// features/room/components/layout/LiveSessionLayout.tsx — invented, declared here for the example.
// Correct: four surfaces render the live session inside a lazily loaded room, so one layout places
// the slots and renders nothing of its own.
export const LiveSessionLayout: FC<LiveSessionLayoutProps> = ({ children, header, portrait }) => (
  <div className='grid h-full laptop-lg-up:grid-cols-[min(43vw,660px)_minmax(0,1fr)]'>
    <div className='hidden laptop-lg-up:flex'>{portrait}</div>
    <div className='flex min-h-0 flex-col'>
      {header}
      {children}
    </div>
  </div>
);

// Disallowed: the shared component renders its own contents, so the arrangement and what fills it
// are one component, and no surface can fill a region differently.
export const LiveSessionLayout: FC = () => (
  <div className='grid h-full laptop-lg-up:grid-cols-[min(43vw,660px)_minmax(0,1fr)]'>
    <div className='hidden laptop-lg-up:flex'>
      <SessionPortrait />
    </div>
    <div className='flex min-h-0 flex-col'>
      <SessionHeader />
      <SessionConversation />
    </div>
  </div>
);
```

## What It Costs

A route module grows by the markup of its page's structure, and a page with several regions carries
a module-local component or two. That is the cost of being able to read a page's shape in one file,
and it stays proportional to the page: the regions' contents remain in the features that own them.
