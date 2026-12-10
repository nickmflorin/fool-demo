<!-- Generated from .rule-library/architecture/data-exchange/refusals-and-standard-errors.md by `yarn rules:build` — edit the library file, never this one. Rule body: dbbfee81279a -->

# Refusals and Standard Errors

A failure an api sends is one of two kinds, and the kind decides how the api sends it and how a
consumer reads it.

## The Two Kinds of Failure
- **A failure is a refusal exactly where a consumer branches on it**: it shows different copy, redirects, opens a paywall or retries.
- **A failure every consumer treats the same generic way stays a standard error.**
- **Comparing a code or a reason to its enum member, never to a string, stays `.rule-library/workspaces/packages/api-contract/error-codes-and-reasons.md`'s.**

## What a Service Returns
- **The api has two concepts and no third.**
- **A service method that can refuse returns `RefusableResult<Data, Returned, Failure>`**, which carries `data`, `error` for a failed request, or `refusal`.
- **A service answers "no" in a way a consumer decides on by returning a `Refusal` value in its result's `refusal` arm**, as `return { refusal: Refusal.of(OrderErrorReason.AlreadyShipped) }`.
- **A refusal is built complete by the service that refuses**: `Refusal.of(code)`, `Refusal.of(code, { message, details })` or `Refusal.of(code, { message, details, properties })`.
- **A service never returns an `ApiError` carrying a `reason` for such an answer.**
- **A refusal renders its own transport forms**: `toRestError()`, `toGqlError()` and `toStreamError()`, each under the reason's parent standard code with `reason` set to the refusal's code.
- **A transport that cannot return a refusal throws it**: a REST route writes `throw result.refusal.toRestError()`, a resolver for a field whose union does not declare the refusal writes `throw result.refusal.toGqlError()`, and a stream ends with an event carrying `refusal` and sends `refusal.toStreamError()` in its error frame.
- **A transport checks `refusal` before `error`.**

## What the Api Does
- **A GraphQL operation that can refuse declares a result union with `resultUnionOf('<field>', { data, refusals: [<refusal codes>] })` in its module's dto file, and is declared with `typedQuery` or `typedMutation`.**
- **An endpoint returns only the codes its own union declares.**
- **Each refusal is a GraphQL type implementing `Refusal` with a `code`, and `code` is the discriminant.**
- **The resolver method under such an operation returns the service's result unchanged**, as `return this.service.method(...)`.
- **The typed decorators return a `Refusal` the operation's union declares as a member of the field's union (its `code` plus its properties), and log it.**
- **The typed decorators throw a refusal the union does not declare as `refusal.toGqlError()`, and throw every error as `error.toGqlError()`.**
- **An error carrying a reason is never turned into a returned refusal.**
- **A refusal stays HTTP 200 on GraphQL.**

## A Refusal's Properties
- **A refusal may carry typed properties beside `code`.**
- **A union declares such a refusal as `{ code, properties }`, where `properties` is an abstract class extending `RefusalType`, decorated `@ObjectType({ isAbstract: true })`, with one `@Field` for each property.**
- **The service passes the values as `Refusal.of(code, { properties: { ... } })`.**
- **A property is a scalar, an enum or a list of those.**
- **One GraphQL type exists for each code, so a code is declared with the same properties class everywhere it appears.**

## Migrating an Operation to a Result Union
- **A converted operation is a new field beside the old one.**
- **The old field is deleted only once no deployed app calls it.**
- **After any change to an operation, regenerate the contract with `yarn contract:emit`.**

## What a Client Does
- **A consumer of a client method switches exhaustively on `refusal.code` with members of the generated `RefusalCode`.**
- **A document selects `__typename` and `... on Refusal { code }` under each root field that holds a result union.**
- **A consumer of a typed document narrows each such root field with `isRefusal(field)` from `@larder/api-contract/graphql`, then switches on `field.code`.**
- **A client method returns a refusal's properties on `refusal`, typed from the schema.**
- **A typed document selects the properties it wants in a fragment on the refusal's type**, such as `... on OrderAlreadyShippedRefusal { carrier }`.

## What an App's Server Answers Its Browser
- **Existing code that predates this section is migration debt, never precedent**: a per-route table of refusal statuses, a helper that renames a refusal or builds a refused result, an `{ ok }` result type and a route that dispatches on `intent`.

### The Answer and Its Status
- **An app's server answers its browser with the api's answer unchanged: `{ data }`, `{ refusal }` or `{ error: { codes } }`.**
- **`answerOperation` from `@larder/api-contract/client` builds the answer and its status, and no app builds one by hand.**
- **The one input a call site gives is the map from each refusal code the operation declares to an HTTP status, written at the call.**
- **No second table of statuses exists beside the call's map.**
- **The typed-document form of `answerOperation`, which takes the root field's name, is used only where the operation has no generated client method.**
- **A failed call is not a refusal.**
- **Where a result carries GraphQL errors beside its data or its refusal, `answerOperation` returns the same answer and carries those errors as the failure**, which the app logs like any other.
- **A form that fails the app's own validation is not a refusal either, and no call to the api is made for it.**
- **Each app turns the result of `answerOperation` or `answerInvalidSubmission` into its framework's response in one server-only function of its own**, which is also the one place the failure is logged.

### One Server Function and One Route per Mutation
- **An app exports one server function per mutation and declares one resource route per mutation.**
- **No route dispatches several mutations on a submitted field such as `intent`**, because a dispatcher's answer is the union of every mutation's refusals and no caller can handle only its own.

### What the Browser Reads
- **An app declares no vocabulary of its own for an outcome**: no `'failed'`, `'forbidden'`, `'invalid'`, `'not-found'` or renamed refusal, and no `{ ok: true } | { ok: false, refusal }` result.
- **The answer's type is declared once, in the app's `domain/` folder, from the operation's own types with `OperationAnswer` and `InvalidSubmission`.**
- **The browser side reads the route's answer as that type**, as `useFetcher<Answer>()` does in a React Router app.
- **In a React Router app, an answer of 400 or above does not revalidate loaders by default.**
- **User-facing copy for an operation's refusals is a record keyed by `RefusalCodeOf<Answer>`, checked with `satisfies`**, so a refusal the api adds fails to compile until it has copy.
- **A component narrows the answer on `data`, `refusal`, `error` and `invalid`, and reads a refusal's copy from that record.**

## What an App Never Branches On
- **An app never branches on `error.hasReason(...)`, `error.reasons`, `error.hasCode(...)` or `errorCodes` to make an endpoint-specific decision.**
- **`hasReason` and `reasons` are deprecated.**
- **The apps' ESLint configs refuse all of these outside a grandfather list.**

## What the Api's ESLint Config Refuses
- **The api's ESLint config refuses a `reason` passed to an `ApiError` factory, a hand-built `GraphQLError`, and an error code written as a string literal in an error's options or `extensions`.**
- **Each refusal has a grandfather list that only shrinks.**

Full rule: .rule-library/architecture/data-exchange/refusals-and-standard-errors.md
