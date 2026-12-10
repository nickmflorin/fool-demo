# Data Exchange

<!-- illustrative-names: @larder/api-contract -->

This module sets how a fact crosses the boundary between the api and the clients that read it: the
shape a failure takes on the wire, and where an enum the schema carries is declared for a consumer.

## Sections

1. [Refusals and Standard Errors](./refusals-and-standard-errors.md): a failure a consumer branches
   on is a refusal the api returns in a declared result union, every other failure is a standard
   error the api throws, and a client reads the two as `refusal` and `error`
2. [Generated Enums](./generated-enums.md): a hand-written enum a consumer reads is declared in the
   api alone and generated into `@larder/api-contract/enums` from the committed schema, whatever
   transport it travels over, and no workspace redeclares a set

## Content

Both pages bind the api, the contract package and the frontend apps together, because each states
what one side declares and what the other side reads. A convention that holds on one side alone
leaves the other free to restate the declaration by hand, and a restated declaration is one nothing
keeps in step with the original.

### What Belongs Here

This module holds the conventions that span the api, the contract package and the clients that
consume what the api sends.

### What Does Not

Two neighboring subjects are covered elsewhere:

| Not this                                                           | It goes here instead                                                    |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| How a contract package module is laid out, and how codes are named | [@larder/api-contract](../../workspaces/packages/api-contract/index.md) |
| How a NestJS api's layers depend on one another                    | [NestJS](../../code-quality/nestjs/index.md)                            |
