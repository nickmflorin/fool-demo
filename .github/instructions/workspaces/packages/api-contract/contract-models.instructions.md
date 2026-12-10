---
applyTo: 'services/api/src/**/*.ts,services/api/src/**/*.mts,services/api/src/**/*.cts,apps/pantry-console/app/**/*.ts,apps/pantry-console/app/**/*.tsx,apps/pantry-console/app/**/*.mts,apps/pantry-console/app/**/*.cts,apps/kitchen/app/**/*.ts,apps/kitchen/app/**/*.tsx,apps/kitchen/app/**/*.mts,apps/kitchen/app/**/*.cts,apps/cookbook/app/**/*.ts,apps/cookbook/app/**/*.tsx,apps/cookbook/app/**/*.mts,apps/cookbook/app/**/*.cts,packages/api-contract/**/*.ts,packages/api-contract/**/*.mts,packages/api-contract/**/*.cts'
description:
  'Where @larder/api-contract defines a concept, that definition is the model: the service that
  decides the concept returns it, no second type or converter is declared for it, and a fact about
  the domain is decided by the service that owns it'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/workspaces/packages/api-contract/contract-models.md by `yarn rules:build` — edit the library file, never this one -->

# A Contract's Definition Is the Model

<!-- illustrative-names: @larder/api-contract -->

This rule binds the contract package, the api that implements it and the frontend apps that consume
it.

- **Where `@larder/api-contract` defines a concept, that definition is the model.** The service that
  decides the concept returns it, and every step and consumer takes it unchanged.
- **Never declare a second type of this repository's own for the same concept**, with other names,
  members, member values or units.
- **Never write a function whose job is to convert one such type into another.** Remodel the type
  the service returns into the contract's definition, and delete the converter.
- **A class that a framework requires to describe the model implements the model's type**, so the
  compiler holds the class to it and no converter is written.
- **An enum of a contract model is declared in the contract beside the model**, and the api imports
  it from there. An enum the GraphQL schema carries is the exception: the api declares it and the
  contract's copy is generated, per `.rule-library/architecture/data-exchange/generated-enums.md`.
- **A fact about the domain is never a consumer's derivation.** The service that owns it decides it
  where the model is born, and it travels as a field of the contract's definition, per
  `.rule-library/architecture/server-first.md`. Formatting, defaults and display shapes are placed
  by `.rule-library/code-quality/data-transformations.md`.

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
