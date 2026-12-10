<!-- Generated from .rule-library/code-quality/api-client-calls/rest-client-reads.md by `yarn rules:build` — edit the library file, never this one. Rule body: 55610a1557dd -->

# REST Client Reads

A REST read through `ApiRestClient` from `@larder/api-contract/client` proves its body with a schema
before the caller reads it.

## A REST Read Never Trusts an Unchecked Body
- **Pass a `schema` to every REST read that parses its body as JSON.**
- **Never read `data` from a JSON read made without a schema, which is `unknown`, and never cast it**, per `docs/wiki/practices/code-quality/typescript/type-coercion.md`.
- **Read with `json: false` only for a route that answers with no body or one the caller hands on as it came.**

Full rule: .rule-library/code-quality/api-client-calls/rest-client-reads.md
