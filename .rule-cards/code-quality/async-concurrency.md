<!-- Generated from .rule-library/code-quality/async-concurrency.md by `yarn rules:build` — edit the library file, never this one. Rule body: e1d1ceb4063c -->

# Async Concurrency

Every `await` pays a full round trip before the code after it runs. These requirements bind every
asynchronous function: a React Router loader or action, a NestJS service, controller or resolver,
and any script:

- **Requests that do not depend on one another start together and are awaited together.**
- **A request that depends on another chains off that request's own promise**, inside the same `Promise.all`, never after an `await` of it.
- **A started promise is never left waiting behind another `await`.**
- **A request that only one branch needs starts inside that branch.**
- **A cheap synchronous condition is checked before the `await` it can make unnecessary.**
- **The combinator over a set of promises is chosen by what one failure means for the whole.**
- **A promise nobody awaits is written `void` with its rejection handled where it starts.**
- **A fan-out over input the code does not control runs under a concurrency cap.**
- **Work repeated once per item of a set is done once over the set**, and a value one request needs in several places is fetched once.

## Independent Awaits Run Together
- **Two requests where neither reads the other's result go in one `Promise.all`.**

## A Dependent Request Chains Off the Promise It Needs
- **Start every request before the first `await`, and await them in one `Promise.all`.**
- **Chain a dependent request with `.then` on the promise it reads**, inside that `Promise.all`.
- **Never await the request a chain depends on and then start the rest**: everything started after that `await` also waits on it, whether it reads its result or not.
- **Never leave a started promise waiting behind another `await`**: a rejection landing while it waits has no handler, and Node exits the process.
- **The one exception is a promise a loader returns unresolved for a boundary to await.**
- **A library that schedules a dependency graph is a new dependency**, and goes through the `package-vetting` skill before any code uses it.
- **A request started early and awaited late is held to the same `Promise.all`.**

### A Promise Returned Unresolved Carries a Handler Before the First Await
- **The loader attaches a handler on a branch before its first `await`.**

### Each Item Chains Its Own Dependent Request
- **Over a list, each item's dependent request chains off that item's promise**, so a slow item delays only itself.
- **Two `Promise.all` passes, the second over the first's results, are disallowed.**

## A Request Only One Branch Needs Starts in That Branch
- **A request whose value one branch uses is started inside that branch, never above it.**
- **Starting it above the branch and awaiting it inside is disallowed too**: on the path that returns early, the promise is never awaited, so its rejection has no handler.
- **A request every path reads is never deferred**: it starts before the first `await`, in one `Promise.all`.

### A Cheap Synchronous Condition Runs Before the Await
- **A condition built from values already in hand** (a parameter, a field of a loaded record, a request header) **that can make an `await` unnecessary is checked above that `await`.**
- **The original order stays where the condition is itself expensive**, where it reads the awaited value, or where side effects must run in a fixed order.

## Choose the Combinator by What a Failure Means
- **Use `Promise.all` where one failure should fail the whole**, because the caller needs every value.
- **Use `Promise.allSettled` where partial results are useful**, and report each rejected entry, never dropping one.
- **Use `Promise.race` where the first promise to settle decides the result**, as a timeout or a first answer.
- **Use `Promise.any` where the first success among redundant sources is enough**, and only all failing fails.

## Fire and Forget Is `void` With a Handled Rejection
- **A promise is left unawaited only where the caller needs neither its value nor its completion.**
- **An unawaited promise handles its rejection where it starts**, with a `.catch` that logs or records the failure, and is written `void promise.catch(...)`.
- **A bare floating promise is disallowed.**
- **A `.catch` that discards the error is correct only on a promise a loader returns unresolved**, whose boundary still sees the rejection.

## Cap a Fan-Out Over Unbounded Input
- **A `Promise.all` over a list the code does not control** (a request body, a query result, a subscriber list) **runs under a concurrency cap**, never as one fan-out of the list's whole length.
- **A fan-out of database queries is capped at or below the connection pool's size**: queries past the pool queue for a free connection rather than running in parallel.
- **A library that limits concurrency is a new dependency**, and goes through the `package-vetting` skill before any code uses it.

## Work Over a Set Is Done Once for the Set
- **Work repeated once per item of a set** (a query, an API call, a read of a file) **is done once over the whole set**, so the number of round trips no longer grows with the set.
- **A query issued once per item, the N+1 shape, becomes one query over the set**, such as an `In(ids)` filter, with its rows grouped by item in memory.
- **An API call issued once per item becomes one call to the API's batch form where it has one**, and otherwise runs under the cap in "Cap a Fan-Out Over Unbounded Input".
- **A value one request needs in several places** (a row, an API response, a parsed file) **is fetched once** and handed to every consumer that needs it, never fetched again by each.

## Where Sequential Awaits Are Correct
- **The second request reads the first's result and nothing else could start meanwhile.**
- **The order of the writes is the contract**, such as appending turns to a transcript.
- **The requests run inside one database transaction**, which holds a single connection.
- **A rate limit, a connection pool or another bounded resource caps how many may run at once.**

Full rule: .rule-library/code-quality/async-concurrency.md
