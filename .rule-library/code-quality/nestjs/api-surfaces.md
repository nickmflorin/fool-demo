---
description:
  'GraphQL is the primary api surface and REST mirrors it at parity; author the resolver first'
paths:
  - 'services/api/src/**/*.<typescript-non-jsx>'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.nestjs', 'correctness.contract']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/nestjs/api-surfaces.md -->

# API Surfaces

A NestJS api in this repository (`services/api` today) exposes nearly every feature twice: a
code-first GraphQL schema and a REST controller documented with Swagger.

- **GraphQL is the primary surface.** Author the resolver first.
- **REST mirrors it at parity.** The controller delegates to the same service and projects through
  the same mapper as the resolver for the fields both surfaces carry, and is never designed
  independently.
- **Parity is the same data from the same service, never one shared transfer object.** A field
  GraphQL resolves on selection, per `docs/wiki/practices/code-quality/nestjs/costly-fields.md`,
  sits on the REST response type and not on the GraphQL object type's own projection.
- **A feature lands on both surfaces**, except the routes REST owns alone, below.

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

The schema is code-first, declared by `@ObjectType` decorators under
`GraphQLModule.forRoot<ApolloDriverConfig>({ autoSchemaFile: true })`. Never hand-author SDL, and
never introduce a `.graphql` file or a `typePaths` setting.

REST is the only surface for the routes that are not a query or a mutation, and those need no
GraphQL counterpart:

- **Webhook and event ingress under `events/*` is REST only.**
- **The health route is REST only.**
- **Auth callbacks are REST only.**
- **SSE streams are REST only.**
- **Routes that serve bytes rather than JSON are REST only.**

## A Costly Field Resolves on Selection

- **A field that costs work to compute beyond its row follows
  `docs/wiki/practices/code-quality/nestjs/costly-fields.md` on both surfaces.**

## A Response Is Never `data` or `errors`

- The specification allows `errors` beside non-null `data`, so a partial result is an ordinary
  response.
- **Never type a response as `data` or `errors` alternatives.**
- **Both members are present together, and the transform that reads the response decides what a
  partial result means, never the response type.**

```typescript
// Disallowed: the union says a response carries one or the other, and a partial result matches
// neither arm.
type Response<T> = { data: T } | { errors: readonly GraphQLError[] };

// Correct: both members are present together, and the caller decides what a partial result means.
interface Response<T> {
  readonly data: null | T;
  readonly errors?: readonly GraphQLError[];
}
```

## A REST Route That Answers With Data Answers With a JSON Object

- **A REST handler that answers with data returns a JSON object on every success, never `null` or
  `undefined`, because Nest's Express adapter sends no body for either.**
- **A handler is never typed `Promise<null | T>`.**
- **A "nothing here" answer is a keyed field inside the object, or a domain error with a code.**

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

- **A route that only ever answers with nothing (a `@HttpCode(204)`, a handler typed
  `Promise<void>`) is the one exception, and its client reads it with `json: false`.**
