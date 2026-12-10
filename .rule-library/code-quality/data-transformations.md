---
description:
  'The original model travels through a flow unchanged, and a derivation (a formatted string, a
  default, a computed field, a reshaped object) is applied by the last consumer that needs it, never
  at an intermediate step, so no step declares a type that is the model plus something added'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.economy', 'simplicity.indirection']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/data-transformations.md -->

# Data Transformations

<!-- illustrative-names: @larder/api-contract -->

The original model travels through a flow unchanged. A derivation, whether a formatted string, a
default, a computed field or a reshaped or renamed object, is applied by the last consumer that
needs it and never at an intermediate step. An intermediate function takes the model and returns the
model, or returns only the new fact it computed, never a copy of the model with derived fields mixed
in.

## A Step Declares No Type for a Model With Something Added

- **A step never declares a type that is the model plus something added or reformatted.** Where an
  interface or a type alias is being declared only to carry a model with a derivation on it, the
  derivation is in the wrong place: it moves down to its consumer, and the step passes the model.

```tsx
interface Order {
  readonly id: string;
  readonly total: number;
  readonly status: 'open' | 'shipped';
  readonly customerName: string | null;
}

const StatusLabels = {
  open: 'Awaiting shipment',
  shipped: 'Shipped',
} as const satisfies Record<Order['status'], string>;

// Disallowed: the service derives display fields, so a new type is declared for this step, and every
// function below it takes that type instead of the order.
interface OrderWithDisplay {
  readonly id: string;
  readonly total: number;
  readonly formattedTotal: string;
  readonly customerName: string;
  readonly displayStatus: string;
}

const loadOrderForDisplay = async (orderId: string): Promise<OrderWithDisplay> => {
  const order = await orders.find(orderId);
  return {
    id: order.id,
    total: order.total,
    formattedTotal: formatCurrency(order.total),
    customerName: order.customerName ?? '',
    displayStatus: StatusLabels[order.status],
  };
};

interface OrderRowProps {
  readonly order: OrderWithDisplay;
}

const OrderRow: FC<OrderRowProps> = ({ order }) => (
  <tr>
    <td>{order.formattedTotal}</td>
    <td>{order.customerName}</td>
    <td>{order.displayStatus}</td>
  </tr>
);

// Correct: the order passes through untouched, and the component formats the total and decides what
// a missing name shows.
const loadOrder = (orderId: string): Promise<Order> => orders.find(orderId);

interface OrderRowProps {
  readonly order: Order;
}

const OrderRow: FC<OrderRowProps> = ({ order }) => (
  <tr>
    <td>{formatCurrency(order.total)}</td>
    <td>{order.customerName ?? 'Unnamed customer'}</td>
    <td>{StatusLabels[order.status]}</td>
  </tr>
);
```

## Absence Stays Absent Until Its Consumer

- **A default is applied by the consumer that knows what absence means.** An early default (`?? ''`,
  `|| []`, `?? 0`, a default parameter standing in for a missing value) erases whether the value was
  missing or empty for every caller after it, so the value stays `null` or `undefined` until that
  consumer.
- **The reverse, a known case replaced by an absence for a later test, is
  `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.**

```typescript
interface Customer {
  readonly id: string;
  readonly email: string | null;
}

// Disallowed: the default runs at the first step, so the step that sends mail cannot tell a
// customer with no email from one whose email is empty.
const toReceiptInput = (customer: Customer) => ({ id: customer.id, email: customer.email ?? '' });

const sendReceipt = (customer: Customer) => {
  const input = toReceiptInput(customer);
  if (input.email === '') {
    return skipReceipt(input.id);
  }
  return mailer.send(input.email);
};

// Correct: the value stays null, and the step that sends mail decides what absence means.
const sendReceipt = (customer: Customer) => {
  if (customer.email === null) {
    return skipReceipt(customer.id);
  }
  return mailer.send(customer.email);
};
```

- **A fresh read of a record never falls back to an earlier copy of that record**, whether the
  fallback is written `??`, `||`, a ternary or a reassignment. A fresh read that finds nothing says
  the record is gone or closed, which is a case, so the code branches on the absence. A default for
  a value nobody supplied, a display fallback at its consumer, one value reached by a second route
  and a failed parse degrading to a rougher one are not this, and stay.

```typescript
// Disallowed: `current` is null where the reservation was cancelled after `reservation` was read,
// and the confirmation is built from the earlier copy as though the reservation still stood.
const current = await reservations.activeFor(reservation.id);
return confirmationOf(current ?? reservation);

// Correct: the cancelled reservation is a case, and it gets a branch.
const current = await reservations.activeFor(reservation.id);
if (current === null) {
  return alreadyCancelled(reservation);
}
return confirmationOf(current);
```

## Formatting and Shaping Come Last

- **Formatting is the last step.** A date, an amount, a name or a label is formatted where it is
  displayed or serialized, never carried through the flow as a string beside the value or in place
  of it.

```typescript
interface Invoice {
  readonly id: string;
  readonly issuedAt: Date;
}

// Disallowed: the loader formats the date in place of it, so a consumer that writes another format
// has to parse the string back.
const loadInvoice = async (invoiceId: string) => {
  const invoice = await invoices.find(invoiceId);
  return { ...invoice, issuedAt: invoice.issuedAt.toLocaleDateString('en-US') };
};

// Correct: the loader returns the date, and each consumer formats it where it is displayed or
// serialized.
const loadInvoice = (invoiceId: string): Promise<Invoice> => invoices.find(invoiceId);
```

- **A value is shaped once.** No intermediate shape is built only to be reshaped by the next step: a
  model mapped to a view object and then mapped again is one mapping, at the consumer.

## A Transform Returns a New Value

- **A transform returns a new value and never mutates its input.**
- **A value computed along several paths is a function that returns on each path, never a `let`
  reassigned along the way**, per
  `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`.

```typescript
// Disallowed: the input is mutated, and the status is reassigned along the way.
const settle = (invoice: Invoice) => {
  let status = 'open';
  if (invoice.paidAt !== null) {
    status = 'paid';
  }
  invoice.status = status;
  return invoice;
};

// Correct: a new value returns on each path, and the input is left alone.
const settle = (invoice: Invoice): Invoice => {
  if (invoice.paidAt !== null) {
    return { ...invoice, status: 'paid' };
  }
  return { ...invoice, status: 'open' };
};
```

## Where a Derivation Sits Higher

A derivation sits above its consumer in three cases, and the list is complete:

1. **A trust boundary**, where a schema parses external data into the model: that is where the model
   is born, not a derivation of it.
2. **A derivation several consumers at the bottom need identically and that is expensive to
   compute**, which is computed once and passed beside the model as its own argument or field, never
   merged into the model's shape.
3. **A wire or storage format that cannot be the model**, such as a database row or a third party's
   payload: the boundary that speaks it converts to and from the model. A concept
   `@larder/api-contract` defines is never such a format, per
   `.rule-library/workspaces/packages/api-contract/contract-models.md`.
