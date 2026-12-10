<!-- Generated from .rule-library/code-quality/error-handling/custom-errors.md by `yarn rules:build` — edit the library file, never this one. Rule body: ee07e8cd5956 -->

# Custom Errors

A module reports an expected failure as an error class of its own, defined by what a caller needs to
do about it.

Where the error is caught is `docs/wiki/practices/code-quality/error-handling/try-scope.md`; what
the `catch` does with it is `docs/wiki/practices/code-quality/error-handling/surfacing.md`;
returning it instead of throwing it is
`docs/wiki/practices/code-quality/error-handling/result-pattern.md`.

- **A consumer decides what happened with `instanceof` or a literal `code` the class carries, never by reading the message.**
- **There is one class per thing a caller would do differently, no more.**
- **A third-party API's failures are wrapped, so they arrive as the module's own.**
- **A NestJS api is the exception: its refusals take the shapes `docs/wiki/practices/code-quality/nestjs/service-boundaries.md` sets, an `ApiError` or a `Refusal` value, with an `ApiError` subclass only where a reader uses typed data the error carries.**

## A Message String Is Never a Contract
- **A consumer tests the class, or a literal `code` the class declares for the purpose, and nothing else: not a status code read off a response the module should have interpreted, not a substring of a stack, not a `name` compared as a string.**

## The Class Carries a Cause and a Name
- **Forward `options` to `super`, so a `cause` set at the throw site survives.**
- **Set `this.name` to the class name, because the default is `'Error'`.**
- **Carry the data a handler needs as a `readonly` member (the missing id, the failed field), so the consumer reads it from the error and never parses the message.**

## One Class per Distinct Handling
- **Where every caller would handle two failures the same way, they are one class, and the distinction is a member: a literal union `code`, which `docs/wiki/practices/code-quality/typescript/exhaustiveness.md` lets a consumer switch over completely.**
- **Separate classes are warranted only where callers genuinely diverge, such as a `ItemNotFoundError` a route answers with an empty state and a `RosterUnavailableError` the same route answers with a retry.**

## A Third-Party Failure Is Wrapped at the Boundary
- **It catches the client's failures where the client is called and rethrows them as its own class, with the original as `cause`.**
- **The final `throw error` passes on a status the adapter did not anticipate, as `docs/wiki/practices/code-quality/error-handling/surfacing.md` requires.**

## A Defect Is Not a Custom Error
- **Defects throw a plain `Error` or `TypeError` with a message naming what broke, are never given a class a caller could catch, and are never caught on purpose.**

Full rule: .rule-library/code-quality/error-handling/custom-errors.md
