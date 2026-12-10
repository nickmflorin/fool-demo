<!-- Generated from .rule-library/code-quality/api-client-calls/graphql-fragment-masking.md by `yarn rules:build` — edit the library file, never this one. Rule body: ed50b40a039e -->

# GraphQL Fragment Masking

A fragment declared in a `graphql()` document from `@larder/api-contract/graphql` is masked or
unmasked by who reads its fields.

## A Fragment That Shares a Selection Is Unmasked
- **Declare a fragment with `@_unmask` where it exists to share a selection between documents and the code that runs a document reads its fields.**
- **Leave a fragment masked only where its fields are meant for one reader, which reads them through `readFragment`**, such as a component that declares the data it renders.

Full rule: .rule-library/code-quality/api-client-calls/graphql-fragment-masking.md
