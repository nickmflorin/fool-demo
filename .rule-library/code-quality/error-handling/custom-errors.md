---
description:
  'A module reports an expected failure as an error class of its own, tested by instanceof or a
  literal code, never by its message'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['eslint:@typescript-eslint/only-throw-error']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/error-handling/custom-errors.md -->

# Custom Errors

A module reports an expected failure as an error class of its own, defined by what a caller needs to
do about it.

- **A consumer decides what happened with `instanceof` or a literal `code` the class carries, never
  by reading the message.**
- **There is one class per thing a caller would do differently, no more.**
- **A third-party API's failures are wrapped, so they arrive as the module's own.**
- **A NestJS api is the exception: its refusals take the shapes
  `docs/wiki/practices/code-quality/nestjs/service-boundaries.md` sets, an `ApiError` or a `Refusal`
  value, with an `ApiError` subclass only where a reader uses typed data the error carries.**
  `ApiError` and `Refusal` are the api's failure types, in `services/api/src/errors/`. The class
  shape below does not apply to them.

Where the error is caught is `docs/wiki/practices/code-quality/error-handling/try-scope.md`; what
the `catch` does with it is `docs/wiki/practices/code-quality/error-handling/surfacing.md`;
returning it instead of throwing it is
`docs/wiki/practices/code-quality/error-handling/result-pattern.md`.

## A Message String Is Never a Contract

- **A consumer tests the class, or a literal `code` the class declares for the purpose, and nothing
  else: not a status code read off a response the module should have interpreted, not a substring of
  a stack, not a `name` compared as a string.**

```typescript
// Disallowed: the consumer is coupled to the wording of a message it does not own. The next edit to
// that message (a typo fixed, an id added) turns this branch into dead code, with no error
// anywhere.
try {
  return await roster.fetchItem(itemId);
} catch (error) {
  if (error instanceof Error && error.message.includes('not found')) {
    return null;
  }
  throw error;
}
```

```typescript
// Correct: the class is the contract, and the message is free to say whatever helps a person.
try {
  return await roster.fetchItem(itemId);
} catch (error) {
  if (error instanceof ItemNotFoundError) {
    return null;
  }
  throw error;
}
```

## The Class Carries a Cause and a Name

Every custom error has three parts:

- **Forward `options` to `super`, so a `cause` set at the throw site survives.**
  `docs/wiki/practices/code-quality/error-handling/surfacing.md` requires one on every rethrow.
- **Set `this.name` to the class name, because the default is `'Error'`.**
- **Carry the data a handler needs as a `readonly` member (the missing id, the failed field), so the
  consumer reads it from the error and never parses the message.**

```typescript
// Correct: the shape every custom error takes.
export class ItemNotFoundError extends Error {
  public readonly itemId: string;

  constructor(itemId: string, options?: ErrorOptions) {
    super(`No item is registered under the id "${itemId}".`, options);
    this.name = 'ItemNotFoundError';
    this.itemId = itemId;
  }
}

// Disallowed: a `cause` set at the throw site is dropped, a log line prints `Error`, and a handler
// has to parse the id back out of the message.
export class ItemNotFoundError extends Error {
  constructor(itemId: string) {
    super(`No item is registered under the id "${itemId}".`);
  }
}
```

## One Class per Distinct Handling

- **Where every caller would handle two failures the same way, they are one class, and the
  distinction is a member: a literal union `code`, which
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md` lets a consumer switch over
  completely.**
- **Separate classes are warranted only where callers genuinely diverge, such as a
  `ItemNotFoundError` a route answers with an empty state and a `RosterUnavailableError` the same
  route answers with a retry.**

```typescript
// Correct: one class for the roster's expected failures, and a code a consumer can exhaust.
export type RosterFailureCode = 'not-found' | 'unauthorized' | 'unavailable';

export class RosterError extends Error {
  public readonly code: RosterFailureCode;

  constructor(code: RosterFailureCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'RosterError';
    this.code = code;
  }
}

// Disallowed: a class per failure that every caller handles the same way, so each `catch` names
// all three to do one thing, and a fourth failure is a fourth name added at every one of them.
export class RosterNotFoundError extends Error {
  /* ... */
}
export class RosterUnauthorizedError extends Error {
  /* ... */
}
export class RosterUnavailableError extends Error {
  /* ... */
}
```

## A Third-Party Failure Is Wrapped at the Boundary

- The module that calls an external client is the only module that knows that client's error types.
- **It catches the client's failures where the client is called and rethrows them as its own class,
  with the original as `cause`.**
- **The final `throw error` passes on a status the adapter did not anticipate, as
  `docs/wiki/practices/code-quality/error-handling/surfacing.md` requires.**

```typescript
// Correct: the adapter translates. Nothing above it imports the client's error types.
const fetchItem = async (itemId: string): Promise<ItemResponse> => {
  try {
    return await client.get(`/larder/${itemId}`);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) {
      throw new RosterError('not-found', `No item under "${itemId}".`, { cause: error });
    }
    if (error instanceof HttpError && error.status === 401) {
      throw new RosterError('unauthorized', 'The roster rejected the credentials.', {
        cause: error,
      });
    }
    throw error;
  }
};

// Disallowed: the client's error crosses the boundary, so a route two levels up imports `HttpError`
// and reads a status code to learn that an item is missing.
const fetchItem = async (itemId: string): Promise<ItemResponse> => client.get(`/larder/${itemId}`);
```

## A Defect Is Not a Custom Error

A null the type forbade, an invariant that did not hold, a `switch` that reached a member it did not
know: these are defects.

- **Defects throw a plain `Error` or `TypeError` with a message naming what broke, are never given a
  class a caller could catch, and are never caught on purpose.**

`@typescript-eslint/only-throw-error` (TypeScript files) and `no-throw-literal` (JavaScript files)
sit at `error` and reject a thrown value that is not an `Error`; which class an error is remains the
judgment this rule describes.
