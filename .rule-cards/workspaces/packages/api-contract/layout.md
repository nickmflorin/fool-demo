<!-- Generated from .rule-library/workspaces/packages/api-contract/layout.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0ded1868307a -->

# The API Contract Package Layout

This rule governs how `packages/api-contract` is laid out and what a subpath export of
`@larder/api-contract` may hold. `docs/wiki/practices/monorepo/structure/layout.md` governs the
package root and its configuration; this governs the shape under `src/` and the `exports` map that
mirrors it.

## Fixed Subpaths, Then One per Domain
- **The manifest declares `.`, `./client`, `./util`, `./errors`, `./enums`, `./graphql`, `./reasons`, `./testing` and `./contracts`, and after them exactly one `./contracts/<domain>` per directory under `src/contracts/` that is not `pagination`.**
- **Nothing else is reachable.**
- **A consumer that needs a module not on that list asks for a new subpath, never for a deeper import path.**
- **`src/config.ts`, `src/schemas.ts` and `src/client/base.ts` stay off the list.**
- **What a consumer names from those modules is a type and goes out through the root.**
- **Each subpath holds only what the table names: types alone at the root, the clients and `answerOperation` and `answerInvalidSubmission` at `./client`, the header helpers at `./util`, the error classes, code enums, unions and `refusalTypeNameOf` at `./errors`, the generated enums at `./enums`, the typed GraphQL document tag and its readers at `./graphql`, `ErrorReasonParents` at `./reasons`, the doubles a spec builds an API answer from at `./testing`, what every domain shares at `./contracts`, and one api domain's contract at `./contracts/<domain>`.**
- **`./graphql` is sourced from `src/graphql.ts`, the one module that imports `gql.tada` at runtime.**
- **Every other import of `gql.tada` is an `import type`**, which the compiler erases, such as the document type the client's options are typed from.
- **`ApiGqlClient` prints a typed document with `print` from `@0no-co/graphql.web`**, which loads no `gql.tada`.
- **A generated file is committed under `src/generated/`, apart from a generated declaration file, which sits in `src/types/`, and neither is ever edited by hand.**
- **`src/generated/schema.graphql` is written by `yarn workspace api schema:emit`.**
- **`src/types/graphql-env.d.ts` is generated and committed: `graphql:emit` regenerates it from `schema.graphql`, `graphql:check` fails CI where it is stale, and the barrel never re-exports it.**
- **A consumer writes its own documents with the tag from `./graphql`, never with `gql.tada`'s own `graphql`, which leaves the custom scalars untyped.**
- **`src/generated/operations.ts` is generated and committed: `operations:emit` regenerates it from `schema.graphql`, with the arguments of the queries and mutations `scripts/emit-operations.mts` lists and the result unions the schema declares, and `operations:check` fails CI where it is stale.**
- **`./enums` is sourced from `src/enums.ts` and holds the generated enums.**
- **A hand-written enum of a set the api sends is declared once, in `services/api`, beside the DTO that registers it with `registerEnumType`, whatever transport it travels over, and no new one is declared by hand in this package, in any folder, or in an app, a CLI or an agent.**
- **`src/generated/enums.ts` is generated and committed: `enums:emit` regenerates it from `schema.graphql`, and `enums:check` fails CI where it is stale.**
- **`src/generated/enum-scalars.ts` is generated and committed by the same script**: its one type, `ApiGqlEnumScalars`, maps each schema enum's name to its generated enum, and `src/graphql.ts` merges it into gql.tada's `scalars`.
- **`yarn contract:emit` regenerates every generated file after a schema change**, and `yarn contract:check` is its checking form.
- **`./testing` is sourced from `src/testing/`, and its specs sit under `tests/testing/`.**
- **Production code never imports `./testing`, and it is never added to the resolve check in `services/api/Dockerfile`.**

## The Root Exports Types and Nothing Else
- **`src/index.ts` is `export type * from './types'`.**
- **A value never enters `index.ts` or `types/`.**
- **A consumer takes a type from the root and a value from the subpath that owns it.**

## The Errors Import No Domain at Runtime
- **`src/errors/` reads a domain's reasons as types and nothing more.**
- **A domain's refusal reasons are a set the api sends, so their one home is the api, declared as enums there and generated for consumers**, per `docs/wiki/practices/architecture/data-exchange/generated-enums.md`.
- **A domain that refuses with reasons declares them in its `error-reasons.ts`, as an enum and a `<Domain>ErrorReasonCodes` record naming each reason's one parent**, and these enums are migration debt.
- **Such a domain joins `ErrorReason` and `ErrorReasonCodes` in `src/errors/codes.ts` and `ErrorReasonParents` in `src/reasons.ts`.**
- **No new `error-reasons.ts`, and no new reason enum, is added to the contract**: the package's ESLint configuration refuses an enum in a file its grandfather list does not name.
- **A new reason joins its domain's existing reason enum and record, in the change `docs/wiki/practices/workspaces/packages/api-contract/error-codes-and-reasons.md` names.**
- **A domain with no reason enum yet sends no reason until the reason enums move to the api.**

## `contracts/index.ts` Is the Shared Surface, Never a Domain
- **`src/contracts/index.ts` re-exports the modules every domain builds on and no domain itself.**
- **A domain is reached only by its own subpath.**

## A Domain Mirrors an API Domain
- **`src/contracts/<domain>/` takes the name of the api module it binds to (`services/api/src/<domain>`).**
- **Each such directory carries an `index.ts` that re-exports by name what the domain exposes, and beside it whatever modules the domain's contract needs.**
- **A domain's types are the `z.infer` of its schemas**, and where the schemas live is `docs/wiki/practices/code-quality/code-organization/modularization.md`.
- **The constants the api and a consumer both read go in the domain's `constants.ts`**, the fixed name for a module's fixed values.
- **Whatever else the contract needs is a hyphen-case module of its own in the domain directory, re-exported through `index.ts`, with its own spec**: a guard, or a schema factory more than one schema composes (the exception in `docs/wiki/practices/code-quality/code-organization/modularization.md` allows that factory beside `schemas.ts`).
- **An enum a schema validates against is imported from `src/generated/enums.ts`, never declared in the domain directory.**
- **A type the domain exports is `z.infer` of one of the domain's schemas, never declared beside it**, whichever module a schema sits in (`docs/wiki/practices/code-quality/typescript/type-coercion.md`).
- **A paged domain composes `PageSchema` from `../pagination` rather than restating the page shape.**

## Adding a Domain
- **Adding a domain takes five edits, in one change.**
- **Add `src/contracts/<domain>/index.ts` and the modules the contract needs**, its schemas placed as `docs/wiki/practices/code-quality/code-organization/modularization.md` says, plus whatever else it reads.
- **Add the `./contracts/<domain>` entry to the manifest's `exports`, in both formats.**
- **Add a spec per exported declaration under `tests/contracts/<domain>/`, importing through the domain's barrel**, since the package's coverage thresholds are 100 and a barrel no spec imports is uncovered.
- **Add the row for the subpath to `docs/wiki/reference/workspaces/packages/api-contract/subpaths.md`.**
- **When `api` imports the subpath, add its specifier to the resolve check at the foot of `services/api/Dockerfile`**, which fails the image build rather than the first request when a subpath its manifest names is missing from the shipped `dist/`.

## Applying the Convention
- **A domain that arrives takes a directory and a subpath of its own rather than joining `pagination`, the one shared contract today.**

Full rule: .rule-library/workspaces/packages/api-contract/layout.md
