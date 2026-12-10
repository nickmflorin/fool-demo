<!-- Rule-sync: 7b8022293879 -->

# Function Signatures

No two positional parameters share a type. The parameters the function's name implies are
positional, first and few; everything else arrives in one options object, last.

## Content

The compiler checks that each argument has its parameter's type. It cannot check that the arguments
are in the right order when two parameters share a type, because a swap is type-correct:
`transferSession(itemId, sessionId)` is as well typed as `transferSession(sessionId, itemId)`. That
is the one class of call-site defect the signature can make impossible to write, and the rules on
this page are the shape that does it. The same shape makes a call readable without the definition
open: the primary argument is where the name says it is, and every other one is named at the call.

### What Belongs Here

This page sets what a function, method or constructor takes and in what form: which parameters are
positional, which move into an options object, and the prohibition on two positional parameters of
one type.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which syntactic form declares the function, and how a parameter object is destructured in the
  signature**: [Function Declarations](../style/function-declarations.md)
- **How a parameter is documented**:
  [Functions](../style/commenting/jsdoc/applications/functions.md), in the JSDoc module

## Two Positional Parameters Never Share a Type

```typescript
// Disallowed: both call orders compile. Descriptive names help the reader of this line and do
// nothing for the caller, who writes `transferSession(a.id, b.id)`.
const transferSession = (sessionId: string, itemId: string): Promise<void> => {
  /* ... */
};

// Correct: the caller names each value, and the compiler checks the names.
interface TransferSessionArgs {
  readonly sessionId: string;
  readonly itemId: string;
}

const transferSession = ({ sessionId, itemId }: TransferSessionArgs): Promise<void> => {
  /* ... */
};
```

The prohibition is on the type, whatever the names say. Two `string` ids, two `number` bounds, two
`boolean` flags, two `DateTime` endpoints: each pair is a swap the compiler cannot see. Where the
two values are genuinely a pair (a range, a coordinate), they are one object with named members,
which is what a range is anyway:

```typescript
// Disallowed: `between(end, start)` compiles and returns an invalid interval, silently.
const between = (start: DateTime, end: DateTime): Interval => Interval.fromDateTimes(start, end);

// Correct: the pair is a shape, and its members are named at every call.
interface DateRange {
  readonly start: DateTime;
  readonly end: DateTime;
}

const between = ({ start, end }: DateRange): Interval => Interval.fromDateTimes(start, end);
```

A rest parameter is not two parameters. `(...ids: string[])` declares one collection whose members
are interchangeable by construction, and the rule does not reach it.

## The Name Implies the Positional Parameters

A function's name says what its primary arguments are. `findUser` takes a user id;
`renderTranscript` takes a transcript; `retire(item)` takes an item. Those are positional, they come
first, and there are one or two of them. Everything the name does not imply (a flag, a source
override, a limit, a behavior on a miss) is supplementary, and supplementary arguments arrive in one
options interface named `<Function>Options`, last.

```typescript
// Correct: `userId` is what `findUser` obviously takes, and the rest is named at the call.
interface FindUserOptions {
  readonly throwIfMissing: boolean;
  /**
   * Whether alternative sources are consulted when the primary source yields no user.
   *
   * @default false
   */
  readonly checkOtherSources?: boolean;
}

const findUser = (userId: string, options: FindUserOptions): User | undefined => {
  /* ... */
};

findUser(userId, { throwIfMissing: true });

// Disallowed: the flag is positional though the name does not imply it, so the call carries a bare
// `true` that says nothing about what it switches.
const findUser = (userId: string, throwIfMissing: boolean): User | undefined => {
  /* ... */
};

findUser(userId, true);
```

The options object is itself optional when every member is:

```typescript
// Correct: the options are optional as a whole, and the primary argument stands alone.
interface FindUserOptions {
  readonly throwIfMissing?: boolean;
  /**
   * Whether alternative sources are consulted when the primary source yields no user.
   *
   * @default false
   */
  readonly checkOtherSources?: boolean;
}

const findUser = (userId: string, options?: FindUserOptions): User | undefined => {
  /* ... */
};

findUser(userId);
findUser(userId, { checkOtherSources: true });
```

What the positional-then-options shape refuses is a trailing positional that the name does not
explain:

```typescript
// Disallowed: nothing about `findUser` says what the boolean is, and `findUser(id, true)` says it
// even less. A positional boolean is a flag argument by any name.
const findUser = (userId: string, throwIfMissing?: boolean): User | undefined => {
  /* ... */
};

// Disallowed: three positionals of which only the first is implied by the name, and two of them
// share a type.
const findUser = (userId: string, source: string, fallback: string): User | undefined => {
  /* ... */
};
```

## Patterns That Follow From the Two Rules

Five recurring kinds of signature each take their shape from the same-type rule and the name rule:

- **A primary argument and a callback**: the callback is what the name implies, so it is positional,
  as in `onEach(items, visit)`. A callback that is one of several configurable behaviors is a member
  of the options object instead, as in `dispatch(reminders, { onFailure })`.
- **A constructor with several values of one type**: `new Rect(0, 0, 100, 100)` is four numbers in
  an order the reader has to remember, and `new Rect({ x: 0, y: 0, width: 100, height: 100 })` is
  the same information, named. A NestJS provider's constructor is exempt from the options rule (the
  container injects positionally by type) and still bound by the same-type rule, which the container
  resolves with an injection token where two dependencies share one.
- **A function that takes only supplementary arguments**: a function whose name implies no primary
  argument takes a single options object and nothing positional, as in
  `listSessions({ itemId, limit })`.
- **A primary argument that is a pair**: two positionals of one type that are one thing, such as the
  `between(start, end)` range under _Two Positional Parameters Never Share a Type_, become one
  positional of a named shape, and the shape is the type the rest of the code passes around.
- **An overload set**: every overload keeps the same positional parameters in the same positions,
  and varies the options object or the return type. An overload that reorders positionals defeats
  the point of a positional.

Applied together to a signature that grew one positional at a time, the two rules leave the argument
the name implies and move everything else into the options object:

```typescript
// Correct: one positional the name implies, and a shape the caller cannot get out of order.
const scheduleReminder = (session: Session, options: ScheduleReminderOptions): Reminder => {
  /* ... */
};

// Disallowed: two numbers, one string and a boolean, in an order nothing on the call site records.
const scheduleReminder = (
  sessionId: string,
  delayMs: number,
  retries: number,
  notifyItem: boolean,
): Reminder => {
  /* ... */
};
```

## Applying the Convention

This governs new signatures and deliberate rewrites. A signature already in the tree that breaks
either rule is reshaped when its function is already being changed, and the reshaping is a call-site
change (every caller moves with it), so it is never made as a side effect of unrelated work. The
convention does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.
