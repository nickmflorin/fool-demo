---
description:
  'No workspace redeclares a set declared elsewhere, as a copy, a rename, a re-valued copy or a
  slice; a subset is declared from the members, and a label, icon or order is a record keyed by the
  set'
paths:
  - 'clis/**'
  - 'packages/**'
  - 'services/**'
select:
  acts: ['read', 'design-document']
  anticipates: ['apps/**', 'ui/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.contract', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/data-exchange/generated-enums.md -->

# Set Redeclaration

<!-- illustrative-names: @larder/api-contract -->

A set is declared once, and no workspace declares it again. Where a set's one declaration sits is
`docs/wiki/practices/architecture/data-exchange/generated-enums.md`.

## What Counts as a Redeclaration

- **No workspace redeclares a set.** A redeclaration is any `enum`, union of string literals, object
  or constant that restates members of a set declared elsewhere, in any of these forms:
  - a copy
  - a rename
  - a re-valued copy, with the same keys and other values
  - a slice written out member by member under a new enum
- **A subset is declared from the members, the one form in which another declaration lists a set's
  members**: `[X.A, X.B] as const satisfies readonly X[]`.
- **A display label, an icon or a sort order is a field of a record keyed by the set
  (`Record<X, …>`), never a second set**, per
  `docs/wiki/practices/code-quality/typescript/identifier-sets.md`.
- **An icon's record holds components, so it sits unexported in the file of the component that
  renders the member**, per `.rule-library/code-quality/code-organization/component-files.md`.

```typescript
// app/orders/order-status-display.ts
import { OrderStatus } from '@larder/api-contract/enums';

// Disallowed: a slice written out under a new enum, and a re-valued copy holding the labels.
export enum OpenOrderStatus {
  Pending = OrderStatus.Pending,
}

export enum OrderStatusLabel {
  Pending = 'Pending',
  Shipped = 'Shipped',
}

// Correct: the subset is declared from the members, and the labels are a record keyed by the set.
export const OpenOrderStatuses = [OrderStatus.Pending] as const satisfies readonly OrderStatus[];

export const OrderStatusLabels = {
  [OrderStatus.Pending]: 'Pending',
  [OrderStatus.Shipped]: 'Shipped',
} as const satisfies Record<OrderStatus, string>;
```

## Applying the Convention

- **An existing redeclaration converts when a change edits it**, per
  `docs/wiki/practices/workflow/change-scope.md`.
