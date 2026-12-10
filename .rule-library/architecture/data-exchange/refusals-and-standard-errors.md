---
description:
  "A failure a consumer branches on is a refusal the api returns in the response, and every other
  failure is a standard error the api throws; a service returns a Refusal value in its result, an
  operation that can refuse declares a result union, its resolver returns the service result
  unchanged, a client switches on the refusal code, and an app's server answers its browser with the
  api's answer unchanged through answerOperation"
paths:
  - 'services/api/src/**'
select:
  acts: ['design-document']
  anticipates: ['apps/*/app/**', 'packages/api-contract/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.contract', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/data-exchange/refusals-and-standard-errors.md -->

# Refusals and Standard Errors

<!-- illustrative-names: @larder/api-contract -->

A failure an api sends is one of two kinds, and the kind decides how the api sends it and how a
consumer reads it.

## The Two Kinds of Failure

| Kind           | What it is                                                                                      | The api                    | A client reads it as |
| -------------- | ----------------------------------------------------------------------------------------------- | -------------------------- | -------------------- |
| Standard error | A failed request: not found, forbidden, unauthenticated, bad input nobody branches on, internal | Throws it                  | `error`              |
| Refusal        | An answer of "no" that a consumer makes a decision on, such as different copy or a paywall      | Returns it in the response | `refusal`            |

- **A failure is a refusal exactly where a consumer branches on it**: it shows different copy,
  redirects, opens a paywall or retries.
- **A failure every consumer treats the same generic way stays a standard error.**
- **Comparing a code or a reason to its enum member, never to a string, stays
  `.rule-library/workspaces/packages/api-contract/error-codes-and-reasons.md`'s.**

## What a Service Returns

- **The api has two concepts and no third.** `ApiError` is a failed request, one concrete class
  built by a factory per standard code that carries a `code` and `details` and never a `reason`.
  `Refusal` is an answer of no, a value and never an `Error`.
- **A service method that can refuse returns `RefusableResult<Data, Returned, Failure>`**, which
  carries `data`, `error` for a failed request, or `refusal`.
- **A service answers "no" in a way a consumer decides on by returning a `Refusal` value in its
  result's `refusal` arm**, as `return { refusal: Refusal.of(OrderErrorReason.AlreadyShipped) }`.
- **A refusal is built complete by the service that refuses**: `Refusal.of(code)`,
  `Refusal.of(code, { message, details })` or `Refusal.of(code, { message, details, properties })`.
  The `message` defaults to the parent standard code's default and `details` to `{}`.
- **A service never returns an `ApiError` carrying a `reason` for such an answer.**
- **A refusal renders its own transport forms**: `toRestError()`, `toGqlError()` and
  `toStreamError()`, each under the reason's parent standard code with `reason` set to the refusal's
  code.
- **A transport that cannot return a refusal throws it**: a REST route writes
  `throw result.refusal.toRestError()`, a resolver for a field whose union does not declare the
  refusal writes `throw result.refusal.toGqlError()`, and a stream ends with an event carrying
  `refusal` and sends `refusal.toStreamError()` in its error frame.
- **A transport checks `refusal` before `error`.**

```typescript
// orders/orders.service.ts
// Disallowed: the answer a consumer decides on travels as an error carrying a reason.
return { error: ApiError.Forbidden({ reason: OrderErrorReason.AlreadyShipped }) };

// Correct: the answer is a refusal in the result's own arm.
return { refusal: Refusal.of(OrderErrorReason.AlreadyShipped) };

// orders/orders.controller.ts
// Correct: a REST route cannot return a refusal, so it checks `refusal` first and throws it.
const archived = await this.service.archiveOrder(input);
if (archived.refusal) throw archived.refusal.toRestError();
if (archived.error) throw archived.error.toRestError();
return archived.data;
```

## What the Api Does

- **A GraphQL operation that can refuse declares a result union with
  `resultUnionOf('<field>', { data, refusals: [<refusal codes>] })` in its module's dto file, and is
  declared with `typedQuery` or `typedMutation`.**
- **An endpoint returns only the codes its own union declares.**
- **Each refusal is a GraphQL type implementing `Refusal` with a `code`, and `code` is the
  discriminant.**
- **The resolver method under such an operation returns the service's result unchanged**, as
  `return this.service.method(...)`. It never converts the result, never throws and never logs the
  refusal.
- **The typed decorators return a `Refusal` the operation's union declares as a member of the
  field's union (its `code` plus its properties), and log it.**
- **The typed decorators throw a refusal the union does not declare as `refusal.toGqlError()`, and
  throw every error as `error.toGqlError()`.**
- **An error carrying a reason is never turned into a returned refusal.**
- **A refusal stays HTTP 200 on GraphQL.**

```typescript
// The union a mutation that can refuse declares, naming its field, its data and its reasons.
export const ArchiveOrderResult = resultUnionOf('archiveOrder', {
  data: ArchiveOrderPayload,
  refusals: [OrderErrorReason.AlreadyShipped],
});

// orders/orders.resolver.ts
// Disallowed: the resolver converts the refusal and throws it, so every client reads an error.
@typedMutation(() => ArchiveOrderResult)
async archiveOrder(@Args('input') input: ArchiveOrderInput) {
  const archived = await this.service.archiveOrder(input);
  if (archived.refusal) throw archived.refusal.toGqlError();
  return archived;
}

// Correct: the service result is returned as it is, and the decorator decides what is sent.
@typedMutation(() => ArchiveOrderResult)
async archiveOrder(@Args('input') input: ArchiveOrderInput) {
  return this.service.archiveOrder(input);
}
```

## A Refusal's Properties

- **A refusal may carry typed properties beside `code`.**
- **A union declares such a refusal as `{ code, properties }`, where `properties` is an abstract
  class extending `RefusalType`, decorated `@ObjectType({ isAbstract: true })`, with one `@Field`
  for each property.**
- **The service passes the values as `Refusal.of(code, { properties: { ... } })`.**
- **A property is a scalar, an enum or a list of those.**
- **One GraphQL type exists for each code, so a code is declared with the same properties class
  everywhere it appears.**

```typescript
// orders/dto/archive-order.dto.ts
@ObjectType({ isAbstract: true })
export abstract class AlreadyShippedProperties extends RefusalType {
  @Field(() => String)
  public readonly carrier!: string;
}

export const ArchiveOrderResult = resultUnionOf('archiveOrder', {
  data: ArchiveOrderPayload,
  refusals: [{ code: OrderErrorReason.AlreadyShipped, properties: AlreadyShippedProperties }],
});

// orders/orders.service.ts
return {
  refusal: Refusal.of(OrderErrorReason.AlreadyShipped, {
    properties: { carrier: shipment.carrier },
  }),
};
```

## Migrating an Operation to a Result Union

- **A converted operation is a new field beside the old one.** The old field gets
  `deprecationReason` and keeps throwing, because the api and the apps deploy separately.
- **The old field is deleted only once no deployed app calls it.**
- **After any change to an operation, regenerate the contract with `yarn contract:emit`.**

## What a Client Does

| Call                                             | Returns                    | A refusal is                                                                                                                  |
| ------------------------------------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `gql.queries.x()` and `gql.mutations.x()`        | `{ data, error, refusal }` | `refusal`, an object discriminated by `code`, present only where the operation declares refusals                              |
| `gql.query(Document)` and `gql.mutate(Document)` | `{ data, error }`          | The member the api returned in each root field under a result union, with `__typename` and `... on Refusal { code }` selected |

- **A consumer of a client method switches exhaustively on `refusal.code` with members of the
  generated `RefusalCode`.**
- **A document selects `__typename` and `... on Refusal { code }` under each root field that holds a
  result union.**
- **A consumer of a typed document narrows each such root field with `isRefusal(field)` from
  `@larder/api-contract/graphql`, then switches on `field.code`.**
- **A client method returns a refusal's properties on `refusal`, typed from the schema.**
- **A typed document selects the properties it wants in a fragment on the refusal's type**, such as
  `... on OrderAlreadyShippedRefusal { carrier }`.

```typescript
// src/commands/archive-order.ts
// Disallowed: the consumer reads the refusal off the error, which the api no longer throws.
const archived = await gql.mutations.archiveOrder({ request, variables: { orderId } });
if (
  archived.error instanceof ApiGqlServerError &&
  archived.error.hasReason(OrderErrorReason.AlreadyShipped)
) {
  return { state: 'shipped' };
}

// Correct: the consumer switches on the refusal's code, so a new refusal is a compile error here.
const archived = await gql.mutations.archiveOrder({ request, variables: { orderId } });
if (archived.refusal) {
  switch (archived.refusal.code) {
    case RefusalCode.OrderAlreadyShipped:
      return { state: 'shipped' };
  }
}
```

```typescript
// src/commands/archive-order.ts
// Disallowed: the typed document's field is read as data without asking whether it is a refusal.
const archived = await gql.mutate(ArchiveOrderDocument, { request, variables: { orderId } });
return archived.data?.archiveOrder.order;

// Correct: the field is narrowed with isRefusal, then switched on its code.
const archived = await gql.mutate(ArchiveOrderDocument, { request, variables: { orderId } });
const field = archived.data?.archiveOrder;
if (field && isRefusal(field)) {
  switch (field.code) {
    case RefusalCode.OrderAlreadyShipped:
      return { state: 'shipped' };
  }
}
```

## What an App's Server Answers Its Browser

An app's server that calls the api for its own browser passes the api's answer on, and the browser
reads the api's own types.

- **Existing code that predates this section is migration debt, never precedent**: a per-route table
  of refusal statuses, a helper that renames a refusal or builds a refused result, an `{ ok }`
  result type and a route that dispatches on `intent`. It converts when a change edits it, and never
  in a sweep.

### The Answer and Its Status

- **An app's server answers its browser with the api's answer unchanged: `{ data }`, `{ refusal }`
  or `{ error: { codes } }`.** The HTTP status is the only thing the app adds.
- **`answerOperation` from `@larder/api-contract/client` builds the answer and its status, and no
  app builds one by hand.**
- **The one input a call site gives is the map from each refusal code the operation declares to an
  HTTP status, written at the call.** An operation with no refusals takes `{}`, and a refusal the
  api adds later fails to compile at that call until it has a status.
- **No second table of statuses exists beside the call's map.** A route that hides a refusal behind
  another status says so in its own map.

```typescript
// app/server/orders/archive.server.ts
// Disallowed: the statuses sit in a table apart from the call that answers with them.
const ArchiveRefusalStatuses = { [RefusalCode.OrderAlreadyShipped]: 409 } as const;

export const archiveOrder = async ({ orderId, request }: ArchiveOrderOptions) =>
  operationResponse(
    answerOperation(
      await gql.mutations.archiveOrder({ request, variables: { orderId } }),
      ArchiveRefusalStatuses,
    ),
  );

// Correct: the map is written at the call, beside the operation whose refusals it covers.
export const archiveOrder = async ({ orderId, request }: ArchiveOrderOptions) =>
  operationResponse(
    answerOperation(await gql.mutations.archiveOrder({ request, variables: { orderId } }), {
      [RefusalCode.OrderAlreadyShipped]: 409,
    }),
  );
```

- **The typed-document form of `answerOperation`, which takes the root field's name, is used only
  where the operation has no generated client method.**
- **A failed call is not a refusal.** It is answered `{ error: { codes } }` under 502, where `codes`
  are the standard codes the api attached and are empty where something other than the api answered.
  The client's error is logged on the server and never sent.
- **Where a result carries GraphQL errors beside its data or its refusal, `answerOperation` returns
  the same answer and carries those errors as the failure**, which the app logs like any other.
- **A form that fails the app's own validation is not a refusal either, and no call to the api is
  made for it.** `answerInvalidSubmission` builds its answer from the error of the failed parse,
  `{ invalid: true }` under 400.
- **Each app turns the result of `answerOperation` or `answerInvalidSubmission` into its framework's
  response in one server-only function of its own**, which is also the one place the failure is
  logged.

### One Server Function and One Route per Mutation

- **An app exports one server function per mutation and declares one resource route per mutation.**
- **No route dispatches several mutations on a submitted field such as `intent`**, because a
  dispatcher's answer is the union of every mutation's refusals and no caller can handle only its
  own.

```typescript
// app/routes/resources/resources.orders.ts
// Disallowed: one route dispatches two mutations on `intent`, so its answer carries both's refusals.
export const action = async ({ params, request }: Route.ActionArgs) => {
  const form = await request.formData();
  return form.get('intent') === OrderIntent.Restore
    ? restoreOrder({ orderId: params.orderId, request })
    : archiveOrder({ orderId: params.orderId, request });
};

// app/routes/resources/resources.orders.archive.ts
// Correct: the route serves the one mutation it is named for.
export const action = async ({ params, request }: Route.ActionArgs) =>
  archiveOrder({ orderId: params.orderId, request });
```

### What the Browser Reads

- **An app declares no vocabulary of its own for an outcome**: no `'failed'`, `'forbidden'`,
  `'invalid'`, `'not-found'` or renamed refusal, and no `{ ok: true } | { ok: false, refusal }`
  result. The browser side reads the api's generated `RefusalCode` members.
- **The answer's type is declared once, in the app's `domain/` folder, from the operation's own
  types with `OperationAnswer` and `InvalidSubmission`.**
- **The browser side reads the route's answer as that type**, as `useFetcher<Answer>()` does in a
  React Router app.
- **In a React Router app, an answer of 400 or above does not revalidate loaders by default.** A
  route whose loader data the mutation alters, or that a refused change shows to be stale, decides
  that in its own `shouldRevalidate`.
- **User-facing copy for an operation's refusals is a record keyed by `RefusalCodeOf<Answer>`,
  checked with `satisfies`**, so a refusal the api adds fails to compile until it has copy.

```typescript
// app/domain/orders/archive-copy.ts
// Disallowed: the copy is keyed by a word the app invented, which nothing keeps in step with the
// operation's refusals.
export const ArchiveOrderRefusalCopy = {
  shipped: 'orders.alreadyShipped',
} as const satisfies Record<'shipped', string>;

// Correct: the copy is keyed by the operation's own refusal codes, so a new one fails to compile.
export const ArchiveOrderRefusalCopy = {
  [RefusalCode.OrderAlreadyShipped]: 'orders.alreadyShipped',
} as const satisfies Record<RefusalCodeOf<ArchiveOrderAnswer>, string>;
```

- **A component narrows the answer on `data`, `refusal`, `error` and `invalid`, and reads a
  refusal's copy from that record.**

## What an App Never Branches On

- **An app never branches on `error.hasReason(...)`, `error.reasons`, `error.hasCode(...)` or
  `errorCodes` to make an endpoint-specific decision.**
- **`hasReason` and `reasons` are deprecated.**
- **The apps' ESLint configs refuse all of these outside a grandfather list.** A file leaves that
  list in the change that converts its endpoint, and the list never grows.

## What the Api's ESLint Config Refuses

- **The api's ESLint config refuses a `reason` passed to an `ApiError` factory, a hand-built
  `GraphQLError`, and an error code written as a string literal in an error's options or
  `extensions`.**
- **Each refusal has a grandfather list that only shrinks.** A file leaves a list in the change that
  converts it, and no file is added.
