<!-- Rule-sync: 11b7f5e130fc -->

# Server First

The service that owns a fact owns every decision about it, and its callers stay thin. A client sends
one request for one intent and renders the answer. The server computes, tracks, sequences and
classifies everything it holds or could hold.

## Definitions

A client is any caller of the API, defined by its role and never by where it runs. The web loaders
and components are clients, and so are the CLIs. The Scanner agent is a client although it runs on a
server, because it reaches the API the way a browser does.

The authority is the service whose database or event stream holds the fact. A decision about a fact
belongs in the authority because only the authority sees every change to it.

## Why the Server Decides

`docs/wiki/practices/code-quality/code-organization/module-depth.md` holds that a module hides what
a caller would otherwise assemble in a fixed order. The API is a module and a client is its caller,
so this page applies the same argument at the network boundary. A client that orders five calls
repeats that order in every client, and a step added later reaches each of them.

```text
Disallowed: the client holds the order, and each client repeats it.

  client A ──▶ createCart ──▶ applyCoupon ──▶ reserveStock ──▶ chargeCard ──▶ createShipment
  client B ──▶ createCart ──▶ applyCoupon ──▶ reserveStock ──▶ chargeCard ──▶ createShipment

Correct: the server holds the order, and each client sends the intent.

  client A ──▶ placeOrder ─┐
                           ├──▶ server: cart, coupon, stock, charge, shipment
  client B ──▶ placeOrder ─┘
```

The network adds costs that an in-process call does not. Every call is a round trip, so a sequence
of five pays the latency five times. A sequence can stop between any two calls, so the client must
decide how to undo a half-finished intent, and only the server can undo it transactionally. Two
clients can interleave their sequences, so the server's state changes under a client that believes
it holds the only copy.

## The Tests

Each test is a question put to a design, a plan or a diff before it is written. A plan is the
cheapest place to ask, because a client that already sequences calls has callers of its own to
migrate. The tests share one failure: a client holds a decision that the authority could hold. The
tests are:

1. **One request per intent**: one user-visible intent makes one API call
2. **State stays with the authority**: the client computes and tracks nothing the server holds
3. **Identity comes from the credential**: a request carries no identifier the credential names
4. **The observer acts**: the server performs the consequences of a transition it sees
5. **One contract per client**: a call site never chooses a credential or a transport
6. **The server classifies failure**: the client never decides whether a failure is final
7. **The client reads the answer as sent**: the client derives and converts nothing from it

### One Request per Intent

An intent that makes more than one API call is a finding, whether the client chains the calls, fans
them out or merges their results. The server exposes the intent as one operation, and the diagram
under "Why the Server Decides" is the failure and its repair. Reads that do not depend on one
another, which the client composes into one view, are not one intent, and the exceptions below pass
them.

```typescript
// Disallowed: checkout is five calls the client orders and joins.
const cart = await api.createCart(items);
await api.applyCoupon(cart.id, couponCode);
await api.reserveStock(cart.id);
const payment = await api.chargeCard(cart.id, card);
const shipment = await api.createShipment(cart.id, payment.id);

// Correct: one operation per intent, and the server runs the steps in the order it enforces.
const order = await api.placeOrder({ items, couponCode, card });
```

### State Stays With the Authority

A client that decodes an expiry holds a second copy of a fact the server already holds, and the two
copies disagree the moment the server changes its mind. Validity that follows a row the server owns
needs no renewal and no clock, and a client that renders the field cannot get it wrong. A plan that
claims what the server stores is checked against the schema first, because a design resting on a
false claim moves the decision to the client for no reason. A client may still render the time left
from a deadline the server sends, because rendering a field is not deciding anything. It never
decides that the window has ended and never acts on that.

```typescript
// Disallowed: the client decodes the link's expiry and renews it on its own timer.
const { exp } = decodeToken(link.token);
setTimeout(() => api.renewDownloadLink(orderId), exp * 1000 - Date.now() - RenewMarginMs);

// Correct: the link is valid while the order's download window is open, so nothing is renewed.
const download = await api.getDownload(orderId);
```

### Identity Comes From the Credential

An identifier in the body that the credential already names has two sources, and the server must
choose one. A handler that verifies them against each other has admitted that the argument is
redundant, and every endpoint that forgets the check is an authorization hole.

```typescript
// Disallowed: the identifiers travel in the body, and the server then verifies they match.
await api.cancelOrder({ orderId, customerId });
assertCredentialCovers(credential, { orderId, customerId });

// Correct: the credential names the customer, so only the order travels.
await api.cancelOrder({ orderId });
```

### The Observer Acts

The server learns of a payment, a disconnect or a timeout before any client does, and sometimes no
client learns of it at all. Cleanup sequenced by a client therefore runs late or never, while
cleanup run by the server on the event runs once. A client still sends the intent where the server
cannot observe the transition.

```typescript
// Disallowed: the client orders the cleanup that the payment webhook already tells the server of.
await api.closeCart(cartId);
await api.releaseStock(cartId);
await api.sendReceipt(orderId);

// Correct: the webhook handler runs all three in one transaction, and the client only navigates.
navigate(`/orders/${orderId}`);
```

### One Contract per Client

A call site that chooses between credentials or transports carries a policy decision, and the
decision repeats at every site. A case that needs different rights is a different credential of the
same kind, issued by the server, so the client's code stays the same.

```typescript
// Disallowed: each call site picks the credential that its case needs.
await api.call(user ? withUserToken(user) : withGuestKey(guestKey), request);

// Correct: the client holds one credential, and the server issues a narrower one of the same kind.
await api.call(credential, request);
```

### The Server Classifies Failure

A refusal that can never succeed gains nothing from a retry, and a transient failure gains nothing
from giving up. Only the server knows which a failure is, so a client that guesses from a status
code encodes the server's behavior in a second place. A refresh loop on the call path also blocks
the call it serves.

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

### The Client Reads the Answer as Sent

The API defines the shape and the values of each concept once, in its contract. A client that
computes a fact from raw fields holds a second copy of the server's decision, and each client that
needs the fact writes its own copy. A client that declares its own type for a concept, or maps the
server's value into one, adds a place where the two can disagree, and a case the server adds reaches
that client only when someone edits the converter. Moving such a derivation to another module of the
client changes nothing, because the client still holds the decision.

A concept sent as raw fields invites the derivation. Where each case of the concept is one member of
a discriminated union that carries only its own data, a client has no `null` to check and no fields
to combine. A client still chooses the label, the icon or the format that displays a value, because
that choice is presentation and no service holds it.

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

[A Contract's Definition Is the Model](../workspaces/packages/api-contract/contract-models.md) holds
the same line inside the server, where a service returns the contract's definition rather than a
type of its own that a converter restates.

## Exceptions

Without exceptions the tests produce false findings. A loader that reads a catalog and a roster for
one view is not sequencing one intent, and a hover state is not a fact the server could hold. Four
cases pass every test:

- **Presentational state**: an open panel, focus, the selected tab and a draft not yet submitted,
  which no service holds
- **Optimistic UI**: the client predicts the server's answer, and the answer replaces the guess
- **Streams and sockets**: the connection is itself the contract, so there is no request to count
- **Independent reads composed for display**: the reads do not depend on one another, and the client
  composes them into one view, whichever service answers them

## How It Relates to Other Rules

`docs/wiki/practices/code-quality/async-concurrency.md` governs how a client orders the requests it
still makes, so independent requests start together.
`docs/wiki/practices/code-quality/react-router/loader-waterfalls.md` places a chain in the loader of
the deepest segment that consumes it. This page asks first whether those requests should exist, and
an operation that the server exposes whole leaves the client nothing to order.

`docs/wiki/practices/code-quality/react/component-independence.md` already holds that the server is
the source of truth after a mutation, and that a component revalidates instead of receiving a
refetch callback. That is the second test applied to a mutation.

The review applies the same tests as a sweep over every client-to-API interaction that a diff or a
plan adds, through the lens `.rule-library/review-focus/server-first.md`.
