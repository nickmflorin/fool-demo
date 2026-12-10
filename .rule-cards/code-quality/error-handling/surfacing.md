<!-- Generated from .rule-library/code-quality/error-handling/surfacing.md by `yarn rules:build` — edit the library file, never this one. Rule body: b51670f95d3d -->

# Surfacing

The original error is never swallowed. A `catch` that throws a different error carries the one it
caught as `cause`; a `catch` that returns, continues or does nothing logs it, at the level the
handling deserves.

Three neighboring subjects have pages of their own:

## A `catch` That Does Not Rethrow Logs
- **A `catch` that returns a fallback, continues the loop, or ends the operation by another route logs the error.**
- **The error object itself goes in the structured payload, never interpolated into the text, and the level follows what the handling did with the failure.**
- **A `catch` that ends the operation as failed because the system did not work, a transport or parse failure, logs at `error`.**
- **A `catch` that ends the operation on a coded refusal the control renders, a quota, a conflict or bad input, logs at `warn`.**
- **A `catch` that turns the failure into an outcome the caller cannot distinguish from success, a fallback or a retry, logs at `warn`.**
- **A `catch` that does nothing, because the failure carries no information, such as a best-effort cache write or a telemetry ping, logs at `debug`.**
- **The level follows what failed and never what was returned.**
- **Choose the level from the status, never from the error type.**
- **The `debug` row is only for a failure that changes nothing for anyone.**
- **Everything else is logged at `warn` or `error`.**
- **There is no level at which the error is not logged: `catch {}` with an empty body is never written, and neither is a `catch` whose only statement is the fallback.**

## Log Through the Workspace's Logger, and Where None Exists the Console Is the Logger
- **The api logs through the structured logger every service declares as `private readonly logger = new Logger(ServiceName.name)`, whose level methods carry a payload.**
- **A frontend logs through the `logger` its `app/logger.ts` exports, in a loader, an action or a component.**
- **A `ui/*` module reads the application's logger with `useLogger` from `@ui/base/components/logging` and never writes to the console itself.**
- **Where no logger exists (the scripts and the agents), the log goes to `console.warn` or `console.error` at the level the table gives, with `no-console` disabled at the site under the lenient bar `docs/wiki/practices/code-quality/guardrails/eslint.md` grants it.**
- **`console.log` is never the destination for an error.**

## A `catch` Never Narrows Away What It Cannot See
- **A `catch` that selects the cases it understands says what happens to the rest.**
- **An `instanceof` with no `else` swallows them.**
- **The final `throw error` passes on what the `catch` was not written for.**
- **Reading `error.message` or any other member without narrowing first is the coercion `docs/wiki/practices/code-quality/typescript/type-coercion.md` bans.**

Full rule: .rule-library/code-quality/error-handling/surfacing.md
