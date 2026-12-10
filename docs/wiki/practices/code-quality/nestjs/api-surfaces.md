<!-- Rule-sync: 7ce19283b81f -->

# API Surfaces

This page sets which of a NestJS api's two public surfaces is designed first, and what the other one
owes it.

## Content

`services/api`, the NestJS api this repository runs today, exposes nearly every feature twice: its
`@Query` and `@Mutation` operations and its REST route handlers each number in the hundreds, and the
two counts nearly match. The pairing is not an accident of history or a migration caught halfway; it
is deliberate, and `docs/wiki/reference/workspaces/services/api/index.md` records it: Apollo GraphQL
is the primary API surface, and REST controllers with full Swagger documentation exist so that every
feature is reachable both ways.

This page fixes the ordering that keeps the pair honest. Two surfaces with no stated primacy drift:
a field lands on one, a filter argument on the other, and a client discovers the gap before a test
does.

### What Belongs Here

This page sets which surface leads, what parity means in practice, and which routes legitimately
have no counterpart. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside
it.

### What Does Not

Four neighboring subjects are covered elsewhere:

- **How a field that costs work to compute reaches each surface**:
  [Costly Fields](./costly-fields.md)
- **How a module folder, its services and its providers are laid out**:
  [code-organization/](../code-organization/index.md)
- **How a service expresses a failure to the adapters over it**:
  [Service Boundaries](./service-boundaries.md)
- **The database seam beneath the services**:
  [the api reference](../../../reference/workspaces/services/api/index.md)

## GraphQL Leads; REST Mirrors

Author the resolver first. The controller then mirrors it by delegating to the same service and
projecting the fields both surfaces carry through the same mapper, so the two surfaces cannot form
separate opinions about what a feature returns:

```typescript
// Correct: the resolver is authored first, and the controller is parity for it — same service, same
// projection.
@Resolver(() => ConversationView)
export class ConversationHistoryResolver {
  constructor(private readonly conversations: ConversationService) {}

  @typedQuery(() => [ConversationView])
  myConversations(@CurrentUser() user: User): Promise<ConversationView[]> {
    return this.conversations.listFor(user.id);
  }
}

@Controller('conversations')
export class ConversationHistoryController {
  constructor(private readonly conversations: ConversationService) {}

  /**
   * Lists the caller's conversations, newest first.
   *
   * REST parity for the `myConversations` query on {@link ConversationHistoryResolver}.
   */
  @Get()
  list(@CurrentUser() user: User): Promise<ConversationView[]> {
    return this.conversations.listFor(user.id);
  }
}

// Disallowed: the controller queries and projects on its own, so the REST answer drifts from the
// GraphQL one the first time either changes.
@Controller('conversations')
export class ConversationHistoryController {
  constructor(@InjectRepository(Conversation) private readonly rows: Repository<Conversation>) {}

  @Get()
  async list(@CurrentUser() user: User): Promise<ConversationSummary[]> {
    const conversations = await this.rows.find({ where: { userId: user.id } });
    return conversations.map(conversation => ({ id: conversation.id, title: conversation.title }));
  }
}
```

Shared projection is what makes parity a property of the code rather than a promise in a review. A
controller that queries on its own is correct on the day it is written, because its author copied
the resolver's answer; the next field added to `ConversationView` reaches GraphQL and never reaches
REST, and nothing compares the two.

A feature added to one surface alone is not half-done, it is a defect with a delay on it. The gap
surfaces as a client integration failing against the surface nobody extended.

Parity is a property of the data, not of one type. Both surfaces answer the same data from the same
service, and they need not share one transfer object: a field GraphQL resolves only when a query
selects it sits on the REST response type and stays off the GraphQL object type's own projection, as
[Costly Fields](./costly-fields.md) sets out.

## The Schema Is Code-First

The schema is generated from decorators, not authored:

```typescript
@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({ autoSchemaFile: true, driver: ApolloDriver }),
  ],
})
export class AppModule {}
```

The api's root module carries that registration, and the types come from `@ObjectType` declarations
across the feature modules. There are no `.graphql` or `.gql` files anywhere in the workspace, and
no `typePaths` or `typeDefs` configuration. Never hand-author SDL and never introduce a schema file:
the decorators are the source, and a checked-in schema would immediately become a second copy that
drifts.

## What REST Owns Alone

Some routes are not a query or a mutation in any meaningful sense, and they need no counterpart:

- **Webhook and event ingress**: the routes under `events/*`, such as billing, importer, invitation,
  trial and article vectorization callbacks, whose shape the sender dictates
- **The health route**: `GET /`
- **Auth callbacks**: the routes under `auth`
- **Server-sent event streams**: served by the REST controllers alone
- **Byte-serving routes**: portraits, photos and other responses that are not JSON

Everything else has both.

## A Costly Field Resolves on Selection

A field that costs work to compute beyond its row is resolved on selection in GraphQL and always
carried by its REST twin, as [Costly Fields](./costly-fields.md) sets out.

## A Response Is Never `data` or `errors`

The GraphQL specification allows `errors` to arrive beside non-null `data`. A partial result is an
ordinary response rather than a contradiction: a resolver deep in the tree can fail while everything
around it resolves, and the server is entitled to send both halves.

A type modelling the two as alternatives therefore describes a shape the protocol does not produce,
and it fails in both directions at once. It forces every caller into a branch the server is free
never to take, and it leaves the case the server does send — data _and_ errors — matching no arm at
all:

```typescript
// Disallowed: a partial result matches neither member, so the caller's exhaustive handling of this
// union is exhaustive over a set the protocol does not use.
type Response<T> = { data: T } | { errors: readonly GraphQLError[] };

// Correct: both members are present together, and the caller is the one that decides what their
// combination means.
interface Response<T> {
  readonly data: null | T;
  readonly errors?: readonly GraphQLError[];
}
```

The decision the alternatives were reaching for is real: whether a caller accepts data that arrived
with errors. It belongs in the transform that reads the response rather than in the response type.
Whether a missing field is fatal depends on which field it is, which the type cannot know and the
caller can; put it in the type and it is made once, for every caller, by omission.

## A REST Route That Answers With Data Answers With a JSON Object

A GraphQL field can be `null` inside `data`, and the envelope still arrives. A REST handler has no
envelope: Nest's Express adapter sends no body at all when a handler returns `null` or `undefined`,
so a handler typed `Promise<null | T>` answers an object on one call and an empty 200 on the next.
The client reading it cannot tell that empty 200 apart from a void route or a broken one, and
mapping it to `null` would guess for all three. So a REST route that answers with data answers with
a JSON object on every success, and a "nothing here" answer is a keyed field inside it, or a domain
error with a code:

```typescript
// Disallowed: Nest sends an empty 200 for the null case, which no client can tell from a broken
// route.
@Controller('me')
export class MeController {
  constructor(private readonly sessions: SessionService) {}

  @Get('sessions/active')
  activeSession(@CurrentUser() user: AuthenticatedUser): Promise<null | SessionResponse> {
    return this.sessions.findActive(user.id);
  }
}

// Correct: the absence is a value inside an object, so every 2xx carries a JSON body.
@Controller('me')
export class MeController {
  constructor(private readonly sessions: SessionService) {}

  @Get('sessions/active')
  async activeSession(@CurrentUser() user: AuthenticatedUser): Promise<ActiveSessionResponse> {
    return { session: await this.sessions.findActive(user.id) };
  }
}
```

The REST client holds the other side of the JSON-object rule. A read under `json: true`, the
default, treats an empty successful body as malformed rather than as `null`, so a route that broke
the rule fails loudly at the first read rather than rendering an empty state. A route that only ever
answers with nothing (a `@HttpCode(204)`, a handler typed `Promise<void>`) is the one exception, and
its client reads it with `json: false`, which never reads a successful body. A handler typed
`Promise<null | T>` is the form this replaces.
