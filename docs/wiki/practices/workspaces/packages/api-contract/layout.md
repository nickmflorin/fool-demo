<!-- Rule-sync: 0ded1868307a -->

# The API Contract Package Layout

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: packages/api-contract packages/api-contract/eslint.config.mjs
     packages/api-contract/src -->

This page argues how `packages/api-contract` is laid out under `src/` and what each subpath export
of `@larder/api-contract` may hold. [Workspace Contents](../../../monorepo/structure/layout.md)
governs the package root and its configuration; this page governs the shape beneath it and the
`exports` map that mirrors that shape. The modules beneath `src/` that carry a subpath are this
tree, with each api domain standing as `[domain]/`:

```text
packages/api-contract/src/
├── index.ts                      # the root subpath, which re-exports types/ and nothing else
├── enums.ts                      # the generated enums, re-exported from generated/enums.ts
├── graphql.ts                    # the typed document tag over the api's schema, and its readers
├── reasons.ts                    # ErrorReasonParents, every reason's parent code at runtime
├── util.ts                       # the request-header helpers every api-bound fetch spreads
├── client/
│   └── index.ts                  # named re-exports of the two clients and the two answer builders
├── errors/
│   └── index.ts                  # named re-exports of the classes, the code enums and the unions
├── generated/                    # every generated file that is not a declaration file
│   ├── index.ts                  # named re-exports of the generated maps and method builders
│   ├── enums.ts                  # every schema enum, from schema.graphql
│   ├── enum-scalars.ts           # ApiGqlEnumScalars, each schema enum's name mapped to its enum
│   ├── operations.ts             # method arguments and result unions, from schema.graphql
│   └── schema.graphql            # the api's schema, written by the api's schema:emit
├── types/
│   ├── index.ts                  # the types the root subpath publishes
│   ├── api-client.ts             # where those types are declared
│   └── graphql-env.d.ts          # the schema's types, generated from schema.graphql
├── testing/                      # the doubles a spec builds an API answer from, for specs alone
└── contracts/
    ├── index.ts                  # `export *` of the shared contracts — never a domain
    ├── pagination/               # Page<T>, EmptyPage, PageSchema: what every paged domain shares
    └── [domain]/                 # one per api domain, its own subpath export
        ├── index.ts              # named re-exports of what the domain exposes
        ├── schemas.ts            # where the domain declares schemas: them and their inferred types
        ├── error-reasons.ts      # where the domain refuses with reasons: them and their parents
        └── <module>.ts           # any other module the domain's contract needs
```

## Why the Shape Is a Rule

The package sits between the api and its consumers, and both sides bind to its shape: the api to the
schemas it implements, the consumers to the subpaths they import. That makes the layout a contract
in its own right. A module placed in the wrong subpath still compiles, a domain made reachable
through the shared surface still compiles, and a subpath added in one module format still compiles —
each is caught by nothing until a consumer's import fails at runtime, or until a change to one
domain's schema turns out to rebuild every consumer of the shared surface. The layout is written
down because no checker holds it.

## Fixed Subpaths, Then One per Domain

The manifest declares `.`, `./client`, `./util`, `./errors`, `./enums`, `./graphql`, `./reasons`,
`./testing` and `./contracts`, and after them exactly one `./contracts/<domain>` per directory under
`src/contracts/` that is not `pagination`. Nothing else is reachable. A consumer that needs a module
not on that list is asking for a new subpath, not for a deeper import path into the package. Each
subpath holds one part of the package:

| Subpath                                   | Holds                                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `@larder/api-contract`                    | Types alone — `GqlResult`, `GqlRawError`, `ApiRequestOptions`, …                        |
| `@larder/api-contract/client`             | `ApiGqlClient` and `ApiRestClient`, and `answerOperation` and `answerInvalidSubmission` |
| `@larder/api-contract/util`               | `filterAuthCookies` and `traceHeaders`, for every api-bound fetch                       |
| `@larder/api-contract/errors`             | The error classes, code enums, unions and `refusalTypeNameOf`                           |
| `@larder/api-contract/enums`              | Every enum the schema declares, generated                                               |
| `@larder/api-contract/graphql`            | The typed GraphQL document tag, and the readers of its types                            |
| `@larder/api-contract/reasons`            | `ErrorReasonParents`, every reason's parent code at runtime                             |
| `@larder/api-contract/testing`            | The doubles a spec builds an API answer from, for specs alone                           |
| `@larder/api-contract/contracts`          | What every domain shares — today, pagination                                            |
| `@larder/api-contract/contracts/<domain>` | One api domain's contract: its schemas, its reasons and the rest                        |

`./util` stands apart from `./client` because its two helpers are not the clients': every api-bound
fetch spreads them, and some of those fetches are forwarders that never construct a client. A
forwarder importing them from `./client` would load both classes to reach two functions, and a spec
faking the cookie filter would have to mock the module the clients live in.

`./client` holds the two clients, and `answerOperation` and `answerInvalidSubmission`, and nothing
the clients share. The base they extend — config resolution, the credential, the headers, sending a
request and reading a body — is how both work rather than a third thing a consumer could choose, so
`src/client/base.ts` has no export, and a consumer picks the transport by the class it constructs.

`./graphql` holds the typed document tag, built in the package because every consumer types its
documents against the one schema the package commits. Three things follow from that:

- **The tag**: carries the types of the api's custom scalars, which `gql.tada`'s own `graphql`
  leaves as `unknown`, so a consumer writes its documents with the package's tag and never with the
  library's.
- **The one importer**: `src/graphql.ts` is the one module that imports `gql.tada` at runtime, and
  no other subpath re-exports it, so the api and every consumer that never imports `./graphql` load
  none of it. The client's types take `gql.tada` with `import type`, which the compiler erases, and
  `ApiGqlClient` prints a typed document with `print` from `@0no-co/graphql.web`.
- **The schema types**: `src/types/graphql-env.d.ts` is a second copy of `schema.graphql`, held to
  it the way any generated copy is. `graphql:emit` regenerates the file under a header naming its
  source, `graphql:check` fails CI where the committed file is stale, and the `types/` barrel leaves
  it out, since the root publishes the package's own types alone.

`./testing` holds the doubles a spec builds an API answer from, and it is the one subpath that
production code never imports. Its source is `src/testing/`, and four facts set it apart from the
subpaths a consumer runs:

- **Its doubles**: `jsonResponse`, `gqlResponse` and `answering` for a stubbed `fetch`, and
  `respondWith` for a mocked `ApiGqlClient.query`
- **Its importers**: specs alone
- **The resolve check in `services/api/Dockerfile`**: never lists it, since that check guards the
  subpaths the api loads at runtime
- **Its own specs**: sit under `tests/testing/`

`src/schemas.ts` and `src/config.ts` are the other modules under `src/` with no subpath, and that is
deliberate; nothing checks that these three stay unexported, so the rule is what keeps them so. The
schemas are how the clients read a response — they refuse a body that is not JSON, not an envelope,
or carries an error with no message — and nothing about them is a promise to a consumer. Exported,
they would become one: a consumer parsing an envelope itself would bind to the exact `catch` and
`passthrough` choices, and tightening a schema would turn into a breaking change for code that never
needed to see it. The config resolver is the same kind of internal, since how a client caches and
retries a value is its own business. The one part of it a consumer names is a type:
`ConfigResolution`, the union `'eager' | 'lazy'`, goes out through the root, so a consumer passes
the string. The frozen object of the same name, which the package reads its two modes through, never
leaves the package.

The shape of each entry in the manifest's `exports` is not restated here, because
[The Package Contract](../../../monorepo/structure/packages/contract.md) owns it. The consequence
that matters on this page is who it serves: `api` is CommonJS and reaches the package through
`require`, while the Vite workspaces resolve `import`, so a subpath written in one format resolves
for half the consumers and fails the other half at runtime.

## Where the Generated Files Sit

`src/generated/` holds what a command writes, so a reader knows from the path that a file is never
edited by hand. The api's `schema:emit` writes `schema.graphql` into it, `enums:emit` writes
`enums.ts` from that schema, which the `./enums` subpath re-exports from `src/enums.ts`, with
`enums:check` failing CI where the committed copy is stale, and `operations:emit` writes
`operations.ts` from the same schema, with `operations:check` failing CI where the committed copy is
stale. The operations module holds the arguments of the queries and mutations
`scripts/emit-operations.mts` lists, and the result unions the schema declares, which the client
reads a returned refusal by. A generated declaration file is the exception and sits with the
package's types, in `src/types/`.

The `enums:emit` script also writes `enum-scalars.ts`, whose one type, `ApiGqlEnumScalars`, maps
each schema enum's name to its generated enum. `src/graphql.ts` merges it into gql.tada's `scalars`,
so a typed document's enum fields and variables are the type `ApiGqlEnumScalars` maps their enum to.
After a schema change, `yarn contract:emit` regenerates every one of these files in dependency
order, and `yarn contract:check` is its checking form.

### A Hand-Written Enum Is Declared in the Api

A hand-written enum of a set the api sends is declared once, in `services/api`, beside the DTO that
registers it with `registerEnumType`, whatever transport it travels over. No new one is declared by
hand in this package, in any folder, or in an app, a CLI or an agent: every client imports the
generated copy from `@larder/api-contract/enums`, and the api does not import its own enums from the
contract. The enums of such sets this package already declares by hand are migration debt, and
[Generated Enums](../../../architecture/data-exchange/generated-enums.md) names them, sets how each
converts, and names the contract's own enums of sets the api never sends, which stay here.

## The Root Exports Types and Nothing Else

`src/index.ts` is `export type * from './types'`, so the bare package name resolves to a module with
no runtime and a type import from it costs a consumer nothing. That is what lets a loader import
`GqlResult` without taking a runtime dependency on a client. A value never enters `index.ts` or
`types/`: the clients are `./client`, the header helpers are `./util`, the classes are `./errors`,
and a schema is a contract.

```typescript
// src/index.ts
// Correct: the root re-exports the types and nothing that runs.
export type * from './types';

// Disallowed: the root re-exports a value, which turns every type import into a runtime
// dependency on the client.
export { ApiGqlClient } from './client';
```

The consumer's side of the same rule is the import it writes: a type from the root, and a value from
the subpath that owns it, since the root has no value to give.

```typescript
// app/server/api/api.server.ts
// Correct: the type from the root, the client from its own subpath.
import type { GqlResult } from '@larder/api-contract';

import { ApiGqlClient } from '@larder/api-contract/client';

// Disallowed: a value asked of the root, which exports none.
import { ApiGqlClient } from '@larder/api-contract';
```

## The Errors Import No Domain at Runtime

A refusal's reason belongs to its domain, because the api module that refuses decides what each of
its reasons means. A domain's reasons are therefore a set the api sends, and their one home is the
api, as [Generated Enums](../../../architecture/data-exchange/generated-enums.md) sets for every
such set. The contract declares each refusing domain's reasons in its folder, in `error-reasons.ts`,
as an enum beside a `<Domain>ErrorReasonCodes` record naming each reason's one parent code, and the
error layer has to know every reason: `ErrorReason` is the union a client classifies a code slot
against, and `ReasonsOf<C>` is what lets the api's error class for a refusal, `ApiError`, accept
under `FORBIDDEN` only the reasons whose parent is `FORBIDDEN`. That knowledge is taken as types and
nothing more. `src/errors/codes.ts` reads each domain with `import type`, and the runtime map of
every reason to its parent, `ErrorReasonParents`, lives in `src/reasons.ts` behind a subpath of its
own.

```typescript
// Correct, in src/errors/codes.ts: the domain contributes its type, and nothing runs.
import type { RoomErrorReason, RoomErrorReasonCodes } from '../contracts/room';

// Disallowed, in src/errors/codes.ts: a value import of a domain, which the domain imports back.
import { RoomErrorReasonCodes } from '../contracts/room';
```

The value import is the defect it looks like. A domain's contract imports `StandardErrorCode` from
`errors/` to name its parents, so a value import the other way is a cycle; and every consumer of the
error classes — every loader that narrows a failure — would load every domain's module to reach
them. The separate `./reasons` subpath is what lets the api read a reason's parent at runtime
without either cost.

<!-- transitional: contract-hand-written-enums
     refresh: a domain's reason enum moves to the api, or an error-reasons.ts file is added to or
       removed from the grandfather list in packages/api-contract/eslint.config.mjs
     expires: packages/api-contract/src declares no enum outside generated/ apart from the enums the
       allowed option of larder/no-hand-written-contract-enum names
     then: delete this region -->

> **Transitional.** The reason enums still sit in the contract, one per refusing domain, until they
> move to the api.

The reason enums in the contract are migration debt, and each refusing domain joins `ErrorReason`
and `ErrorReasonCodes` in `src/errors/codes.ts` and `ErrorReasonParents` in `src/reasons.ts`. No new
`error-reasons.ts` and no new reason enum is added: the package's ESLint configuration refuses an
enum in a file its grandfather list does not name, so the contract gains no further home for a set
the api sends. A new reason joins its domain's existing enum and record, in the change
[API Error Codes and Reasons](./error-codes-and-reasons.md) names, which also says what a missing
entry costs. A domain with no reason enum yet sends no reason until the reason enums move to the
api, since borrowing another domain's enum would file its reasons under the wrong domain.

<!-- /transitional -->

## The Shared Surface Is Never a Domain

`src/contracts/index.ts` re-exports the modules every domain builds on and no domain itself. The
reason is what an import says: a consumer of `@larder/api-contract/contracts/larder` has named the
domain it depends on, and a change to the larder schemas is a change to one subpath whose importers
are one search away. A domain re-exported through `contracts` erases that — every consumer of the
shared surface now depends on the larder schemas whether it reads them or not, and the search for
who is affected returns everyone.

```typescript
// src/contracts/index.ts
// Correct: the shared contracts, and only them.
export * from './pagination';

// Disallowed: a domain reachable through the shared surface.
export * from './larder';
```

## A Domain Mirrors an API Domain

`src/contracts/<domain>/` takes the name of the api module it binds to — `services/api/src/<domain>`
— so that the two sides of the contract are found by one name. It carries an `index.ts` that
re-exports by name what the domain exposes, and beside it whatever modules the domain's contract
needs.

A domain that declares schemas keeps them where
[Modularization](../../../code-quality/code-organization/modularization.md) places a module's
schemas, which is why this page's tree of `src/` draws `schemas.ts`. That is not the shape of the
directory, though. A contract is more than its object schemas: a guard, a schema factory that more
than one schema composes, and the constants the api and a consumer both have to read the same way.
Folding all of that into `schemas.ts` would make the file the domain's junk drawer. The constants
take the domain's `constants.ts`, the fixed name Modularization gives a module's fixed values, and
each other kind gets a hyphen-case module of its own in the domain directory, re-exported through
`index.ts` and specced like any other exported declaration. A schema factory that more than one
schema composes is the one building block that may leave `schemas.ts`, under the exception
Modularization states.

An enum a schema validates against is not one of these modules: the api declares it, and the schema
imports the generated copy from `src/generated/enums.ts`.

```text
packages/api-contract/src/contracts/larder/
├── index.ts
├── schemas.ts          # ItemSchema, ItemCatalogSchema and their inferred types
├── item-slug.ts      # the slug guard the schemas refine with
└── constants.ts        # the page-size floor and ceiling both sides read
```

Whichever module a schema sits in, the schemas are the source: a type the domain exports is
`z.infer` of one of the domain's schemas, never declared beside it, because the api's object type,
the consumer's parse and the exported type then cannot disagree
([Type Coercion](../../../code-quality/typescript/type-coercion.md)). A paged domain composes
`PageSchema` from `../pagination` rather than restating the page shape.

## Adding a Domain

Adding a domain takes five edits, all made in one change:

1. `src/contracts/<domain>/index.ts` and the modules the contract needs, its schemas placed as
   [Modularization](../../../code-quality/code-organization/modularization.md) says, plus whatever
   else it reads
2. The `./contracts/<domain>` entry in the manifest's `exports`, in both formats
3. A spec per exported declaration under `tests/contracts/<domain>/`, importing through the domain's
   barrel, since the package's coverage thresholds are 100 and a barrel no spec imports is uncovered
4. When `api` imports the subpath, its specifier in the resolve check at the foot of
   `services/api/Dockerfile`, which fails the image build rather than the first request when a
   subpath the api's manifest names is missing from the shipped `dist/`

No consumer needs a path mapping or an alias to reach the new subpath: the consumers resolve the
package through `dist/`, so a new subpath is visible to them once the package is compiled:

```bash
yarn libs:compile:fast @larder/api-contract
```

## Applying the Convention

This page governs new subpaths and deliberate restructures of the package. `pagination` is the one
shared contract today, and a domain added later takes a directory and a subpath of its own, laid out
as this page states, rather than joining `pagination` in the shared surface.
