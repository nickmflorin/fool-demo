---
description:
  'A GraphQL call is a client method or a typed graphql() document, its result never restated by a
  hand-written schema or type, and never a string document or an __unsafe method'
paths:
  - 'clis/larder/src/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates: ['<react-router-app>/app/**', 'packages/api-contract/src/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'security.input']
  - type: 'hold'
  - type: 'tool'
    by: ['eslint:larder/no-unsafe-api-client-call']
    covers: 'partial'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/api-client-calls.md -->

# GraphQL Client Calls

<!-- illustrative-names: @larder/api-contract -->

A GraphQL call through `ApiGqlClient` takes a form whose payload type the compiler derives from the
committed schema.

## A GraphQL Call Is a Client Method or a Typed Document

- **Read or write one root field through its client method where it has one**: `queries.<field>` for
  a query and `mutations.<field>` for a mutation. The call names the fields it selects in `fields`,
  and the payload is typed by that selection.
- **Where one request covers several root fields, or the field has no method, write a typed document
  with `graphql()` from `@larder/api-contract/graphql` and pass it to `query` or `mutate`.**

```typescript
// Correct: one root field, read through its method and typed by the fields the call selects.
const orders = await gql.queries.myOrders({
  fields: { id: true, total: true },
  request,
  variables: { status: 'open' },
});

// Correct: two root fields in one request, so a typed document carries them.
const OrderSummaryQuery = graphql(`
  query OrderSummary($customerId: String!) {
    myOrders(customerId: $customerId) {
      id
      total
    }
    myInvoices(customerId: $customerId) {
      id
      dueAt
    }
  }
`);
const summary = await gql.query(OrderSummaryQuery, { request, variables: { customerId } });

// Disallowed: a one-field read written as a document of its own, a second declaration of a request
// the method already states.
const MyOrdersQuery = graphql(`
  query MyOrders($status: String) {
    myOrders(status: $status) {
      id
      total
    }
  }
`);
const orders = await gql.query(MyOrdersQuery, { request, variables: { status: 'open' } });
```

- **Pass no response schema to either form.** Both type the payload from the committed
  `schema.graphql`, so the payload needs no runtime check, and a typed document's options refuse a
  `schema` at compile time.

```typescript
// Disallowed: a schema beside the typed document, restating the type the document gives the payload.
const summary = await gql.query(OrderSummaryQuery, {
  request,
  schema: OrderSummarySchema,
  variables: { customerId },
});

// Correct: the document alone types the payload.
const summary = await gql.query(OrderSummaryQuery, { request, variables: { customerId } });
```

## A GraphQL Result Is Never Restated

- **Write no schema, interface or type literal by hand that describes a GraphQL result**, whether it
  validates the payload, parses it after the call or only names its shape. That covers a consumer
  and a view schema in `@larder/api-contract` alike.
- **Name the shape from the document**: `ResultOf` of a typed document or of a fragment, or the
  return type of the client method.
- **Where the derived type is too wide, such as a `String` field that holds a set, change the field
  in the api**, per `docs/wiki/practices/architecture/data-exchange/generated-enums.md`, rather than
  parse the value in the consumer.

```typescript
// Disallowed: a hand-written schema restates the result and parses it a second time.
const OrderSchema = z.object({ id: z.string(), status: z.string() });
const orders = z.array(OrderSchema).parse(summary.data.myOrders);

// Correct: the fragment is the one declaration of the shape.
type Order = ResultOf<typeof OrderFields>;
```

## The String-Document Forms Are Deprecated and the Unsafe Methods Disallowed

- **Never pass `query` or `mutate` a string document in new code, with a schema or without.** Both
  string forms are deprecated.

```typescript
// Disallowed: a string document, which the compiler cannot read, so a hand-written schema
// repeats what a typed document derives.
const orders = await gql.query('query { myOrders { id total } }', {
  request,
  schema: OrdersSchema,
});

// Correct: the method states the selection once, and the payload type follows from it.
const orders = await gql.queries.myOrders({ fields: { id: true, total: true }, request });
```

- **Never call `__unsafeQuery__` or `__unsafeMutate__`.** Their type parameter is a claim nothing
  checks. `larder/no-unsafe-api-client-call` reports either call at `error` in every workspace, from
  the shared ESLint base.

```typescript
// Disallowed: the payload is whatever the type argument claims.
const result = await gql.__unsafeQuery__<{ myOrders: Order[] }>(OrdersDocument, {}, request);

// Correct: the method types the payload from the schema and the selection.
const result = await gql.queries.myOrders({ fields: { id: true, total: true }, request });
```

- **An existing call in one of those forms converts to a client method or a typed document in a
  change that edits that call, and never in a sweep.** Code carried across unchanged keeps its call,
  per `docs/wiki/practices/code-quality/deprecated-apis.md`.

## Applying the Convention

- **Place a frontend app's typed documents where
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` puts them.**
