<!-- Rule-sync: ab3d0f31c946 -->

# A Contract's Definition Is the Model

<!-- illustrative-names: @larder/api-contract -->

Where `@larder/api-contract` defines a concept, that definition is the model: the service that
decides the concept returns it, no second type or converter is declared for it, and a fact about the
domain is decided by the service that owns it.

## Content

The rule binds the contract package, the api under `services/api` that implements it, and the React
Router apps that consume it. Those are the workspaces where a concept the contract defines is
decided, carried and read, so they are where a second type for it can appear.

### One Type per Concept

Where `@larder/api-contract` defines a concept, the repository has already said what its model is. A
service that decides the concept in a type of its own, with other names or units, then needs a
function to restate the answer as the contract's type. The two types describe one thing, so every
change to the concept lands in both and in the function between them, and a reader has to learn
which one a given step holds. Remodeling the service's type into the contract's definition removes
the second type and the function together.

```typescript
// Disallowed: the service decides in its own type, and a converter restates it as the contract's.
type ShippingGate = { readonly gate: 'open'; readonly seconds: number } | { readonly gate: 'shut' };

const toOrderShipping = (gate: ShippingGate): OrderShipping => {
  switch (gate.gate) {
    case 'open':
      return { minutesLeft: Math.ceil(gate.seconds / 60), state: 'shippable' };
    case 'shut':
      return { state: 'closed' };
  }
};

// Correct: the service returns the contract's type, and every caller reads it as it is.
const shippingFor = (orderId: string): Promise<OrderShipping> => shipping.decide(orderId);
```

A class that a framework requires, such as one carrying schema decorators, implements the model's
type, so the compiler holds the class to it and nothing converts between them.

An enum that is a member of a model the contract defines is declared in the contract beside that
model, and the api imports it from there, because the contract's spelling is the one the value
travels in. An enum the GraphQL schema carries is the exception: the api declares it beside the DTO
that registers it, and the contract's copy is generated, per
[Generated Enums](../../../architecture/data-exchange/generated-enums.md).

### A Fact About the Domain Is the Service's

A fact about the domain is a different thing from the derivations
[Data Transformations](../../../code-quality/data-transformations.md) places. "The last consumer
that needs it" decides where a format, a default or a display shape is applied. It never sends a
business decision down to a client, which would have each client decide it again. The service that
owns the fact decides it where the model is born, as
[Server First](../../../architecture/server-first.md) requires, and the fact travels as a field of
the contract's definition.
