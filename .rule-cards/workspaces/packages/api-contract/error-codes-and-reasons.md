<!-- Generated from .rule-library/workspaces/packages/api-contract/error-codes-and-reasons.md by `yarn rules:build` — edit the library file, never this one. Rule body: d12955cc2114 -->

# API Error Codes and Reasons

An api in this repository speaks the contract `@larder/api-contract` declares, and every error it
sends carries a code, a member of `StandardErrorCode` from `@larder/api-contract/errors`. A refusal
may carry a **reason** as well, a member of its domain's reason enum from
`@larder/api-contract/contracts/<domain>` (`RoomErrorReason`, `BarcodeErrorReason`). Every api that
speaks the contract is held to the same terms, whatever framework it is built on.

- **Both are written as members wherever they appear: where an api refuses, where a consumer compares, and where a type or a fixture declares one.**
- **Neither is ever written as a string, by an api or by any consumer.**

## A Consumer Compares Members, Never Strings
- **A consumer compares a code or a reason to its enum member, never to a string.**
- **A refusal is told apart by its code or its reason and by nothing else the error carries: never by its message, never by a status.**
- **A consumer that branches on a reason reads the reason, never the code it sits under.**
- **Over GraphQL, the consumer reads the reason from the refusal the operation returns, never from `error.hasReason(...)`, per `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.**
- **A consumer never declares a second copy of a code or a reason.**
- **A local enum or constant whose value restates a member is replaced by the member.**
- **Where a consumer needs a subset, it is declared from the members.**
- **A string survives only where a value arrives untyped (an open extension bag, a body read around the client, a fixture typed `string`), and the member is what it is compared to there as well.**
- **The one string a spec may write is a code or a reason the contract deliberately does not declare, or a reason's value sent in a code slot, in a fixture proving how the client reads it.**

## `GqlErrorCode` Is the Client's Parse Input
- **`GqlErrorCode` holds Apollo Server's and the Nest GraphQL driver's operational codes and nothing else.**
- **A consumer never sees a `GqlErrorCode` and never compares against one.**

## A Reason Joins the Contract Before an Api Sends It
- **A reason an api starts sending is declared, with its one parent code, in the same change that first sends it.**
- **A new reason is a member of its domain's existing reason enum in the contract, with its parent in the domain's `<Domain>ErrorReasonCodes` record, so it joins `ErrorReason`, `ErrorReasonCodes` and `ErrorReasonParents`.**
- **No new reason enum is added to the contract, so a domain with no reason enum yet sends no reason until the reason enums move to the api**, per `docs/wiki/practices/workspaces/packages/api-contract/layout.md`.

## Applying the Convention
- **The api's ESLint config refuses a hand-built `GraphQLError` and an error code written as a string literal in an error's options or `extensions`**, per `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **Review holds the rest.**

Full rule: .rule-library/workspaces/packages/api-contract/error-codes-and-reasons.md
