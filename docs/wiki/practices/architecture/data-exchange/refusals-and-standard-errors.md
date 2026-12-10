<!-- Rule-sync: dbbfee81279a -->

# Refusals and Standard Errors

<!-- illustrative-names: @larder/api-contract -->

A failure a consumer branches on is a refusal the api returns in the response, and every other
failure is a standard error the api throws. A service returns a `Refusal` value in its result, an
operation that can refuse declares a result union, its resolver returns the service result
unchanged, a client switches on the refusal code, and an app's server answers its browser with the
api's answer unchanged through `answerOperation`.

## Content

A consumer reads an api failure for one of two purposes. Most failures get the same generic handling
whatever their cause (an error page, a retry banner, a redirect to sign in), and a few drive a
decision of their own: a paywall for a caller without a subscription, a re-record prompt for
recordings that disagree. Sending both kinds as thrown GraphQL errors forces the second kind through
the first kind's channel. The consumer then digs a code or a reason out of an error list, and the
compiler cannot say which refusals an operation can produce or whether a branch covers all of them.

Separating the two kinds fixes that. A standard error is thrown and a client reads it as `error`. A
refusal is part of the operation's declared result, so its type lists every refusal the operation
can return, and a consumer that switches on the refusal's `code` is told by the compiler when a new
one appears.

### What Belongs Here

This page sets which failures are refusals, how the api declares, resolves and migrates an operation
that returns them, how a client reads them, and how an app's server answers its own browser for such
an operation.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a code or a reason is written, as a member and never as a string**:
  [API Error Codes and Reasons](../../workspaces/packages/api-contract/error-codes-and-reasons.md)
- **When a refusal earns a reason, and how the NestJS api builds and sends one**:
  [Service Boundaries](../../code-quality/nestjs/service-boundaries.md)

## The Two Kinds of Failure

A failure is a refusal exactly where a consumer branches on it, which means it shows different copy,
redirects, opens a paywall or retries. A failure every consumer treats the same generic way stays a
standard error:

| Kind           | What it is                                                                                      | The api                    | A client reads it as |
| -------------- | ----------------------------------------------------------------------------------------------- | -------------------------- | -------------------- |
| Standard error | A failed request: not found, forbidden, unauthenticated, bad input nobody branches on, internal | Throws it                  | `error`              |
| Refusal        | An answer of "no" that a consumer makes a decision on, such as different copy or a paywall      | Returns it in the response | `refusal`            |

The test is the consumer's behavior and not the failure's severity. A forbidden request that every
consumer answers with the same error page is a standard error. The same failure becomes a refusal
the day one consumer opens a paywall for it, and the rule asks for the conversion at that point
rather than before, so the refusal list holds only what a consumer acts on.

## What a Service Returns

The api has two concepts and no third. `ApiError` is a failed request: one concrete class, built by
a factory per standard code (`ApiError.NotFound(message?, { details, cause })`), carrying a `code`
and `details` and never a `reason`. `Refusal` is an answer of no: a value and never an `Error`.

A service method that can refuse returns `RefusableResult<Data, Returned, Failure>`, which carries
`data`, an `error` for a failed request, or a `refusal`. The refusal arm exists so that the answer a
consumer decides on is a value the service returns, apart from the errors it fails with. An error
carrying a `reason` blurs the two: it travels the channel the consumer treats generically, and the
service's own type cannot say which of its failures a consumer branches on. A service therefore
returns a `Refusal` for such an answer and never an `ApiError` carrying a reason.

### How a Refusal Is Built and Sent

The service that refuses builds the refusal complete, with `Refusal.of(code)`,
`Refusal.of(code, { message, details })` or `Refusal.of(code, { message, details, properties })`.
The `code` is a reason from the contract, and `properties` are the extra fields its GraphQL refusal
type declares. The `message` and `details` are what a transport that throws the refusal sends, and
they default to the parent standard code's default message and to `{}`.

A refusal renders its own transport forms, `toRestError()`, `toGqlError()` and `toStreamError()`,
each under the reason's parent standard code with `reason` set to the refusal's code. A transport
that cannot return a refusal throws it: a REST route writes `throw result.refusal.toRestError()`, a
resolver for a field whose union does not declare the refusal writes
`throw result.refusal.toGqlError()`, and a stream ends with an event carrying `refusal` and sends
`refusal.toStreamError()` in its error frame. A transport checks `refusal` before `error`, because a
result carries one arm and a branch on `error` alone would read the refusal as success:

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

A GraphQL operation that can refuse declares a result union with
`resultUnionOf('<field>', { data, refusals: [<refusal codes>] })` in its module's dto file, and is
declared with `typedQuery` or `typedMutation`. Each refusal is a GraphQL type implementing `Refusal`
with a `code`, and `code` is the discriminant a client switches on. An endpoint returns only the
codes its own union declares, since a code returned outside the union is one the consumer's type
never listed.

The resolver under such an operation returns the service's result unchanged. The typed decorators
own what happens next: they return a `Refusal` the operation's union declares as a member of the
field's union (its `code` plus its properties) and log it, throw a refusal the union does not
declare as `refusal.toGqlError()`, and throw every error as `error.toGqlError()`. An error carrying
a reason is never turned into a returned refusal, because the conversion would let a failed request
pass as an answer. A resolver that converts, throws or logs the refusal itself duplicates the
decorators' work, and the log line then appears twice or the client reads an error where the type
promised a refusal. A refusal also stays HTTP 200 on GraphQL, because the request succeeded and the
answer was no.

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

A consumer sometimes needs more than the code to act on a refusal, such as the carrier an order
already shipped with. A refusal therefore carries typed properties beside `code`. The union declares
the refusal as `{ code, properties }`, where `properties` is an abstract class extending
`RefusalType`, decorated `@ObjectType({ isAbstract: true })`, with one `@Field` for each property,
and the service passes the values as `Refusal.of(code, { properties: { ... } })`. A property is a
scalar, an enum or a list of those.

GraphQL admits one type for each name, and the refusal type is named for its code. A code is
therefore declared with the same properties class in every union that lists it, and declaring it
with two classes fails when the schema is built:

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

The api and the apps deploy separately, so for a while an app built against the old schema runs
against the new api. A converted operation is therefore a new field beside the old one. The old
field gets `deprecationReason` and keeps throwing, so a deployed app that still calls it behaves as
it did, and the old field is deleted only once no deployed app calls it. Changing the old field in
place would break every app that has not yet shipped.

After any change to an operation, the generated artifacts are regenerated with one command:

```bash
yarn contract:emit
```

## What a Client Does

The two client entry points return different shapes, because only a method generated from an
operation knows which refusals the operation declares:

| Call                                             | Returns                    | A refusal is                                                                                                                  |
| ------------------------------------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `gql.queries.x()` and `gql.mutations.x()`        | `{ data, error, refusal }` | `refusal`, an object discriminated by `code`, present only where the operation declares refusals                              |
| `gql.query(Document)` and `gql.mutate(Document)` | `{ data, error }`          | The member the api returned in each root field under a result union, with `__typename` and `... on Refusal { code }` selected |

A consumer of a client method switches exhaustively on `refusal.code` with members of the generated
`RefusalCode`, so a refusal added to the operation fails to compile at every switch that has not
handled it. A consumer of a typed document selects `__typename` and `... on Refusal { code }` under
each root field that holds a result union, narrows the field with `isRefusal(field)` from
`@larder/api-contract/graphql`, and then switches on `field.code`. A refusal's properties arrive
with its code: a client method returns them on `refusal`, typed from the schema, and a typed
document selects the ones it wants in a fragment on the refusal's type, such as
`... on OrderAlreadyShippedRefusal { carrier }`:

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

An app's server sits between its browser and the api, and
[the rule's section on it](../../../../../.rule-library/architecture/data-exchange/refusals-and-standard-errors.md#what-an-apps-server-answers-its-browser)
has it pass the api's answer on rather than translate it. An app that translates writes a second
vocabulary for each outcome, and the compiler then checks the browser against the app's words rather
than against the operation's refusals. A refusal the api adds then compiles everywhere, because no
word of the app's was ever tied to it. Code written before the section is migration debt that
converts when a change edits it, so no route copies the older shapes it still finds.

### One Answer Shape for Every Operation

[The answer and its status](../../../../../.rule-library/architecture/data-exchange/refusals-and-standard-errors.md#the-answer-and-its-status)
keep one shape for every operation an app serves, so every mutation's browser side narrows the same
keys and handles only its own endpoint's refusals. The status is the one thing the browser's
transport needs that the api's answer does not carry, so it is the one thing the app adds. Writing
the statuses at the call ties the map's type to the operation's declared refusals, which is how a
refusal the api adds becomes a compile error at that call. A table kept apart from the call still
fails to compile when it lacks a code, but it is not a fresh object literal, so it escapes the
excess-property check, and a code the operation stops declaring stays in it unnoticed:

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

A generated client method knows the refusals its operation declares, so the typed-document form,
which names the root field as a string, is kept for an operation that has no method.

A failed call and a form the app rejected stay apart from a refusal, because neither is the api
answering no. The first is the upstream failing, answered under 502 with the client's error kept on
the server, where it can be logged without leaking to the browser. The second never reached the api.
GraphQL errors that arrive beside data or a refusal leave the answer as it is, and `answerOperation`
carries them as the failure so that they are logged too. Each app logs in the one function that
turns an answer into its framework's response, so no route can drop a failure.

### One Route per Mutation

[One server function and one route per mutation](../../../../../.rule-library/architecture/data-exchange/refusals-and-standard-errors.md#one-server-function-and-one-route-per-mutation)
keeps each answer's type to its own operation. A route that dispatches on `intent` answers with the
union of every mutation it serves, so a component that submitted one of them handles refusals its
mutation can never produce, or narrows the answer by a cast the compiler cannot check:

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

[What the browser reads](../../../../../.rule-library/architecture/data-exchange/refusals-and-standard-errors.md#what-the-browser-reads)
carries the api's types to the component. A word an app invents for an outcome, such as
`'forbidden'` or `{ ok: false }`, costs a mapping from the api's codes on the server and a mapping
back to copy in the browser, and both compile whatever the operation returns. Declaring the answer's
type once in `domain/`, which both runtimes read, keeps the server's response and the fetcher's
reading of it one type. Keying refusal copy by `RefusalCodeOf<Answer>` turns a refusal with no copy
into a compile error rather than an empty message:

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

React Router skips loader revalidation after an answer of 400 or above. That default is right for a
refusal that changed nothing and wrong for one that proves the page stale, and only the route knows
which of the two its mutation produces, so the route says so in its own `shouldRevalidate`.

## What an App Never Branches On

An app never branches on `error.hasReason(...)`, `error.reasons`, `error.hasCode(...)` or
`errorCodes` to make an endpoint-specific decision. Those read a refusal out of an error list, which
is the channel a refusal no longer travels, and a branch on them compiles whether or not the
operation can still produce what it checks. `hasReason` and `reasons` are deprecated for that
reason.

The apps' ESLint configs refuse all of these outside a grandfather list of files that have not been
converted. A file leaves that list in the change that converts its endpoint, and the list never
grows, so the number of files that still read refusals from errors only falls.

## What the Api's ESLint Config Refuses

The api's own ESLint config holds the service side of the same line. It refuses a `reason` passed to
an `ApiError` factory, a hand-built `GraphQLError`, and an error code written as a string literal in
an error's options or `extensions`. The first sends a refusal down the error channel, the second
builds a transport error that bypasses `toGqlError()`, and the third lets a code drift from
`StandardErrorCode` without a compile error. Each refusal has a grandfather list of the files that
have not been converted, which only shrinks: a file leaves a list in the change that converts it,
and no file is added.

## Applying the Convention

Existing code converts as
[Change Scope](../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
