---
description:
  'A service answers each expected failed request with a result carrying an ApiError under a
  standard code, and an answer a consumer branches on with a Refusal value; each adapter sends the
  error on its own wire'
paths:
  - 'services/api/src/**/*.<typescript-non-jsx>'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'tool'
    by: ['eslint:no-restricted-imports']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.contract', 'correctness.errors', 'architecture.nestjs']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/nestjs/service-boundaries.md -->

# Service Boundaries

<!-- illustrative-names: @larder/api-contract @larder/lib -->

<!-- illustrative-paths: docs/wiki/reference/workspaces/services/api/error-architecture.md -->

A service in a NestJS api (`services/api` today) answers an expected failed request with a result
carrying an `ApiError`, never with a transport error, and answers a "no" a consumer decides on with
a `Refusal` value, whose requirements are
`.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`'s.

- **The api has two concepts and no third.** `ApiError<C>` is a failed request: one concrete class,
  built only by a factory per standard code (`ApiError.NotFound(message?, { details, cause })`),
  carrying `code` and `details` and never a `reason`. `Refusal<Code, Properties>` is an answer of
  no, a value and never an `Error`.
- **The service names no transport.** It does not know which adapter is calling.
- **Each adapter sends the service's error on its own wire**: `error.toRestError()` in the
  controller, `error.toGqlError()` in the resolver, and `error.toStreamError()` for a stream's error
  frame.
- **A refusal renders its own transport forms the same way**, with `refusal.toRestError()`,
  `refusal.toGqlError()` and `refusal.toStreamError()`, each under the reason's parent standard code
  with `reason` set to the refusal's code.
- **A service method that can refuse returns `RefusableResult<Data, Returned, Failure>`**, which is
  `{ data } | { error } | { refusal }`, and a stream that can refuse ends with an event carrying
  `refusal`.
- **An adapter checks the `refusal` arm before the `error` arm.**
- **A transport error is any error naming a transport's outcome**: Nest's `HttpException` family
  (`NotFoundException`, `ForbiddenException`, `BadRequestException` and the rest), the api's
  internal `GqlError` and `RestError`, and `GraphQLError`.
- **Nest's wiring stays**: `@Injectable`, `Logger` and constructor injection.

How the layer is built is `docs/wiki/reference/workspaces/services/api/error-architecture.md`.

## The Service Answers With a Result, the Adapter Builds Its Error

```typescript
// Disallowed: the service throws an HTTP status, so the resolver has to catch it and translate.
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

// Disallowed: a bare `false`, so each adapter describes the failure again, in its own words.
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
```

- **Each adapter builds its own wire's error from the one the service returned, and no adapter
  writes the failure out again.**

```typescript
// Disallowed: over the `false` service, each adapter writes its own message and status for the
// same failure, so the two descriptions drift apart.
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

// Correct: the controller sends the service's error as a REST error.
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

- **A method whose failure an adapter turns into a transport error returns a result**, however many
  meanings the failure has: a `ResultOrError` where success carries a value, and an `ErrorResult`
  where it carries none, both from `@larder/lib/types`.
- **A string outcome such as `'accepted' | 'invalid-signature'` that an adapter turns into a status
  is the same failure in disguise**, and is a result carrying an `ApiError` instead.
- **A `null` a surface returns to its client as data (a nullable GraphQL field) is an answer rather
  than a failure**, and stays `null`.
- **A defect still throws a plain `Error` or `TypeError`**, and neither adapter maps it.

## Every Error Carries a Standard Code

- **An `ApiError`'s code is a `StandardRefusalCode`**, one of the refusal members of
  `StandardErrorCode` that `StandardRefusalCodes` lists in `@larder/api-contract/errors`, and never
  a code a module declares for itself.
- **The code decides the status a REST error is sent under, so nothing a module declares names a
  status.**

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

### A Reason Exists Only Where a Consumer Branches on It

- **A reason exists only where a named consumer renders something of its own for it**, such as a
  paywall or a re-recording prompt, and the service returns that answer as a `Refusal` value, built
  complete (its `message`, `details` and `properties` included) with `Refusal.of(code, { ... })`,
  never as an error carrying the reason.
- **A module keeps a small builder function where several call sites build the same refusal**, such
  as `itemDiscontinuedRefusalOf`.

Where a reason is declared and which registries it joins are owned by
`docs/wiki/practices/workspaces/packages/api-contract/error-codes-and-reasons.md`. A reason's status
is its parent's.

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

- **A case that changes only the message is the `message` of the error, never a reason**, and no
  class extending `ApiError` names a member `reason`.

## A Class Exists Only for Typed Data a Reader Uses

- **An error carrying nothing beyond a message and details is an `ApiError`**, built through the
  factory named for its code, in a service and in an adapter alike.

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

- **An adapter refusing on its own account (a lookup its service answered with a `null` that is an
  honest miss) builds the same error and sends it on its own wire.**
- **The service stays transport-free.**

```typescript
// Correct: the resolver refuses on its own account and sends the error as a GraphQL error.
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
  async findById(agentId: string): Promise<Agent> {
    const agent = await this.agents.findOneBy({ id: agentId });
    if (agent === null) {
      throw ApiError.NotFound('Agent not found').toGqlError();
    }
    return agent;
  }
}
```

- **A module declares a class extending `ApiError<C>` only where a reader uses typed data the error
  carries**, such as the rule a refused write broke.
- **The class is typed by its one code and supplies that code to `super`**, so its callers never
  repeat it.
- **The data a consumer reads is a `public readonly` member of the class, and no member is named
  `reason`**, which reads as the wire's.
- **What a client receives is the `details` the class passes to `super`**, never every option it was
  built from.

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

## A Module Maps Each Key to Its Error Once

- **A module maps each standard code it answers with to the error that carries it, in one interface,
  and derives from that map both the set of its keys and a type naming the errors for any subset**,
  so a method's result names exactly the failures it returns.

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

## Only `ApiError` and `Refusal` Build a Transport's Error

- **`toGqlError()`, `toRestError()` and `toStreamError()` live on `ApiError` and on `Refusal`, and
  an adapter throws or sends what they return.**
- **`GqlError` and `RestError` are internal to `services/api/src/errors`**, and the
  `no-restricted-imports` entry in `services/api/eslint.config.mjs` refuses a deep import of
  `errors/gql-error` or `errors/rest-error` from any file outside that folder.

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

- **`services/api/src/errors` knows no module's errors**: `ApiError` reads only its own members, and
  `Refusal` reads only its own members and the contract's `ErrorReasonParents`.
- **An adapter never catches a service call to translate what it threw.**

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

- **A service whose dependency still throws a transport error lets it pass rather than catching it
  to translate.**
- **Converting the dependency belongs to the change that edits it**, together with its own adapters.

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

- **A service that throws a transport error, or answers a mapped failure with a `boolean`, a `null`
  or a string outcome, is converted when a change already edits it**, together with the adapters
  that call it.
- **A service that still returns an error carrying a `reason` is migration debt, converted to a
  returned `Refusal` when a change already edits it.**
