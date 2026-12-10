<!-- Rule-sync: 94f413d13972 -->

# Data Transformations

<!-- illustrative-names: @larder/api-contract -->

This page argues why the original model travels through a flow unchanged, why a derivation is
applied by the last consumer that needs it, and where a derivation legitimately sits higher.

## Content

A flow of data, from a loader to a service to a component or a serializer, is easiest to follow when
one thing moves through it. Each function that returns a variation of that thing, with a formatted
string beside the total or a default standing in for a missing name, adds a second thing the reader
has to track and a type the writer has to name. The rule asks for the opposite: the model passes
through every intermediate step as it was born, and each derivation is made at the bottom of the
flow, by the consumer that needs it.

### What Belongs Here

This page decides where in a flow a derivation is applied, and what an intermediate step takes and
returns.

### What Does Not

Two neighboring subjects have pages of their own:

- **The branching form of a value computed along several paths**:
  [Conditional Branching](./typescript/conditional-branching.md)
- **A collection traversed once, and a binding that aliases a value already in reach**:
  [Iteration Passes](./iteration-passes.md) and [Variable Economy](./variable-economy.md)

## The Model Travels Unchanged

The statement is general on purpose, so that it decides a case no example names: the original model
travels through a flow unchanged, and a derivation is applied by the last consumer that needs it. A
derivation is a formatted string, a default, a computed field, or a reshaped or renamed object. An
intermediate function takes the model and returns the model, or returns only the new fact it
computed, never a copy of the model with derived fields mixed in.

The reason is the cost of the alternative. A step that derives fields at the middle of a flow makes
every later reader ask which shape they hold, and every later writer pass that shape on. A fact the
model already carried is now carried twice, once as itself and once derived, and a change to the
model reaches both. When the model flows through untouched, the flow is read by following one name,
and a change to what a consumer displays is made in the consumer alone.

### A Step Declares No Type for a Model With Something Added

A function that returns the model plus derived fields forces a new type for that step, and then a
new type or a widened parameter for every interface below it. The type exists only to carry the
derivation, so it is the visible symptom of a derivation placed too early. The test is a question
asked at the declaration: where an interface or a type alias is being declared only to carry a model
with something added or reformatted, the derivation is in the wrong place. It moves down to its
consumer, and the step passes the model.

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

The same component can now be handed an `Order` from any source, and a second consumer, such as a
CSV serializer, formats the total its own way without inheriting the first consumer's strings.

## Absence Stays Absent Until Its Consumer

A default applied early, such as `?? ''`, `|| []`, `?? 0` or a default parameter standing in for a
missing value, answers a question the early step does not own. What a missing value means differs by
consumer: one skips the work, another shows a placeholder, a third reports an error. Once the
default is applied, no caller after it can tell missing from empty, and the information is gone. The
value stays `null` or `undefined` until the consumer that decides what absence means. The reverse, a
known case replaced by an absence for a later test, is argued in
[Conditional Branching](./typescript/conditional-branching.md).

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

### A Fresh Read Never Falls Back to an Earlier Copy

The same reasoning reaches a fresh read of a record that falls back to an earlier copy of that
record, whichever operator writes the fallback. A fresh read that returns nothing is the newest fact
the code holds about the record, and the earlier copy is an older one. So `fresh ?? earlier` acts on
the older fact exactly when the newer one says the record changed: it has gone or closed, and the
code carries on as though it had not. The fallback lets the author skip deciding what a record that
has gone gets, and a branch on the absence makes that decision visible, where a later reader can see
it and change it.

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

The requirement is deliberately narrow. It does not reach a default for a value nobody supplied, a
display fallback at its consumer, one value reached by a second route (a cache miss falling through
to a load), or a failed parse degrading to a rougher one. Those forms are sound: none of them
replaces what a read learned about a record with an older copy of it, so the rule names them as
allowed rather than leaving each to be argued.

## Formatting and Shaping Come Last

Formatting is the last step. A date, a currency amount, a name or a label is formatted where it is
displayed or serialized, because only that place knows the locale, the length or the format the
output needs. Carrying a formatted string through the flow, beside the value or in place of it,
fixes one consumer's presentation into every step and leaves the unformatted value unavailable to
the next consumer.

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

A value is shaped once. An intermediate shape built only to be reshaped by the next step is a type
and a function that no reader asked for: a model mapped to a view object and then mapped again is
one mapping, written at the consumer.

## A Transform Returns a New Value

A transform returns a new value and never mutates its input. A caller holding the input cannot see
the change, and a second caller holding the same object sees a value that no longer matches what it
was loaded as. A value computed along several paths is a function that returns on each path, never a
`let` reassigned along the way, so the reader meets each result where it is produced. The branching
form of that second half is argued in
[Conditional Branching](./typescript/conditional-branching.md), and its rule is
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

1. **A trust boundary**, where a schema parses external data into the model. That is where the model
   is born, so the parse is not a derivation of it.
2. **A derivation several consumers at the bottom need identically and that is expensive to
   compute.** It is computed once and passed beside the model as its own argument or field, never
   merged into the model's shape, so the model still flows through unchanged.
3. **A wire or storage format that cannot be the model**, such as a database row or a third party's
   payload. The boundary that speaks it converts to and from the model. A concept
   `@larder/api-contract` defines is never such a format, because a type this repository writes can
   always be the model, as
   [A Contract's Definition Is the Model](../workspaces/packages/api-contract/contract-models.md)
   argues.

A convenience, a shorter call site or a single consumer that would rather receive the derived value
is none of these. Where a case outside the list seems to fit, the derivation moves to its consumer.
