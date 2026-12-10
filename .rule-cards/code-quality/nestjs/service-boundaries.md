<!-- Generated from .rule-library/code-quality/nestjs/service-boundaries.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3c7939212d29 -->

# Service Boundaries

A service in a NestJS api (`services/api` today) answers an expected failed request with a result
carrying an `ApiError`, never with a transport error, and answers a "no" a consumer decides on with
a `Refusal` value, whose requirements are
`.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`'s.

How the layer is built is `docs/wiki/reference/workspaces/services/api/error-architecture.md`.

- **The api has two concepts and no third.**
- **The service names no transport.**
- **Each adapter sends the service's error on its own wire**: `error.toRestError()` in the controller, `error.toGqlError()` in the resolver, and `error.toStreamError()` for a stream's error frame.
- **A refusal renders its own transport forms the same way**, with `refusal.toRestError()`, `refusal.toGqlError()` and `refusal.toStreamError()`, each under the reason's parent standard code with `reason` set to the refusal's code.
- **A service method that can refuse returns `RefusableResult<Data, Returned, Failure>`**, which is `{ data } | { error } | { refusal }`, and a stream that can refuse ends with an event carrying `refusal`.
- **An adapter checks the `refusal` arm before the `error` arm.**
- **A transport error is any error naming a transport's outcome**: Nest's `HttpException` family (`NotFoundException`, `ForbiddenException`, `BadRequestException` and the rest), the api's internal `GqlError` and `RestError`, and `GraphQLError`.
- **Nest's wiring stays**: `@Injectable`, `Logger` and constructor injection.

## The Service Answers With a Result, the Adapter Builds Its Error
- **Each adapter builds its own wire's error from the one the service returned, and no adapter writes the failure out again.**
- **A method whose failure an adapter turns into a transport error returns a result**, however many meanings the failure has: a `ResultOrError` where success carries a value, and an `ErrorResult` where it carries none, both from `@larder/lib/types`.
- **A string outcome such as `'accepted' | 'invalid-signature'` that an adapter turns into a status is the same failure in disguise**, and is a result carrying an `ApiError` instead.
- **A `null` a surface returns to its client as data (a nullable GraphQL field) is an answer rather than a failure**, and stays `null`.
- **A defect still throws a plain `Error` or `TypeError`**, and neither adapter maps it.

## Every Error Carries a Standard Code
- **An `ApiError`'s code is a `StandardRefusalCode`**, one of the refusal members of `StandardErrorCode` that `StandardRefusalCodes` lists in `@larder/api-contract/errors`, and never a code a module declares for itself.
- **The code decides the status a REST error is sent under, so nothing a module declares names a status.**

### A Reason Exists Only Where a Consumer Branches on It
- **A reason exists only where a named consumer renders something of its own for it**, such as a paywall or a re-recording prompt, and the service returns that answer as a `Refusal` value, built complete (its `message`, `details` and `properties` included) with `Refusal.of(code, { ... })`, never as an error carrying the reason.
- **A module keeps a small builder function where several call sites build the same refusal**, such as `itemDiscontinuedRefusalOf`.
- **A case that changes only the message is the `message` of the error, never a reason**, and no class extending `ApiError` names a member `reason`.

## A Class Exists Only for Typed Data a Reader Uses
- **An error carrying nothing beyond a message and details is an `ApiError`**, built through the factory named for its code, in a service and in an adapter alike.
- **An adapter refusing on its own account (a lookup its service answered with a `null` that is an honest miss) builds the same error and sends it on its own wire.**
- **The service stays transport-free.**
- **A module declares a class extending `ApiError<C>` only where a reader uses typed data the error carries**, such as the rule a refused write broke.
- **The class is typed by its one code and supplies that code to `super`**, so its callers never repeat it.
- **The data a consumer reads is a `public readonly` member of the class, and no member is named `reason`**, which reads as the wire's.
- **What a client receives is the `details` the class passes to `super`**, never every option it was built from.

## A Module Maps Each Key to Its Error Once
- **A module maps each standard code it answers with to the error that carries it, in one interface, and derives from that map both the set of its keys and a type naming the errors for any subset**, so a method's result names exactly the failures it returns.

## Only `ApiError` and `Refusal` Build a Transport's Error
- **`toGqlError()`, `toRestError()` and `toStreamError()` live on `ApiError` and on `Refusal`, and an adapter throws or sends what they return.**
- **`GqlError` and `RestError` are internal to `services/api/src/errors`**, and the `no-restricted-imports` entry in `services/api/eslint.config.mjs` refuses a deep import of `errors/gql-error` or `errors/rest-error` from any file outside that folder.
- **`services/api/src/errors` knows no module's errors**: `ApiError` reads only its own members, and `Refusal` reads only its own members and the contract's `ErrorReasonParents`.
- **An adapter never catches a service call to translate what it threw.**

## A Dependency's Transport Error Passes Through
- **A service whose dependency still throws a transport error lets it pass rather than catching it to translate.**
- **Converting the dependency belongs to the change that edits it**, together with its own adapters.

## Applying the Convention
- **A service that throws a transport error, or answers a mapped failure with a `boolean`, a `null` or a string outcome, is converted when a change already edits it**, together with the adapters that call it.
- **A service that still returns an error carrying a `reason` is migration debt, converted to a returned `Refusal` when a change already edits it.**

Full rule: .rule-library/code-quality/nestjs/service-boundaries.md
