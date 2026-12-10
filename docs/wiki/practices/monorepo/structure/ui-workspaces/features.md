<!-- Rule-sync: 4210b96ccd29 -->

# Feature Anatomy

This page argues what one feature folder holds and why each part sits where it does: the components
under `components/`, the suite and the stories at the domain's root, when a feature holds another as
a sub-feature, and why the domain carries an index only where a UI package exports it.

Whether a module names a domain, and so belongs in a feature rather than in `components/` or `lib/`,
is [UI Folders](./folders.md).

## The Shape

A feature is one domain's UI. Its components sit in `components/`, its suite in `tests/` and its
stories in `stories/`, with the modules the whole domain shares at its root and its sub-features,
where it has any, in `features/`.

```text
features/sessions/
├── components/
│   ├── cards/                 # a sub-group, where one is earned
│   │   ├── SessionCard.tsx
│   │   └── SessionCardFooter.tsx
│   └── SessionTimeline.tsx    # at the root of components/, where none is
├── features/                  # the domain's sub-features, where it has any
│   └── attendance/            # a sub-feature: a feature in every respect, one layer deep
├── index.ts                   # a UI package's domain only: its public surface
├── types.ts                   # the types the domain's components name
├── util.ts                    # the domain's helpers
├── context.ts                 # what the domain's components publish to one another
├── hooks/                     # the domain's hooks, where it has any
├── stories/                   # every story for the domain
└── tests/                     # a frontend's domain only: the domain's whole suite
```

Each part of a feature sits where it does by one placement rule:

- **Every component goes in `components/`**, in a hyphen-case sub-group where one is earned and at
  the root of `components/` where none is. Which sub-group names are reserved, which is created for
  its first member, and when any other is earned, is
  [Component Placement and Naming](../../../ui/components/placement.md).
- **A component is named for the domain**: `SessionCard.tsx`, `SessionCardFooter.tsx`. Its file's
  casing is [File Names](../../../code-quality/code-organization/file-names.md), and that the file
  exports one component is
  [Component Files and Folders](../../../code-quality/code-organization/component-files.md).
- **The suite is one `tests/` folder**, one spec per unit, and **the stories are one `stories/`
  folder**, both at the domain's root rather than inside `components/`. In a UI package the suite
  sits at the package root instead, as `tests/features/<domain>/` mirroring `src/`
  ([Workspace Contents](../layout.md)).
- **The domain's shared modules are its members**: its helpers, the types its components name, what
  those components publish to one another, and its hooks, each named for what it returns. Which file
  or folder holds each, and when a file becomes a folder, is
  [Modularization](../../../code-quality/code-organization/modularization.md).
- **The domain's `index.ts`** exists only in a UI package, as _Where the Feature Sits Decides Its
  Index Files_ argues.

```text
Correct: components under components/, grouped where a group is earned.
  features/sessions/components/cards/SessionCard.tsx
  features/sessions/components/SessionTimeline.tsx
  features/sessions/tests/SessionCard.test.tsx

Disallowed: a component at the domain's root, and a suite inside components/.
  features/sessions/SessionCard.tsx
  features/sessions/components/tests/SessionCard.test.tsx
```

The suite and the stories sit at the domain's root rather than beside the components because they
describe the domain rather than any one file. A `tests/` folder inside `components/` makes the
component tree two things at once (the modules that render and the modules that check them), so a
reader scanning for a component reads past the suite to find it.

## A Feature Holds Only What Renders

A feature owns what its UI is made of and nothing else:

- Its components, providers among them
- Its hooks
- Its context
- Its stylesheets
- The constants its components read, and in a UI package other than `@ui/base` the content
  dictionaries beside them
- The types that name a component's type

Anything a server could also load is not UI and does not belong to it.

```text
Correct: every module is something the domain's UI is made of.
  features/sessions/components/cards/SessionCard.tsx
  features/sessions/context.ts
  features/sessions/hooks/use-session-clock.ts

Disallowed: a loader, a query and a schema both runtimes read, filed with the UI.
  features/sessions/loaders.server.ts
  features/sessions/queries.ts
  features/sessions/schema.ts
```

The line is drawn at what runs rather than at what the module is about, because a feature is
imported by the client bundle. A loader filed with the UI is either bundled into the browser, where
it does not belong, or excluded by a naming convention the bundler happens to honor, and nobody
wrote that rule down. A schema both runtimes read is the domain's contract rather than its UI, and
filing it with the UI makes the server reach into the client's tree to validate a request.

In a frontend, a module a server could also load has folders of its own, and
[Frontend Source Layout](../apps/frontend/layout.md) states them. In a UI package the question does
not arise, because there is no server to load anything: every module under `features/<domain>/` is
the domain's UI, and a package that found itself wanting a server module would be a package doing
something an application should do.

## A Feature Is a Domain, Never a Page

A feature is named for the domain it renders, and the name has to survive the navigation changing:
the larder feature is still the larder feature when its catalog moves from a page of its own to a
panel on the home page, and a feature named for a page or a route is misfiled the first time the
route is reorganized. A page is a composition of features, which is why a route module reads from
several of them and none of them reads the route, and why the page's structure is the route's to
render, as [Page Structure Belongs to the Route](../../../ui/components/page-structure.md) argues. A
feature is a subject of the product, so code that only serves other features and names no domain is
not one: it has no name that survives a reorganization, because it has no subject to be named for.
Where such code goes is [Frontend Source Layout](../apps/frontend/layout.md) in a frontend and
[UI Folders](./folders.md) in any UI workspace.

Features depend on one another. A feature imports from another feature the way it imports from
`components/`, and a domain that exists to support others (a library holding saved responses,
reading items and documents) is a feature in its own right rather than a folder the others sit
inside, because what it holds is filed by the domain that owns it:

```text
Correct: documents is a domain, and the library renders it alongside the others.
  features/documents/components/lists/DocumentList.tsx
  features/library/components/SavedSection.tsx        (imports from features/documents/)

Disallowed: documents filed under the feature that happens to show them today.
  features/library/components/documents/DocumentList.tsx
```

Filing documents under the library would read correctly for as long as the library is the only place
documents appear, and would be wrong the day a document is shown on a session page: the session
feature would then import from inside the library, and the library's name would say something about
documents that stopped being true. The test is the same subtraction [UI Folders](./folders.md)
applies to a primitive, run the other way: remove the page the component sits on, and it still
belongs to a domain. That domain is its feature. The one feature that sits inside another is a
sub-feature whose subject is part of its parent's, as _Sub-Features Inside a Feature_ argues, and
documents fail that test because a session page renders them too.

## Sub-Features Inside a Feature

A feature may hold sub-features: features whose subject is part of its own. They sit in a
`features/` folder at the parent's root, beside its `components/`, `hooks/` and other members, and
only a folder named `features/` holds features. A reader therefore tells a member folder from a
sub-feature by its name alone, without opening it to see whether it holds components of its own.

A sub-feature is a feature in every respect: its own `components/`, `hooks/` and shared modules, its
own `stories/`, and in a frontend its own `tests/` folder at its root holding its whole suite.
Nothing about the anatomy changes one layer down, so a reader who knows one feature knows them all,
and a sub-feature that grows into a subject of its own moves to the top level without being
reshaped. Its folder does not repeat its parent's name, because the path already says whose it is:

```text
Correct: refunds sits one layer deep, under its own name, with its own members and suite.
  features/orders/features/refunds/components/RefundForm.tsx
  features/orders/features/refunds/tests/RefundForm.test.tsx

Disallowed: a sub-feature named again for its parent, and a sub-feature nested a second layer deep.
  features/orders/features/order-refunds/components/RefundForm.tsx
  features/orders/features/refunds/features/disputes/components/DisputeForm.tsx
```

Nesting stops at one layer, and a sub-feature holds no `features/` folder. A second layer would make
a feature's place in the tree a question of how deep to look, and a subject large enough to divide
twice is large enough to stand at the top level, so a sub-feature that needs sub-features of its own
is a top-level feature.

### When a Feature Nests

A feature nests only where its subject is part of its parent's and makes no sense without it. A
refund is always a refund of an order, so it reads as part of orders wherever it appears. A subject
that makes sense on its own, or that several features or screens render, stays a top-level feature,
for the reason _A Feature Is a Domain, Never a Page_ gives: filed under one of the features that
render it, it is misfiled the day another renders it too.

```text
Correct: a refund exists only as part of an order, and invoices are rendered by orders and billing.
  features/orders/features/refunds/
  features/invoices/

Disallowed: invoices nested under the first feature that rendered them.
  features/orders/features/invoices/
```

### Nesting Is Organization Only

Nesting says which features share a subject and nothing about imports. A parent and its sub-feature
stay separate modules, so how a file in one reaches the other is
[Relative Imports](../../../code-quality/code-organization/relative-imports.md), and which may
import which is [Feature Imports](./feature-imports.md).

## Where the Feature Sits Decides Its Index Files

An index file is a statement to whoever imports from outside the folder, so whether a feature
carries one depends on whether anything outside its workspace imports it, and the workspace the
feature sits in decides that, never the feature.

In a frontend, nothing outside the workspace imports a feature. An application's features are
imported only by the application itself, so an index there states nothing to anyone and serves only
as a shortcut: a module that imports through it loads every component the index re-exports in order
to obtain one, and the route that module sits in carries the rest into its bundle. The domain
carries no index file in a frontend.

In a UI package, the index is the contract. The package is just-in-time, compiled by the
applications that consume it, and its manifest exports each domain as one subpath resolving to the
domain's `index.ts`, as _A UI Package Exports Each Domain Once_ shows. The modules inside the domain
still import one another by path.

A member folder is a different case. It is a folder holding one kind of the domain's members, such
as `util/`, `types/` or `context/`, and it carries its own `index.ts` in a frontend and in a UI
package alike, since it re-exports no components.
[Modularization](../../../code-quality/code-organization/modularization.md) argues why that index
costs nothing and fixes the member names. `hooks/` is a member folder too, but a hook can import a
heavy dependency, so it carries an index only over what is light, as
[Hook Barrels](../../../code-quality/code-organization/hooks/hook-barrels.md) sets out.

```text
Disallowed, in a frontend: an index the application imports components through.
  app/features/sessions/index.ts

Correct, in a frontend: a member folder's index, and a hooks index that holds only light hooks.
  app/features/sessions/hooks/index.ts
  app/features/sessions/util/index.ts

Correct, in a UI package: the index the manifest exports.
  src/features/sessions/index.ts
```

Whether a group under `components/` carries an index, and what the index a UI package exports
re-exports, is
[Component Files and Folders](../../../code-quality/code-organization/component-files.md).

## A UI Package Exports Each Domain Once

Where the workspace is a UI package, `package.json` exports each domain once, as
`./features/<domain>`, pointing at that domain's `index.ts`:

```json
{
  "exports": {
    "./features/sessions": "./src/features/sessions/index.ts"
  }
}
```

The domain's index names each component's own path, and a consumer imports through it:

```typescript
// src/features/sessions/index.ts, in the UI package.
export { SessionCard } from './components/cards/SessionCard';
export { SessionTimeline } from './components/SessionTimeline';

// app/routes/session-history.tsx, in an application consuming the package.
// Correct: the consumer names the domain, which the manifest exports.
import { SessionCard } from '@ui/base/features/sessions';

// Disallowed: a path into the domain, which no export in the manifest reaches.
import { SessionCard } from '@ui/base/features/sessions/components/cards/SessionCard';
```

One export per domain is what makes the sub-groups inside `components/` the domain's own business. A
consumer that could import `components/cards/SessionCard` directly would pin the grouping, so moving
a component between sub-groups would break an application rather than being an edit inside the
feature.

The index re-exports what consumers use and nothing else. A piece that only the domain's own
components compose stays unexported until an application needs it.

A domain that holds sub-features keeps the same one export. Its `index.ts` stays its one public
surface and re-exports what consumers use from each sub-feature, and a sub-feature gets no export of
its own. Nesting is the domain's internal organization, so a consumer that imported a sub-feature by
its own subpath would pin that organization the way a path into `components/cards/` pins a
sub-group, and lifting the sub-feature to the top level or folding it into its parent would break
the application:

```typescript
// src/features/orders/index.ts, in the UI package.
export { RefundForm } from './features/refunds/components/RefundForm';

// app/routes/order-history.tsx, in an application consuming the package.
// Correct: the consumer names the domain, which the manifest exports.
import { RefundForm } from '@ui/base/features/orders';

// Disallowed: a subpath for the sub-feature, which no export in the manifest reaches.
import { RefundForm } from '@ui/base/features/orders/features/refunds';
```

## Applying the Convention

This page governs new features and features already being edited. A feature laid out before this
page moves into the layout _The Shape_ draws when a change already edits it, never as a sweep.
