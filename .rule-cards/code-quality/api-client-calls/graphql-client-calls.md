<!-- Generated from .rule-library/code-quality/api-client-calls/graphql-client-calls.md by `yarn rules:build` — edit the library file, never this one. Rule body: db7232363e20 -->

# GraphQL Client Calls

A GraphQL call through `ApiGqlClient` takes a form whose payload type the compiler derives from the
committed schema.

## A GraphQL Call Is a Client Method or a Typed Document
- **Read or write one root field through its client method where it has one**: `queries.<field>` for a query and `mutations.<field>` for a mutation.
- **Where one request covers several root fields, or the field has no method, write a typed document with `graphql()` from `@larder/api-contract/graphql` and pass it to `query` or `mutate`.**
- **Pass no response schema to either form.**

## A GraphQL Result Is Never Restated
- **Write no schema, interface or type literal by hand that describes a GraphQL result**, whether it validates the payload, parses it after the call or only names its shape.
- **Name the shape from the document**: `ResultOf` of a typed document or of a fragment, or the return type of the client method.
- **Where the derived type is too wide, such as a `String` field that holds a set, change the field in the api**, per `docs/wiki/practices/architecture/data-exchange/generated-enums.md`, rather than parse the value in the consumer.

## The String-Document Forms Are Deprecated and the Unsafe Methods Disallowed
- **Never pass `query` or `mutate` a string document in new code, with a schema or without.**
- **Never call `__unsafeQuery__` or `__unsafeMutate__`.**
- **An existing call in one of those forms converts to a client method or a typed document in a change that edits that call, and never in a sweep.**

## Applying the Convention
- **Place a frontend app's typed documents where `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md` puts them.**

Full rule: .rule-library/code-quality/api-client-calls/graphql-client-calls.md
