<!-- Rule-sync: 18304dd84290 -->

# The Result Pattern

<!-- illustrative-names: @larder/lib -->

An expected failure is part of the return type. A function whose contract admits one returns a
discriminated union of the data and the error, so the consumer has to narrow before it can use
either, and an unexpected error is rethrown rather than returned.

## Content

A `catch` receives `unknown`, which is honest: what arrives could be the custom error the module
throws, a defect from the lines above it, or something that is not an `Error` at all. Every consumer
of a throwing function inherits that ambiguity and has to resolve it with its own `try`, its own
`instanceof` chain and its own rethrow, or, more often, does not wrap the call at all, because
nothing in the signature said it could fail.

The result pattern moves the expected case out of the `catch` and into the signature. The function
returns `{ data }` or `{ error }`, where `error` is the union of the classes the function is
expected to produce, and the consumer narrows on which it received. Two things follow. The consumer
cannot read `data` without handling `error`, because the type will not let it. And the consumer
never has to guess whether the call needs a `try`, which is the failure this pattern exists for: a
call that can fail for a reason its contract admits, and that nobody thought to wrap.

### What Belongs Here

This page defines the `Result` type, and sets how a function produces one, how a consumer narrows
one, and which expected failures the pattern is for. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **The error classes themselves**: [Custom Errors](./custom-errors.md)
- **The rethrow of whatever was not expected**, which every `catch` owes:
  [Surfacing](./surfacing.md)
- **The union mechanics**: [Discriminated Unions](../typescript/discriminated-unions.md)

## The Type

```typescript
export type Result<T, E extends Error> =
  | { readonly data: T; readonly error?: never }
  | { readonly data?: never; readonly error: E };
```

`?: never` on the absent member is what makes the union discriminate: a value with a `data` has no
`error`, a value with an `error` has no `data`, and a check on either narrows the other.
[Discriminated Unions](../typescript/discriminated-unions.md) argues the construct, and the result
is its most common use. A variant discriminated on an `ok` flag works the same way, because every
form of the pattern relies on one thing: a union the consumer has to narrow.

## Producing a Result

```typescript
// Correct: the two expected failures are returned, typed, and everything else is rethrown.
export class SessionService {
  public async loadSession(
    sessionId: string,
  ): Promise<Result<Session, SessionArchivedError | SessionNotFoundError>> {
    try {
      return { data: await this.sessions.load(sessionId) };
    } catch (error) {
      if (error instanceof SessionArchivedError || error instanceof SessionNotFoundError) {
        return { error };
      }
      throw error;
    }
  }
}

// Disallowed: the `catch` returns whatever arrived, so a defect reaches the caller typed as one of
// the two expected failures, and the signature vouches for it.
export class SessionService {
  public async loadSession(
    sessionId: string,
  ): Promise<Result<Session, SessionArchivedError | SessionNotFoundError>> {
    try {
      return { data: await this.sessions.load(sessionId) };
    } catch (error) {
      return { error: error as SessionArchivedError | SessionNotFoundError };
    }
  }
}
```

The rethrow is not optional. The `catch` receives everything; the `instanceof` selects the classes
the signature promised and returns them; `throw error` sends every other thing on with the
visibility a defect deserves. A `catch` that returns whatever arrived has typed the unexpected as
the expected, and that is the swallowing [Surfacing](./surfacing.md) bans, with a type signature
vouching for it.

A function that never throws internally produces a result the same way, by constructing the error
instead of catching it:

```typescript
// Correct: no `try` at all, because nothing here throws (the failure is decided and returned).
const parseInvite = (raw: string): Result<Invite, InviteExpiredError | InviteMalformedError> => {
  const parsed = InviteSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: new InviteMalformedError(parsed.error) };
  }
  if (parsed.data.expiresAt < DateTime.now()) {
    return { error: new InviteExpiredError(parsed.data.expiresAt) };
  }
  return { data: parsed.data };
};

// Disallowed: the expected failures are thrown, so the signature promises an `Invite` and every
// caller has to know, from somewhere other than the type, that the call needs a `try`.
const parseInvite = (raw: string): Invite => {
  const parsed = InviteSchema.safeParse(raw);
  if (!parsed.success) {
    throw new InviteMalformedError(parsed.error);
  }
  if (parsed.data.expiresAt < DateTime.now()) {
    throw new InviteExpiredError(parsed.data.expiresAt);
  }
  return parsed.data;
};
```

## Consuming a Result

The consumer narrows before it reads. The check is on `error`, the branch handles it, and `data` is
the success type on the other side of the check with no assertion and no second lookup.

```typescript
// Correct: the failure is handled first, and `result.data` is a `Session` after the check.
const result = await sessions.loadSession(sessionId);
if (result.error !== undefined) {
  return renderUnavailable(result.error);
}
return renderTranscript(result.data);

// Disallowed: `data` is read before the check, so `result.data` is `Session | undefined` and the
// call does not compile.
const result = await sessions.loadSession(sessionId);
return renderTranscript(result.data);
```

Reading the members through the result and destructuring them out of the call are both fine.
Destructuring narrows the same way (TypeScript tracks a discriminated union across `const` bindings
taken from it) and binds nothing beside the members, so each value still has exactly one name, and
the choice between the two forms is the author's.

What is refused is destructuring a result that is already bound. The binding stays live beside the
names taken from it, so `result.data` and `data` both reach the same value for the rest of the
function, and a reader meeting either has to know the other exists. Destructuring a bound result is
the alias [Variable Economy](../variable-economy.md) refuses:

```typescript
// Correct: the members are bound straight out of the call, so each value has one name.
const { data, error } = await sessions.loadSession(sessionId);
if (error !== undefined) {
  return renderUnavailable(error);
}
return renderTranscript(data);

// Disallowed: the result is bound and then destructured, so `result` stays live beside `data` and
// `error`, and every member has two names for the rest of the function.
const result = await sessions.loadSession(sessionId);
const { data, error } = result;
if (error !== undefined) {
  return renderUnavailable(error);
}
return renderTranscript(data);
```

Where the expected errors are handled differently from one another, the consumer narrows within the
failure branch, and a literal `code` on the class (the shape [Custom Errors](./custom-errors.md)
gives it) is what lets the branch be exhaustive under
[Exhaustiveness](../typescript/exhaustiveness.md) rather than an `instanceof` chain with an
unchecked end:

```typescript
if (result.error !== undefined) {
  switch (result.error.code) {
    case 'archived':
      return renderArchived(result.error.archivedAt);
    case 'not-found':
      return renderNotFound(sessionId);
    default:
      return assertNever(result.error.code);
  }
}
```

What the type refuses is the read-before-check. `result.data` is `Session | undefined` until the
error branch has returned, so a consumer that reaches for it first gets a compile error rather than
a runtime one, and a consumer that forgets the failure entirely cannot compile at all. A throwing
function differs in that its forgotten `try` compiles and fails in production.

## Where the Pattern Applies

The pattern is for a function whose contract admits at least one expected failure that a caller
would handle. Three neighboring cases are not it:

- **A function whose only failures are defects** returns its value plainly and throws. Wrapping a
  defect in a result invites the consumer to handle it, which [Custom Errors](./custom-errors.md)
  rules out.
- **An expected absence with one meaning** is `| null` or an empty collection, never a result. A
  lookup that misses because the record is not there needs no error class to say so, and
  [Lookup Misses](../style/lookup-misses.md) fixes what the miss does. The special-case object of
  Robert C. Martin's _Clean Code_ (Prentice Hall, 2008), chapter 7, is the same move: a function
  that returns an empty list where it could have returned null spares every caller a check, and a
  function that returns a default-carrying object spares them a branch.
- **An absence with several meanings** (not there, archived, not yours to see) is a result, because
  a `null` cannot say which, and the caller has to render each differently.

The test is whether the consumer needs to know why. If the answer is no, the return type is simpler
than a result; if the answer is yes, the result is the only return type that makes the consumer ask.
The same count applies to an absence that is not a failure: a `null` returned for several cases of
the function's own logic is argued in
[Conditional Branching](../typescript/conditional-branching.md).

One case overrides the test. A `services/api` service method whose failure a controller or a
resolver turns into a transport error returns a result even where the failure has one meaning: an
`ErrorResult`, from `@larder/lib/types`, where success carries no value. The absence there is not
handled by its caller but re-described by two of them, one per transport, and a `false` or a `null`
leaves each adapter to write its own message and status for the same failure.
[Service Boundaries](../nestjs/service-boundaries.md) is the rule.
