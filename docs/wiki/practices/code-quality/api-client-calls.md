<!-- Rule-sync: cc157994b07a -->

# API Client Calls

<!-- illustrative-names: @larder/api-contract -->

Every call a consumer makes to the api goes through the two clients `@larder/api-contract/client`
exports, `ApiGqlClient` for GraphQL and `ApiRestClient` for REST. Each client offers safe forms and
older ones, and this page sets which a call uses: one whose payload type the compiler derives from
the committed schema, or one a schema proves at runtime. A form whose payload type is only the
caller's claim is never written again.

Each form is a construct of its own, stated by a rule of its own and argued in a section of this
page:

| Rule                                                     | Section                                                                                                                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code-quality/api-client-calls/graphql-client-calls`     | [A GraphQL Call Is a Client Method or a Typed Document](#a-graphql-call-is-a-client-method-or-a-typed-document), [The Older GraphQL Forms](#the-older-graphql-forms) |
| `code-quality/api-client-calls/graphql-fragment-masking` | [A Fragment That Shares a Selection Is Unmasked](#a-fragment-that-shares-a-selection-is-unmasked)                                                                    |
| `code-quality/api-client-calls/rest-client-reads`        | [A REST Read Never Trusts an Unchecked Body](#a-rest-read-never-trusts-an-unchecked-body)                                                                            |

## A GraphQL Call Is a Client Method or a Typed Document

<!-- Rule-sync: db7232363e20 code-quality/api-client-calls/graphql-client-calls -->

A GraphQL call takes one of two forms, chosen by how many root fields the request reads or writes:

| The request                                    | The form                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| One root field that has a client method        | `queries.<field>` for a query, `mutations.<field>` for a mutation        |
| Several root fields, or a field with no method | A typed document written with `graphql()`, passed to `query` or `mutate` |

A client method takes the fields its caller selects as an object, and the client prints the document
from that selection. The payload is typed by the same selection, so the caller states the fields
once and the type follows.

```typescript
// Correct: one root field, read through its method and typed by the fields the call selects.
const orders = await gql.queries.myOrders({
  fields: { id: true, total: true },
  request,
  variables: { status: 'open' },
});

// Disallowed: the same one-field read written as a document of its own, a second declaration of
// a request the method already states.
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

A typed document is the form for a request a single method cannot express. Several root fields that
one view reads together travel as one request, and a field the client has no method for is reached
through a document too. `graphql()` from `@larder/api-contract/graphql` reads the document against
the committed `schema.graphql`, so the compiler knows the result and the variables of every
operation it builds.

```typescript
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

// Disallowed: a schema beside the typed document, which the options refuse at compile time, and
// which would only restate the type the document already gives the payload.
const summary = await gql.query(OrderSummaryQuery, {
  request,
  schema: OrderSummarySchema,
  variables: { customerId },
});
```

### Neither Form Takes a Response Schema

Both forms type the payload from the committed schema, which the api generates and every consumer
compiles against. The payload type is therefore derived from code in this repository, which is the
condition `docs/wiki/practices/code-quality/typescript/type-coercion.md` sets for trusting a type
without a runtime check. A schema parse of the same payload would repeat the type the call already
carries, and keeping the two in step is a second declaration of one fact.

The trade is narrow, and it is stated so nobody widens it. The compiler holds the selection against
the committed schema, so a field the schema lacks never reaches the payload type as though it
existed. What the compiler cannot see is a deployed api that differs from the committed file: a
removed field fails the request, while a field turned nullable, a new enum value or a changed scalar
format reaches the caller typed as the committed schema said.

The client enforces the choice. A typed document's options type `schema` as `never`, so passing one
is a compile error, and a document whose result type is unknown is refused at compile time.

### A GraphQL Result Is Never Restated

A hand-written schema or type that describes a GraphQL result is a second declaration of the shape
the committed schema already states. It can disagree with the schema while both compile, and a
runtime parse then fails on a payload the api sent correctly, or passes a field the schema no longer
has. This reaches the contract package too: a view schema declared in `@larder/api-contract` to
share a shape between the api and a consumer restates what code generation already derives for both.

The shape is therefore named from the document, with `ResultOf` of a typed document or fragment, or
from the return type of the client method. Where the derived type is wider than the consumer needs,
such as a `String` field that holds a set, the field in the api is what is wrong, and it is changed
there.

```typescript
// Disallowed: a hand-written schema restates the result and parses it a second time.
const OrderSchema = z.object({ id: z.string(), status: z.string() });
const orders = z.array(OrderSchema).parse(summary.data.myOrders);

// Correct: the fragment is the one declaration of the shape.
type Order = ResultOf<typeof OrderFields>;
```

## A Fragment That Shares a Selection Is Unmasked

<!-- Rule-sync: ed50b40a039e code-quality/api-client-calls/graphql-fragment-masking -->

A fragment lets two documents ask for one selection without writing it twice. By default `gql.tada`
also masks it: where a document spreads the fragment, the result's type holds an opaque reference in
place of the fragment's fields, and a reader unwraps it with `readFragment`. The mask exists in the
types alone. The payload holds the fragment's fields either way, and `readFragment` returns the
value it is given.

Masking suits a fragment whose fields belong to one reader, such as a component that declares the
data it renders. The code that runs the query then cannot come to depend on a field the component
may drop.

A fragment that only shares a selection has no such reader. The code that ran the query reads its
fields, so the mask adds a call that changes nothing, and the result appears to lack fields its
document plainly asks for. Such a fragment is declared with `@_unmask`, which types each spread with
the fields themselves. `gql.tada` removes the directive from the document, so the api never receives
it.

```typescript
// Correct: the fragment shares a selection, so each query's result is typed with its fields.
const OrderRowFields = graphql(`
  fragment OrderRowFields on Order @_unmask {
    id
    total
  }
`);

// Disallowed: the same shared fragment left masked, so each resolver unwraps it with readFragment
// only to reach the fields its own query asked for.
const OrderRowFields = graphql(`
  fragment OrderRowFields on Order {
    id
    total
  }
`);
```

## The Older GraphQL Forms

The client keeps three older forms for the call sites written before the typed ones existed:

1. **A string document passed to `query` or `mutate` with a schema**: deprecated
2. **A string document passed to `query` or `mutate` without a schema**: deprecated
3. **`__unsafeQuery__` and `__unsafeMutate__`**: disallowed

### A String Document Is Deprecated

The compiler cannot read a string, so a string document's payload is either `unknown` or whatever a
hand-written schema says. The schema then restates, by hand, the shape a typed document derives, and
nothing holds the two against the document's selection: a field added to the string and forgotten in
the schema is dropped by the parse without a word. New code never passes a string, with a schema or
without.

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

### The Unsafe Methods Are Disallowed

`__unsafeQuery__` and `__unsafeMutate__` return whatever their type parameter names, and nothing
checks it. The type is an assertion written without `as`, which
`docs/wiki/practices/code-quality/typescript/type-coercion.md` rules out, and the result reports a
failure as a message string rather than a typed error. No new call uses either, and
`larder/no-unsafe-api-client-call` reports one at `error` in every workspace, because the shared
ESLint base turns it on and a new workspace is covered without a line of its own. An app that still
holds older calls demotes the rule in its own grandfather list. The client's own spec calls both
methods on purpose, and disables the rule around the blocks that test them alone, the one context
[the disable catalog](./guardrails/eslint.md#larderno-unsafe-api-client-call) admits.

```typescript
// Disallowed: the payload is whatever the type argument claims.
const result = await gql.__unsafeQuery__<{ myOrders: Order[] }>(OrdersDocument, {}, request);

// Correct: the method types the payload from the schema and the selection.
const result = await gql.queries.myOrders({ fields: { id: true, total: true }, request });
```

### An Existing Call Converts When a Change Edits It

A call in an older form converts to a client method or a typed document in the change that edits
that call, and never in a sweep, per
[Change Scope](../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep).
Code carried across unchanged, such as a loader moved between folders, keeps its call, as
[Deprecated APIs](./deprecated-apis.md#copied-or-moved-code-keeps-its-call) sets for every
deprecated declaration.

## A REST Read Never Trusts an Unchecked Body

<!-- Rule-sync: 55610a1557dd code-quality/api-client-calls/rest-client-reads -->

REST has no typed-document form: a route's response carries no type the compiler can read, so a
schema is the only check there is. A REST read that parses its body as JSON passes `schema`, and
`ApiRestClient` returns `data` only once the schema accepts the body, failing the read as malformed
otherwise. A JSON read made without a schema returns `data` typed `unknown`, and reading a property
from it takes the cast `docs/wiki/practices/code-quality/typescript/type-coercion.md` rules out.

```typescript
// Disallowed: the read checks nothing, and the cast claims a shape for the body.
const result = await rest.get(`/orders/${orderId}`, { request });
const order = result.data as Order;

// Correct: the schema proves the body before `data` is returned.
const result = await rest.get(`/orders/${orderId}`, { request, schema: OrderSchema });
if (result.error !== undefined) {
  return { error: result.error };
}
const order = result.data;
```

A read with `json: false` returns the `Response` with its body unread. It is the form for a route
that answers with no body, or with one the caller hands on as it came, such as a file streamed to
the browser, and it is not a way around the schema for a body the caller then parses.

## Applying the Convention

The rules reach the code that calls the api: the React Router applications and the evaluation CLI.
Specs are out of its reach, since they stub the client rather than call the api. Every response
these forms do not reach, a `fetch` response included, is held to
[Type Coercion](./typescript/type-coercion.md). Where a frontend app declares its typed documents is
[Frontend Source Layout](../monorepo/structure/apps/frontend/layout.md).
