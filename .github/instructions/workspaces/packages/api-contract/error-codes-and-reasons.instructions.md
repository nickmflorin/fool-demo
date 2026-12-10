---
applyTo: 'packages/agents/scanner/src/**/*.ts,packages/agents/scanner/src/**/*.mts,packages/agents/scanner/src/**/*.cts,services/api/src/**/*.ts,services/api/src/**/*.mts,services/api/src/**/*.cts,clis/larder/src/**/*.mts,clis/larder/tests/**/*.mts,packages/api-contract/**/*.ts,packages/api-contract/**/*.mts,packages/api-contract/**/*.cts,apps/pantry-console/app/**/*.ts,apps/pantry-console/app/**/*.tsx,apps/pantry-console/app/**/*.mts,apps/pantry-console/app/**/*.cts,apps/kitchen/app/**/*.ts,apps/kitchen/app/**/*.tsx,apps/kitchen/app/**/*.mts,apps/kitchen/app/**/*.cts,apps/cookbook/app/**/*.ts,apps/cookbook/app/**/*.tsx,apps/cookbook/app/**/*.mts,apps/cookbook/app/**/*.cts,packages/e2e/tests/**/*.ts,packages/e2e/tests/**/*.mts,packages/e2e/tests/**/*.cts'
description:
  'Every error an api in this repository sends carries a StandardErrorCode and a refusal may carry a
  domain reason, both written as members and never as strings; GqlErrorCode is the client parse
  input alone'
---

<!-- Generated from .rule-library/workspaces/packages/api-contract/error-codes-and-reasons.md by `yarn rules:build` — edit the library file, never this one -->

# API Error Codes and Reasons

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/api-contract/eslint.config.mjs packages/api-contract/src -->

An api in this repository speaks the contract `@larder/api-contract` declares, and every error it
sends carries a code, a member of `StandardErrorCode` from `@larder/api-contract/errors`. A refusal
may carry a **reason** as well, a member of its domain's reason enum from
`@larder/api-contract/contracts/<domain>` (`RoomErrorReason`, `BarcodeErrorReason`). Every api that
speaks the contract is held to the same terms, whatever framework it is built on.

- **Both are written as members wherever they appear: where an api refuses, where a consumer
  compares, and where a type or a fixture declares one.**
- **Neither is ever written as a string, by an api or by any consumer.**
- The two enums are the one declaration of what an api sends
  (`docs/wiki/practices/code-quality/single-source-of-truth.md`). Both clients parse every code slot
  and reason slot through them and drop, with a warning, a value they do not declare.

## A Consumer Compares Members, Never Strings

- **A consumer compares a code or a reason to its enum member, never to a string.**

Both clients type every code and reason they hand a consumer as members, so a string compared
against one is a compile error:

```typescript
// app/server/roster/roster.server.ts
// Disallowed: the code is written as a string where the member belongs.
export const addToRoster = async (itemId: string, request: Request): Promise<RosterResult> => {
  const added = await gql.mutate(AddToRosterDocument, { request, variables: { itemId } });
  /* Error: "Argument of type '"CONFLICT"' is not assignable to parameter of type
     'StandardErrorCode'." */
  if (added.error instanceof ApiGqlServerError && added.error.hasCode('CONFLICT')) {
    return { state: 'already-on-roster' };
  }
  /* ... */
};

// Correct: the member is checked against the declaration, and a retired code fails to compile.
export const addToRoster = async (itemId: string, request: Request): Promise<RosterResult> => {
  const added = await gql.mutate(AddToRosterDocument, { request, variables: { itemId } });
  if (added.error instanceof ApiGqlServerError && added.error.hasCode(StandardErrorCode.Conflict)) {
    return { state: 'already-on-roster' };
  }
  /* ... */
};
```

- **A refusal is told apart by its code or its reason and by nothing else the error carries: never
  by its message, never by a status.**

Each client's refusal carries the pair it read: the GraphQL refusal every code and reason across its
errors, and the REST refusal the code and the reason its body named.

```typescript
// app/server/larder/detail.server.ts
// Disallowed: the branch matches the message, which the api rewords without breaking any type.
export const loadItem = async (itemKey: string, request: Request): Promise<Item | null> => {
  const read = await gql.query(ItemDocument, { request, variables: { itemKey } });
  if (read.error instanceof ApiGqlServerError && read.error.message.includes('not found')) {
    return null;
  }
  /* ... */
};

// Correct: the refusal is asked for the member, in any slot of any error.
export const loadItem = async (itemKey: string, request: Request): Promise<Item | null> => {
  const read = await gql.query(ItemDocument, { request, variables: { itemKey } });
  if (read.error instanceof ApiGqlServerError && read.error.hasCode(StandardErrorCode.NotFound)) {
    return null;
  }
  /* ... */
};
```

```typescript
// app/server/voice/enrollment.server.ts
// Disallowed: the branch reads the status, which every refusal under BAD_USER_INPUT shares.
const refusalReasonOf = (error: ApiRestError): EnrollmentRefusalReason | null =>
  error instanceof ApiRestServerError && error.response.status === 400
    ? BarcodeErrorReason.RecordingsDisagree
    : null;

// Correct: the reason is read off the refusal and compared to the member.
const refusalReasonOf = (error: ApiRestError): EnrollmentRefusalReason | null =>
  error instanceof ApiRestServerError && error.reason === BarcodeErrorReason.RecordingsDisagree
    ? error.reason
    : null;
```

- **A consumer that branches on a reason reads the reason, never the code it sits under.**
- **Over GraphQL, the consumer reads the reason from the refusal the operation returns, never from
  `error.hasReason(...)`, per
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.**

```typescript
// app/server/sessions/start.server.ts
// Disallowed: every refusal under FORBIDDEN now opens the paywall.
export const startSession = async (itemKey: string, request: Request): Promise<StartResult> => {
  const started = await gql.mutate(StartSessionDocument, { request, variables: { itemKey } });
  if (
    started.error instanceof ApiGqlServerError &&
    started.error.hasCode(StandardErrorCode.Forbidden)
  ) {
    return { state: 'paywall' };
  }
  /* ... */
};

// Correct: only the refusal the paywall answers opens it.
export const startSession = async (itemKey: string, request: Request): Promise<StartResult> => {
  const started = await gql.mutate(StartSessionDocument, { request, variables: { itemKey } });
  const field = started.data?.startSession;
  if (field && isRefusal(field) && field.code === RefusalCode.SubscriptionRequired) {
    return { state: 'paywall' };
  }
  /* ... */
};
```

- **A consumer never declares a second copy of a code or a reason.**
- **A local enum or constant whose value restates a member is replaced by the member.**
- **Where a consumer needs a subset, it is declared from the members.**

```typescript
// app/domain/voice/enrollment.ts
// Disallowed: a second declaration of a reason, which nothing holds to the first.
export enum EnrollmentRefusal {
  RecordingsDisagree = 'BARCODE_RECORDINGS_DISAGREE',
}

// Correct: the subset is declared from the members, so a retired member fails to compile here.
export const EnrollmentRefusalReasons = [
  BarcodeErrorReason.RecordingsDisagree,
] as const satisfies readonly BarcodeErrorReason[];
```

- **A string survives only where a value arrives untyped (an open extension bag, a body read around
  the client, a fixture typed `string`), and the member is what it is compared to there as well.**
- **The one string a spec may write is a code or a reason the contract deliberately does not
  declare, or a reason's value sent in a code slot, in a fixture proving how the client reads it.**

## `GqlErrorCode` Is the Client's Parse Input

- **`GqlErrorCode` holds Apollo Server's and the Nest GraphQL driver's operational codes and nothing
  else.**
- **A consumer never sees a `GqlErrorCode` and never compares against one.** The GraphQL client maps
  each onto a `StandardErrorCode` through `GqlErrorStandardCodes` as it parses a response.

```typescript
// app/server/profile/profile.server.ts
// Disallowed: the refusal holds standard codes, so an Apollo code is never in it.
export const saveProfile = async (input: ProfileInput, request: Request): Promise<SaveResult> => {
  const saved = await gql.mutate(UpdateProfileDocument, { request, variables: { input } });
  /* Error: "Argument of type 'GqlErrorCode.BadUserInput' is not assignable to parameter of type
     'StandardErrorCode'." */
  if (saved.error instanceof ApiGqlServerError && saved.error.hasCode(GqlErrorCode.BadUserInput)) {
    return { state: 'invalid' };
  }
  /* ... */
};

// Correct: Apollo's `BAD_USER_INPUT` arrives as the standard code of the same meaning.
export const saveProfile = async (input: ProfileInput, request: Request): Promise<SaveResult> => {
  const saved = await gql.mutate(UpdateProfileDocument, { request, variables: { input } });
  if (
    saved.error instanceof ApiGqlServerError &&
    saved.error.hasCode(StandardErrorCode.BadUserInput)
  ) {
    return { state: 'invalid' };
  }
  /* ... */
};
```

## A Reason Joins the Contract Before an Api Sends It

- **A reason an api starts sending is declared, with its one parent code, in the same change that
  first sends it.**

<!-- transitional: contract-hand-written-enums
     refresh: a domain's reason enum moves to the api, or an error-reasons.ts file is added to or
       removed from the grandfather list in packages/api-contract/eslint.config.mjs
     expires: packages/api-contract/src declares no enum outside generated/ apart from the enums the
       allowed option of larder/no-hand-written-contract-enum names
     then: delete this region -->

> **Transitional.** The reason enums still sit in the contract, one per refusing domain, until they
> move to the api.

- **A new reason is a member of its domain's existing reason enum in the contract, with its parent
  in the domain's `<Domain>ErrorReasonCodes` record, so it joins `ErrorReason`, `ErrorReasonCodes`
  and `ErrorReasonParents`.**
- **No new reason enum is added to the contract, so a domain with no reason enum yet sends no reason
  until the reason enums move to the api**, per
  `docs/wiki/practices/workspaces/packages/api-contract/layout.md`.

<!-- /transitional -->

When a reason exists at all, and which code is its parent, is
`docs/wiki/practices/code-quality/nestjs/service-boundaries.md`, which also states how the NestJS
api builds and sends a refusal.

## Applying the Convention

- **The api's ESLint config refuses a hand-built `GraphQLError` and an error code written as a
  string literal in an error's options or `extensions`**, per
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **Review holds the rest.** No ESLint entry refuses a code string in a comparison.
