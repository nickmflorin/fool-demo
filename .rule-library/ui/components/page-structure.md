---
description:
  "A page's structure is its route's: the route renders the frame, splits, panes, columns and scroll
  regions and supplies the trail, and features fill those spaces; a feature holds structure only as
  a slot layout several routes share and no route can hold"
paths:
  - '**/routes/**/*.tsx'
  - '**/features/**/*.tsx'
  - '**/components/**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'tree']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components', 'architecture.react-router']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/page-structure.md -->

# Page Structure Belongs to the Route

A route module owns the structure of the page it renders, whatever the framework calls it: a React
Router route module, a Next.js `page` or `layout` file. The components it imports fill that
structure.

- **The route renders the page's structure**: its frame, its splits and panes, its columns, its
  scroll regions, and the box each region sits in.
- **The route supplies the page's chrome**: the trail (the page's breadcrumb trail) and any other
  page-level navigation, handed as a slot to the component that places it.
- **A feature component fills a space the route allocated.** It renders its own content and its own
  internal layout (a card's rows, a detail's width cap), never the frame, split, pane or column
  around it.
- **A layout route holds what its child routes share**: a pane every child fills renders around the
  `Outlet`, once, never in each child.
- **Structure one route uses stays in that route**: inline, or as a module-local component where it
  needs a name. It never moves into `features/` to shorten the route module.
- **A frame several routes render, such as the application's `Page`, is declared in
  `components/layout/` and rendered by each route**, which is the route rendering its structure
  rather than a feature holding it. It is outside the two conditions in _A Feature Holds Structure
  Only as a Shared Slot Layout_, which govern structure a feature holds.
- **A route may choose a feature's variant**, such as `density='compact'` beside
  `density='comfortable'`: the variant names how the feature draws itself, and the route picks the
  one that fits the space it gave. The variant's naming follows
  `docs/wiki/practices/code-quality/react/component-awareness.md`.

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

## A Feature Holds Structure Only as a Shared Slot Layout

Structure leaves the route only where both hold:

- **Several routes render it exactly**: the same arrangement, never one that is merely similar.
- **No route module can hold it**: the routes share no layout route it could sit in, or the
  arrangement renders inside something only a feature opens, such as a client-only lazily loaded
  boundary or a provider's context.

Where both hold:

- **The shared structure is a layout component that only arranges what its caller passes, as slot
  props and `children`, named for the arrangement and filed in the `layout` bucket of
  `docs/wiki/practices/ui/components/placement.md`: the feature's where it names a domain,
  `components/layout/` where it names none.**
- **The component that fills the slots is separate from the layout, and each route still renders its
  own frame around both and supplies the content the slots take from the page, such as the trail.**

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
