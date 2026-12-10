---
description:
  'No two features import each other: the graph of features has no cycle, with a feature that holds
  sub-features counted apart from each of them'
paths:
  - '<react-router-app>/app/features/**'
  - 'ui/base/src/features/**'
  - 'ui/scanner/src/features/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates: ['ui/navigation/src/features/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies', 'architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/ui-workspaces/feature-imports.md -->

# Feature Imports

<!-- illustrative-paths: docs/wiki/reference/workspaces/apps -->

No two features import each other, at any level, so the graph of features has no cycle. Where a
feature sits, and when one nests inside another, is
`docs/wiki/practices/monorepo/structure/ui-workspaces/features.md`.

## The Graph of Features Has No Cycle

- **No two features import each other, directly or through other features.**
- **A type-only import counts as an import.**
- **A spec file is outside the rule.**

```tsx
// features/invoices/components/InvoiceList.tsx
import { OrderLink } from '~/features/orders/components/OrderLink';
```

```tsx
// features/orders/components/OrderRow.tsx

// Correct: orders imports only its own members, so the edge from invoices runs one way.
import { OrderTotal } from './OrderTotal';

// Disallowed: orders imports invoices back, a type-only import included, so the two form a cycle.
import { InvoiceBadge } from '~/features/invoices/components/InvoiceBadge';
import type { Invoice } from '~/features/invoices/types';
```

- **In an app whose `eslint.config.mjs` assigns `larder/feature-import-order`, the lint rule holds
  the graph to no cycle.** The app lists its features in `apps/<app>/feature-order.json`, as paths
  relative to `app/features` with a sub-feature written `<parent>/features/<child>`, and a feature
  imports only the features listed before it.
- **The lint rule reports a file under a feature the order does not list, and an import of a feature
  the order does not list.**
- **Where the lint rule is not assigned, this rule and the review that reads it hold the graph to no
  cycle.**
- **A change that adds, renames, nests or removes a feature updates its app's `feature-order.json`
  in the same change**, listing each feature after every feature it imports.
- **`docs/wiki/reference/workspaces/apps/<app>/feature-dependencies.md`, which
  `yarn docs:feature-map` generates, lists what each feature of the app imports.**

## Imports Between a Parent and Its Sub-Features

- **A feature that holds sub-features is counted apart from each of them**: everything under the
  feature outside its `features/` folder is one node, and each sub-feature is another.
- **Between a parent and a sub-feature, imports go one way.**
- **A parent whose members hold what its sub-features share is imported by them and imports none of
  them.**
- **What composes several sub-features is the route, or a sibling sub-feature, never the parent they
  import.**

```tsx
// features/orders/features/refunds/components/RefundForm.tsx
import { OrderTotal } from '~/features/orders/components/OrderTotal';
```

```tsx
// app/routes/order-detail.tsx
// Correct: the route composes the parent's panel and the sub-feature that imports the parent.
import { OrderPanel } from '~/features/orders/components/OrderPanel';
import { RefundForm } from '~/features/orders/features/refunds/components/RefundForm';

// features/orders/components/OrderPanel.tsx
// Disallowed: the parent composes the sub-feature that imports it, which closes a cycle.
import { RefundForm } from '~/features/orders/features/refunds/components/RefundForm';
```

## Breaking a Cycle Between Two Features

Where two features each need something of the other, one of three changes is made:

- **The shared piece moves to a place both may import**: the parent's own members, or `components/`
  where it names no domain.
- **The composing piece moves to the route, or is passed in as a child, a slot or a prop.**
- **The two features are one subject, and they merge.**

```tsx
// features/orders/components/OrderRow.tsx

// Correct: the row takes the badge as a slot, so the route renders the invoice badge into it.
interface OrderRowProps {
  readonly badge: ReactNode;
  readonly order: Order;
}

export const OrderRow: FC<OrderRowProps> = ({ badge, order }) => (
  <Row title={order.number}>{badge}</Row>
);

// Disallowed: the row imports the badge from invoices, which already imports orders.
import { InvoiceBadge } from '~/features/invoices/components/InvoiceBadge';

interface OrderRowProps {
  readonly invoice: Invoice;
  readonly order: Order;
}

export const OrderRow: FC<OrderRowProps> = ({ invoice, order }) => (
  <Row title={order.number}>
    <InvoiceBadge invoice={invoice} />
  </Row>
);
```

## Applying the Convention

- **A pair of features that already import each other converts when a change edits either of them**,
  never in a sweep, per `docs/wiki/practices/workflow/change-scope.md`.
