# NestJS

This module sets how a NestJS api's layers depend on one another: a module's services are its core,
its controllers and resolvers are the adapters that expose that core over a transport, and the
shared layers beneath every module know none of them.

## Sections

1. [API Surfaces](./api-surfaces.md): GraphQL is the api's primary surface and REST mirrors it at
   parity; the schema is code-first and never hand-authored
2. [Costly Fields](./costly-fields.md): A field that costs work to compute resolves on selection in
   GraphQL, through a request-scoped loader keyed by everything its answer depends on, and its REST
   twin always carries it
3. [Service Boundaries](./service-boundaries.md): A service answers each expected failed request
   with a result carrying an `ApiError`, generic on its code, and an answer a consumer branches on
   with a `Refusal` value, and each controller and resolver builds its transport's error from the
   error
4. [Typed Operations](./typed-operations.md): A resolver query or mutation is declared with
   `typedQuery` or `typedMutation`, which hold its result to the GraphQL type and nullability it
   names, with each object field typed as its GraphQL class and no assertion in the resolver

## Content

A NestJS api in this repository is shaped as ports and adapters, the hexagonal architecture Alistair
Cockburn described in 2005. A module's services are its core: they hold the domain's rules, answer
in the domain's terms, and know nothing of how they are reached. Its controllers and resolvers are
adapters: each exposes the core over one transport, turning the transport's request into a service
call and the service's answer into the transport's response.

The direction matters more than the names. An adapter depends on the core, and the core never
depends on an adapter, so a new transport is a new adapter rather than a change to any service. The
shared layers sit beneath every module and depend on none of them: `services/api/src/errors` gives
each module its error base and the GraphQL error class, and knows no module's errors.

### What Belongs Here

This module sets which layer of a NestJS api owns what, and which way each dependency between the
layers points.

### What Does Not

Four neighboring subjects are covered elsewhere:

| Not this                                            | It goes here instead                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| How an expected failure is caught, thrown or logged | [error-handling/](../error-handling/index.md)                                                    |
| How an api's error codes and reasons are written    | [API Error Codes and Reasons](../../workspaces/packages/api-contract/error-codes-and-reasons.md) |
| How a module folder is laid out and imports within  | [code-organization/](../code-organization/index.md)                                              |
| Which workspace may depend on which                 | [Dependency Direction](../../monorepo/dependencies/dependency-direction.md)                      |

## Which Workspaces the NestJS Pages Reach

The pages in this module bind by framework rather than by workspace. Each one reaches every
workspace that declares `@nestjs/core`, which today is `services/api` alone, so a second NestJS api
receives the same rules the moment its manifest names the framework. `yarn workspaces:globs:check`
derives that set from the manifests and fails a page whose `paths` miss a workspace in it or reach
one outside it.
