<!-- Rule-sync: f2c5f37ac2b7 -->

# Typed Operations

A query or a mutation a resolver in the api declares is held to its GraphQL type by the typecheck.
The decorators in `services/api/src/graphql/operations.ts` compare what the resolver method returns
with the type and the nullability the operation names, so a resolver whose result drifts from the
schema fails to compile rather than failing for a client.

## Content

Nest's `Query` and `Mutation` take the GraphQL type as a function and the resolver method as
anything at all. The schema the api emits is built from the type the decorator names, while the
value a client receives is whatever the method returns, and nothing compares the two. A service that
starts answering `null`, drops a field or renames one compiles cleanly, and the first sign of the
drift is a GraphQL error at run time, or a non-null field a client reads as missing.

### What Belongs Here

This page sets how a resolver declares a query or a mutation, what the declaration holds the
method's result to, and how the GraphQL classes and the resolver method are written so that the
comparison means something.

### What Does Not

Two neighboring subjects have pages of their own:

- **What a resolver returns for an operation that can refuse**:
  [Refusals and Standard Errors](../../architecture/data-exchange/refusals-and-standard-errors.md)
- **Which layer of the api owns which decision**: [Service Boundaries](./service-boundaries.md)

## The Decorator

A resolver declares a query with `typedQuery` and a mutation with `typedMutation`, both from
`services/api/src/graphql/`, and never with Nest's `Query` or `Mutation`. Each typed decorator
registers the operation through Nest's own decorator, so the schema it emits is the one Nest's
decorator would, and is generic over the method it decorates, so the method's return type is checked
against the type the operation names:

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

The api's ESLint configuration backs the requirement with a `no-restricted-imports` entry that
refuses `Query` and `Mutation` from `@nestjs/graphql` in a resolver file. The resolver files not yet
converted sit on a list exempt from that entry, in `services/api/eslint.config.mjs`. The list only
shrinks: a file leaves it in the change that converts it, and no file is added, so the exemption
never covers a new resolver.

## What the Decorator Holds a Result To

The typed decorator reads the GraphQL type the operation names and the `nullable` option beside it,
and works out the value a method may return. A list type takes a list of its item, `nullable: true`
admits `null`, `'items'` admits a `null` item of a list, and `'itemsAndList'` admits both. A
nullability that names list items on a type that is not a list admits nothing, because Nest refuses
that pairing when it builds the schema. A service that can answer `null` under a query that declares
no nullability therefore fails the typecheck, where Nest's decorator would let the `null` reach a
non-null field:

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

### A Plain Value in Place of a Class Instance

A resolver returns the service's value, which is a plain object rather than an instance of the
GraphQL class, so the decorator compares the value with the class's public data fields rather than
with the class itself. The comparison has to be structural, because TypeScript compares a class that
has a private or protected member by its declaration, and no plain object satisfies such a class's
instance type. It runs recursively through every nested object and list. A field whose type admits
`null` or `undefined` may be absent from the value, because graphql-js reads a missing property as
`null`, which a nullable field accepts. Every other field is required at every depth, because the
same missing property under a non-null field is an error the client receives.

A plain value that leaves out a non-null field therefore fails the typecheck, while one that leaves
out a nullable field compiles. Both resolvers below answer a query for this class:

```typescript
// orders/dto/order.dto.ts
@ObjectType('Order')
export class OrderGql {
  @Field()
  id!: string;

  @Field(() => String, { nullable: true })
  note!: null | string;
}
```

```typescript
// orders/resolvers/order.resolver.ts
// Disallowed: the plain value leaves out `id`, a non-null field, so the client would get an error.
@Resolver()
export class OrderResolver {
  @typedQuery(() => OrderGql)
  order(@Args('id') id: string): { readonly note: null } {
    return { note: null };
  }
}

// Correct: the plain value carries every non-null field, and leaves out the nullable `note`.
@Resolver()
export class OrderResolver {
  @typedQuery(() => OrderGql)
  order(@Args('id') id: string): { readonly id: string } {
    return { id };
  }
}
```

## The GraphQL Classes a Result Is Held To

<!-- Rule-sync: aa0190a5d355 code-quality/nestjs/graphql-object-field-types -->

The GraphQL Object Field Types rule
(`.rule-library/code-quality/nestjs/graphql-object-field-types.md`) sets how the GraphQL object
classes under a module's `dto/` folder are typed. The comparison is only as faithful as the classes
it reads. A field of a GraphQL object class that holds another object type is typed as that type's
GraphQL class, never as the service's own view type. Typed as the view, the field makes the
decorator compare the nested part of a resolver's result with the service's type, which is the very
type the resolver returned, so the check passes whatever the schema says that field carries:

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

A page type extends `paginated(<the item's GraphQL class>)`, and the factory takes that one class.
GraphQL has no generics, so each page type is a named subclass in the schema, and the factory types
its `items` field as that class, which holds the items of a paged result to the schema as well:

```typescript
// orders/dto/order.dto.ts
// Disallowed: the factory takes the service's view, so the page's items are held to the service.
@ObjectType('OrderPage')
export class OrderPageGql extends paginated(OrderView) {}

// Correct: the factory takes the item's GraphQL class.
@ObjectType('OrderPage')
export class OrderPageGql extends paginated(OrderGql) {}
```

## The Resolver Method

A resolver makes no type assertion and builds no class instance to satisfy the decorator. Either
move silences the one comparison the decorator exists to make: an assertion tells the compiler the
value already matches, and an instance built from the value copies across whatever the service
returned. A mismatch the decorator reports is a real difference between what the service answers and
what the schema promises, so it is fixed where it arises, in the service's value or in the GraphQL
class:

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

Under a result union the method returns the service's result unchanged, and the decorator settles it
into the union's data or a declared refusal, as
[Refusals and Standard Errors](../../architecture/data-exchange/refusals-and-standard-errors.md#what-the-api-does)
sets out.

## Applying the Convention

Existing resolvers convert as
[Change Scope](../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out, which is also when a file leaves the ESLint exemption list.
