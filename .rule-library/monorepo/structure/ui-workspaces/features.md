---
description:
  "What one feature folder holds: components under components/, the stories at the domain's root and
  the suite there too in a frontend, the shared modules held by the modularization rule,
  sub-features one layer deep in its features/ folder, and no index.ts re-exporting components
  except the one a UI package exports"
paths:
  - 'ui/base/src/features/**'
  - '<react-router-app>/app/features/**'
  - 'ui/scanner/src/features/**'
select:
  acts: ['design-document']
  anticipates: ['ui/navigation/src/features/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/ui-workspaces/features.md -->

# Feature Anatomy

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

- **Every component goes in `components/`**, in a hyphen-case sub-group where one is earned and at
  the root of `components/` where none is. Which sub-group names are reserved, which is created for
  its first member, and when any other is earned, is
  `docs/wiki/practices/ui/components/placement.md`.
- **A component is named for the domain**: `SessionCard.tsx`, `SessionCardFooter.tsx`. Its file's
  casing is `docs/wiki/practices/code-quality/code-organization/file-names.md`, and that the file
  exports one component is `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **The suite is one `tests/` folder**, one spec per unit, and **the stories are one `stories/`
  folder**, both at the domain's root rather than inside `components/`. In a UI package the suite
  sits at the package root instead, as `tests/features/<domain>/` mirroring `src/`, per
  `docs/wiki/practices/monorepo/structure/layout.md`.
- **The domain's shared modules are its members**: its helpers, the types its components name, what
  those components publish to one another, and its hooks, each named for what it returns. Which file
  or folder holds each, and when a file becomes a folder, is
  `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- **The domain's `index.ts`** exists only in a UI package, as _Where the Feature Sits Decides Its
  Index Files_ states.

```text
Correct: components under components/, grouped where a group is earned.
  features/sessions/components/cards/SessionCard.tsx
  features/sessions/components/SessionTimeline.tsx
  features/sessions/tests/SessionCard.test.tsx

Disallowed: a component at the domain's root, and a suite inside components/.
  features/sessions/SessionCard.tsx
  features/sessions/components/tests/SessionCard.test.tsx
```

## A Feature Holds Only What Renders

- **A feature owns what its UI is made of and nothing else.**
  - Its components, providers among them
  - Its hooks
  - Its context
  - Its stylesheets
  - The constants its components read, and in a UI package other than `@ui/base` the content
    dictionaries beside them
  - The types that name a component's type
- **Anything a server could also load is not UI and does not belong to a feature.**
- **In a frontend, such a module has folders of its own,** per
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`; a UI package has no server half,
  so every module under `features/<domain>/` there is the domain's UI.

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

## A Feature Is a Domain, Never a Page

- **A feature is a subject of the product, named for the domain it renders, never for a page or a
  route.**
- **Code that only serves other features and names no domain is not a feature.** Where it goes is
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` in a frontend and
  `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md` in any UI workspace.

A page is a composition of features: a route module reads from several of them and none of them
reads the route, and the page's structure is the route's, per
`docs/wiki/practices/ui/components/page-structure.md`.

- **A route module reads from several features and none of them reads the route.**
- **A feature imports from another feature the way it imports from `components/`, and a domain other
  features render (documents inside a library) is a feature in its own right rather than a folder
  the others sit inside.**
- **The one feature that sits inside another is a sub-feature**, whose subject is part of its
  parent's, per _Sub-Features Inside a Feature_. A domain several features render is never one.

```text
Correct: documents is a domain, and the library renders it alongside the others.
  features/documents/components/lists/DocumentList.tsx
  features/library/components/SavedSection.tsx        (imports from features/documents/)

Disallowed: documents filed under the feature that happens to show them today.
  features/library/components/documents/DocumentList.tsx
```

## Sub-Features Inside a Feature

- **A feature may hold sub-features, in a `features/` folder at its root**, beside its own
  `components/`, `hooks/` and other members.
- **Only a folder named `features/` holds features**, so a member folder is told from a sub-feature
  by its name alone.
- **A sub-feature is a feature in every respect**: its own `components/`, `hooks/` and shared
  modules, its own `stories/`, and in a frontend its own `tests/` folder at its root holding its
  whole suite.
- **Nesting stops at one layer: a sub-feature holds no `features/` folder.** A sub-feature that
  needs sub-features of its own is a top-level feature.
- **A sub-feature's folder does not repeat its parent's name.**

```text
Correct: refunds sits one layer deep, under its own name, with its own members and suite.
  features/orders/features/refunds/components/RefundForm.tsx
  features/orders/features/refunds/tests/RefundForm.test.tsx

Disallowed: a sub-feature named again for its parent, and a sub-feature nested a second layer deep.
  features/orders/features/order-refunds/components/RefundForm.tsx
  features/orders/features/refunds/features/disputes/components/DisputeForm.tsx
```

- **A feature nests only where its subject is part of its parent's and makes no sense without it.**
- **A subject that makes sense on its own, or that several features or screens render, stays a
  top-level feature.**

```text
Correct: a refund exists only as part of an order, and invoices are rendered by orders and billing.
  features/orders/features/refunds/
  features/invoices/

Disallowed: invoices nested under the first feature that rendered them.
  features/orders/features/invoices/
```

- **Nesting is organization only: it says which features share a subject.** How a file in one
  reaches the other is `.rule-library/code-quality/code-organization/relative-imports.md`, and which
  may import which is `.rule-library/monorepo/structure/ui-workspaces/feature-imports.md`.

## Where the Feature Sits Decides Its Index Files

- **The workspace the feature sits in decides whether it carries an index file, never the feature.**
- **In a frontend, the domain carries no index file.** Nothing outside the application imports its
  features.
- **In a UI package, the domain's `index.ts` is its public surface**, which the manifest exports as
  one subpath, per _A UI Package Exports Each Domain Once_.
- **A member folder other than `hooks/` carries its own `index.ts` in a frontend and in a UI package
  alike**, since it re-exports no components.
  `docs/wiki/practices/code-quality/code-organization/modularization.md` states the rule and fixes
  the member names.
- **`hooks/` carries an `index.ts` only over what is light**, in both, and whether it does is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.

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
re-exports, is `docs/wiki/practices/code-quality/code-organization/component-files.md`.

## A UI Package Exports Each Domain Once

- **Where the workspace is a UI package, `package.json` exports each domain once, as
  `./features/<domain>`, pointing at that domain's `index.ts`.**
- **A consumer imports the domain rather than a file inside it.**

```json
{
  "exports": {
    "./features/sessions": "./src/features/sessions/index.ts"
  }
}
```

```typescript
// Correct: the index names each component's own path, and the consumer names the domain.
export { SessionCard } from './components/cards/SessionCard';
export { SessionTimeline } from './components/SessionTimeline';

import { SessionCard } from '@ui/base/features/sessions';

// Disallowed: a path into the domain, which no export reaches.
import { SessionCard } from '@ui/base/features/sessions/components/cards/SessionCard';
```

- **The index re-exports what consumers use and nothing else.**
- **A piece that only the domain's own components compose stays unexported until an application
  needs it.**
- **A top-level domain's `index.ts` stays its one public surface and its one `./features/<domain>`
  export where it holds sub-features**: it re-exports what consumers use from each sub-feature, and
  a sub-feature gets no export of its own.

```json
{
  "exports": {
    "./features/orders": "./src/features/orders/index.ts"
  }
}
```

```typescript
// src/features/orders/index.ts, in the UI package.
export { RefundForm } from './features/refunds/components/RefundForm';

// app/routes/order-history.tsx, in an application consuming the package.
// Correct: the domain's index re-exports the sub-feature's component, and the consumer names the
// domain.
import { RefundForm } from '@ui/base/features/orders';

// Disallowed: a subpath for the sub-feature, beside the domain's own.
import { RefundForm } from '@ui/base/features/orders/features/refunds';
```
