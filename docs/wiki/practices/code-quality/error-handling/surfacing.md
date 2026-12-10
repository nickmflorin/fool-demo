<!-- Rule-sync: b51670f95d3d -->

# Surfacing

The original error is never swallowed. A `catch` that throws a different error carries the one it
caught as `cause`; a `catch` that returns, continues or does nothing logs it, at the level the
handling deserves.

## Content

What arrives in a `catch` is the only record of what went wrong: the message, the stack, whatever
the thrower attached. Every shape a `catch` can take is a place where that record is either passed
on or dropped, and dropping it is silent: the program continues, and the next symptom appears
somewhere else with no path back to this line. Robert C. Martin's instruction in _Clean Code_
(Prentice Hall, 2008), chapter 7, is to provide context with an exception, the operation that failed
and the type of failure; this page is the other half of it, that the context which arrived is kept.

### What Belongs Here

This page sets what a `catch` does with the error it received: the `cause` chain, the log, and the
level the log is written at. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is
outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **How narrow the `try` is**: [Try Scope](./try-scope.md)
- **What class is thrown**: [Custom Errors](./custom-errors.md)
- **The logging a missed id lookup carries**, fixed on its own terms:
  [Lookup Misses](../style/lookup-misses.md)

## A Rethrow Carries the Original as `cause`

```typescript
// Disallowed: the upstream's error (its status, its body, its stack) is gone. What is thrown
// says the operation failed and nothing about why.
try {
  return await roster.fetchItem(itemId);
} catch {
  throw new ItemUnavailableError(itemId);
}
```

```typescript
// Correct: the original rides as `cause`, so wherever the outer error is logged the inner one
// prints beneath it, stack and all.
try {
  return await roster.fetchItem(itemId);
} catch (error) {
  throw new ItemUnavailableError(itemId, { cause: error });
}
```

`cause` is the standard `Error` option, available at the `ES2023` target
`tooling/tsconfig/src/tsconfig.base.json` sets, and every custom error class forwards it; the
constructor shape is in [Custom Errors](./custom-errors.md). A wrapping error that drops its cause
has translated the failure into the module's vocabulary and thrown away the evidence.

## A `catch` That Does Not Rethrow Logs

A `catch` that returns a fallback, continues the loop, or ends the operation by another route has
decided that the failure is not going to propagate. That decision is legitimate; making it silently
is not. The error is logged, with the error object itself in the structured payload rather than its
message interpolated into the text, and the level follows what the handling did with the failure:

| The `catch`                                                                                           | Level   |
| ----------------------------------------------------------------------------------------------------- | ------- |
| Ends the operation as failed because the system did not work: a transport or parse failure            | `error` |
| Ends the operation on a coded refusal the control renders: a quota, a conflict, bad input             | `warn`  |
| Turns the failure into an outcome the caller cannot distinguish from success: a fallback, a retry     | `warn`  |
| Does nothing, because the failure carries no information: a best-effort cache write, a telemetry ping | `debug` |

The first two rows are one `catch` as far as the code can see: each ends the operation and returns
the same failure result, so the level has to follow what failed rather than what was returned. A
coded api refusal is the gate working: an operator acts on a quota, a conflict or bad input in no
case, and alerting on each of them buries the reports that need an answer. A transport or parse
failure is the system not working, and that is the case an alert keyed on `error` exists to catch.

Splitting the row matters because a reader who takes the table alone and never reaches this
paragraph would otherwise log every refusal at `error`, which is the outcome the paragraph exists to
prevent. The generated Copilot mirror is read exactly that way.

What makes the two hard to tell apart in practice is that a client often classifies them together.
`ApiErrorType.Server` covers every status from 400 up, so a gateway's own 502 (a failure the api
never saw, and one its log therefore has no record of) arrives under the same type as the api's
own 400. The level has to be chosen from the status rather than from the type, and the call site
that gets this wrong is the only place the gateway failure is recorded at all.

```typescript
// ~/domain/roster/errors.ts -- invented, declared here for the example.

/**
 * Thrown when the api refused the request and named which rule it broke.
 */
export class RosterRefusedError extends Error {
  public readonly code: 'already-listed' | 'quota-reached';
  /* ... */
}

/**
 * Thrown when the request produced no readable answer: the socket failed, or the body did not
 * parse.
 */
export class RosterUnreachableError extends Error {
  /* ... */
}
```

```typescript
// Correct: the refusal the form renders beside the field warns, and the upstream nobody could reach
// errors, though both leave by the same return.
const addToRoster = async (itemId: string): Promise<RosterResult> => {
  try {
    return { data: await roster.add(itemId) };
  } catch (error) {
    if (error instanceof RosterRefusedError) {
      logger.warn(`The roster refused item ${itemId}`, { error });
      return { error };
    }
    if (error instanceof RosterUnreachableError) {
      logger.error(`The roster could not be reached for item ${itemId}`, { error });
      return { error };
    }
    throw error;
  }
};
```

```typescript
// Disallowed: the level follows the return rather than the failure, so every subscriber who hits
// the quota raises the alert that was meant for an unreachable roster.
const addToRoster = async (itemId: string): Promise<RosterResult> => {
  try {
    return { data: await roster.add(itemId) };
  } catch (error) {
    if (error instanceof RosterRefusedError || error instanceof RosterUnreachableError) {
      logger.error(`Item ${itemId} could not be added to the roster`, { error });
      return { error };
    }
    throw error;
  }
};
```

The last row is the narrow one. A `catch` is a genuine no-op only where the failure changes nothing
for anyone (the cached value will be recomputed, the ping will be sent next time), and the `debug`
line exists so that a run which fails there a thousand times can still be diagnosed. Everything else
is still an error case that the code is disguising, modifying or extending, and it is logged at
`warn` or `error` because someone reading the log later needs to find it.

```typescript
// Correct: the fallback is deliberate, and the log says what was lost and why.
try {
  return await pricing.fetchPlan(planId);
} catch (error) {
  logger.warn(`Plan ${planId} could not be fetched, using the cached plan`, { error });
  return cached;
}
```

```typescript
// Disallowed: the fallback hides the failure completely. A pricing outage looks, from every log
// this service writes, like a day on which nobody changed their plan.
try {
  return await pricing.fetchPlan(planId);
} catch {
  return cached;
}
```

There is no level at which the error is not logged. `catch {}` with an empty body is never written,
and neither is a `catch` whose only statement is the fallback.

## Log Through the Workspace's Logger, and Where None Exists the Console Is the Logger

Each workspace logs through the logger its kind provides:

- **The api**: every service declares `private readonly logger = new Logger(ServiceName.name)`, and
  the level methods carry a payload.
- **Every frontend**: a `catch` in a loader, an action or a component logs through the `logger` its
  `app/logger.ts` exports. That module is the one place the application decides where a record goes:
  in the browser it delegates to the shared package's console logger, which emits nothing from a
  production bundle, and on the server it always writes to the console, because a server's output is
  its log. So a `catch` in a browser module logs in development and under server rendering and is
  silent in a production browser: the level a client-side call chose has no effect there, and the
  lines it writes are not in a production console to be found.
- **A `ui/*` module**: it cannot import an application's `app/logger.ts`, so it reads the logger the
  application provided with `useLogger` from `@ui/base/components/logging`, and never writes to the
  console itself.

```typescript
// Correct, in a frontend: the app's logger carries the warning at its level, with the error in the
// payload.
import { logger } from '~/logger';

try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  logger.warn('The saved responses could not be loaded, rendering the empty shelf', { error });
  return [];
}

// Disallowed, in a frontend: the console bypasses the app's logger, so the record goes wherever
// the browser sends it, a production bundle included, rather than where the application decided.
try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  console.warn('The saved responses could not be loaded, rendering the empty shelf', error);
  return [];
}
```

Not every workspace has a logger (the scripts and the agents are where it is missing), and where
none exists the log goes to `console.warn` or `console.error` at the same level the table gives,
with `no-console` disabled at the site under the lenient bar [ESLint](../guardrails/eslint.md)
grants it. `console.log` is never the destination for an error: it carries no level, and the first
structured logger to arrive cannot tell it from the output it replaces.

```typescript
// Correct: no logger reaches this script, so the console carries the warning at its level.
try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  /* eslint-disable-next-line no-console -- no structured logger is available in this script. */
  console.warn('The saved responses could not be loaded, rendering the empty shelf', error);
  return [];
}

// Disallowed: `console.log` carries no level, so the failure reads as ordinary output, and the
// first structured logger to arrive cannot tell it apart.
try {
  return await shelf.listSavedResponses(userId);
} catch (error) {
  /* eslint-disable-next-line no-console -- no structured logger is available in this script. */
  console.log('The saved responses could not be loaded, rendering the empty shelf', error);
  return [];
}
```

## A `catch` Never Narrows Away What It Cannot See

`catch (error)` is `unknown` (`strict` in the shared tsconfig turns on `useUnknownInCatchVariables`)
and a `catch` that selects the cases it understands has to say what happens to the rest. The shape
that swallows is an `instanceof` with no `else`:

```typescript
// Disallowed: an `ItemNotFoundError` returns null, and so does everything else (a network
// failure, a defect, a rejected credential), with no log and no rethrow.
try {
  return await roster.fetchItem(itemId);
} catch (error) {
  if (error instanceof ItemNotFoundError) {
    return null;
  }
}
```

```typescript
// Correct: the expected case is handled, and everything else continues on with its visibility
// intact.
try {
  return await roster.fetchItem(itemId);
} catch (error) {
  if (error instanceof ItemNotFoundError) {
    return null;
  }
  throw error;
}
```

The final `throw error` is the rule in its smallest form: a `catch` handles what it was written for
and passes on what it was not. Reading `error.message` or any other member without narrowing first
is the coercion [Type Coercion](../typescript/type-coercion.md) bans, and the reason `unknown` is
the type in the first place.
