---
description:
  'A declaration is never typed wider than the value it holds; the one permitted widening is local,
  temporary and exact'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'model'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/type-widening.md -->

# Type Widening

A declaration is never typed wider than the value it holds. Widening is any move that leaves the
compiler knowing less about a value than it did: an annotation naming a supertype of what is
assigned, `string[]` over a tuple, `Record<string, unknown>` over a known shape, `number` over
`1 | 2 | 3`, `readonly string[]` over the member list of an enum. An annotation over an inference is
at least as narrow as the inference, never wider.

Three neighboring subjects have pages of their own:

- An assertion, which narrows or redirects a type, is
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`.
- A guard's source array is `docs/wiki/practices/code-quality/typescript/type-guards.md`.
- Adding `| undefined` to an index access, which
  `docs/wiki/practices/code-quality/typescript/indexed-access.md` requires, is a correction rather
  than a widening: the annotation makes the type true.

## The Rule

```typescript
enum GoalIntent {
  Archive = 'archive',
  Create = 'create',
}

// Disallowed: the annotation discards the enum. `GoalIntentValues` is an array of strings that
// happens to hold intents, and nothing downstream can prove membership from it.
const GoalIntentValues: readonly string[] = Object.values(GoalIntent);

// Correct: inferred as `GoalIntent[]`, so the array is still the enum's member list.
const GoalIntentValues = Object.values(GoalIntent);
```

Where the exact type refuses a comparison against an arbitrary string, the cast belongs on the value
being tested and never on the source of truth
(`docs/wiki/practices/code-quality/typescript/type-guards.md`).

- **Put a cast on the value being tested and never on the source of truth, where the exact type
  refuses a comparison against an arbitrary string.**

## The Shapes It Takes

Each of these loses information a reader would expect the type to carry:

```typescript
// Disallowed: `status` is `string`, so `status === 'archived'` compiles against a value that can
// only ever be `'active'`.
const status: string = 'active';

// Correct: the literal, or the union the reassignments require.
const status = 'active';
let phase: 'idle' | 'connecting' | 'live' = 'idle';
```

```typescript
// Disallowed: `RetryConfig.attempts` is `number`, and so is `RetryConfig.anything`. The known keys
// are gone.
const RetryConfig: Record<string, number> = { attempts: 3, backoffMs: 500 };

// Correct: the keys are checked against the shape, and the declaration keeps them.
const RetryConfig = { attempts: 3, backoffMs: 500 } satisfies Record<string, number>;
```

```typescript
// Disallowed: the tuple's positions are the whole point, and `string[]` erases them.
const parts: string[] = [scheme, host];

// Correct: two named positions, typed as such.
const parts: readonly [scheme: string, host: string] = [scheme, host];
```

```typescript
type MomentKind = 'cancelled' | 'held' | 'scheduled';

const Labels = {
  cancelled: 'Cancelled',
  held: 'Held',
  scheduled: 'Scheduled',
} as const satisfies Record<MomentKind, string>;

// Disallowed: every caller passes a `MomentKind`, and the parameter accepts anything, so the body
// needs a guard and a fallback that no caller ever reaches.
const labelFor = (kind: string): string => (isMomentKind(kind) ? Labels[kind] : kind);

// Correct: the parameter is the union, so the lookup is exhaustive and no fallback is needed.
const labelFor = (kind: MomentKind): string => Labels[kind];
```

A return type wider than what is returned is the same defect facing outward: `Item | null` on a
function that never returns `null` obliges every caller to handle a case that cannot occur, and
`Promise<unknown>` on a function whose result has a shape hands the shape back to the caller to
re-derive. Annotate the return with what the body produces.

- **Annotate the return with what the body produces, never a type wider than what is returned.**

## A Parameter Admits Only What the Function Handles

A function's parameter is typed as the values the function does its work for, and nothing wider. A
signature that accepts a member the body then refuses (by returning without doing anything, by
logging and returning, or by throwing) is disallowed.

- **Type a function's parameter as the values the function does its work for, and nothing wider.**
- **Never write a signature that accepts a member the body then refuses, by returning without doing
  anything, by logging and returning, or by throwing.**

```typescript
type Channel = 'email' | 'push' | 'sms';

// Disallowed: the signature admits `sms` and the body's answer to it is to do nothing. A caller
// passing `sms` compiles, sends no reminder, and is told nothing.
const sendReminder = (channel: Channel, reminder: Reminder): void => {
  if (channel === 'sms') {
    logger.warn('Reminders are not sent over SMS.');
    return;
  }
  /* ... */
};

// Correct: the function takes the channels it sends on, and the refusing branch is gone.
type ReminderChannel = Exclude<Channel, 'sms'>;

const sendReminder = (channel: ReminderChannel, reminder: Reminder): void => {
  /* ... */
};
```

The excluded case moves to the caller, which narrows before calling and decides what the member
means there.

- **Move the excluded case to the caller, which narrows before calling and decides what the member
  means there.**

```typescript
// Correct: the caller narrows, and what an SMS preference means here is stated here.
if (preference.channel === 'sms') {
  return scheduleSmsDigest(preference);
}
sendReminder(preference.channel, reminder);

// Disallowed: against the wide signature, the caller hands every channel on, and what an SMS
// preference means is decided by a function that can only log and return.
sendReminder(preference.channel, reminder);
```

The subset is declared from its parent, never restated, per
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`. The one place a function rightly
accepts more than it handles is a boundary receiving untrusted input, which validates and refuses
before anything dispatches, and the same page governs that.

- **Declare the subset from its parent, never restated.**
- **Accept more than the function handles only at a boundary receiving untrusted input, which
  validates and refuses before anything dispatches.**

## Code That Forwards a Value Keeps the Type It Was Handed

A parameter is narrowed to what the function decides from. Code that passes a value on without
branching on it (a relay, a log line, a payload handed through) takes the type of its source,
derived from the source's declaration, never narrowed to the members that arrive today.

- **Type a parameter narrowed to what the function decides from.**
- **Give code that passes a value on without branching on it the type of its source, derived from
  the source's declaration and never narrowed to the members that arrive today.**

```typescript
interface GatewayRefusal {
  readonly reason: 'plan-expired' | 'quota-exhausted';
}

// Correct: the audit log records whichever reason the gateway refused with and branches on none,
// so it takes the gateway's own type.
const recordRefusal = (reason: GatewayRefusal['reason']): void => audit.write({ reason });

// Disallowed: the log names the two reasons it receives today, so a third reason the gateway adds
// is a compile error in a module that never needed to know the set.
const recordRefusal = (reason: 'plan-expired' | 'quota-exhausted'): void => audit.write({ reason });
```

The type is derived, never restated: `GatewayRefusal['reason']` follows the source, and `string`
would sever it.

- **Derive the forwarded type from the source and never restate it.**

## An Argument Checked Against a Type Parameter Never Infers It

An argument meant to be **checked** against a type parameter, not to define it, is marked
`NoInfer<T>`, so the parameter is inferred from the arguments that define it.

- **Mark an argument meant to be checked against a type parameter, not to define it, `NoInfer<T>`.**

```typescript
// Disallowed: `defaultChannel` takes part in inferring `C`, so 'fax' widens `C` to include it and
// the call compiles with a default no channel offers.
const createNotifier = <C extends string>(
  channels: readonly C[],
  defaultChannel: C,
): Notifier<C> => {
  /* ... */
};
createNotifier(['email', 'push'], 'fax');

// Correct: `C` is inferred from `channels` alone, and 'fax' is an error.
const createNotifier = <C extends string>(
  channels: readonly C[],
  defaultChannel: NoInfer<C>,
): Notifier<C> => {
  /* ... */
};
```

The test for each parameter that mentions a type parameter is whether it **defines** the set or is
**drawn from** it. A default, a selected value, an initial state and a key into a supplied record
are drawn from it, and each takes `NoInfer`.

- **Give a default, a selected value, an initial state and a key into a supplied record `NoInfer`,
  because each is drawn from the type parameter's set rather than defining it.**

## `satisfies` Checks Without Widening

`value satisfies T` checks the expression and leaves its own type in place; `const x: T = value`
widens `x` to `T`. A string value still widens to `string` where the checked type asks only for
`string`, so a table whose literal values matter is written `as const satisfies`.

- **Write a table whose literal values matter `as const satisfies`.**

```typescript
type MomentKind = 'cancelled' | 'held' | 'scheduled';

// Correct: `Labels.scheduled` is the literal `'Scheduled'`, and a missing member of `MomentKind`
// is a compile error on this line.
const Labels = {
  cancelled: 'Cancelled',
  held: 'Held',
  scheduled: 'Scheduled',
} as const satisfies Record<MomentKind, string>;

// Disallowed: the annotation checks the same keys, and widens `Labels.scheduled` to `string`.
const Labels: Record<MomentKind, string> = {
  cancelled: 'Cancelled',
  held: 'Held',
  scheduled: 'Scheduled',
} as const;
```

## The One Permitted Widening Is Local, Temporary and Exact

A widening is permitted where a binding has to be wider than its initializer for the lines directly
beneath it to compile, and three things hold: the binding is local to the function, nothing outside
those lines reads it, and the type is the narrowest one that compiles, which is the exact union the
reassignments need and never `string`.

- **Widen a binding only where it has to be wider than its initializer for the lines directly
  beneath it to compile, the binding is local to the function, nothing outside those lines reads it,
  and the type is the narrowest one that compiles, which is the exact union the reassignments need
  and never `string`.**

```typescript
// Justified: the binding is typed wider than its initializer, `'idle'`, by exactly the members the
// assignment below needs, never out to the `string` an unannotated `let` infers, and nothing beyond
// this function reads `phase`.
let phase: 'idle' | 'connecting' | 'live' = 'idle';
socket.on('connecting', () => {
  phase = 'connecting';
});

// Disallowed: the binding is widened past the members the reassignments need, so any string at all
// can be assigned to `phase` and compared against it.
let phase: string = 'idle';
socket.on('connecting', () => {
  phase = 'connecting';
});
```

- **Never make the same move on anything with a longer reach: an exported constant, a member of a
  type, a parameter, a return type, a field.**

## Applying the Convention

- **A conversion removes the widening annotation and lets the inference stand.**
