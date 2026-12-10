---
description:
  'The contract package has fixed subpaths and one per api domain; the root exports types alone,
  contracts/index.ts re-exports the shared contracts and never a domain, every domain is reached by
  its own subpath, and errors/ imports no domain at runtime'
paths:
  - 'packages/api-contract/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules', 'correctness.contract']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/workspaces/packages/api-contract/layout.md -->

# The API Contract Package Layout

<!-- illustrative-names: @larder/api-contract -->

<!-- illustrative-paths: docs/wiki/reference/workspaces/packages/api-contract/subpaths.md
     packages/api-contract packages/api-contract/eslint.config.mjs packages/api-contract/src -->

This rule governs how `packages/api-contract` is laid out and what a subpath export of
`@larder/api-contract` may hold. `docs/wiki/practices/monorepo/structure/layout.md` governs the
package root and its configuration; this governs the shape under `src/` and the `exports` map that
mirrors it.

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
│   ├── index.ts                  # named re-export of MutationOperations and QueryOperations
│   ├── enums.ts                  # every schema enum, from schema.graphql
│   ├── enum-scalars.ts           # ApiGqlEnumScalars, each schema enum's name mapped to its enum
│   ├── operations.ts             # each client method's arguments, generated from schema.graphql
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

## Fixed Subpaths, Then One per Domain

- **The manifest declares `.`, `./client`, `./util`, `./errors`, `./enums`, `./graphql`,
  `./reasons`, `./testing` and `./contracts`, and after them exactly one `./contracts/<domain>` per
  directory under `src/contracts/` that is not `pagination`.**
- **Nothing else is reachable.**
- **A consumer that needs a module not on that list asks for a new subpath, never for a deeper
  import path.**
- **`src/config.ts`, `src/schemas.ts` and `src/client/base.ts` stay off the list.** Nothing checks
  that they do, so this rule is what keeps them there.
- **What a consumer names from those modules is a type and goes out through the root.**
  `ConfigResolution` is the union `'eager' | 'lazy'`, so a consumer passes the string, and the
  frozen object of the same name stays internal.
- **Each subpath holds only what the table names: types alone at the root, the clients and
  `answerOperation` and `answerInvalidSubmission` at `./client`, the header helpers at `./util`, the
  error classes, code enums, unions and `refusalTypeNameOf` at `./errors`, the generated enums at
  `./enums`, the typed GraphQL document tag and its readers at `./graphql`, `ErrorReasonParents` at
  `./reasons`, the doubles a spec builds an API answer from at `./testing`, what every domain shares
  at `./contracts`, and one api domain's contract at `./contracts/<domain>`.**
- **`./graphql` is sourced from `src/graphql.ts`, the one module that imports `gql.tada` at
  runtime.** No other subpath re-exports it, so a consumer that never imports `./graphql` never
  loads `gql.tada` at runtime.
- **Every other import of `gql.tada` is an `import type`**, which the compiler erases, such as the
  document type the client's options are typed from.
- **`ApiGqlClient` prints a typed document with `print` from `@0no-co/graphql.web`**, which loads no
  `gql.tada`.
- **A generated file is committed under `src/generated/`, apart from a generated declaration file,
  which sits in `src/types/`, and neither is ever edited by hand.**
- **`src/generated/schema.graphql` is written by `yarn workspace api schema:emit`.**
- **`src/types/graphql-env.d.ts` is generated and committed: `graphql:emit` regenerates it from
  `schema.graphql`, `graphql:check` fails CI where it is stale, and the barrel never re-exports
  it.**
- **A consumer writes its own documents with the tag from `./graphql`, never with `gql.tada`'s own
  `graphql`, which leaves the custom scalars untyped.**
- **`src/generated/operations.ts` is generated and committed: `operations:emit` regenerates it from
  `schema.graphql`, with the arguments of the queries and mutations `scripts/emit-operations.mts`
  lists and the result unions the schema declares, and `operations:check` fails CI where it is
  stale.**
- **`./enums` is sourced from `src/enums.ts` and holds the generated enums.**
- **A hand-written enum of a set the api sends is declared once, in `services/api`, beside the DTO
  that registers it with `registerEnumType`, whatever transport it travels over, and no new one is
  declared by hand in this package, in any folder, or in an app, a CLI or an agent.** Every client
  imports the generated copy from `./enums`, and the enums of such sets this package already
  declares by hand are migration debt, per
  `docs/wiki/practices/architecture/data-exchange/generated-enums.md`, which also names the
  contract's own enums of sets the api does not send.
- **`src/generated/enums.ts` is generated and committed: `enums:emit` regenerates it from
  `schema.graphql`, and `enums:check` fails CI where it is stale.**
- **`src/generated/enum-scalars.ts` is generated and committed by the same script**: its one type,
  `ApiGqlEnumScalars`, maps each schema enum's name to its generated enum, and `src/graphql.ts`
  merges it into gql.tada's `scalars`.
- **`yarn contract:emit` regenerates every generated file after a schema change**, and
  `yarn contract:check` is its checking form.
- **`./testing` is sourced from `src/testing/`, and its specs sit under `tests/testing/`.**
- **Production code never imports `./testing`, and it is never added to the resolve check in
  `services/api/Dockerfile`.**

| Subpath                                   | Holds                                                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `@larder/api-contract`                    | Types alone: `GqlResult`, `GqlRawError`, `ApiRequestOptions`, …                                                                     |
| `@larder/api-contract/client`             | `ApiGqlClient` and `ApiRestClient`, and `answerOperation` and `answerInvalidSubmission`                                             |
| `@larder/api-contract/util`               | `filterAuthCookies` and `traceHeaders`, for every api-bound fetch                                                                   |
| `@larder/api-contract/errors`             | The error classes, the code enums and the unions over them                                                                          |
| `@larder/api-contract/enums`              | The enums the api's schema declares, generated from it                                                                              |
| `@larder/api-contract/graphql`            | `graphql`, `documentTextOf` and `readFragment`, and the types `ResultOf`, `VariablesOf` and `FragmentOf`                            |
| `@larder/api-contract/reasons`            | `ErrorReasonParents`, every reason's parent code at runtime                                                                         |
| `@larder/api-contract/testing`            | `jsonResponse`, `gqlResponse` and `answering` for a stubbed `fetch`, and `respondWith` for a mocked `ApiGqlClient.query`, for specs |
| `@larder/api-contract/contracts`          | What every domain shares: today, pagination                                                                                         |
| `@larder/api-contract/contracts/<domain>` | One api domain's contract: its schemas, its reasons and the rest                                                                    |

The shape of each entry in `exports` is set by
`docs/wiki/practices/monorepo/structure/packages/contract.md`.

## The Root Exports Types and Nothing Else

- **`src/index.ts` is `export type * from './types'`.**
- **A value never enters `index.ts` or `types/`.** The clients are `./client`, the header helpers
  are `./util`, the classes are `./errors`, and a schema is a contract.

```typescript
// src/index.ts
// Correct: the root re-exports the types and nothing that runs.
export type * from './types';

// Disallowed: the root re-exports a value, which turns every type import into a runtime
// dependency on the client.
export { ApiGqlClient } from './client';
```

- **A consumer takes a type from the root and a value from the subpath that owns it.**

```typescript
// app/server/api/api.server.ts
// Correct: the type from the root, the client from its own subpath.
import type { GqlResult } from '@larder/api-contract';

import { ApiGqlClient } from '@larder/api-contract/client';

// Disallowed: a value asked of the root, which exports none.
import { ApiGqlClient } from '@larder/api-contract';
```

## The Errors Import No Domain at Runtime

- **`src/errors/` reads a domain's reasons as types and nothing more.** `codes.ts` builds
  `ErrorReason`, `ErrorReasonCodes` and `ReasonsOf` with `import type` from each
  `contracts/<domain>/`, and the runtime map of every reason to its parent, `ErrorReasonParents`,
  lives in `src/reasons.ts` behind its own subpath. A domain's contract imports `StandardErrorCode`
  from `errors/`, so a value import the other way is a cycle.

```typescript
// Correct, in src/errors/codes.ts: the domain contributes its type, and nothing runs.
import type { RoomErrorReason, RoomErrorReasonCodes } from '../contracts/room';

// Disallowed, in src/errors/codes.ts: a value import of a domain, which the domain imports back.
import { RoomErrorReasonCodes } from '../contracts/room';
```

- **A domain's refusal reasons are a set the api sends, so their one home is the api, declared as
  enums there and generated for consumers**, per
  `docs/wiki/practices/architecture/data-exchange/generated-enums.md`.

<!-- transitional: contract-hand-written-enums
     refresh: a domain's reason enum moves to the api, or an error-reasons.ts file is added to or
       removed from the grandfather list in packages/api-contract/eslint.config.mjs
     expires: packages/api-contract/src declares no enum outside generated/ apart from the enums the
       allowed option of larder/no-hand-written-contract-enum names
     then: delete this region -->

> **Transitional.** The reason enums still sit in the contract, one per refusing domain, until they
> move to the api.

- **A domain that refuses with reasons declares them in its `error-reasons.ts`, as an enum and a
  `<Domain>ErrorReasonCodes` record naming each reason's one parent**, and these enums are migration
  debt.
- **Such a domain joins `ErrorReason` and `ErrorReasonCodes` in `src/errors/codes.ts` and
  `ErrorReasonParents` in `src/reasons.ts`.**
- **No new `error-reasons.ts`, and no new reason enum, is added to the contract**: the package's
  ESLint configuration refuses an enum in a file its grandfather list does not name.
- **A new reason joins its domain's existing reason enum and record, in the change
  `docs/wiki/practices/workspaces/packages/api-contract/error-codes-and-reasons.md` names.**
- **A domain with no reason enum yet sends no reason until the reason enums move to the api.**

<!-- /transitional -->

## `contracts/index.ts` Is the Shared Surface, Never a Domain

- **`src/contracts/index.ts` re-exports the modules every domain builds on and no domain itself.**
- **A domain is reached only by its own subpath.**

```typescript
// src/contracts/index.ts
// Correct: the shared contracts, and only them.
export * from './pagination';

// Disallowed: a domain reachable through the shared surface, so every consumer of `contracts`
// now depends on the larder schemas whether it reads them or not.
export * from './larder';
```

## A Domain Mirrors an API Domain

- **`src/contracts/<domain>/` takes the name of the api module it binds to
  (`services/api/src/<domain>`).**
- **Each such directory carries an `index.ts` that re-exports by name what the domain exposes, and
  beside it whatever modules the domain's contract needs.**
- **A domain's types are the `z.infer` of its schemas**, and where the schemas live is
  `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- **The constants the api and a consumer both read go in the domain's `constants.ts`**, the fixed
  name for a module's fixed values.
- **Whatever else the contract needs is a hyphen-case module of its own in the domain directory,
  re-exported through `index.ts`, with its own spec**: a guard, or a schema factory more than one
  schema composes (the exception in
  `docs/wiki/practices/code-quality/code-organization/modularization.md` allows that factory beside
  `schemas.ts`).
- **An enum a schema validates against is imported from `src/generated/enums.ts`, never declared in
  the domain directory.**

```text
packages/api-contract/src/contracts/larder/
├── index.ts
├── schemas.ts          # ItemSchema, ItemCatalogSchema and their inferred types
├── item-slug.ts      # the slug guard the schemas refine with
└── constants.ts        # the page-size floor and ceiling both sides read
```

- **A type the domain exports is `z.infer` of one of the domain's schemas, never declared beside
  it**, whichever module a schema sits in
  (`docs/wiki/practices/code-quality/typescript/type-coercion.md`).
- **A paged domain composes `PageSchema` from `../pagination` rather than restating the page
  shape.**

## Adding a Domain

- **Adding a domain takes five edits, in one change.**

1. **Add `src/contracts/<domain>/index.ts` and the modules the contract needs**, its schemas placed
   as `docs/wiki/practices/code-quality/code-organization/modularization.md` says, plus whatever
   else it reads.
2. **Add the `./contracts/<domain>` entry to the manifest's `exports`, in both formats.**
3. **Add a spec per exported declaration under `tests/contracts/<domain>/`, importing through the
   domain's barrel**, since the package's coverage thresholds are 100 and a barrel no spec imports
   is uncovered.
4. **Add the row for the subpath to
   `docs/wiki/reference/workspaces/packages/api-contract/subpaths.md`.**
5. **When `api` imports the subpath, add its specifier to the resolve check at the foot of
   `services/api/Dockerfile`**, which fails the image build rather than the first request when a
   subpath its manifest names is missing from the shipped `dist/`.

No consumer needs a path mapping or an alias for the new subpath; it is visible once
`yarn libs:compile:fast @larder/api-contract` has run.

## Applying the Convention

This governs new subpaths and deliberate restructures of the package.

- **A domain that arrives takes a directory and a subpath of its own rather than joining
  `pagination`, the one shared contract today.**
