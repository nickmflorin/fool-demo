<!-- Rule-sync: d12955cc2114 -->

# API Error Codes and Reasons

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/api-contract/eslint.config.mjs packages/api-contract/src -->

Every error an api in this repository sends carries a `StandardErrorCode`, a refusal may carry a
domain reason beside it, and both are written as members of their enums (never as strings) wherever
they appear.

## Content

A code is the one part of a failure a consumer can branch on: the message is for a person reading a
log, and the code says which failure happened. Written as a string on both sides, the code is a
contract nothing checks. An api renames `CONFLICT` and every consumer comparing against the old
spelling keeps compiling, keeps running, and never matches again, with no error anywhere. Declared
once as an enum both sides import, the same rename is a compile error at every comparison that has
not caught up.

The contract is `@larder/api-contract`, and the rule follows the contract rather than any one
service. The NestJS service under `services/api` implements it, and an api added beside it that
speaks the same contract sends the same codes and reasons, and its consumers read them through the
same clients, so nothing on this page is about Nest. That is why the rule sits with the contract
package and binds every workspace that depends on it, rather than with the api.

Two vocabularies answer two different questions. `StandardErrorCode` is the one every consumer can
handle: it says what kind of refusal happened (not found, forbidden, a conflict) and it is the same
on both transports, so a REST read and a GraphQL read of one refusal report the same member. A
**reason** is a domain's own code, carried beside the standard one for the few refusals a consumer
renders something specific for: the paywall for a subscription the caller lacks, a re-recording
prompt for recordings that do not match. Each reason has one parent code, so a consumer that does
not know the reason still handles the refusal under its parent.

The enums are the one declaration of what an api sends, which
[One Declaration Per Fact](../../../code-quality/single-source-of-truth.md) requires of any set two
sides must agree on. Both clients parse every code and reason slot through them and drop, with a
warning, a value they do not declare, so a code or a reason an api sends that the contract lacks
never reaches a consumer at all.

### What Belongs Here

This page sets how a code and a reason are written wherever they appear: sent by an api, compared by
a consumer, or declared by a type or a fixture.

### What Does Not

Three neighboring subjects have pages of their own:

- **When a refusal earns a reason at all, which code is its parent, and how the NestJS api builds
  and sends a refusal**: [Service Boundaries](../../../code-quality/nestjs/service-boundaries.md)
- **What an error class is shaped like in general**:
  [Custom Errors](../../../code-quality/error-handling/custom-errors.md)
- **What a `catch` does with the error it received**:
  [Surfacing](../../../code-quality/error-handling/surfacing.md)

## A Consumer Compares Members, Never Strings

The clients' types hold most of the comparison already. Every code and reason they hand a consumer
is typed as a member, so a string compared against one fails to compile, and the drift the rule
exists to prevent is caught before anything runs:

```typescript
// app/server/roster/roster.server.ts
import { ApiGqlServerError, StandardErrorCode } from '@larder/api-contract/errors';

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

What the types cannot stop is a branch on something other than the code. A message is worded for a
person and reworded freely, and a status is shared by several codes, so a branch on either compiles
and goes on compiling after the refusal it meant has moved somewhere else. Each client's refusal
carries the pair it read for exactly this (the GraphQL refusal every code and reason across its
errors, the REST refusal the code and the reason its body named), and a consumer asks it for the
member:

```typescript
// app/server/larder/detail.server.ts
import { ApiGqlServerError, StandardErrorCode } from '@larder/api-contract/errors';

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

A REST refusal is told apart the same way, by its code or its reason. Its status is shared by
several codes and by every reason under them (a refusal under `BAD_USER_INPUT` and one under
`BAD_REQUEST` both arrive as a 400), so a branch on the status catches every refusal that shares it,
and a consumer reads the reason instead:

```typescript
// app/server/voice/enrollment.server.ts
import type { ApiRestError } from '@larder/api-contract/errors';

import { BarcodeErrorReason } from '@larder/api-contract/contracts/barcode';
import { ApiRestServerError } from '@larder/api-contract/errors';

// Disallowed: the branch reads the status, so a malformed upload refused with a 400 is reported as
// recordings that disagree.
const refusalReasonOf = (error: ApiRestError): BarcodeErrorReason | null =>
  error instanceof ApiRestServerError && error.status === 400
    ? BarcodeErrorReason.RecordingsDisagree
    : null;

// Correct: the reason is read off the refusal and compared to the member.
const refusalReasonOf = (error: ApiRestError): BarcodeErrorReason | null =>
  error instanceof ApiRestServerError && error.reason === BarcodeErrorReason.RecordingsDisagree
    ? error.reason
    : null;
```

A consumer that branches on a reason reads the reason rather than the code it sits under. The parent
is what every other consumer handles generically, so a branch on `FORBIDDEN` alone treats every
refusal under it as the one the consumer meant, and the paywall opens for a caller who was refused
for a different reason entirely. Over GraphQL, the reason a consumer branches on arrives in the
refusal the operation returns and is never read off an error with `error.hasReason(...)`, as
[Refusals and Standard Errors](../../../architecture/data-exchange/refusals-and-standard-errors.md)
sets out:

```typescript
// app/server/sessions/start.server.ts
import { RefusalCode } from '@larder/api-contract/enums';
import { isRefusal } from '@larder/api-contract/graphql';
import { ApiGqlServerError, StandardErrorCode } from '@larder/api-contract/errors';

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

A consumer never declares a second copy of a code or a reason. A local enum or constant whose value
restates a member drifts from it the first time the api renames one, and nothing reports it, so the
member replaces it. Where a consumer needs a subset, it is declared from the members, so a retired
member is a compile error at the subset as well:

```typescript
// app/domain/voice/enrollment.ts
import { BarcodeErrorReason } from '@larder/api-contract/contracts/barcode';

// Disallowed: a second declaration of a reason, which nothing holds to the first.
export enum EnrollmentRefusal {
  RecordingsDisagree = 'BARCODE_RECORDINGS_DISAGREE',
}

// Correct: the subset is declared from the members, so a retired member fails to compile here.
export const EnrollmentRefusalReasons = [
  BarcodeErrorReason.RecordingsDisagree,
] as const satisfies readonly BarcodeErrorReason[];
```

The string survives only where a value arrives untyped (an open extension bag, a body read around
the client, a fixture typed `string`), and the member is what it is compared to there as well. A
spec's one exception is a code or a reason the contract deliberately does not declare, or a reason's
value sent in a code slot, in a fixture proving how the client reads it.

## `GqlErrorCode` Is the Client's Parse Input

Apollo Server and the Nest GraphQL driver attach codes of their own (`BAD_USER_INPUT` for a variable
that did not coerce, `INTERNAL_SERVER_ERROR` for an unhandled exception), and no api in this
repository chooses them. `GqlErrorCode` declares those and nothing else, and the GraphQL client maps
each onto the `StandardErrorCode` of the same meaning through `GqlErrorStandardCodes` as it parses a
response. A consumer therefore never sees an Apollo code, and the types refuse a comparison against
one:

```typescript
// app/server/profile/profile.server.ts
import { ApiGqlServerError, GqlErrorCode, StandardErrorCode } from '@larder/api-contract/errors';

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

A reason an api starts sending is declared, with its one parent code, in the same change that first
sends it. A reason missing from the map is dropped by every client with only a warning, so the
consumer that was meant to branch on it renders the generic copy instead, and nothing fails. When a
reason exists at all, and which code is its parent, is
[Service Boundaries](../../../code-quality/nestjs/service-boundaries.md), which also states how the
NestJS api builds and sends a refusal.

<!-- transitional: contract-hand-written-enums
     refresh: a domain's reason enum moves to the api, or an error-reasons.ts file is added to or
       removed from the grandfather list in packages/api-contract/eslint.config.mjs
     expires: packages/api-contract/src declares no enum outside generated/ apart from the enums the
       allowed option of larder/no-hand-written-contract-enum names
     then: delete this region -->

> **Transitional.** The reason enums still sit in the contract, one per refusing domain, until they
> move to the api.

A domain's reasons are a set the api sends, so their one home is the api, and the reason enums the
contract declares are migration debt. A new reason is therefore a member of its domain's existing
reason enum in the contract, with its parent in the domain's `<Domain>ErrorReasonCodes` record,
which is how it joins `ErrorReason`, `ErrorReasonCodes` and `ErrorReasonParents`. No new reason enum
is added to the contract, so a domain with no reason enum yet sends no reason until the reason enums
move to the api, as [The API Contract Package Layout](./layout.md) sets out.

<!-- /transitional -->

## Applying the Convention

The api's ESLint config refuses a hand-built `GraphQLError` and an error code written as a string
literal in an error's options or `extensions`, as
[Refusals and Standard Errors](../../../architecture/data-exchange/refusals-and-standard-errors.md#what-the-apis-eslint-config-refuses)
sets out. Review holds the rest, because no ESLint entry refuses a code string in a comparison.

Existing code converts as
[Change Scope](../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
