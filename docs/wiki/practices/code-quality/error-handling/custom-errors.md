<!-- Rule-sync: ee07e8cd5956 -->

# Custom Errors

A module reports an expected failure as an error class of its own, defined by what a caller needs to
do about it. A consumer decides what happened with `instanceof` or a literal `code` the class
carries, never by reading the message. A NestJS api is the exception: its refusals are an `ApiError`
or a `Refusal` value, in the shapes [Service Boundaries](../nestjs/service-boundaries.md) sets, and
the class shape below does not apply to them.

An api error crosses a transport, so a client reads its code, and a code a module declares for
itself is one no client parses. A failed request carrying no typed data a reader uses is therefore
an `ApiError`, whose standard code already tells a caller what to do, so a class of its own would
add a file nothing reads. One whose data a reader does use is an `ApiError` subclass under a
standard code, and an answer of no that a consumer branches on is a `Refusal` value, not an error.

## Content

An abstraction (an adapter, a client, a service) does not know who calls it, and it should not. What
it does know is which of its failures a caller may need to handle apart from the rest: the record
was not there, the upstream refused the credentials, the input did not parse. Each of those is a
class the module declares, throws and owns, and the class is the whole of the contract. The message
is for a person reading a log; the class is for the code.

Robert C. Martin's instruction in _Clean Code_ (Prentice Hall, 2008), chapter 7, is to define
exception classes in terms of a caller's needs (one class per thing a caller would do differently,
no more) and to wrap a third-party API so that its failures arrive as the module's own. Both hold
here, and the second matters more in this repository than in the book: the api, the agents and the
web workspaces each sit on several external clients, and a consumer that catches a client's error
type is coupled to a dependency it never imported.

### What Belongs Here

This page decides when a failure earns a class, how the class is shaped, what a consumer may test on
it, and where a third-party failure is translated. The rule does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it.

### What Does Not

Three neighboring questions have pages of their own:

- **Where the error is caught**: [Try Scope](./try-scope.md)
- **What the `catch` does with it**: [Surfacing](./surfacing.md)
- **Returning it instead of throwing it**: [The Result Pattern](./result-pattern.md)

## A Message String Is Never a Contract

```typescript
// Disallowed: the consumer is coupled to the wording of a message it does not own. The next edit to
// that message — a typo fixed, an id added — turns this branch into dead code, with no error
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

No other incidental property is a contract either: a status code read off a response the module
should have interpreted, a substring of a stack, a `name` compared as a string. A consumer tests the
class, or a literal `code` the class declares for the purpose, and nothing else.

## The Class Carries a Cause and a Name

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

The shape has three parts, and each is load-bearing. `options` is forwarded to `super` so that a
`cause` set at the throw site survives; [Surfacing](./surfacing.md) requires one on every rethrow.
`this.name` is set to the class name, because the default is `'Error'` and it is the name that a log
line and a stack trace print. And the data a handler needs (the id that was missing, the field that
failed) is a `readonly` member, so the consumer reads it from the error rather than parsing it out
of the message.

## One Class per Distinct Handling

A class exists so that a caller can catch it and let something else pass through. Where every caller
would handle two failures the same way, they are one class, and the distinction between them is a
member: a literal union `code`, which [Exhaustiveness](../typescript/exhaustiveness.md) then lets a
consumer switch over completely.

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

The same one-class shape, with a union-typed field, serves a refusal that differs only in which
policy it broke: one class, and a `reason` union naming the policy, so the surface that maps it to a
`409` reads one class and the handler that explains it to the user switches on the reason.

Separate classes are warranted where callers genuinely diverge: an `ItemNotFoundError` a route
answers with an empty state, and a `RosterUnavailableError` the same route answers with a retry. A
class per failure "for consistency", where nothing catches one without the other, is a set of
`catch` clauses that all do the same thing.

## A Third-Party Failure Is Wrapped at the Boundary

The module that calls an external client is the only module that knows that client's error types,
and it keeps that knowledge to itself. The client's failures are caught where the client is called
and rethrown as the module's own class, with the original as `cause`, so that a consumer two levels
up handles a `RosterError` and never learns which HTTP library produced it.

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

The final `throw error` is the same rule [Surfacing](./surfacing.md) states: a status the adapter
did not anticipate is not an expected failure, and it propagates as whatever it was. Wrapping also
leaves the client replaceable, which is the argument Clean Code makes for it and the one this
repository's adapter packages already rely on.

## A Defect Is Not a Custom Error

A null the type forbade, an invariant that did not hold, a `switch` that reached a member it did not
know: these are defects, and nothing should handle them. They throw a plain `Error` or `TypeError`
with a message naming what broke, they are never given a class a caller could catch, and they are
never caught on purpose. Giving a defect a class invites a consumer to handle it, and a handled
defect is a defect that stops being found.

`@typescript-eslint/only-throw-error` sits at `error` in the shared configuration for TypeScript
files, where the typescript-eslint preset the configuration extends switches `no-throw-literal` off
in its favor. JavaScript files have no type program to run it, so `no-throw-literal` sits at `error`
there instead. The TypeScript rule reports a thrown value whose type is not an `Error`, apart from
one typed `any` or `unknown` and the types React Router throws as control flow, which its allow list
names; which class an error is remains the judgment this page describes.
