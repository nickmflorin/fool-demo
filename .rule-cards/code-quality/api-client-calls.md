<!-- Generated from .rule-library/code-quality/api-client-calls.md by `yarn rules:build` — edit the library file, never this one. Rule body: cc157994b07a -->

# API Client Calls

Call the api through the clients `@larder/api-contract/client` exports, `ApiGqlClient` and
`ApiRestClient`, in a form whose payload type the compiler derives from the committed schema or a
schema proves at runtime.

## Applying the Convention
- **Hold every response these forms do not reach, a `fetch` response included, to `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**

Full rule: .rule-library/code-quality/api-client-calls.md
