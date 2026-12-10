---
description:
  'A REST read through ApiRestClient that parses its body as JSON passes a schema, never reads or
  casts the unknown data of a read made without one, and reads with json: false only for a body it
  hands on unread'
paths:
  - 'clis/larder/src/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates: ['<react-router-app>/app/**']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/api-client-calls.md -->

# REST Client Reads

<!-- illustrative-names: @larder/api-contract -->

A REST read through `ApiRestClient` from `@larder/api-contract/client` proves its body with a schema
before the caller reads it.

## A REST Read Never Trusts an Unchecked Body

- **Pass a `schema` to every REST read that parses its body as JSON.** REST has no typed-document
  form, so the schema is the only check, and `data` comes back only once it accepts the body.
- **Never read `data` from a JSON read made without a schema, which is `unknown`, and never cast
  it**, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`.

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

- **Read with `json: false` only for a route that answers with no body or one the caller hands on as
  it came.**
