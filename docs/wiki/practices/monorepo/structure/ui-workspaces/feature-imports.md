<!-- Rule-sync: 8c8788f197d0 -->

# Feature Imports

<!-- illustrative-paths: docs/wiki/reference/workspaces/apps -->

No two features import each other, at any level, so the graph of features has no cycle. This page
argues why the graph has to stay acyclic, how a feature that holds sub-features is counted in it,
and what to do where two features each need something of the other. Where a feature sits, and when
one nests inside another, is [Feature Anatomy](./features.md).

## The Graph of Features Has No Cycle

Two features that import each other are one module with two names. Neither can be read without the
other, since understanding one means following its imports into the second and back; neither can be
moved or deleted without the other, since each breaks the moment the other goes. The folders say
there are two subjects, and the imports say there is one, so the folders are wrong about the code.

One-way edges give the opposite. A reader learns what a feature depends on from its imports alone,
and learns that nothing it depends on reaches back into it. A tool can order the features, so a
change to one names exactly the features that can be affected by it, and a feature with no
dependents is one a change can rewrite freely:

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

The graph is counted with three choices that keep it honest:

- **A cycle through other features counts**: orders importing invoices, invoices importing billing
  and billing importing orders binds all three as tightly as a direct pair does.
- **A type-only import counts**: it is erased from the bundle, but it still means the importing
  feature cannot be read or changed without the other, which is the coupling the rule exists to
  prevent.
- **A spec file is outside the rule**: a spec renders the feature it tests inside whatever it needs,
  and nothing imports a spec, so its edges never close a cycle in the code that ships.

### The Feature Order Each App Declares

An app whose `eslint.config.mjs` assigns `larder/feature-import-order` declares an order for its
graph in `apps/<app>/feature-order.json`: an array of feature paths relative to `app/features`, with
a sub-feature written `<parent>/features/<child>`. A feature imports only the features listed before
it, so every edge points back up the list and no cycle can form. The lint rule counts the graph with
the three choices above, and it reports a file under a feature the order does not list and an import
of a feature it does not list, since an unlisted feature has no place in the order to be judged
against. Where the rule is not assigned, the graph is held to no cycle by this page and by the
review that reads it.

A change that adds, renames, nests or removes a feature therefore updates its app's
`feature-order.json` in the same change, listing each feature after every feature it imports. A new,
renamed or nested feature is otherwise unlisted, and the rule reports every file under it. What each
feature imports is listed on the app's generated page,
`docs/wiki/reference/workspaces/apps/<app>/feature-dependencies.md`, which `yarn docs:feature-map`
writes and `yarn docs:feature-map:check` holds to the code.

## Imports Between a Parent and Its Sub-Features

A feature that holds sub-features is counted apart from each of them: everything under the feature
outside its `features/` folder is one node, and each sub-feature is another. Nesting only organizes
features by subject, as [Feature Anatomy](./features.md) sets out, so it grants no license to import
in both directions. Were the parent and its sub-features one node, a cycle between them would be
invisible to the rule, and the sub-features would be folders of one large feature in all but name.

Between a parent and a sub-feature, imports therefore go one way. The common shape is a parent whose
members hold what its sub-features share: each sub-feature imports those members, and the parent
imports none of the sub-features. What composes several sub-features is then the route, or a sibling
sub-feature, never the parent they import, because the parent composing them would close the cycle
the shared members opened:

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

Where two features each need something of the other, one of three changes removes the cycle, and
which one fits depends on what the two share:

| What the two features share                       | The change                                                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| A piece both need, owned by neither               | The piece moves to a place both may import: the parent's own members, or `components/` where it names no domain |
| One renders the other's component inside its own  | The composing piece moves to the route, or the component is passed in as a child, a slot or a prop              |
| Everything: neither makes sense without the other | The two are one subject, and they merge                                                                         |

Passing a component in as a slot keeps the feature that renders it free of the feature that owns it,
and the route, which already reads from both, makes the connection:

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

This page governs new imports between features and pairs of features already being edited. A pair
that already imports each other converts when a change edits either of them, never as a sweep, as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
