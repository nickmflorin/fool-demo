---
description:
  'The original error is never swallowed: a rethrow carries it as cause, and a catch that returns
  logs it at the level the handling deserves'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.errors']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/error-handling/surfacing.md -->

# Surfacing

The original error is never swallowed. A `catch` that throws a different error carries the one it
caught as `cause`; a `catch` that returns, continues or does nothing logs it, at the level the
handling deserves.

Three neighboring subjects have pages of their own:

- How narrow the `try` is: `docs/wiki/practices/code-quality/error-handling/try-scope.md`
- What class is thrown: `docs/wiki/practices/code-quality/error-handling/custom-errors.md`
- The logging a missed id lookup carries: `docs/wiki/practices/code-quality/style/lookup-misses.md`

## A Rethrow Carries the Original as `cause`

```typescript
// Disallowed: the upstream's error (its status, its body, its stack) is gone. What is thrown says
// the operation failed and nothing about why.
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
constructor shape is in `docs/wiki/practices/code-quality/error-handling/custom-errors.md`.

## A `catch` That Does Not Rethrow Logs

- **A `catch` that returns a fallback, continues the loop, or ends the operation by another route
  logs the error.**
- **The error object itself goes in the structured payload, never interpolated into the text, and
  the level follows what the handling did with the failure.**
- **A `catch` that ends the operation as failed because the system did not work, a transport or
  parse failure, logs at `error`.**
- **A `catch` that ends the operation on a coded refusal the control renders, a quota, a conflict or
  bad input, logs at `warn`.**
- **A `catch` that turns the failure into an outcome the caller cannot distinguish from success, a
  fallback or a retry, logs at `warn`.**
- **A `catch` that does nothing, because the failure carries no information, such as a best-effort
  cache write or a telemetry ping, logs at `debug`.**

| The `catch`                                                                                           | Level   |
| ----------------------------------------------------------------------------------------------------- | ------- |
| Ends the operation as failed because the system did not work: a transport or parse failure            | `error` |
| Ends the operation on a coded refusal the control renders: a quota, a conflict, bad input             | `warn`  |
| Turns the failure into an outcome the caller cannot distinguish from success: a fallback, a retry     | `warn`  |
| Does nothing, because the failure carries no information: a best-effort cache write, a telemetry ping | `debug` |

- **The level follows what failed and never what was returned.**
- **Choose the level from the status, never from the error type.**

The first two rows are one `catch` as far as the code can see, since each returns the same failure
result, so the level follows what failed and never what was returned. A coded refusal is the gate
working, and alerting on each buries the reports that need an answer; a transport or parse failure
is the system not working, which is what an alert keyed on `error` exists to catch. A client often
classifies the two together, so choose the level from the status, never from the error type.

```typescript
// Correct: the refusal the form renders beside the field warns, and the upstream nobody could
// reach errors, though both leave by the same return.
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

- **The `debug` row is only for a failure that changes nothing for anyone.**
- **Everything else is logged at `warn` or `error`.**
- **There is no level at which the error is not logged: `catch {}` with an empty body is never
  written, and neither is a `catch` whose only statement is the fallback.**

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

## Log Through the Workspace's Logger, and Where None Exists the Console Is the Logger

- **The api logs through the structured logger every service declares as
  `private readonly logger = new Logger(ServiceName.name)`, whose level methods carry a payload.**
- **A frontend logs through the `logger` its `app/logger.ts` exports, in a loader, an action or a
  component.** In the browser that logger delegates to the shared package's client logger, which
  emits nothing from a production bundle, so a `catch` in a browser module logs in development and
  under server rendering and is silent in a production browser; on the server it writes to the
  console at every level.
- **A `ui/*` module reads the application's logger with `useLogger` from
  `@ui/base/components/logging` and never writes to the console itself.**
- **Where no logger exists (the scripts and the agents), the log goes to `console.warn` or
  `console.error` at the level the table gives, with `no-console` disabled at the site under the
  lenient bar `docs/wiki/practices/code-quality/guardrails/eslint.md` grants it.**
- **`console.log` is never the destination for an error.**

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

`catch (error)` is `unknown` (`strict` in the shared tsconfig turns on
`useUnknownInCatchVariables`).

- **A `catch` that selects the cases it understands says what happens to the rest.**
- **An `instanceof` with no `else` swallows them.**
- **The final `throw error` passes on what the `catch` was not written for.**
- **Reading `error.message` or any other member without narrowing first is the coercion
  `docs/wiki/practices/code-quality/typescript/type-coercion.md` bans.**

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
