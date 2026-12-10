<!-- Rule-sync: e1d1ceb4063c -->

# Async Concurrency

This page sets how an asynchronous function orders its awaits: which requests start together, how a
request that needs another's result chains off it, and where a request starts relative to the branch
that reads it. It also sets how a set of promises is joined, and how many requests a function issues
and runs at once.

## Content

Sequential awaits are the largest single source of avoidable latency, because each one pays a full
round trip before the code after it runs. Two awaits in a row cost the sum of both round trips
whether or not the second reads the first, and the cost compounds with every request a function
adds. A chain of requests in which each starts only once the one before it resolves is called a
waterfall. The mechanism is the language's rather than a framework's, so the page reaches every
TypeScript and JavaScript file: a NestJS service assembling a booking view pays the same waterfall
as a React Router loader assembling a page.

Three requirements remove the waterfall, and each answers a different question about a request:

1. **Whether it depends on anything**: requests that depend on nothing run together, in one
   `Promise.all`
2. **When its input exists**: a dependent request chains off the promise it reads, so it starts the
   moment that promise resolves
3. **Whether every path reads it**: a request only one branch reads starts inside that branch

One correctness requirement runs through every ordering this page sets. A promise that is started
and then left waiting behind another `await` has no rejection handler while it waits, and Node exits
the process on a rejection with no handler at the moment it happens. The forms on this page are
chosen so that every started promise has a handler from the instant it starts.

Removing the waterfall makes requests start sooner. Four further requirements govern what happens
once many are in flight, and each answers a different question about a set of requests:

1. **What one failure means**: the combinator joining a set of promises is chosen by whether one
   failure should fail the whole
2. **Whether anyone waits**: a promise nobody awaits is written `void`, with its rejection handled
   where it starts
3. **How many run at once**: a fan-out over input the code does not control runs under a cap
4. **How many are issued**: work repeated once per item of a set is done once over the set, and a
   value one request needs in several places is fetched once

### What Belongs Here

This page sets which requests start together, how a dependent request chains, where a request starts
relative to a branch, and when sequential awaits are the correct form. It also sets which combinator
joins a set of promises, how a promise nobody awaits handles its rejection, how wide a fan-out runs,
and when work repeated per item or per consumer is done once.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which region of a route a request may block, and which loader a dependent chain lives in**:
  [Loader Waterfalls](./react-router/loader-waterfalls.md)
- **What the reader sees while a deferred region resolves**:
  [Loading, Presence and Emptiness](./react/loading-presence-emptiness.md)
- **What a `catch` does with the error it receives**: [Surfacing](./error-handling/surfacing.md)

## Independent Awaits Run Together

Two requests where neither reads the other's result go in one `Promise.all`. Written as two awaits,
the second request does not start until the first resolves, so the function pays both latencies end
to end. Written together, it pays the slower of the two.

```typescript
// Disallowed: the goals request starts only once the catalog resolves, so the route pays both
// round trips end to end.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const catalog = await loadItemCatalog(request);
  const goals = await loadSubscriberGoals(request);
  return { catalog, goals };
};

// Correct: both requests are in flight together, so the route pays the slower of the two.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const [catalog, goals] = await Promise.all([
    loadItemCatalog(request),
    loadSubscriberGoals(request),
  ]);
  return { catalog, goals };
};
```

## A Dependent Request Chains Off the Promise It Needs

A request that needs another's result should start the moment that result exists, and the obvious
form gets this wrong. Awaiting the request a chain depends on, then starting the rest, makes
everything after that `await` wait on it, including requests that never read its result. The repair
is to start every request before the first `await` and to chain each dependent one with `.then` on
the promise it reads, all inside one `Promise.all`:

```typescript
@Injectable()
export class BookingService {
  constructor(
    private readonly larder: ItemService,
    private readonly pricing: PricingService,
    private readonly calendar: CalendarService,
  ) {}

  // Disallowed: the availability request needs only the item, and waits for the pricing too.
  async getBookingView(itemId: string): Promise<BookingView> {
    const [item, pricing] = await Promise.all([
      this.larder.findById(itemId),
      this.pricing.current(),
    ]);
    const availability = await this.calendar.availabilityFor(item.calendarId);
    return { item, pricing, availability };
  }

  // Correct: the availability chains off the item's own promise, so it starts the moment the
  // item resolves, whatever the pricing is doing.
  async getBookingView(itemId: string): Promise<BookingView> {
    const itemPromise = this.larder.findById(itemId);
    const [item, pricing, availability] = await Promise.all([
      itemPromise,
      this.pricing.current(),
      itemPromise.then(({ calendarId }) => this.calendar.availabilityFor(calendarId)),
    ]);
    return { item, pricing, availability };
  }
}
```

A library that schedules a whole dependency graph from a declaration would do the same job, but it
is a new dependency, and the `package-vetting` skill decides whether it earns a place before any
code uses it. `.then` inside `Promise.all` expresses every graph this page needs with nothing
installed.

### A Started Promise Never Waits Behind Another Await

Starting a request early and awaiting it late is the right instinct, and it has one failure mode
that is a crash rather than a slowdown. A promise started before an `await` it takes no part in has
no handler while that `await` is pending. If it rejects in that window, Node finds a rejection with
no handler and exits the process, before the line that would have awaited it ever runs.
`Promise.all` closes the window, because it attaches a handler to every promise it is given the
moment it is called, so an early-started request joins the same `Promise.all` as the first `await`:

```typescript
// Disallowed: the pricing request starts early, then waits behind the user's `await` with no
// handler, so a pricing failure in that window ends the server process.
export const action = async ({ context, request, params }: Route.ActionArgs) => {
  const pricingPromise = loadPricing(request);
  const user = await loadCurrentUser(context);
  const [pricing, booking] = await Promise.all([
    pricingPromise,
    createBooking(user.id, params.itemId),
  ]);
  return { pricing, booking };
};

// Correct: every request starts before the one `await`, and the booking chains off the user.
export const action = async ({ context, request, params }: Route.ActionArgs) => {
  const [pricing, booking] = await Promise.all([
    loadPricing(request),
    loadCurrentUser(context).then(user => createBooking(user.id, params.itemId)),
  ]);
  return { pricing, booking };
};
```

### A Promise Returned Unresolved Carries a Handler Before the First Await

A loader can return a promise unresolved, so a boundary deeper in the tree waits on it and the rest
of the page renders without it. That promise is the one started promise that legitimately waits
behind an `await`, and it carries the same hazard: React Router attaches its own handler only once
every matched loader has settled, so a rejection before then has none. Before its first `await`, the
loader calls `.catch` on the promise and discards the result, a second promise branching off the
first. That branch marks the rejection handled for the process, and the returned promise still
rejects for the boundary that awaits it.

```typescript
// Disallowed: the suggestions promise waits behind the larder `await` with no handler, so a
// suggestions failure in that window ends the server process.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const suggestions = loadSuggestions(request);
  const larder = await loadItems(request);
  return { larder, suggestions };
};

// Correct: the branch handler is attached before the `await`, and the boundary still sees the
// rejection.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const suggestions = loadSuggestions(request);
  void suggestions.catch(() => undefined);
  const larder = await loadItems(request);
  return { larder, suggestions };
};
```

### Each Item Chains Its Own Dependent Request

Over a list, the same mistake takes the shape of two passes: one `Promise.all` loads every item, and
a second loads what each item points at. The second pass cannot start until the slowest item of the
first resolves, so one slow item holds back every other item's dependent request even when its own
data arrived long before. Chaining each item's dependent request off that item's promise confines a
slow item's delay to itself.

```typescript
@Injectable()
export class SessionDigestService {
  constructor(
    private readonly sessions: SessionService,
    private readonly larder: ItemService,
  ) {}

  // Disallowed: no item request starts until the slowest session resolves.
  async itemsFor(sessionIds: readonly string[]): Promise<Item[]> {
    const sessions = await Promise.all(sessionIds.map(id => this.sessions.findById(id)));
    return Promise.all(sessions.map(({ itemId }) => this.larder.findById(itemId)));
  }

  // Correct: each session chains its own item request, so a slow session holds back no other.
  async itemsFor(sessionIds: readonly string[]): Promise<Item[]> {
    return Promise.all(
      sessionIds.map(id =>
        this.sessions.findById(id).then(({ itemId }) => this.larder.findById(itemId)),
      ),
    );
  }
}
```

## A Request Only One Branch Needs Starts in That Branch

Every earlier section of this page makes a request start sooner. The requirement in this section
makes a request start later, or not at all, and the two agree once the question is whether every
path reads the value. A request every path reads starts before the first `await`, in one
`Promise.all`. A request that only one branch reads starts inside that branch, because every caller
taking another path would otherwise pay for a round trip it discards.

Starting such a request above the branch and awaiting it inside looks like a compromise between the
two, and it is the worst of both. The path that returns early still pays for the request in work,
and it never awaits the promise, so a rejection on that path has no handler and ends the process.

```typescript
// Disallowed: the behaviors request runs for every caller, including the ones that return early.
export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const behaviors = await loadItemBehaviors(request, params.itemId);
  if (!(await isBehaviorPanelEnabled(request))) {
    return { behaviors: null };
  }
  return { behaviors };
};

// Disallowed: the request starts above the branch, so the early return leaves it running with no
// handler.
export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const behaviorsPromise = loadItemBehaviors(request, params.itemId);
  if (!(await isBehaviorPanelEnabled(request))) {
    return { behaviors: null };
  }
  return { behaviors: await behaviorsPromise };
};

// Correct: the request starts on the one path that reads it.
export const loader = async ({ request, params }: Route.LoaderArgs) => {
  if (!(await isBehaviorPanelEnabled(request))) {
    return { behaviors: null };
  }
  return { behaviors: await loadItemBehaviors(request, params.itemId) };
};
```

### A Cheap Synchronous Condition Runs Before the Await

The reasoning that starts a request only on the path that reads it reaches a compound condition too.
Where a condition built from values already in hand (a parameter, a field of a loaded record, a
request header) can decide the answer on its own, it is checked before the `await` it can make
unnecessary. Written the other way round, the function pays for a flag service or a remote lookup on
exactly the calls where the result cannot matter.

```typescript
// Disallowed: the flag service is called even for an item with no voice, where the panel can never
// render.
export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const item = await loadItem(request, params.itemId);
  const voiceEnabled = await isFlagEnabled(request, 'voice-sessions');
  return { item, showVoicePanel: voiceEnabled && item.voiceId !== null };
};

// Correct: the cheap condition short-circuits, so the flag service is called only when it decides
// the answer.
export const loader = async ({ request, params }: Route.LoaderArgs) => {
  const item = await loadItem(request, params.itemId);
  const showVoicePanel = item.voiceId !== null && (await isFlagEnabled(request, 'voice-sessions'));
  return { item, showVoicePanel };
};
```

The reorder is wrong in three cases, and the original order stays in each: the condition is itself
expensive, it reads the awaited value, or the side effects on either side of it must run in a fixed
order.

## Choose the Combinator by What a Failure Means

The four promise combinators differ in one thing that matters to the caller: what a single failure
does to the result. `Promise.all` rejects as soon as any member rejects, and the values of the
members that succeeded are lost to the caller. `Promise.allSettled` never rejects, and reports each
member as fulfilled or rejected. `Promise.race` settles with whichever member settles first, and
`Promise.any` fulfills with the first member that succeeds, rejecting only once every member has
failed. The caller's need picks among them:

| Combinator           | Use it where                                                                    |
| -------------------- | ------------------------------------------------------------------------------- |
| `Promise.all`        | One failure should fail the whole, because the caller needs every value         |
| `Promise.allSettled` | Partial results are useful, and each rejected entry is reported, never dropped  |
| `Promise.race`       | The first promise to settle decides the result, as a timeout or a first answer  |
| `Promise.any`        | The first success among redundant sources is enough, and only all failing fails |

Sending one message to each of a set of users is the common case for `Promise.allSettled`: each send
stands on its own, so one bad address is no reason to report the whole batch as failed. The same
combinator carries a trap of its own. Because it never rejects, a caller that reads only the
fulfilled entries discards every failure without a trace, so each rejected entry is reported against
the item it belongs to.

```typescript
// Disallowed: one failed send rejects the whole, so the caller learns nothing of the sends that
// succeeded.
await Promise.all(users.map(user => sendReceipt(user)));

// Correct: every send settles, and a failure names its user inside the mapper, so no index into
// `users` is needed to report it.
const results = await Promise.allSettled(
  users.map(user =>
    sendReceipt(user).catch((error: unknown) => {
      throw new Error(`The receipt for ${user.id} failed`, { cause: error });
    }),
  ),
);
for (const result of results) {
  if (result.status === 'rejected') {
    logger.error('A receipt failed', result.reason);
  }
}
```

A rejected entry from `Promise.allSettled` carries its reason and nothing that names the item, and
pairing the results back to the input by position needs an indexed read the compiler cannot check.
The mapper therefore names the item in the error it rethrows, which keeps every send independent and
makes each failure attributable.

`Promise.race` and `Promise.any` stop waiting, and they stop nothing else. The members that lose
keep running to completion, so a request that loses a race against a timeout still holds its socket
and its connection until it finishes. Both combinators attach a handler to every member, so a
loser's later rejection is handled rather than ending the process.

## Fire and Forget Is `void` With a Handled Rejection

Some work is started and never waited for: recording an audit entry, warming a cache, emitting an
analytics event. Leaving such a promise unawaited is correct only where the caller needs neither its
value nor the knowledge that it finished, since the caller then returns while the work is still
running.

A promise left that way still rejects, and with no handler its rejection ends the process, as it
does for a promise left behind an `await`. The handler belongs where the promise starts, as a
`.catch` that logs or records the failure, because nothing else will ever observe it. The `void`
operator in front marks the dropped promise as deliberate. `@typescript-eslint/no-floating-promises`
is at `error` in `tooling/eslint/src/configs/base/typescript.mjs`, so a bare promise statement fails
lint, and the rule accepts a `void` expression. It accepts `void` with no `.catch` as well, so the
lint cannot tell a handled drop from an unhandled one, and the handler is held while the code is
written and in review.

```typescript
// Disallowed: the event floats with no handler, so its rejection ends the process.
recordEvent('order-placed');

// Correct: the caller needs neither the event's value nor its completion, and its failure is
// logged where it starts.
void recordEvent('order-placed').catch((error: unknown) => logger.warn('Recording failed', error));
```

A `.catch` that discards the error, as `.catch(() => undefined)` does, is correct in one place only:
on a promise a loader returns unresolved, where the boundary that awaits it still sees the
rejection. On a fire-and-forget promise nothing sees it, so discarding it hides the failure for
good.

## Cap a Fan-Out Over Unbounded Input

A `Promise.all` over a list starts one request per item, all at once. Over a list the code builds
itself that is a fixed width, and over a list the code does not control (a request body, a query
result, every user of an account) the width is whatever the input happens to be. A thousand items
start a thousand requests, each holding memory and a socket, and a provider's rate limit sees them
arrive together.

Database queries add a ceiling the code cannot see. The client holds a fixed pool of connections,
and a query past the pool's size queues inside the client for a free connection rather than running
in parallel. A fan-out wider than the pool therefore gains nothing past the pool's size, and while
it drains, every other request the process serves waits in the same queue behind it. So a fan-out
over uncontrolled input runs under a concurrency cap, and a fan-out of queries is capped at or below
the pool's size.

```typescript
// Disallowed: a list of thousands starts thousands of queries at once, and every one past the pool
// waits for a connection anyway.
await Promise.all(userIds.map(id => recomputeTotals(id)));

// Correct: at most one batch of queries runs at once, and the batch fits inside the pool.
for (let start = 0; start < userIds.length; start += BatchSize) {
  await Promise.all(userIds.slice(start, start + BatchSize).map(id => recomputeTotals(id)));
}
```

Batches are the cap with nothing installed, and they cost something: each batch waits for its
slowest member before the next starts, so the slots a fast member frees sit idle. A pool that starts
the next item the moment any slot frees keeps the cap full. A library that provides one is a new
dependency, and the `package-vetting` skill decides whether it earns a place before any code uses
it.

## Work Over a Set Is Done Once for the Set

Work done once per item of a set pays its cost once per item: each query, API call or file read
carries its own round trip, so the total grows with the set however cheap each one is alone. Running
the per-item calls together in a `Promise.all` shortens the wait and leaves the count unchanged, and
past a connection pool or a provider's rate limit it stops shortening the wait too. Done once over
the whole set, the same work pays one round trip whatever the set's length.

A query issued once per item is the most common form, called the N+1 shape: one query loads the
list, and one more runs for each of its N items. One query over the whole set, filtered with
`In(ids)`, replaces them, and because the database returns the rows flat, the code groups them by
item in memory:

```typescript
// Disallowed: one query per order, so a page of fifty orders issues fifty queries.
const lines = await Promise.all(orderIds.map(orderId => db.lines.findBy({ orderId })));

// Correct: one query over the set, whatever its length, with its rows grouped by order in memory.
const rows = await db.lines.findBy({ orderId: In(orderIds) });
const linesByOrder = Map.groupBy(rows, row => row.orderId);
```

An API call issued once per item is the same shape across a network boundary, and the same
requirement covers it: one call to the API's batch form where it offers one. Where it offers none,
the per-item calls are the only form left, and they run under the cap that
[Cap a Fan-Out Over Unbounded Input](#cap-a-fan-out-over-unbounded-input) sets.

### A Request Fetches a Value Once

The same waste takes a smaller form inside one request, where two consumers each fetch the same
value: a permission check that fetches a record to decide, and a view that fetches it again to
render. The second fetch pays a round trip for a value the request already holds, and the two copies
can disagree if the value changes between the fetches, so the check can pass on one version while
the view renders another. The value is fetched once and handed to every consumer that needs it,
whether it is a row, an API response or a parsed file.

```typescript
// Disallowed: the permission check fetches the order by id, and the view fetches it again.
await assertCanView(user, orderId);
const view = toOrderView(await fetchOrder(orderId));

// Correct: the order is fetched once, and the check and the view both take it.
const order = await fetchOrder(orderId);
assertCanView(user, order);
const view = toOrderView(order);
```

## Where Sequential Awaits Are Correct

Running requests together is a default, not an absolute. Sequential awaits, including an `await`
inside a loop, are the correct form wherever running the requests together would change the result
or break a limit:

- **A genuine dependency**: the second request reads the first's result, and nothing else could
  start meanwhile
- **Order as the contract**: the writes must land in sequence, such as turns appended to a
  transcript
- **One transaction**: the requests run inside a single database transaction, which holds one
  connection, so they run one at a time whatever the code awaits
- **A bounded resource**: a rate limit, a connection pool or a provider's concurrency cap limits how
  many may run at once

Correct sequential awaits are common enough that `no-await-in-loop` is off in
`tooling/eslint/src/configs/base/core.mjs`: at `error` it would demand a suppression on code that
was right to begin with. The cost is that no lint rule reports a sequential `await` that could have
run together, so the requirements on this page are held while the code is written and in review.

## Applying the Convention

The requirements on this page govern new asynchronous code and the code a change already adds to,
moves or rewrites. A loader or a service that predates them comes into conformance when a change
edits it for another reason, never in a sweep of its own.
