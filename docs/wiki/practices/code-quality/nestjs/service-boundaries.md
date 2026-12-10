<!-- Rule-sync: 3c7939212d29 -->

# Service Boundaries

<!-- illustrative-names: @larder/api-contract @larder/lib -->

A service in a NestJS api (`services/api` today) answers an expected failed request with a result
carrying an `ApiError`, and each adapter over it (the controller for REST, the resolver for GraphQL)
sends that error on its own transport's wire. A "no" a consumer decides on is a `Refusal` value
instead, whose requirements are
[Refusals and Standard Errors](../../architecture/data-exchange/refusals-and-standard-errors.md).

## Content

A Nest service is a provider: a class the dependency injection container builds and hands to
whatever asks for it. Nothing in the framework makes a service an HTTP concern, and the resolver
that calls one is a provider in the same module as the controller that calls it. The line that
matters is not Nest against something else. It is the transport against the core, in the
ports-and-adapters sense: the service is the core, and each transport is an adapter over it.

A transport error names a transport's outcome. `NotFoundException` is imported from
`@nestjs/common`, but it is an `HttpException`: an HTTP 404 in class form. A service that throws one
has been shaped for its REST caller. The controller gets its status for free by letting the
exception escape, and the resolver has to catch it and translate, because the Nest GraphQL driver
reports an `HttpException` under a code no client branches on. The translation then lives in the
adapter that did not choose the vocabulary, as an `instanceof` over a caught `unknown` that the
compiler cannot hold to the service's signature.

```typescript
// Disallowed: the service speaks HTTP, so the resolver has to catch it and translate.
@Injectable()
export class SessionService {
  async endSession(roomName: string, caller: SessionCaller): Promise<void> {
    const room = await this.findOwnedOpenRoom(roomName, caller.userId);
    if (room === null) {
      throw new NotFoundException(`Session ${roomName} not found`);
    }
    /* ... */
  }
}
```

Answering `false` instead removes the transport and loses the failure. Each adapter then writes the
error out again, with its own message and its own status, so two descriptions of one failure drift
apart, and nothing in the signature names what the caller can be refused with:

```typescript
// Disallowed: a bare `false`, so the controller writes the failure's message and status itself, and
// every other adapter over the service has to write its own.
@Injectable()
export class SessionService {
  async endSession(roomName: string, caller: SessionCaller): Promise<boolean> {
    const room = await this.findOwnedOpenRoom(roomName, caller.userId);
    if (room === null) {
      return false;
    }
    /* ... */
    return true;
  }
}

@Controller('sessions')
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Delete(':roomName')
  async end(
    @Param('roomName') roomName: string,
    @CurrentCaller() caller: SessionCaller,
  ): Promise<void> {
    if (!(await this.sessions.endSession(roomName, caller))) {
      throw new NotFoundException(`Session ${roomName} not found`);
    }
  }
}
```

A service that answers with a result carries the failure as an `ApiError` both adapters build from,
each on its own wire:

```typescript
// Correct: the failure is an `ApiError` in the signature, and the service names no transport.
@Injectable()
export class SessionService {
  async endSession(
    roomName: string,
    caller: SessionCaller,
  ): Promise<ErrorResult<SessionErrorOf<StandardErrorCode.NotFound>>> {
    const room = await this.findOwnedOpenRoom(roomName, caller.userId);
    if (room === null) {
      return { error: ApiError.NotFound(`Session ${roomName} not found`) };
    }
    /* ... */
    return {};
  }
}

// Correct: the controller sends the service's error as a REST refusal.
@Controller('sessions')
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Delete(':roomName')
  async end(
    @Param('roomName') roomName: string,
    @CurrentCaller() caller: SessionCaller,
  ): Promise<void> {
    const ended = await this.sessions.endSession(roomName, caller);
    if (ended.error !== undefined) {
      throw ended.error.toRestError();
    }
  }
}

// Correct: the resolver sends the same error as a GraphQL error.
@Resolver()
export class SessionResolver {
  constructor(private readonly sessions: SessionService) {}

  @typedMutation(() => Boolean)
  async endSession(
    @Args('roomName') roomName: string,
    @CurrentCaller() caller: SessionCaller,
  ): Promise<boolean> {
    const ended = await this.sessions.endSession(roomName, caller);
    if (ended.error !== undefined) {
      throw ended.error.toGqlError();
    }
    return true;
  }
}
```

Nest's wiring stays: `@Injectable`, `Logger` and constructor injection are the same whoever calls
the service. Only the classes that name a transport's outcome leave it: the `HttpException` family,
the api's internal `GqlError` and `RestError`, and `GraphQLError`. This page argues what a change to
the layer has to hold to.

### What Belongs Here

This page sets how a service expresses an expected failure to its adapters, which code and reason
the error carries, when a module declares a class for it, and how each adapter builds its
transport's error.

### What Does Not

Four neighboring subjects are covered elsewhere:

| Not this                                        | It goes here instead                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Whether a failure elsewhere is a value or not   | [The Result Pattern](../error-handling/result-pattern.md)                                        |
| How an error class is shaped in general         | [Custom Errors](../error-handling/custom-errors.md)                                              |
| How a code or a reason is written and compared  | [API Error Codes and Reasons](../../workspaces/packages/api-contract/error-codes-and-reasons.md) |
| Keeping the REST and GraphQL surfaces at parity | [API Surfaces](./api-surfaces.md)                                                                |

## What the Service Returns

The api has two concepts and no third:

- **`ApiError<C>`** is a failed request: one concrete class, built only by a factory per standard
  code (`ApiError.NotFound(message?, { details, cause })`), carrying `code` and `details` and never
  a `reason`.
- **`Refusal<Code, Properties>`** is an answer of no, a value and never an `Error`.

Each renders itself for an adapter with `toRestError()`, `toGqlError()` and `toStreamError()`, and a
refusal renders under its reason's parent standard code with `reason` set to its own code. A method
that can refuse returns `RefusableResult<Data, Returned, Failure>`, which is
`{ data } | { error } | { refusal }`, and a stream that can refuse ends with an event carrying
`refusal`. An adapter checks the `refusal` arm before the `error` arm, because a result carries one
arm and a branch on `error` alone would read the refusal as success.

A method whose failure an adapter turns into a transport error returns a result, however many
meanings the failure has: a `ResultOrError` where success carries a value, and an `ErrorResult`
where it carries none, both from `@larder/lib/types`.
[The Result Pattern](../error-handling/result-pattern.md) answers a single-meaning absence with
`null` elsewhere, and a service's result is the case it names as the exception: the absence here is
not handled by its caller but re-described by two of them, and the result is what keeps the
description in one place.

A string outcome is the same failure in disguise. A webhook ingest answering
`'accepted' | 'invalid-signature'` leaves the controller to decide that the second means a 400 and
to write the message for it, which is the re-description a result exists to prevent, so the ingest
answers with an `ApiError` under `BadRequest` instead:

```typescript
// Disallowed: the outcome is a string, so the controller decides that the second member means a 400
// and writes the message for it.
@Injectable()
export class BillingWebhookService {
  ingest(payload: string, signature: string): 'accepted' | 'invalid-signature' {
    if (!this.verify(payload, signature)) {
      return 'invalid-signature';
    }
    /* ... */
    return 'accepted';
  }
}

// Correct: the failure is an `ApiError`, so the controller sends the 400 its code decides, with the
// message the service wrote.
@Injectable()
export class BillingWebhookService {
  ingest(payload: string, signature: string): ErrorResult<ApiError<StandardErrorCode.BadRequest>> {
    if (!this.verify(payload, signature)) {
      return {
        error: ApiError.BadRequest('The webhook signature does not match the payload'),
      };
    }
    /* ... */
    return {};
  }
}
```

A `null` a surface returns to its client as data is a different thing. When a caller with no live
session asks for it, a nullable GraphQL field answering `null` gives an answer rather than a
failure, so the `null` stays.

A defect is neither a result nor an answer. It still throws a plain `Error` or `TypeError`, since
nothing should handle it and neither adapter maps it.

## Every Error Carries a Standard Code

A code is only as useful as the number of consumers that can read it. A module enum valued as
`PERSONA_NOT_RESUMABLE` is a code no client declares, so every client either drops it or treats it
as an unknown failure, and the one fact every consumer could act on (that the caller was refused
rather than that something broke) is lost with it. So an `ApiError`'s code is always a
`StandardRefusalCode`: one of the refusal members of `StandardErrorCode` that `StandardRefusalCodes`
lists in `@larder/api-contract/errors`, read the same way by both clients.

```typescript
// Disallowed: the service refuses under a module enum no client parses, so every consumer reads
// the refusal as unknown.
export enum PersonaErrorCode {
  NotResumable = 'PERSONA_NOT_RESUMABLE',
}

@Injectable()
export class PersonaService {
  checkResumable(persona: Persona): ErrorResult<PersonaError> {
    if (persona.type === PersonaType.Assistant) {
      return { error: new PersonaError(PersonaErrorCode.NotResumable) };
    }
    return {};
  }
}

// Correct: the same refusal under the code every client reads, with the sentence a log needs.
@Injectable()
export class PersonaService {
  checkResumable(persona: Persona): ErrorResult<ApiError<StandardErrorCode.Forbidden>> {
    if (persona.type === PersonaType.Assistant) {
      return {
        error: ApiError.Forbidden('A conversation with the assistant is not resumable'),
      };
    }
    return {};
  }
}
```

The code also decides the status a REST error is sent under, from `StandardCodeDefinitions`, which
is why nothing a module declares names a status of its own.

### A Reason Exists Only Where a Consumer Branches on It

Some answers are not handled generically. The kitchen renders a paywall for a subscription the
caller lacks and asks for the recordings again when they do not sound like one voice, and both
branch on something more specific than `FORBIDDEN` or `BAD_USER_INPUT`. That something is a
**reason**: a domain's own code, whose parent is the standard code a client falls back to. A service
returns such an answer as a `Refusal` value in its result's `refusal` arm, never as an error
carrying the reason, and
[Refusals and Standard Errors](../../architecture/data-exchange/refusals-and-standard-errors.md)
holds the requirements for it.

The service builds the refusal complete, with `Refusal.of(code, { message, details, properties })`,
so a transport that throws it has the message and details to send. Where several call sites build
the same refusal, the module keeps a small builder function for it, such as
`itemDiscontinuedRefusalOf`.

A reason earns its place only where a named consumer branches on it. Minted for a refusal nobody
branches on, it is a value every client has to declare, every map has to hold and nothing reads.
Each reason has exactly one parent, declared beside it in its domain's contract folder before any
error carries it, because a client reading a reason has to know which code to fall back to without
being told, and two parents would make that answer depend on which transport it came over. A reason
an error carries before its declaration lands is one no client can decode yet.

```typescript
// Correct: a reason the storefront's cart branches on to offer a replacement, declared with its
// parent in the order contract and returned as a refusal.
@Injectable()
export class ItemAccessService {
  checkItem(item: Item): RefusableResult<Item, Refusal<OrderErrorReason.ItemDiscontinued>> {
    if (item.isDiscontinued) {
      return { refusal: Refusal.of(OrderErrorReason.ItemDiscontinued) };
    }
    return { data: item };
  }
}

// Disallowed: a reason minted for a refusal nobody branches on, which every client then has to
// declare and nothing reads, because every consumer of an order handles not-found the same way.
@Injectable()
export class OrderService {
  async find(
    orderId: string,
  ): Promise<RefusableResult<Order, Refusal<OrderErrorReason.OrderMissing>>> {
    const order = await this.orders.findOneBy({ id: orderId });
    if (order === null) {
      return { refusal: Refusal.of(OrderErrorReason.OrderMissing) };
    }
    return { data: order };
  }
}
```

Where a reason is declared and which registries it joins are owned by
`docs/wiki/practices/workspaces/packages/api-contract/error-codes-and-reasons.md`. A case that
changes only the message is the `message` of the error rather than a reason, and no class extending
`ApiError` names a member `reason` either: the name reads as the wire's, and a reader would go
looking for a contract that does not exist.

## A Class Exists Only for Typed Data a Reader Uses

Most errors carry a sentence and nothing else, and a class per error made each of them a file and an
entry in a module map that nobody read. `ApiError` removes that cost: it has a static factory for
every refusal code, so a service failing with a sentence nobody branches on writes one expression.

```typescript
// Disallowed: a class for an error whose message is all anyone reads.
export class SessionRevokeConflictError extends ApiError<StandardErrorCode.Conflict> {
  constructor() {
    super(StandardErrorCode.Conflict, { message: 'The current session cannot be revoked' });
  }
}

@Injectable()
export class AccountSignInService {
  revokeSession(sessionId: string, caller: SessionCaller): ErrorResult<SessionRevokeConflictError> {
    if (sessionId === caller.sessionId) {
      return { error: new SessionRevokeConflictError() };
    }
    /* ... */
    return {};
  }
}

// Correct: the factory for the code, because nothing reads the refusal but its message.
@Injectable()
export class AccountSignInService {
  revokeSession(
    sessionId: string,
    caller: SessionCaller,
  ): ErrorResult<ApiError<StandardErrorCode.Conflict>> {
    if (sessionId === caller.sessionId) {
      return { error: ApiError.Conflict('The current session cannot be revoked') };
    }
    /* ... */
    return {};
  }
}
```

The same error serves an adapter refusing on its own account. A resolver whose service answered a
lookup with an honest `null` decides that the field it resolves cannot be answered, and the refusal
is the resolver's to send, through `toGqlError()`, on its own wire. Built one layer down, the same
expression would make the service a GraphQL service, and the controller over it would be back to
catching and translating:

```typescript
// Correct: the service answers a miss with an honest `null`, and the resolver refuses on its own
// account and sends the refusal as a GraphQL error.
@Injectable()
export class AgentService {
  constructor(@InjectRepository(Agent) private readonly agents: Repository<Agent>) {}

  findById(agentId: string): Promise<null | Agent> {
    return this.agents.findOneBy({ id: agentId });
  }
}

@Resolver(() => Agent)
export class AgentResolver {
  constructor(private readonly agents: AgentService) {}

  @typedQuery(() => Agent)
  async agent(@Args('agentId') agentId: string): Promise<Agent> {
    const agent = await this.agents.findById(agentId);
    if (agent === null) {
      throw ApiError.NotFound('Agent not found').toGqlError();
    }
    return agent;
  }
}

// Disallowed: the service builds the GraphQL error, so it now speaks one transport, and a
// controller over it would have to catch the error and translate.
@Injectable()
export class AgentService {
  constructor(@InjectRepository(Agent) private readonly agents: Repository<Agent>) {}

  async findById(agentId: string): Promise<Agent> {
    const agent = await this.agents.findOneBy({ id: agentId });
    if (agent === null) {
      throw ApiError.NotFound('Agent not found').toGqlError();
    }
    return agent;
  }
}

@Resolver(() => Agent)
export class AgentResolver {
  constructor(private readonly agents: AgentService) {}

  @typedQuery(() => Agent)
  agent(@Args('agentId') agentId: string): Promise<Agent> {
    return this.agents.findById(agentId);
  }
}
```

A module declares a class extending `ApiError<C>` where a reader uses typed data the error carries:
the rule an article write broke, which the caller reads to decide what to correct. `C` is the one
standard code the class carries, and the class supplies it to `super` itself, so its callers never
repeat the one value it can hold. The data a reader uses is a `public readonly` member, and no
member is named `reason`. What reaches a client is the `details` the class passes to `super`, never
every option it was built from: the options are everything the server needed to build the error, and
the details are the part a client is meant to read. Spreading the options into `details` would make
every option public API, including the ones added later for the server's own use, with nobody
deciding they should be.

```typescript
// Correct: the class carries the data its callers read and supplies its own code.
export class OrderLimitError extends ApiError<StandardErrorCode.BadUserInput> {
  public readonly rule: OrderLimitRule;

  constructor(rule: OrderLimitRule, options: { readonly cause?: unknown } = {}) {
    super(StandardErrorCode.BadUserInput, { ...options, message: OrderLimitMessages[rule] });
    this.rule = rule;
  }
}

// Disallowed: the member is named `reason`, and the constructor takes the code, so every caller
// repeats the one value the class can hold.
export class OrderLimitError extends ApiError<StandardErrorCode.BadUserInput> {
  public readonly reason: OrderLimitRule;

  constructor(code: StandardErrorCode.BadUserInput, reason: OrderLimitRule) {
    super(code, { message: OrderLimitMessages[reason] });
    this.reason = reason;
  }
}
```

The base names the error after its subclass and forwards `cause` as
[Surfacing](../error-handling/surfacing.md) requires, and its `toJSON()` serializes the code, the
details, the message and the name, so a logged error carries what a client would receive.

## A Module Maps Each Key to Its Error Once

A module maps each standard code it answers with to the error that carries it, in one interface, and
derives from that map both the set of its keys and a type naming the errors for any subset, so a
method's result names exactly the failures it returns:

```typescript
// Correct: the one map, and a signature that narrows through it.
interface SessionErrorsByKey {
  readonly [StandardErrorCode.Forbidden]: ApiError<StandardErrorCode.Forbidden>;
  readonly [StandardErrorCode.NotFound]: ApiError<StandardErrorCode.NotFound>;
}

export type SessionErrorKey = keyof SessionErrorsByKey;

export type SessionErrorOf<K extends SessionErrorKey = SessionErrorKey> = SessionErrorsByKey[K];

@Injectable()
export class SessionService {
  async resumeSession(
    roomName: string,
  ): Promise<ErrorResult<SessionErrorOf<StandardErrorCode.NotFound>>> {
    /* ... */
  }
}

// Disallowed: each signature spells its errors out by hand, so a code added to the module's answers
// leaves every signature naming the old set to be found and fixed one at a time.
@Injectable()
export class SessionService {
  async resumeSession(
    roomName: string,
  ): Promise<ErrorResult<ApiError<StandardErrorCode.NotFound>>> {
    /* ... */
  }
}
```

The map is what makes a narrowed result usable. A method names the keys it returns, and
`SessionErrorOf<A | B>` resolves to the union of those two errors, so a consumer that needs to tell
them apart narrows on `code`. A refusal is not in the map, because it is no error: it travels in the
result's own `refusal` arm.

## Only `ApiError` and `Refusal` Build a Transport's Error

`toGqlError()`, `toRestError()` and `toStreamError()` live on `ApiError` and on `Refusal`, written
once each. Each puts the code and the details on its own wire (GraphQL extensions, a REST body under
the code's status, a stream's error frame), a refusal adds its reason under its parent code, and an
adapter throws or sends what it returns. No module writes a mapping of its own, and none has a
builder to keep in step with its errors.

`GqlError` and `RestError` are the base's internals rather than a second way in. A module that built
one by hand would be the one place the wire shape could disagree with every other refusal, so the
`no-restricted-imports` entry in `services/api/eslint.config.mjs` refuses a deep import of either
from any file outside `services/api/src/errors`:

```typescript
// Disallowed: a hand-built transport error, which the lint entry refuses and no client can rely on.
import { GqlError } from '../../errors/gql-error';

@Resolver(() => Agent)
export class AgentResolver {
  @typedQuery(() => Agent)
  async agent(@Args('agentId') agentId: string): Promise<Agent> {
    /* ... */
    throw new GqlError('Agent not found', { code: StandardErrorCode.NotFound, extensions: {} });
  }
}

// Correct: the failure is an `ApiError`, and it builds what the resolver throws.
@Resolver(() => Agent)
export class AgentResolver {
  @typedQuery(() => Agent)
  async agent(@Args('agentId') agentId: string): Promise<Agent> {
    /* ... */
    throw ApiError.NotFound('Agent not found').toGqlError();
  }
}
```

The shared layer stays free of the modules as well: `ApiError` reads only its own members, and
`Refusal` reads only its own members and the contract's `ErrorReasonParents`, so
`services/api/src/errors` depends on no module that depends on it.

The cost is the axis a new transport arrives on. A fourth transport is one more method on `ApiError`
and on `Refusal` and nothing in any module, because the wire follows from the code. Errors are added
far more often than transports, so the building is kept where the infrequent change lands.

An adapter never catches a service call to translate what it threw. What it catches arrives as
`unknown`, and the `instanceof` that picks a transport's class out of it is a guess about the
service the compiler cannot check. The service can start throwing something else tomorrow, and the
resolver's catch goes on compiling and stops matching:

```typescript
// Disallowed: the resolver catches what the service threw and guesses at its class.
@Resolver()
export class SessionResolver {
  constructor(private readonly sessions: SessionService) {}

  @typedMutation(() => Boolean)
  async endSession(@Args('roomName') roomName: string): Promise<boolean> {
    try {
      await this.sessions.endSession(roomName);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw ApiError.NotFound(error.message).toGqlError();
      }
      throw error;
    }
    return true;
  }
}

// Correct: the result names the failure, and the resolver reads it with no catch at all.
@Resolver()
export class SessionResolver {
  constructor(private readonly sessions: SessionService) {}

  @typedMutation(() => Boolean)
  async endSession(@Args('roomName') roomName: string): Promise<boolean> {
    const ended = await this.sessions.endSession(roomName);
    if (ended.error !== undefined) {
      throw ended.error.toGqlError();
    }
    return true;
  }
}
```

## A Dependency's Transport Error Passes Through

A service whose dependency still throws a transport error lets it pass. Catching it to translate
would move the transport knowledge into the caller rather than remove it, and the conversion belongs
to the change that edits the dependency, together with that dependency's own adapters.

```typescript
// src/larder/services/item-lookup.service.ts — invented, declared here for the example, and not
// yet converted.
@Injectable()
export class ItemLookupService {
  /**
   * Loads an item by id.
   *
   * @throws {NotFoundException} When no item has the id.
   */
  async require(itemId: string): Promise<Item> {
    /* ... */
  }
}
```

```typescript
// Correct: the dependency's exception passes through, and the service's own refusals are results.
@Injectable()
export class ShareService {
  constructor(private readonly larder: ItemLookupService) {}

  async shareItem(
    itemId: string,
  ): Promise<ResultOrError<Share, ApiError<StandardErrorCode.Forbidden>>> {
    const item = await this.larder.require(itemId);
    if (!item.isShareable) {
      return { error: ApiError.Forbidden('This item cannot be shared') };
    }
    /* ... */
  }
}

// Disallowed: the service catches the dependency's HTTP exception to translate it, so the transport
// knowledge moved here rather than leaving the dependency.
@Injectable()
export class ShareService {
  constructor(private readonly larder: ItemLookupService) {}

  async shareItem(
    itemId: string,
  ): Promise<ResultOrError<Share, ApiError<StandardErrorCode.NotFound>>> {
    try {
      await this.larder.require(itemId);
    } catch (error) {
      if (error instanceof NotFoundException) {
        return { error: ApiError.NotFound(error.message) };
      }
      throw error;
    }
    /* ... */
  }
}
```

## Applying the Convention

This governs new services and service methods already being edited. It does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it. A service that throws a transport error, or answers a
mapped failure with a `boolean`, a `null` or a string outcome, is migration debt, converted when a
change already edits it, together with the adapters that call it, and never swept as a side effect
of unrelated work. A service that still returns an error carrying a `reason` is migration debt in
the same way, converted to a returned `Refusal` when a change already edits it.
