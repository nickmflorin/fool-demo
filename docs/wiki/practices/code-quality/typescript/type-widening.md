<!-- Rule-sync: d8be12ae8b6a -->

# Type Widening

A declaration is never typed wider than the value it holds. The one permitted widening is a local,
temporary binding whose type is the narrowest one that compiles, read by nothing outside the lines
it was written for.

## Content

Widening is any move that leaves the compiler knowing less about a value than it did: an annotation
naming a supertype of what is assigned, `string[]` over a tuple, `Record<string, unknown>` over a
known shape, `number` over `1 | 2 | 3`, `readonly string[]` over the member list of an enum. Each is
legal, each compiles, and each is a permanent loss. Everything downstream of the declaration reasons
from the wider type, so a check the narrow type would have made free has to be re-established by
hand, and the value's relationship to the thing it came from (the enum, the tuple, the schema) is
severed at the line that widened it.

The inference is right. A `const` initialized from an expression carries the most exact type the
expression admits, and the reason to annotate over it is never to make the type wider; it is to make
an intent explicit or a contract visible, and both are served by an annotation at least as narrow as
the inference.

### What Belongs Here

This page defines widening and names the shapes it takes. It sets how far a parameter is narrowed,
which argument is kept from inferring a type parameter, which construct checks a value without
widening it, and the single local case where a wider binding is permitted.

### What Does Not

Three neighboring subjects have pages of their own:

- **An assertion, which narrows or redirects a type rather than widening it**:
  [Type Coercion](./type-coercion.md)
- **A guard's source array, where widening is the cast-direction defect**:
  [Type Guards](./type-guards.md)
- **Adding `| undefined` to an index access, which is a correction rather than a widening, because
  the compiler was over-claiming and the annotation makes the type true**:
  [Indexed Access](./indexed-access.md), which requires it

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

Authors write the annotated form most, for a reason that feels sound: a later line compares the
array against an arbitrary string, and the exact type refuses the comparison. The refusal is the
compiler saying that the comparison is asking about the wrong thing. [Type Guards](./type-guards.md)
works through why the cast belongs on the value being tested and never on the source of truth; this
page states the general principle that its cast-direction section is an instance of.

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

## A Parameter Admits Only What the Function Handles

A function's parameter is typed as the values the function does its work for, and nothing wider. A
signature that accepts a member the body then refuses (by returning without doing anything, by
logging and returning, or by throwing) has promised its callers a case it does not handle.

The wide parameter usually arrives innocently. The caller already holds the full union, so taking
the full union makes the call site one line shorter, and the body grows a guard for the member it
has no use for. That guard is a branch that exists only because the type was wide. It is also a
decision made in the wrong place: the function does not know what the excluded member means to the
code that called it, so the only things it can do are nothing, a log line or an exception, and none
of those is an answer. The caller who passes that member gets a call that compiles and silently does
nothing, or fails at run time on a mistake the compiler could have reported.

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

The case does not disappear; it moves to the caller, which is the code that knows what the excluded
member means there. A caller holding the wide type has to narrow before it can call, so what happens
for `sms` is decided in the open, at each call site, by whoever is in a position to decide it. Two
callers may well decide differently, which the single guard inside the function could never express.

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

A throw is the worst of the three forms, because it converts a compile error into a run-time one on
a path a test has to find. The subset is declared from its parent, never restated, which
[Exhaustiveness](./exhaustiveness.md) covers under its subsets. The one place a function rightly
accepts more than it handles is a boundary receiving untrusted input, which validates and refuses
before anything dispatches, and the same page governs that.

## Code That Forwards a Value Keeps the Type It Was Handed

Narrowing a parameter to what the function handles has a limit, and overshooting it is a defect of
its own. A parameter is narrowed to what the function **decides from**. Code that passes a value on
without branching on it (a relay, a log line, a payload handed through) takes the type of its
source, derived from the source's declaration. Narrowing it to the members that happen to arrive
today looks like precision and is a decision moved into a module that makes none: that module now
has to change whenever the set does, and the place that really decides is no longer the only place
that knows the set.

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

The wide type in the correct form is still derived, never restated: `GatewayRefusal['reason']`
follows the source, and `string` would sever it. So the question to ask of a parameter is where the
decision about its value is made. That place takes the narrow type, and everything the value passes
through on the way takes the source's.

## An Argument Checked Against a Type Parameter Never Infers It

Inference is where a widening happens with no annotation to point at. A generic function infers a
type parameter from every argument that mentions it, and it resolves a disagreement between two
arguments by taking the union. So an argument meant to be **checked** against the parameter widens
it instead: the mistake the signature was written to catch becomes a member of the type. Mark that
argument `NoInfer<T>`. The parameter is then inferred from the arguments that define it, and the
marked one is held to the result.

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
/* Error: "Argument of type '"fax"' is not assignable to parameter of type '"email" | "push"'." */
createNotifier(['email', 'push'], 'fax');
```

The test for each parameter that mentions a type parameter is whether it **defines** the set or is
**drawn from** it. A default, a selected value, an initial state and a key into a supplied record
are drawn from it, and each takes `NoInfer`. The failure slips past review because the generic
signature looks strict: `defaultChannel: C` reads as "one of the channels", and only a call with a
wrong value shows that it means "one more channel".

## `satisfies` Checks Without Widening

`satisfies` is the construct that answers the usual reason for widening. It validates an expression
against a type and leaves the expression's own type in place, so the declaration is checked for
excess or missing keys and still carries the keys it was written with. A string value is still
widened to `string` where the checked type asks only for `string`, so a table whose literal values
matter adds `as const` in front of the `satisfies`. [Type Coercion](./type-coercion.md) compares
`satisfies` with an annotation and an assertion in a table; the row that matters for widening is
that `const x: T = value` widens `x` to `T` and `value satisfies T` does not.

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

What is never permitted is the same move on anything with a longer reach: an exported constant, a
member of a type, a parameter, a return type, a field. Those are read by code that cannot see why
the type was widened, and they inherit the loss without the reason.

## Applying the Convention

The rule governs new declarations and deliberate rewrites. Remove a widening annotation from a
declaration already being edited, and let the inference stand; do not sweep the tree for them as a
side effect of unrelated work.
