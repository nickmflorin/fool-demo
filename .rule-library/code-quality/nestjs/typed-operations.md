---
description:
  'A resolver query or mutation is declared with typedQuery or typedMutation, which hold its result
  to the GraphQL type and nullability it names, with no assertion in the resolver'
paths:
  - 'services/api/src/**/*.resolver.ts'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['eslint:no-restricted-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.contract', 'correctness.typing', 'architecture.nestjs']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/nestjs/typed-operations.md -->

# Typed Operations

A query or a mutation a resolver in the api declares is held to its GraphQL type by the typecheck,
through the decorators in `services/api/src/graphql/operations.ts`.

## The Decorator

- **A resolver query or mutation is declared with `typedQuery` or `typedMutation` from
  `services/api/src/graphql/`, never with Nest's `Query` or `Mutation`.**
- **The api's ESLint configuration refuses an import of `Query` or `Mutation` from `@nestjs/graphql`
  in a resolver file**, outside a list of the files not yet converted in
  `services/api/eslint.config.mjs`.
- **That list only shrinks.** A file leaves it in the change that converts it, and no file is added.

```typescript
// orders/resolvers/order.resolver.ts
// Disallowed: Nest's decorator accepts a method of any result, whatever type it names.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @Query(() => OrderGql)
  async order(@Args('id') id: string): Promise<unknown> {
    return this.orders.find(id);
  }
}

// Correct: the typed decorator holds the method's result to the type it names.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @typedQuery(() => OrderGql)
  order(@Args('id') id: string): Promise<OrderView> {
    return this.orders.find(id);
  }
}
```

## What the Decorator Holds a Result To

- **The decorator holds the method's return type to the GraphQL type the operation names and to the
  nullability its options declare**, so a resolver whose result drifts from its GraphQL type fails
  the typecheck.
- **A list type and each `nullable` form are held as declared**: `[X]` takes a list of `X`,
  `nullable: true` admits `null`, `'items'` admits a `null` item, and `'itemsAndList'` admits both.
- **A resolver may return a plain value in place of a class instance.** The value is compared with
  the class's public data fields, recursively: a field whose type admits `null` or `undefined` may
  be absent, and every other field is required at every depth.

```typescript
// orders/resolvers/order.resolver.ts
// Disallowed: the query declares no nullability, and the service can answer null.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @typedQuery(() => OrderGql)
  order(@Args('id') id: string): Promise<null | OrderView> {
    return this.orders.find(id);
  }
}

// Correct: the nullability the query declares admits the null the service answers.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @typedQuery(() => OrderGql, { nullable: true })
  order(@Args('id') id: string): Promise<null | OrderView> {
    return this.orders.find(id);
  }
}
```

## The GraphQL Classes a Result Is Held To

- **The GraphQL object classes the decorator compares a result with are typed as
  `.rule-library/code-quality/nestjs/graphql-object-field-types.md` sets out.**

## The Resolver Method

- **A resolver makes no type assertion and builds no class instance to satisfy the decorator.** A
  mismatch is fixed in the service's value or in the GraphQL class.
- **Under a result union the method returns the service's result unchanged**, as
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md` sets out.

```typescript
// orders/resolvers/order.resolver.ts
// Disallowed: the resolver asserts the service's value into the class to quiet the decorator.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @typedQuery(() => OrderGql)
  async order(@Args('id') id: string): Promise<OrderGql> {
    return (await this.orders.find(id)) as OrderGql;
  }
}

// Correct: the service's value is returned as it is, and the decorator compares it with the class.
@Resolver()
export class OrderResolver {
  constructor(private readonly orders: OrderService) {}

  @typedQuery(() => OrderGql)
  order(@Args('id') id: string): Promise<OrderView> {
    return this.orders.find(id);
  }
}
```

## Applying the Convention

- **An existing resolver converts when a change edits it**, per
  `docs/wiki/practices/workflow/change-scope.md`.
