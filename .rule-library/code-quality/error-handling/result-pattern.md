---
description:
  'An expected failure is part of the return type, as a discriminated union the consumer has to
  narrow before it can use the data'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/error-handling/result-pattern.md -->

# The Result Pattern

<!-- illustrative-names: @larder/lib -->

An expected failure is part of the return type. A function whose contract admits one returns a
discriminated union of the data and the error, so the consumer has to narrow before it can use
either, and an unexpected error is rethrown rather than returned.

Three neighboring subjects have pages of their own:

- The error classes themselves: `docs/wiki/practices/code-quality/error-handling/custom-errors.md`
- The rethrow of whatever was not expected:
  `docs/wiki/practices/code-quality/error-handling/surfacing.md`
- The union mechanics: `docs/wiki/practices/code-quality/typescript/discriminated-unions.md`

## The Type

`?: never` on the absent member is what makes the union discriminate: a check on either member
narrows the other.

```typescript
export type Result<T, E extends Error> =
  | { readonly data: T; readonly error?: never }
  | { readonly data?: never; readonly error: E };
```

## Producing a Result

- **A function that catches returns the classes its signature promised and rethrows everything
  else.**
- **A `catch` that returns whatever arrived types the unexpected as the expected.**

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

- **A function that never throws internally constructs the error instead of catching it, with no
  `try`.**

```typescript
// Correct: nothing here throws, so the failure is decided and returned.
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

- **The consumer checks `error` first, handles it, and reads `data` only after the check, with no
  assertion and no second lookup.**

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

- Reading the members through the result and destructuring them out of the call both narrow.
- **Binding a result and then destructuring it is refused by
  `docs/wiki/practices/code-quality/variable-economy.md`.**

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

- **Where the expected errors are handled differently, the consumer narrows within the failure
  branch on a literal `code` the class carries, exhaustive under
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`, rather than an `instanceof` chain
  with an unchecked end.**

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

## Where the Pattern Applies

- **The pattern is for a function whose contract admits at least one expected failure that a caller
  would handle.**
- **The test is whether the consumer needs to know why: if not, the return type is simpler than a
  result.**
- **A function whose only failures are defects returns its value plainly and throws, per
  `docs/wiki/practices/code-quality/error-handling/custom-errors.md`.**
- **An expected absence with one meaning is `| null` or an empty collection, never a result, and
  `docs/wiki/practices/code-quality/style/lookup-misses.md` fixes what the miss does.**
- **An absence with several meanings (not there, archived, not yours to see) is a result, because a
  `null` cannot say which and the caller renders each differently.**
- **The same count applies to an absence that is not a failure.** A `null` returned for several
  cases of the function's own logic is
  `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.
- **A `services/api` service method whose failure a controller or a resolver turns into a transport
  error returns a result even where the failure has one meaning: an `ErrorResult`, from
  `@larder/lib/types`, where success carries no value.** This overrides the test above;
  `docs/wiki/practices/code-quality/nestjs/service-boundaries.md` is the rule.
