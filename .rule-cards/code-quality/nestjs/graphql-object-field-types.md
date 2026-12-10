<!-- Generated from .rule-library/code-quality/nestjs/graphql-object-field-types.md by `yarn rules:build` — edit the library file, never this one. Rule body: aa0190a5d355 -->

# GraphQL Object Field Types

A GraphQL object class in the api is what `typedQuery` and `typedMutation` compare a resolver's
result with, per `.rule-library/code-quality/nestjs/typed-operations.md`, so its fields are typed as
the schema declares them.

## The GraphQL Classes a Result Is Held To
- **A field of a GraphQL object class that holds another object type is typed as that type's GraphQL class, never as the service's own view type.**
- **A page type extends `paginated(<the item's GraphQL class>)`**, and the factory takes that one class.

## Applying the Convention
- **An existing GraphQL object class converts when a change edits it**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/code-quality/nestjs/graphql-object-field-types.md
