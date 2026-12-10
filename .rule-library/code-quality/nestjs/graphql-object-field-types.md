---
description:
  'A field of a GraphQL object class that holds another object type is typed as its GraphQL class,
  and a page class extends paginated over the item GraphQL class, so the typed operation decorators
  hold a resolver to the schema'
paths:
  - 'services/api/src/**/dto/**'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.contract', 'correctness.typing', 'architecture.nestjs']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/nestjs/typed-operations.md -->

# GraphQL Object Field Types

A GraphQL object class in the api is what `typedQuery` and `typedMutation` compare a resolver's
result with, per `.rule-library/code-quality/nestjs/typed-operations.md`, so its fields are typed as
the schema declares them.

## The GraphQL Classes a Result Is Held To

- **A field of a GraphQL object class that holds another object type is typed as that type's GraphQL
  class, never as the service's own view type.** Typed as the view, the field makes the decorator
  compare the resolver with the service rather than with the schema.

```typescript
// orders/dto/order.dto.ts
// Disallowed: the field is typed as the service's view, so a resolver is held to the service.
@ObjectType('Order')
export class OrderGql {
  @Field(() => CustomerGql)
  customer!: CustomerView;
}

// Correct: the field is typed as the GraphQL class the schema declares it as.
@ObjectType('Order')
export class OrderGql {
  @Field(() => CustomerGql)
  customer!: CustomerGql;
}
```

- **A page type extends `paginated(<the item's GraphQL class>)`**, and the factory takes that one
  class.

```typescript
// orders/dto/order.dto.ts
// Disallowed: the factory takes the service's view, so the page's items are held to the service.
@ObjectType('OrderPage')
export class OrderPageGql extends paginated(OrderView) {}

// Correct: the factory takes the item's GraphQL class.
@ObjectType('OrderPage')
export class OrderPageGql extends paginated(OrderGql) {}
```

## Applying the Convention

- **An existing GraphQL object class converts when a change edits it**, per
  `docs/wiki/practices/workflow/change-scope.md`.
