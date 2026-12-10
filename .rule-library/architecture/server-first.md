---
description:
  'The service that owns the data owns the decisions about it: a client makes one request per
  intent, computes, tracks, sequences and classifies nothing the server holds or could hold, and
  reads each answer in the shape the API defines, deriving and converting nothing'
paths:
  - 'docs/engineering-journal/plans/**/*.md'
  - 'docs/engineering-journal/specs/**/*.md'
select:
  acts: ['read', 'plan']
  anticipates:
    - 'services/api/src/**/*.controller.ts'
    - 'services/api/src/**/*.resolver.ts'
    - '<react-router-app>/**/*.ts'
    - '<react-router-app>/**/*.tsx'
    - 'packages/agents/scanner/**/*.ts'
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications: ['architecture.server-first', 'security.auth', 'performance.network']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/server-first.md -->

# Server First

The service that owns a fact owns every decision about it, and its callers stay thin. Design each
feature so a client sends one request for one intent and renders the answer, and so the server
computes, tracks, sequences and classifies everything it holds or could hold.

- **A client is any caller of the API, defined by its role and never by where it runs.** The web
  loaders and components, the Scanner agent (a client although it runs on a server) and the CLIs are
  clients.
- **The authority is the service whose database or event stream holds the fact.**
- **This is `docs/wiki/practices/code-quality/code-organization/module-depth.md` at the network
  boundary.** The API is a module and a client is its caller, so a client that assembles a fixed
  sequence of calls is a caller doing what the module should hide.
- **Each test below is asked of a design, a plan or a diff before it is written**, because a client
  that already sequences calls has callers of its own to migrate.
- **How a client orders the requests it still makes** is
  `docs/wiki/practices/code-quality/async-concurrency.md`. Test 1 asks first whether those requests
  should exist at all.

## Test 1: One Request per Intent

- Ask how many API calls one user-visible intent makes. More than one is a finding, whether the
  client chains the calls, fans them out or merges their results.
- Reads that do not depend on one another, which the client composes into one view, are not one
  intent, and the exception below passes them.
- The server exposes the step as one operation that returns what the step needs.
- A client that must wait for one call before it can issue the next is sequencing what the server
  could run itself.

```typescript
// Disallowed: checkout is five calls the client orders and joins, and every client repeats them.
const cart = await api.createCart(items);
await api.applyCoupon(cart.id, couponCode);
await api.reserveStock(cart.id);
const payment = await api.chargeCard(cart.id, card);
const shipment = await api.createShipment(cart.id, payment.id);

// Correct: one operation per intent, and the server runs the steps in the order it enforces.
const order = await api.placeOrder({ items, couponCode, card });
```

## Test 2: State Stays With the Authority

- A client never decodes an expiry, tracks a lifetime or decides that something ended when the
  server holds the row or the event that says so.
- A client may render the time left from a deadline the server sends. It never decides that the
  window has ended, and it never acts on that.
- The server exposes the state as a field the client renders, or enforces it by refusing the call.
- A claim in a plan about what the server stores is checked against the schema before the design
  rests on it.

```typescript
// Disallowed: the client decodes the link's expiry and renews it on its own timer.
const { exp } = decodeToken(link.token);
setTimeout(() => api.renewDownloadLink(orderId), exp * 1000 - Date.now() - RenewMarginMs);

// Correct: the link is valid while the order's download window is open, so nothing is renewed.
const download = await api.getDownload(orderId);
```

## Test 3: Identity Comes From the Credential

- A request never carries an identifier that the caller's credential already names.
- An identifier the credential does not name is an argument. One it names is read by the server from
  the credential.
- A handler that checks a passed identifier against the credential's is the failure this test finds,
  because the argument had no reason to exist.

```typescript
// Disallowed: the identifiers travel in the body, and the server then verifies they match.
await api.cancelOrder({ orderId, customerId });
assertCredentialCovers(credential, { orderId, customerId });

// Correct: the credential names the customer, so only the order travels.
await api.cancelOrder({ orderId });
```

## Test 4: The Observer Acts

- When the server sees a transition (a webhook, a disconnect, a timeout), the server performs its
  consequences.
- A client never sequences cleanup that the server could run on the event that proves it is due.
- A client still sends the intent where the server cannot observe it.

```typescript
// Disallowed: the client orders the cleanup that the payment webhook already tells the server of.
await api.closeCart(cartId);
await api.releaseStock(cartId);
await api.sendReceipt(orderId);

// Correct: the webhook handler closes the cart, releases the stock and sends the receipt in one
// transaction, and the client only navigates.
navigate(`/orders/${orderId}`);
```

## Test 5: One Contract per Client

- A client has one credential and one transport for the whole API.
- A call site never chooses between credentials or transports, because each choice is a policy
  decision repeated at every site.
- Where a case needs a different credential, the server issues a credential of the same kind that
  carries the narrower rights.

```typescript
// Disallowed: each call site picks the credential that its case needs.
await api.call(user ? withUserToken(user) : withGuestKey(guestKey), request);

// Correct: the client holds one credential, and the server issues a narrower one of the same kind.
await api.call(credential, request);
```

## Test 6: The Server Classifies Failure

- A client never decides whether a failure is final or worth retrying from the status code or the
  message.
- The server returns a typed failure that says which, and the client acts on that field alone.
- A client never keeps a refresh or retry loop running on the call path.

```typescript
// Disallowed: the client retries a refusal that can never succeed, and the loop blocks the call.
for (let attempt = 0; attempt < MaxAttempts; attempt += 1) {
  const result = await api.call(request);
  if (result.status !== 403) {
    return result;
  }
}

// Correct: the server marks the failure, and the client follows it.
const result = await api.call(request);
if (result.failure?.retryable) {
  scheduleRetry(request);
}
```

## Test 7: The Client Reads the Answer as Sent

The API defines the shape and the values of each concept once, in its contract, and a client works
with that definition as it stands.

- **A client computes no fact from the fields the server sends.** Where a client needs a fact, the
  server sends it.
- **A client decides no outcome from them**, such as what an unreadable check permits. The server
  sends the outcome.
- **A client declares no type, enum or schema of its own for a concept the contract defines.** It
  imports the contract's definition.
- **A client never maps, renames, re-wraps or converts a value of that concept.** The value reaches
  the consumer that reads it as the server sent it.
- **Moving a derivation to another module of the client leaves it in the client**, so it is deleted.
- **A concept with more than one case is sent as one discriminated union**, in which each case
  carries only its own data, so a client checks for no `null` and combines no fields.
- **Choosing the label, the icon or the format that displays a value as sent is presentation**,
  which stays in the client.

```typescript
// Disallowed: the client derives a fact from two raw fields, and declares a type to carry it.
interface OrderRow extends OrderView {
  readonly isCancellable: boolean;
}

const toRow = (order: OrderView): OrderRow => ({
  ...order,
  isCancellable: order.status === 'open' && order.shippedAt === null,
});

// Correct: the contract defines each case once, and the client reads the value it was sent.
import type { OrderCancellation } from '@shared/contract/orders';

const CancellationHeadings = {
  cancellable: 'Cancel your order',
  shipped: 'Track your order',
} as const satisfies Record<OrderCancellation['state'], string>;
```

## Exceptions

A finding is not raised for any of these:

- **Presentational state**: open panels, hover, focus, the selected tab and the local draft of a
  field the user has not submitted.
- **Optimistic UI**: a client's prediction of the server's answer, shown until the answer arrives
  and replaced by it.
- **Streams and sockets**, where the connection is itself the contract, such as a media connection
  or an event stream.
- **Independent reads composed for display**: reads that do not depend on one another, which the
  client composes into one view, whichever service answers them. Which of them start together is
  `docs/wiki/practices/code-quality/async-concurrency.md`.
