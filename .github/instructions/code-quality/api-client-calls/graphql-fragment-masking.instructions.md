---
applyTo: 'clis/larder/src/**,apps/pantry-console/app/**,apps/kitchen/app/**,apps/cookbook/app/**'
description:
  'A graphql() fragment that shares a selection between documents is declared with @_unmask, and one
  is left masked only where its fields belong to one reader'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/api-client-calls/graphql-fragment-masking.md by `yarn rules:build` — edit the library file, never this one -->

# GraphQL Fragment Masking

<!-- illustrative-names: @larder/api-contract -->

A fragment declared in a `graphql()` document from `@larder/api-contract/graphql` is masked or
unmasked by who reads its fields.

## A Fragment That Shares a Selection Is Unmasked

- **Declare a fragment with `@_unmask` where it exists to share a selection between documents and
  the code that runs a document reads its fields.** `gql.tada` removes the directive from the
  document, so the api never receives it.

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

- **Leave a fragment masked only where its fields are meant for one reader, which reads them through
  `readFragment`**, such as a component that declares the data it renders.
