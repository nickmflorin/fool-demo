<!-- Generated from .rule-library/code-quality/nestjs/typed-operations.md by `yarn rules:build` — edit the library file, never this one. Rule body: f2c5f37ac2b7 -->

# Typed Operations

A query or a mutation a resolver in the api declares is held to its GraphQL type by the typecheck,
through the decorators in `services/api/src/graphql/operations.ts`.

## The Decorator
- **A resolver query or mutation is declared with `typedQuery` or `typedMutation` from `services/api/src/graphql/`, never with Nest's `Query` or `Mutation`.**
- **The api's ESLint configuration refuses an import of `Query` or `Mutation` from `@nestjs/graphql` in a resolver file**, outside a list of the files not yet converted in `services/api/eslint.config.mjs`.
- **That list only shrinks.**

## What the Decorator Holds a Result To
- **The decorator holds the method's return type to the GraphQL type the operation names and to the nullability its options declare**, so a resolver whose result drifts from its GraphQL type fails the typecheck.
- **A list type and each `nullable` form are held as declared**: `[X]` takes a list of `X`, `nullable: true` admits `null`, `'items'` admits a `null` item, and `'itemsAndList'` admits both.
- **A resolver may return a plain value in place of a class instance.**

## The GraphQL Classes a Result Is Held To
- **The GraphQL object classes the decorator compares a result with are typed as `.rule-library/code-quality/nestjs/graphql-object-field-types.md` sets out.**

## The Resolver Method
- **A resolver makes no type assertion and builds no class instance to satisfy the decorator.**
- **Under a result union the method returns the service's result unchanged**, as `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md` sets out.

## Applying the Convention
- **An existing resolver converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/code-quality/nestjs/typed-operations.md
