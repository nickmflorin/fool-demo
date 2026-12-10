---
description:
  'Independent awaits run together, a dependent request chains inside its own promise, no started
  promise waits behind another await, a request only one branch reads starts in that branch, the
  combinator fits what a failure means, an unawaited promise handles its rejection, an unbounded
  fan-out is capped, and work per item or per consumer is done once'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['performance.network', 'correctness.async']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/async-concurrency.md -->

# Async Concurrency

Every `await` pays a full round trip before the code after it runs. These requirements bind every
asynchronous function: a React Router loader or action, a NestJS service, controller or resolver,
and any script:

- **Requests that do not depend on one another start together and are awaited together.**
- **A request that depends on another chains off that request's own promise**, inside the same
  `Promise.all`, never after an `await` of it.
- **A started promise is never left waiting behind another `await`.**
- **A request that only one branch needs starts inside that branch.**
- **A cheap synchronous condition is checked before the `await` it can make unnecessary.**
- **The combinator over a set of promises is chosen by what one failure means for the whole.**
- **A promise nobody awaits is written `void` with its rejection handled where it starts.**
- **A fan-out over input the code does not control runs under a concurrency cap.**
- **Work repeated once per item of a set is done once over the set**, and a value one request needs
  in several places is fetched once.

## Independent Awaits Run Together

- **Two requests where neither reads the other's result go in one `Promise.all`.**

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

- **Start every request before the first `await`, and await them in one `Promise.all`.**
- **Chain a dependent request with `.then` on the promise it reads**, inside that `Promise.all`.
- **Never await the request a chain depends on and then start the rest**: everything started after
  that `await` also waits on it, whether it reads its result or not.
- **Never leave a started promise waiting behind another `await`**: a rejection landing while it
  waits has no handler, and Node exits the process. `Promise.all` attaches a handler to every
  promise the moment it is called.
- **The one exception is a promise a loader returns unresolved for a boundary to await.**
- **A library that schedules a dependency graph is a new dependency**, and goes through the
  `package-vetting` skill before any code uses it.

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

- **A request started early and awaited late is held to the same `Promise.all`.**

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

A promise a loader returns unresolved, for a boundary deeper in the tree to await, is the one
started promise that waits behind an `await`. React Router attaches its own handler only once every
matched loader has settled.

- **The loader attaches a handler on a branch before its first `await`.** The branch marks the
  rejection handled, and the returned promise still rejects for the boundary.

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

- **Over a list, each item's dependent request chains off that item's promise**, so a slow item
  delays only itself.
- **Two `Promise.all` passes, the second over the first's results, are disallowed.**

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

- **A request whose value one branch uses is started inside that branch, never above it.**
- **Starting it above the branch and awaiting it inside is disallowed too**: on the path that
  returns early, the promise is never awaited, so its rejection has no handler.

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

- **A request every path reads is never deferred**: it starts before the first `await`, in one
  `Promise.all`.

### A Cheap Synchronous Condition Runs Before the Await

- **A condition built from values already in hand** (a parameter, a field of a loaded record, a
  request header) **that can make an `await` unnecessary is checked above that `await`.**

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

- **The original order stays where the condition is itself expensive**, where it reads the awaited
  value, or where side effects must run in a fixed order.

## Choose the Combinator by What a Failure Means

The combinator over a set of promises is the one whose failure behavior matches the caller's need:

- **Use `Promise.all` where one failure should fail the whole**, because the caller needs every
  value.
- **Use `Promise.allSettled` where partial results are useful**, and report each rejected entry,
  never dropping one.
- **Use `Promise.race` where the first promise to settle decides the result**, as a timeout or a
  first answer.
- **Use `Promise.any` where the first success among redundant sources is enough**, and only all
  failing fails.

| Combinator           | Use it where                                                                    |
| -------------------- | ------------------------------------------------------------------------------- |
| `Promise.all`        | One failure should fail the whole, because the caller needs every value         |
| `Promise.allSettled` | Partial results are useful, and each rejected entry is reported, never dropped  |
| `Promise.race`       | The first promise to settle decides the result, as a timeout or a first answer  |
| `Promise.any`        | The first success among redundant sources is enough, and only all failing fails |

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

## Fire and Forget Is `void` With a Handled Rejection

- **A promise is left unawaited only where the caller needs neither its value nor its completion.**
- **An unawaited promise handles its rejection where it starts**, with a `.catch` that logs or
  records the failure, and is written `void promise.catch(...)`.
- **A bare floating promise is disallowed.** `@typescript-eslint/no-floating-promises` is at `error`
  in `tooling/eslint/src/configs/base/typescript.mjs`, and it accepts the `void` expression.
- **A `.catch` that discards the error is correct only on a promise a loader returns unresolved**,
  whose boundary still sees the rejection.

```typescript
// Disallowed: the event floats with no handler, so its rejection ends the process.
recordEvent('order-placed');

// Correct: the caller needs neither the event's value nor its completion, and its failure is
// logged where it starts.
void recordEvent('order-placed').catch((error: unknown) => logger.warn('Recording failed', error));
```

## Cap a Fan-Out Over Unbounded Input

- **A `Promise.all` over a list the code does not control** (a request body, a query result, a
  subscriber list) **runs under a concurrency cap**, never as one fan-out of the list's whole
  length.
- **A fan-out of database queries is capped at or below the connection pool's size**: queries past
  the pool queue for a free connection rather than running in parallel.
- **A library that limits concurrency is a new dependency**, and goes through the `package-vetting`
  skill before any code uses it.

```typescript
// Disallowed: a list of thousands starts thousands of queries at once, and every one past the pool
// waits for a connection anyway.
await Promise.all(userIds.map(id => recomputeTotals(id)));

// Correct: at most one batch of queries runs at once, and the batch fits inside the pool.
for (let start = 0; start < userIds.length; start += BatchSize) {
  await Promise.all(userIds.slice(start, start + BatchSize).map(id => recomputeTotals(id)));
}
```

## Work Over a Set Is Done Once for the Set

- **Work repeated once per item of a set** (a query, an API call, a read of a file) **is done once
  over the whole set**, so the number of round trips no longer grows with the set.
- **A query issued once per item, the N+1 shape, becomes one query over the set**, such as an
  `In(ids)` filter, with its rows grouped by item in memory.
- **An API call issued once per item becomes one call to the API's batch form where it has one**,
  and otherwise runs under the cap in "Cap a Fan-Out Over Unbounded Input".
- **A value one request needs in several places** (a row, an API response, a parsed file) **is
  fetched once** and handed to every consumer that needs it, never fetched again by each.

```typescript
// Disallowed: one query per order, so a page of fifty orders issues fifty queries.
const lines = await Promise.all(orderIds.map(orderId => db.lines.findBy({ orderId })));

// Correct: one query over the set, whatever its length, with its rows grouped by order in memory.
const rows = await db.lines.findBy({ orderId: In(orderIds) });
const linesByOrder = Map.groupBy(rows, row => row.orderId);
```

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

An `await` in sequence, or inside a loop, is correct where running the requests together would
change the result or break a limit:

- **The second request reads the first's result and nothing else could start meanwhile.**
- **The order of the writes is the contract**, such as appending turns to a transcript.
- **The requests run inside one database transaction**, which holds a single connection.
- **A rate limit, a connection pool or another bounded resource caps how many may run at once.**

`no-await-in-loop` is off in `tooling/eslint/src/configs/base/core.mjs` and no lint rule reports a
sequential `await` that could have run together, so these requirements are held in writing and in
review.
