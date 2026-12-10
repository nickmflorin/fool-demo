---
description:
  'No two positional parameters share a type; the parameters the name implies are positional and
  first, everything else is one options object, last'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/function-signatures.md -->

# Function Signatures

No two positional parameters share a type. The parameters the function's name implies are
positional, first and few; everything else arrives in one options object, last.

Which syntactic form declares the function and how a parameter object is destructured is
`docs/wiki/practices/code-quality/style/function-declarations.md`. How a parameter is documented is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/functions.md`.

## Two Positional Parameters Never Share a Type

- **No two positional parameters share a type, whatever the names say.**
- **Where two values of one type are genuinely a pair (a range, a coordinate), make them one object
  with named members.**
- **A rest parameter is not two parameters.** `(...ids: string[])` declares one collection whose
  members are interchangeable by construction, and the rule does not reach it.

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
two values are genuinely a pair (a range, a coordinate), they are one object with named members.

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

- **The parameters a function's name implies are positional, come first, and number one or two.**
- **Everything the name does not imply arrives in one options interface named `<Function>Options`,
  last.**

A function's name says what its primary arguments are. `findUser` takes a user id;
`renderTranscript` takes a transcript; `retire(item)` takes an item. Those are positional, they come
first, and there are one or two of them. Everything the name does not imply (a flag, a source
override, a limit, a behavior on a miss) arrives in one options interface named `<Function>Options`,
last.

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

- **The options object is itself optional when every member is.**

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

- **A trailing positional the name does not explain is refused, and a positional boolean is a flag
  argument by any name.**

```typescript
// Disallowed: nothing about `findUser` says what the boolean is, and `findUser(id, true)` says it
// even less.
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

Five recurring kinds of signature each take their shape from the two rules above:

- **A primary argument and a callback: the callback is what the name implies, so it is positional,
  as in `onEach(items, visit)`.**
- **A callback that is one of several configurable behaviors is a member of the options object
  instead, as in `dispatch(reminders, { onFailure })`.**
- **A constructor with several values of one type takes them as one options object**:
  `new Rect(0, 0, 100, 100)` is four numbers in an order the reader has to remember, and
  `new Rect({ x: 0, y: 0, width: 100, height: 100 })` is the same information, named.
- **A NestJS provider's constructor is exempt from the options rule (the container injects
  positionally by type) and still bound by the same-type rule, which the container resolves with an
  injection token where two dependencies share one.**
- **A function that takes only supplementary arguments, one whose name implies no primary argument,
  takes a single options object and nothing positional**, as in `listSessions({ itemId, limit })`.
- **A primary argument that is a pair becomes one positional of a named shape**: two positionals of
  one type that are one thing (the `between(start, end)` above), and the shape is the type the rest
  of the code passes around.
- **In an overload set, every overload keeps the same positional parameters in the same positions,
  and varies the options object or the return type.**
- **An overload that reorders positionals defeats the point of a positional.**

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

- **A signature that breaks either rule is reshaped when its function is already being changed, and
  every caller moves with it.**
- **A signature is never reshaped as a side effect of unrelated work.**
