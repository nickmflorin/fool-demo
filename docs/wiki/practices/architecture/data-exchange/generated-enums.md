<!-- Rule-sync: 0e8a630dda01 -->

# Generated Enums

<!-- illustrative-names: @larder/api-contract @larder/lib -->

<!-- illustrative-paths: packages/api-contract/eslint.config.mjs packages/api-contract/src
     packages/api-contract/src/errors/codes.ts
     packages/api-contract/src/generated/enum-scalars.ts
     packages/api-contract/src/generated/enums.ts -->

A hand-written enum a consumer reads is declared once, in the api, whatever transport it travels
over, and the contract package generates the consumers' copy from the committed schema. A consumer
imports that copy and compares a query result to its members, and no workspace declares a set a
second time.

## Content

The api registers an enum with GraphQL so that a field can return it, and a consumer that reads the
field needs the same set of values to compare against. Written by hand on both sides, the set is two
declarations nothing holds together: the api adds a member, the consumer's copy keeps compiling, and
the new value reaches a comparison that was never written for it. Generated from the committed
schema, the consumer's copy is the api's declaration seen through the schema, so a removed or
renamed member is a compile error at every comparison that named it.

### What Belongs Here

This page sets where an enum the schema carries is declared for a consumer, what the generated form
looks like, how a consumer reads it, where a set is declared whatever transport it travels over, and
what counts as declaring one again.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a closed set of identifiers is declared in general**:
  [Identifier Sets and Their Models](../../code-quality/typescript/identifier-sets.md)
- **How the package's subpaths and generated files are laid out**:
  [Layout](../../workspaces/packages/api-contract/layout.md)

## What the Api and the Package Do

The api declares the enum in `services/api`, beside the DTO that registers it with GraphQL through
`registerEnumType`, and `enums:emit` writes `packages/api-contract/src/generated/enums.ts` from the
committed schema. `enums:check` fails CI where the committed file differs from what the schema
generates, so the file is never edited by hand and never drifts from the schema.

The api is the only home of a hand-written enum that a consumer reads, and it uses its own
declaration inside the api. No new enum of a set the api sends is written by hand in
`@larder/api-contract`, in any folder, or in an app, a CLI or an agent: every workspace other than
the api reads such an enum only through `@larder/api-contract/enums`, and the api does not import
its own enums from the contract, because the api is where the enum is declared. Two declarations of
one set, one in the api and one in the contract, are the drift the generation exists to remove. The
package's ESLint configuration refuses an `enum` declaration under `packages/api-contract/src`
outside `generated/`, with the files that already declare one grandfathered in a list that only
shrinks, so the contract cannot gain a hand-written home for a set the api sends while its existing
ones convert.

Each generated enum `X` is a string `enum` of the same name, emitted with `isX`, `InvalidXError`,
`assertIsX`, `ensureIsX` and a member list named with the enum's plural. The guard is built with
`enumGuard` and the error extends `InvalidEnumError`, both from `@larder/lib/typeguards`.
`assertIsX` throws `InvalidXError`, and `ensureIsX` returns the value typed as `X` or throws. A
value is the schema's member name, because that is what GraphQL sends, and a key is the PascalCase
form of that name, so a consumer reads `OrderStatus.Shipped` and compares it to the string the wire
carries:

```typescript
// packages/api-contract/src/generated/enums.ts
// Generated from the schema's OrderStatus enum, whose members are PENDING and SHIPPED.
export enum OrderStatus {
  Pending = 'PENDING',
  Shipped = 'SHIPPED',
}

export const isOrderStatus = enumGuard(OrderStatus);
```

```typescript
// packages/api-contract/src/contracts/orders.ts
// Disallowed: the enum is declared by hand in the contract package, beside the generated one.
export enum OrderStatus {
  Pending = 'PENDING',
  Shipped = 'SHIPPED',
}

// Correct: the api declares it beside its DTO, and a client imports the generated copy.
import { OrderStatus } from '@larder/api-contract/enums';
```

The same script writes `packages/api-contract/src/generated/enum-scalars.ts`, whose one type,
`ApiGqlEnumScalars`, maps each schema enum's name to its generated enum. `src/graphql.ts` merges it
into gql.tada's `scalars`, so a typed document's enum fields and variables are the generated enum
rather than a string. That is why the generated form is a real `enum`: a raw string literal is not
assignable to one, and the guard and the `ensure` function are how an untrusted string becomes one.

After any change to the schema, `yarn contract:emit` regenerates everything. It builds the libraries
the api's emit needs, runs the api's `schema:emit`, then the contract's `generated:emit`, which runs
`graphql:emit`, `operations:emit` and `enums:emit`. `yarn contract:check` and the contract's
`generated:check` are the checking forms. The individual scripts remain, and CI still runs the
individual `:check` steps.

### The Contract's Own Enums

An enum of a set the api never sends has no declaration in the api to drift from, so the contract is
its one home and it is not migration debt. Such an enum classifies what a client itself observes:
`ApiErrorType` in `packages/api-contract/src/errors/codes.ts` names the ways a read through a client
fails, and `GqlErrorCode` beside it names the operational codes Apollo Server attaches, which the
GraphQL client maps onto a standard code as it parses a response. Neither travels from the api, so
the schema carries neither and the generator has nothing to copy.

`larder/no-hand-written-contract-enum`, the lint rule that refuses a contract enum, admits such an
enum by name through the `allowed` option `packages/api-contract/eslint.config.mjs` passes it. A
name is added to that list only once the developer has approved it, because the list is the one
place a set the api does send could be admitted by mistake.

## What a Consumer Does

A consumer imports an enum the schema carries from `@larder/api-contract/enums` and never redeclares
it. A local `enum`, a union of literals or a constant restating the set is a second declaration, and
it drifts from the first the day the api renames a member. Where a consumer needs a subset, it is
declared from the members, so a retired member fails to compile at the subset as well. A consumer
compares a query result to a member and never to a string literal, so the comparison is checked
against the declaration. A client writes `OrderStatus.Shipped`, never `'SHIPPED'`, because a typed
document's `OrderStatus` fields and variables are the generated enum, and it narrows an untrusted
string with `isOrderStatus` or `ensureIsOrderStatus`, never with `as OrderStatus`:

```typescript
// app/server/orders/status.server.ts
// Disallowed: a second declaration of the enum, and a comparison against a string.
type LocalOrderStatus = 'PENDING' | 'SHIPPED';

if (order.status === 'SHIPPED') {
  return { state: 'shipped' };
}

// Correct: the member is imported, so a renamed or removed member fails to compile here.
import { OrderStatus } from '@larder/api-contract/enums';

if (order.status === OrderStatus.Shipped) {
  return { state: 'shipped' };
}

// Correct: a subset declared from the members.
export const OpenOrderStatuses = [OrderStatus.Pending] as const satisfies readonly OrderStatus[];
```

## One Home per Set

A set has one home, the api, whatever transport it travels over. Two homes split by transport, the
api for what the schema carries and the contract for what travels inside a custom scalar or a REST
body, leave a concept that crosses from one transport to the other with two declarations nothing
holds together, and they leave a reader to work out which transport a set travels over before it
knows where the set is declared. One home removes both costs: the api declares the set beside its
DTO and registers it with GraphQL, and the contract generates the consumers' copy, as _What the Api
and the Package Do_ describes.

A set that no GraphQL field uses, because it travels only over REST or a stream, is still declared
in the api and registered with `registerEnumType`. The api's schema emit is required to include
every registered enum, one that no field references among them, so that `enums:emit` generates it
like any other. Registration is what puts a set in the schema, and the schema is the one source the
generator reads, so a set left unregistered would need a second, hand-written home for its consumers
to read:

```typescript
// Disallowed: the contract declares the set for a model it sends inside a scalar, so the set has a
// home outside the api and no generated copy.
// packages/api-contract/src/contracts/orders/delivery-window.ts
export enum DeliveryWindow {
  Morning = 'morning',
  Evening = 'evening',
}

// Correct: the api declares the set beside the DTO that registers it, and a consumer reads the
// generated copy from @larder/api-contract/enums.
// services/api/src/orders/dto/delivery-window.dto.ts
export enum DeliveryWindow {
  Morning = 'MORNING',
  Evening = 'EVENING',
}

registerEnumType(DeliveryWindow, { name: 'DeliveryWindow' });
```

A model that carries a set's members follows the set into the api. Declared there as GraphQL types,
the model makes the schema carry its set as an enum, which the generator copies; declared in the
contract as a schema sent inside a custom scalar, it would need a contract enum the schema never
sees. A model whose shape varies with its kind is a union of object types, so each variant's fields
are typed in the schema rather than inside an opaque scalar:

```typescript
// Disallowed: the model is a contract schema with a contract enum, so the schema sees it only as a
// scalar.
// packages/api-contract/src/contracts/orders/schemas.ts
export const DeliverySlotSchema = z.object({ window: z.enum(DeliveryWindow) });

// Correct: the model is an object type in the api, so the schema carries the set as an enum.
// services/api/src/orders/dto/delivery-slot.dto.ts
@ObjectType()
export class DeliverySlot {
  @Field(() => DeliveryWindow)
  readonly window!: DeliveryWindow;
}
```

### Hand-Written Enums in the Contract

<!-- transitional: contract-hand-written-enums
     refresh: an enum named in this region converts, or a contract enum is added to or removed from
       the grandfather list in packages/api-contract/eslint.config.mjs
     expires: packages/api-contract/src declares no enum outside generated/ apart from the enums the
       allowed option of larder/no-hand-written-contract-enum names
     then: delete this section -->

> **Transitional.** This lists the enums the contract declares by hand, which predate the api being
> their one home, and shrinks as each one converts.

Every hand-written enum under `packages/api-contract/src/` outside `generated/`, apart from the
contract's own enums the `allowed` option names, is migration debt and never a precedent,
`StandardErrorCode` in `src/errors/codes.ts` included. Each enum of a set the api sends carries a
`@deprecated` tag that names the generated enums as its replacement, so an editor shows the debt at
every use.

`AgentState` and `ItemTrackName` in `src/contracts/room/participants.ts` are migration debt like the
rest, and carry the same `@deprecated` tag. Their values are the strings Scanner publishes, which a
generated enum cannot hold because its values are the schema's member names. Converting either one
therefore declares the set in the api and maps each Scanner string to its generated member where the
string is read, so that consumers still read one generated enum. Neither joins the `allowed` list,
which is for a set no consumer could be given a generated copy of.

Two arrangements among the deprecated enums keep a second declaration of a set the api already
registers, and neither is one new work copies:

- **`AnswerOrigin` and `ListeningMood`**: the schema carries each as an enum the api declares and
  the contract generates, and the contract keeps a second declaration whose values differ from the
  GraphQL names, for the transport that reads them. A file imports the declaration whose transport
  it reads, and neither stands in for the other
- **`RefusalCode`**: the contract's reason enums declare its members, the api builds it from the
  keys of `ErrorReasonParents` and registers it, and `enums:emit` generates it like any other schema
  enum, so the `code` of a refusal an operation returns compares with a generated `RefusalCode`
  member. The reason of a thrown error is still typed `ErrorReason` and compares with a reason
  member, which is the second declaration that remains. TypeScript treats two enums with equal
  values as unrelated, so a generated member and a reason member are never compared with each other

Each enum converts when a change edits it, and none is swept, as
[Change Scope](../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out. Converting declares the set in the api, registers it, deletes the contract's declaration
and removes its file from the grandfather list, which is why that list only shrinks.

<!-- /transitional -->

## What Counts as a Redeclaration

<!-- Rule-sync: c30931666419 architecture/data-exchange/set-redeclaration -->

The Set Redeclaration rule (`.rule-library/architecture/data-exchange/set-redeclaration.md`) holds
every workspace to one declaration of a set, so it attaches across every folder group while the rest
of this page binds the api, the contract and the apps alone. A redeclaration is an `enum`, a union
of string literals, an object or a constant, in any workspace, that restates members of a set
declared elsewhere. It drifts from that set whatever form it takes, and each form hides the
restatement a little differently:

- **A copy**: the same keys and values under the same name, which reads as the original until the
  original changes
- **A rename**: the same members under a new name, so a search for the set's name never finds it
- **A re-valued copy**: the same keys with other values, which looks like a different set and still
  misses a member the set adds
- **A slice written out member by member under a new enum**: a subset with no tie to its parent, so
  a member the parent renames or removes leaves it stale

A subset declared from the members is the one form in which another declaration lists a set's
members, because `satisfies readonly X[]` holds each entry to the set and a removed member fails to
compile there. A display label, an icon or a sort order is a property of each member rather than a
set of its own, so it is a field of a record keyed by the set, as
[Identifier Sets and Their Models](../../code-quality/typescript/identifier-sets.md) holds every
property of a member. Keyed by the set, the record fails to compile until it covers a member the set
adds. An icon's record holds components, so it is never exported: it sits in the file of the
component that renders the member, as
[Component Files and Folders](../../code-quality/code-organization/component-files.md) argues.

```typescript
// app/orders/order-status-display.ts
import { OrderStatus } from '@larder/api-contract/enums';

// Disallowed: a slice written out under a new enum, and a re-valued copy holding the labels.
export enum OpenOrderStatus {
  Pending = OrderStatus.Pending,
}

export enum OrderStatusLabel {
  Pending = 'Pending',
  Shipped = 'Shipped',
}

// Correct: the subset is declared from the members, and the labels are a record keyed by the set.
export const OpenOrderStatuses = [OrderStatus.Pending] as const satisfies readonly OrderStatus[];

export const OrderStatusLabels = {
  [OrderStatus.Pending]: 'Pending',
  [OrderStatus.Shipped]: 'Shipped',
} as const satisfies Record<OrderStatus, string>;
```

## Applying the Convention

Existing hand-written copies convert as
[Change Scope](../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
sets out.
