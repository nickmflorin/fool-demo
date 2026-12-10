# Error Handling

How a failure is caught, surfaced and communicated: a `try` that wraps one expected failure, a
`catch` that never loses the error it received, an error class that says what went wrong without
knowing who is asking, and a return type that makes an expected failure part of the contract.

## Sections

1. [Try Scope](./try-scope.md): A `try` wraps the one statement expected to fail, and the handling
   lives in its own function so the main flow reads as the algorithm
2. [Surfacing](./surfacing.md): The original error is never swallowed, and rides as the `cause` of
   what is thrown next or is logged at the level the handling deserves
3. [Custom Errors](./custom-errors.md): A module reports an expected failure as a class of its own,
   defined by what a caller needs to do about it, and never as a message string a consumer matches
   on
4. [The Result Pattern](./result-pattern.md): An expected failure is part of the return type, as a
   discriminated union the consumer has to narrow before it can use the data

## Content

Two kinds of failure reach a `catch`, and every rule in this module follows from keeping them apart.
An **expected** failure is one the code's contract admits: the record is not there, the upstream
refused the request, the input did not validate. An **unexpected** failure is a defect (the code is
wrong), and the most useful thing that can happen to it is that it throws with the highest
visibility available. A `catch` receives both as `unknown`, and the shape of the handling decides
whether the defect stays visible or disappears into the handling written for the expected case.

The conclusion Robert C. Martin reaches in chapter 7 of _Clean Code: A Handbook of Agile Software
Craftsmanship_ (Prentice Hall, 2008) is that error handling is a separate concern from the logic it
protects, written so that each can be read on its own. The pages in this module make that conclusion
specific to TypeScript, where `catch` is typed `unknown` and the type system can carry the expected
case in the return.

### What Belongs Here

This module holds the rules about the shape of `try`, `catch` and `throw`, the classes an error is
thrown as, and the return type that replaces a throw.

### What Does Not

Six neighboring subjects have pages of their own:

| Not this                                         | It goes here instead                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| A missed id lookup in a cross-reference          | [Lookup Misses](../style/lookup-misses.md)                                                       |
| A value that fails validation at a boundary      | [Type Coercion](../typescript/type-coercion.md), _Validating Unknown Data_                       |
| Declaring and narrowing a union in general       | [Discriminated Unions](../typescript/discriminated-unions.md)                                    |
| When `no-console` may be disabled for a log line | [ESLint](../guardrails/eslint.md), _Rules That Need Their Own Note_                              |
| What a service answers its adapters with         | [Service Boundaries](../nestjs/service-boundaries.md)                                            |
| How an api's error codes and reasons are written | [API Error Codes and Reasons](../../workspaces/packages/api-contract/error-codes-and-reasons.md) |
