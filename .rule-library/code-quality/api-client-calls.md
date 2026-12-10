---
description:
  'The api is called through the clients @larder/api-contract/client exports, in a form whose
  payload type the committed schema or a runtime schema proves, with a rule for each form'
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

# API Client Calls

<!-- illustrative-names: @larder/api-contract -->

Call the api through the clients `@larder/api-contract/client` exports, `ApiGqlClient` and
`ApiRestClient`, in a form whose payload type the compiler derives from the committed schema or a
schema proves at runtime.

## The Rules for Each Form

| Rule                                                                      | Governs                                             |
| ------------------------------------------------------------------------- | --------------------------------------------------- |
| `.rule-library/code-quality/api-client-calls/graphql-client-calls.md`     | A GraphQL call through `ApiGqlClient`               |
| `.rule-library/code-quality/api-client-calls/graphql-fragment-masking.md` | A fragment declared in a `graphql()` document       |
| `.rule-library/code-quality/api-client-calls/rest-client-reads.md`        | A REST read through `ApiRestClient`, and its `data` |

## Applying the Convention

- **Hold every response these forms do not reach, a `fetch` response included, to
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`.**
