<!-- Generated from .rule-library/code-quality/nestjs/api-surfaces.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7ce19283b81f -->

# API Surfaces

A NestJS api in this repository (`services/api` today) exposes nearly every feature twice: a
code-first GraphQL schema and a REST controller documented with Swagger.

The schema is code-first, declared by `@ObjectType` decorators under
`GraphQLModule.forRoot<ApolloDriverConfig>({ autoSchemaFile: true })`. Never hand-author SDL, and
never introduce a `.graphql` file or a `typePaths` setting.

REST is the only surface for the routes that are not a query or a mutation, and those need no
GraphQL counterpart:

- **GraphQL is the primary surface.**
- **REST mirrors it at parity.**
- **Parity is the same data from the same service, never one shared transfer object.**
- **A feature lands on both surfaces**, except the routes REST owns alone, below.
- **Webhook and event ingress under `events/*` is REST only.**
- **The health route is REST only.**
- **Auth callbacks are REST only.**
- **SSE streams are REST only.**
- **Routes that serve bytes rather than JSON are REST only.**

## A Costly Field Resolves on Selection
- **A field that costs work to compute beyond its row follows `docs/wiki/practices/code-quality/nestjs/costly-fields.md` on both surfaces.**

## A Response Is Never `data` or `errors`
- **Never type a response as `data` or `errors` alternatives.**
- **Both members are present together, and the transform that reads the response decides what a partial result means, never the response type.**

## A REST Route That Answers With Data Answers With a JSON Object
- **A REST handler that answers with data returns a JSON object on every success, never `null` or `undefined`, because Nest's Express adapter sends no body for either.**
- **A handler is never typed `Promise<null | T>`.**
- **A "nothing here" answer is a keyed field inside the object, or a domain error with a code.**
- **A route that only ever answers with nothing (a `@HttpCode(204)`, a handler typed `Promise<void>`) is the one exception, and its client reads it with `json: false`.**

Full rule: .rule-library/code-quality/nestjs/api-surfaces.md
