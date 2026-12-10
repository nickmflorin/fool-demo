<!-- Rule-sync: a342f2ae5ae1 -->

# Exhaustiveness

<!-- illustrative-names: @larder/api-contract @larder/lib -->

This page sets how a branch over a literal union, enum or discriminant is made compiler-verified.

## Content

Any conditional that branches on a **finite** type (a string- or number-literal union, a TypeScript
`enum`, a discriminated union's tag other than a boolean one) must handle every member of that type
in a form the compiler can verify. A branch structure that merely happens to cover every case today
is not enough; the compiler has to be the thing that guarantees it.

The whole value of a finite type is that its members are known at compile time, and that value is
only realized if adding or removing a member is a **compile error at every site that branches on
it**. When a chain of conditionals silently falls through, adding a member produces a program that
still compiles and still passes the linter, but now returns `undefined`, renders nothing, or drops a
record on the floor at some site nobody remembered to update. The defect surfaces in production, far
from the one-line type change that caused it.

A `default` that returns a fallback is therefore worse than no `default` at all. It is a permanent,
silent opt-out from the guarantee. It is also invisible, because it looks like defensiveness.

### What Belongs Here

This page sets the ordered preference for exhaustive dispatch over finite types, the gate on the
last resort, how a union is sliced so that a function is typed against exactly the members it
handles, how an untrusted value is admitted into the finite set before any dispatch runs, how a
function handles a few members of a union and gives the rest one answer, and why a boolean is never
switched on.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the union and its guard are declared**: [Type Guards](./type-guards.md)
- **Coercion of values whose shape is unknown rather than merely unverified**:
  [Type Coercion](./type-coercion.md)

## What Is Disallowed

Five forms are disallowed when branching on a finite type:

- An `if`/`else if` chain with no `else`, where falling off the end yields `undefined` implicitly
- An `if`/`else if` chain ending in an unconditional `return`, or in an `else` that produces a real
  value. The two are the same defect wearing different syntax: each is a catch-all that absorbs
  every member added later, and each compiles silently.
- A `switch` with a `default` clause that returns, renders or throws a real value
- A lookup object typed `Record<string, T>`, `Partial<Record<Union, T>>`, or left unannotated
- A value chosen by comparing against a member (`===`, `!==`, `==`, `!=`) or by a membership test on
  a fixed member list (`.includes`, `.has` on an array literal, a `new Set` over one, or a tuple).
  Each is a catch-all in the same sense as a trailing `else`: the members it does not name are
  treated alike, so a member added later is absorbed silently.

Where the comparison chooses a value, a `Record<Union, T>` lookup whose value is the result requires
a decision for each member. Where it chooses a branch, a `switch` that groups the members sharing a
result requires one too. A union of two members is no exception to either, because a third arrives
the same way.

A predicate that sets one member apart is a `switch` and never a `Record<Union, boolean>` named for
that member. A table that is true only for `Present` coins a term for what the member's own name
already says, and the reader must look up a second name to learn that `Present` is the case that
proceeds. The `switch` groups the members that share a result into one case body and lets the
special member's case hold the rest of the function, so nothing is named twice and a member added
later is a compile error at the `switch`. A boolean table is no replacement for the comparison even
where it names no single member, because
[A Record Is Read as an Output, Never as a Pivot](#a-record-is-read-as-an-output-never-as-a-pivot)
argues that a table read as the test of a branch hides the decision. The lookup sits where its
answer is used, never inside a function that only returns it, as
[A Function That Only Answers Membership](#a-function-that-only-answers-membership) argues.

```typescript
type Availability = 'absent' | 'newer' | 'present';

// Disallowed: `IsAttributable` coins a name for what the `present` member already says.
const IsAttributable = {
  absent: false,
  newer: false,
  present: true,
} as const satisfies Record<Availability, boolean>;

const reasonOf = (availability: Availability, body: string): null | string => {
  if (!IsAttributable[availability]) {
    return 'unavailable';
  }
  return body.trim() === '' ? 'empty' : null;
};
```

```typescript
// Correct: the members that share a result are grouped, and `present` holds the rest of the body.
const reasonOf = (availability: Availability, body: string): null | string => {
  switch (availability) {
    case 'absent':
    case 'newer':
      return 'unavailable';
    case 'present':
      if (body.trim() === '') {
        return 'empty';
      }
      return null;
  }
};
```

A `default` clause over a finite type is allowed for exactly one purpose: proving exhaustiveness
with a `never` assertion. It must never produce a real value.

An `if`/`else if` chain is admissible only where neither a lookup record nor a `switch` can express
the dispatch, and only when it ends in `return assertNever(value)` (the helper described under
Approach 3). That assertion is required rather than preferred, because no chain earns the compiler's
check from its own conditions (only a `switch` covering the union does that), so a chain has no
compiler-checked terminus available to it except the one written by hand.

### Comparisons That Are Not This Violation

Several shapes of comparison are not this violation, because none of them leaves a catch-all for a
member added later to fall into:

1. **A Pinned Guard Clause That Exits**: an `if` whose consequent exits and which has no `else`,
   followed by a statement that pins what is left of the set
2. **A Chain Ending in `assertNever`**: the one admissible chain above
3. **A Type-Guard Argument Cast**: a membership test on a value cast to the member type
4. **A `typeof` Comparison**: a test of a value's JavaScript type
5. **A Predicate Callback Over a Collection**: a callback that selects elements by one named member
6. **A Comparison That Names a Boolean**: a boolean that names one member
7. **A Presence Check**: a comparison against `null` or `undefined` over a set with two or more
   literal members
8. **A Runtime List**: a membership test on a list built at runtime, such as the error codes a
   response carries, which holds whatever arrived rather than members written in the source

#### A Pinned Guard Clause That Exits

A guard clause that exits has no `else`, but the code after it is still a second branch: every
member the guard does not name runs it, and so does a member added later. The guard is therefore
exempt only where a later statement of the same block pins what is left of the set, so that the
added member fails to compile there. A pin takes one of these forms:

- A `value satisfies` statement naming each remaining member explicitly
- An `assertNever(value)` call, or a `never`-typed `const` initialized with the value
- A `switch` over the same value whose `default` holds a `never` pin over it

```typescript
type HoldReason = 'fraud' | undefined;

// Disallowed: nothing says the only reason left is `undefined`, so a reason added to `HoldReason`
// takes the shipping label and compiles.
const labelOf = (reason: HoldReason): string => {
  if (reason === 'fraud') {
    return 'Held for review';
  }
  return 'Ready to ship';
};

// Correct: the statement after the guard pins what is left, so a reason added to `HoldReason`
// fails to compile on that line.
const labelOf = (reason: HoldReason): string => {
  if (reason === 'fraud') {
    return 'Held for review';
  }
  reason satisfies undefined;
  return 'Ready to ship';
};
```

An unpinned guard is a comparison that chooses on a member, however short the function is.

A `satisfies` pin names each remaining member explicitly. Every constituent of its annotation is a
single member: a literal type, `null`, `undefined`, an enum or frozen-object member such as
`Role.Editor`, or `typeof X.Member`. A `satisfies` over the whole set, as in `role satisfies Role`,
is not a pin, because the set grows with each added member and the statement keeps compiling.

A `switch` over the value is a pin only where its `default` holds a `never` pin over the same value,
as `const _exhaustive: never = value;` or `assertNever(value)`. A switch that covers some members
and falls through is not a pin, because it leaves an added member unhandled.

```typescript
type Role = 'admin' | 'editor' | 'viewer';

// Disallowed: `satisfies` over the whole set pins nothing, so a role added to `Role` still
// compiles and takes the member label.
const labelOf = (role: Role): string => {
  if (role === 'admin') {
    return 'Administrator';
  }
  role satisfies Role;
  return 'Member';
};

// Correct: the pin names each remaining member, so a role added to `Role` fails to compile on that
// line.
const labelOf = (role: Role): string => {
  if (role === 'admin') {
    return 'Administrator';
  }
  role satisfies 'editor' | 'viewer';
  return 'Member';
};

// Disallowed: the switch covers one member and falls through, so a role added to `Role` is
// handled by the code after it.
const labelOf = (role: Role, team: Team): string => {
  if (role === 'admin') {
    return 'Administrator';
  }
  const teamName = displayNameOf(team);
  switch (role) {
    case 'editor':
      return `Editor of ${teamName}`;
  }
  return `Viewer of ${teamName}`;
};

// Correct: the guard exits before a step only the other roles share, and the switch's `default`
// holds a `never` pin over the same value.
const labelOf = (role: Role, team: Team): string => {
  if (role === 'admin') {
    return 'Administrator';
  }
  const teamName = displayNameOf(team);
  switch (role) {
    case 'editor':
      return `Editor of ${teamName}`;
    case 'viewer':
      return `Viewer of ${teamName}`;
    default:
      return assertNever(role);
  }
};
```

#### A Chain Ending in `assertNever`

A chain ending in `assertNever` is the one admissible chain above: its terminus fails to compile
when a member is added, so no member is absorbed.

#### A Type-Guard Argument Cast

A type-guard argument cast such as `Members.includes(value as Member)` tests a value that is not yet
a member, so no member can be absorbed.

#### A `typeof` Comparison

A `typeof` comparison such as `typeof value === 'string'` narrows the type of a value and chooses on
no member of a domain set, so there is nothing for a later member to absorb.

#### A Predicate Callback Over a Collection

A strict `===` or `!==` comparison that is the whole expression body of the arrow function passed to
`.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`, `.some` or `.every`, as in
`rows.filter(row => row.status === 'open')`, selects, skips, or asks whether some or every element
is one named member. That is selecting rather than dispatching, so a member added later is not
silently absorbed into a catch-all.

The exemption holds only where the union-typed operand is read off the callback's own first
parameter. `==` and `!=`, a comparison joined with `&&`, `||` or `!`, a membership test, a
block-bodied callback and a comparison against an outer variable remain violations, because each one
groups the members it does not name.

#### A Comparison That Names a Boolean

A strict `===` or `!==` comparison against one member is not this violation where it names a
boolean. It names one where it is the initializer of a `const`, or the value of an object-literal
property or a class field. Such a boolean names the member itself and asks nothing about the other
members, so a member added later is absent from it without being absorbed into an answer meant for
another. An `if` or a ternary that then tests the named boolean tests an identifier rather than a
comparison, so the choice reads the name.

Every other placement stays a violation, because each one chooses among the members, groups them or
gives one a second name:

- A comparison in an `if` or ternary test
- A comparison joined with `&&`, `||` or `!`
- Comparisons against two or more members, which a `switch` that groups the members replaces,
  written where the answer is used
- `==` and `!=`
- A function passed straight to a call, which names nothing
- A membership test
- The body of a function, a method or a getter, as
  [A Function That Only Answers Membership](#a-function-that-only-answers-membership) argues

```typescript
type OrderStatus = 'cancelled' | 'open' | 'shipped';

declare const status: OrderStatus;

// Correct: each boolean names one member, so a member added later gets no answer meant for another.
const isOpen = status === 'open';

// Disallowed: the two comparisons group open and shipped, so a member added later that belongs in
// the group compiles and is answered as outside it.
const isActive = status === 'open' || status === 'shipped';
```

#### A Presence Check

A comparison against `null` or `undefined` over a set with two or more literal members asks whether
a value is present at all, and the members themselves are still dispatched wherever the value is
used. Over a set with exactly one literal member beside its nullish ones, the same comparison is the
violation: the nullish member and the one literal are the whole set, so comparing against either
names a member and groups whatever is added later with the other.

```typescript
type Size = 'large' | 'small' | undefined;

type HoldReason = 'fraud' | undefined;

declare const size: Size;

declare const reason: HoldReason;

// Correct: the comparison asks whether a size was given, and chooses on no member of the set.
const width = size === undefined ? DefaultWidth : Widths[size];

// Disallowed: `undefined` is one of the set's two members, so a reason added later is released
// along with the absent one.
const isReleased = isPaid && reason === undefined;
```

### Cases That Share a Body

A `switch` lists the labels of cases that share one body together and writes the body once, as
`case 'active': case 'pending': return 'open';`. Repeating the body under each label leaves a reader
comparing bodies to learn that they match, and an edit to one copy that misses the other splits two
members that were meant to behave alike. The lint rule `larder/no-duplicate-switch-case-bodies`
reports the repetition and rewrites it. A body that reads the switched object stays under its own
label, because each label narrows that object's type differently and merging the labels leaves the
body reading the wider type.

## A Function That Only Answers Membership

<!-- Rule-sync: 4e3be00d7f81 code-quality/typescript/exhaustiveness/finite-member-comparisons -->

No function, method or getter exists whose answer is only whether a value from a finite set is a
given member, or one of a group of members. The form of its body changes nothing, because a
comparison, a `switch` returning only `true` and `false`, and a table read answer the same question.

Such a function defeats the purpose of the exhaustive `switch` that may sit inside it. The compiler
verifies the `switch` in the function and verifies nothing where the function is called, which is
where the program actually branches. A member added later forces someone to give the function a
`true` or a `false`, and every caller then absorbs that answer without being looked at. The function
also gives the member a second name, and callers that need the same fact repeat the guard instead of
sharing one branch.

The `switch` therefore goes where the answer is used, as one switch tree whose cases hold the logic
each member runs. Guards that would repeat the question collapse into the case that already answered
it, and a second finite value that matters to one member is switched inside that member's case.
Where a case grows too long, it moves into a function that returns the whole result of the branch
rather than a boolean about the member.

```typescript
type Mode = 'draft' | 'preview' | 'publish';

// Disallowed: the function only renames `publish`, and the same question is then asked at two
// branches, neither of which the compiler verifies.
const isPublishMode = (mode: Mode): boolean => {
  switch (mode) {
    case 'draft':
    case 'preview':
      return false;
    case 'publish':
      return true;
  }
};

const refusalOf = ({ body, isLocked, mode }: Submission): null | Refusal => {
  if (isPublishMode(mode) && isLocked) {
    return Refusal.Locked;
  }
  if (isPublishMode(mode) && body === '') {
    return Refusal.EmptyBody;
  }
  return null;
};

// Correct: one switch where the answer is used, with every guard of `publish` in its case.
const refusalOf = ({ body, isLocked, mode }: Submission): null | Refusal => {
  switch (mode) {
    case 'draft':
    case 'preview':
      return null;
    case 'publish':
      if (isLocked) {
        return Refusal.Locked;
      }
      if (body === '') {
        return Refusal.EmptyBody;
      }
      return null;
  }
};
```

Two shapes look alike and are not this violation:

- **A function that returns what each branch produces**: its answer can be a boolean where at least
  one case computes it from something besides the member, because the case then holds real logic.
- **A type guard over a declared set**: a guard built by `enumGuard`, or written for a set declared
  once with its runtime members, admits a value into that set, as [Type Guards](./type-guards.md)
  sets out. A guard over a single member is a second name for the member and stays a violation.

## Choosing an Approach

Three approaches follow, and they are **not interchangeable**. All three produce the same
compile-time guarantee, so the choice is settled by what each one costs, and only the third costs
anything:

1. **A lookup record keyed by the union.** It is the first choice whenever each member maps to a
   value that is the result. It emits no branch at all; the check lives entirely in the key type.
2. **Extraction into a function whose return annotation excludes `undefined`, dispatching with a
   `switch`.** It is the first choice whenever the members carry logic rather than a value. It emits
   no _extra_ branch (every branch it has is a real one), and a missing member is caught by
   `Function lacks ending return statement and return type does not include 'undefined'`.
3. **A `switch` with a `never` guard.** It is the last resort, admissible **only when neither a
   lookup record nor an annotated function can apply**.

Where the value a record holds would be tested by a condition, the second approach applies instead
of the first, as
[A Record Is Read as an Output, Never as a Pivot](#a-record-is-read-as-an-output-never-as-a-pivot)
argues.

### The Gate on the `never` Guard

Before writing a `default`, the branch structure must fail both of these questions:

- **Can each branch exit on its own?** If every case can `return` (or `throw`, or `continue`) and
  the enclosing function is annotated with a return type excluding `undefined`, that annotation
  already proves exhaustiveness and the `default` is redundant: delete it and let the compiler do
  the work. A `switch` sitting in return position practically always qualifies.
- **Can the dispatch be a record?** `Record<Union, T>` covers value mapping and
  `Record<Union, (…) => void>` covers side-effecting dispatch, so "the branches perform effects
  rather than produce values" is not on its own a reason to reach for a `default`.

What genuinely fails both is a `switch` **embedded mid-flow, which the surrounding code continues
past**: cases that `break` rather than exit, mutating locals the rest of the function reads, where a
handler record could only be written by closing over so much local state that it obscures the logic.
The mechanical reason this case exists at all is that the ending-return check only fires for return
types that exclude `undefined`. `void`, `ReactNode` and any `| undefined` annotation defeat it, so a
side-effecting switch gets no help from the second approach.

One `switch` keeps its `default` although every case returns: a `switch` that pins an earlier guard
clause. The guard exits on its own member, and nothing says which members are left until the
`default` asserts that none remains, so the lint rule over comparisons reports the guard where the
`default` is missing.

### Why the Gate Is Strict

The `default` is unreachable for every type-correct caller (that is its whole purpose), and coverage
instrumentation cannot distinguish "unreachable by construction" from "untested". Each
`never`-guarded `switch` therefore lands an uncovered branch, statement and line, and every
workspace in this repository that measures coverage pins all four metrics (lines, functions,
branches and statements) at 100. None of those misses is absorbed by slack.

The usual escape (a test passing an out-of-union value to reach the branch) is closed in this
repository. Building that value takes a type assertion, which
[Safety Standards in Tests](../testing/safety-standards.md) refuses in a spec, because test code is
held to the same standard as shipping code rather than relaxed. That page owns the refusal; this one
carries its cost because the `switch` is written in source, where the test rule never attaches. A
`never` guard is therefore paid for either with an attributed `/* istanbul ignore next -- … */` or
with a threshold miss. The first two approaches cost neither, which is why they are not merely
preferred but required wherever they fit.

## Approach 1: A Lookup Record Typed Over the Union

<!-- Rule-sync: f1e4074b10c9 code-quality/typescript/exhaustiveness/union-keyed-lookup-records -->

When each member maps to a value rather than to a block of logic, prefer a lookup record over any
conditional at all. `Record<Union, T>` requires a key for every member, so a new member is a compile
error at the record, and an unrecognized key is a compile error too.

Two forms are acceptable, and the choice between them is about the value types:

```typescript
type Brand = 'company' | 'course' | 'skill';

// Form 1: `as const satisfies` checks exhaustiveness while preserving literal value types. Use this
// when the values themselves need to stay narrow (to derive a type from them, to index into them,
// or to keep a literal union of the values).
export const PageSizes = {
  company: 8,
  course: 16,
  skill: 16,
} as const satisfies Record<Brand, number>;

// Form 2: a type annotation checks exhaustiveness where the values carry no literal type to lose,
// such as components or functions. A table of string or number literals takes Form 1, since the
// annotation widens them.
const BrandIcons: Record<Brand, LucideIcon> = {
  company: Building,
  course: Book,
  skill: Star,
};
```

Form 2 is held to values with no literal type to lose because an annotation widens whatever it
types. An icon is already exactly the component type `LucideIcon` names, so annotating the icon map
loses nothing; a label table annotated `Record<Status, string>` loses every literal, which is the
wider-than-its-value declaration [Type Widening](./type-widening.md) refuses.

The record form extends to components and to functions, which is usually the cleanest way to remove
a render-time conditional entirely:

```tsx
const BadgeComponents = {
  success: SuccessBadge,
  warning: WarningBadge,
  error: ErrorBadge,
} as const satisfies Record<Variant, ComponentType<BadgeProps>>;

const Badge: FC<BadgeProps & { readonly variant: Variant }> = ({ variant, ...props }) => {
  const Component = BadgeComponents[variant];
  return <Component {...props} />;
};
```

A record of components or elements is never exported, which is why both records above are
module-local. Exported, it hands every consumer a lookup to index and render instead of a component
to name, so the record sits in the file of the one component that takes the member as a prop, as
[Component Files and Folders](../code-organization/component-files.md) argues.

### Never Weaken the Record's Key Type

The exhaustiveness guarantee comes entirely from the key type. Each of these throws it away:

```typescript
// Disallowed: `string` keys accept anything and require nothing.
const Labels: Record<string, string> = { active: 'Active' };

// Disallowed: `Partial` makes every key optional, so a missing member is legal.
const Labels: Partial<Record<Status, string>> = { active: 'Active' };

// Disallowed: no annotation at all, so the record's key type is inferred from its own contents
// and can never disagree with them.
const Labels = { active: 'Active' };
```

If a record genuinely applies to only some members of a union, that is not a reason to reach for
`Partial`. It is a signal that the record is keyed by a **subset type**, which is expressed with
`Subset` or `Exclude` (`Extract` only where it selects by shape and lists no member) and then
covered exhaustively.

### A Record Is Read as an Output, Never as a Pivot

A record keyed by a union or an enum is read only as an output: a function that is called or passed
on (each member's function declared separately, with one signature), a component or a JSX element,
an object literal, a label, an icon, a route, or any value consumed as data or returned. It is never
read as the value a branch turns on: the whole test of an `if`, a ternary or a loop, an operand of
`&&`, `||`, `!` or `??`, a `switch` discriminant, or a value compared against a literal, whatever
its value type. The pivot over a finite type is a `switch` or a narrowing test over the key itself.

A record's value compared with another input is data and never a pivot. In
`seats >= SeatLimits[tier]` the branch turns on `seats`, and the record supplies the limit it is
measured against, which is exactly what a lookup is for. Writing that as a `switch` over the tier
with one comparison per case would restate the table in control flow.

A table read as a pivot satisfies the compiler, because every member has an answer, and hides the
decision. The members are told apart by their values in a condition that names no member, so the
reader of the branch sees a lookup and never the members. A member added later gets a value at the
table, and every condition that turns on the table absorbs that value unread. A `switch` over the
key puts the compiler's check on the line where the behavior is written, so a member added later
fails there until its case exists.

```typescript
type Tier = 'free' | 'pro' | 'team';

const SeatLimits = { free: 1, pro: 5, team: 50 } as const satisfies Record<Tier, number>;

// Correct: the branch turns on `seats`, and the record supplies each tier's limit as data.
const refuseInvite = (tier: Tier, seats: number): null | Refusal => {
  if (seats >= SeatLimits[tier]) {
    return Refusal.SeatLimit;
  }
  return null;
};

// Disallowed: the branch turns on the record's own value, so the tiers are told apart by the
// numbers 1 and 5 and a tier added later falls through unread.
const inviteNotice = (tier: Tier): null | Notice => {
  switch (SeatLimits[tier]) {
    case 1:
      return Notice.SingleSeat;
    case 5:
      return Notice.SmallTeam;
    default:
      return null;
  }
};

// Correct: the `switch` over the key names each tier, and the compiler checks every one.
const inviteNotice = (tier: Tier): null | Notice => {
  switch (tier) {
    case 'free':
      return Notice.SingleSeat;
    case 'pro':
      return Notice.SmallTeam;
    case 'team':
      return null;
  }
};
```

The same holds for a boolean table, which is the form most often written as a predicate:

```typescript
type Status = 'open' | 'packed' | 'shipped';

// Disallowed: the boolean table is an operand of `!` and `&&`, so it pivots the branch.
const IsShipped = { open: false, packed: false, shipped: true } as const satisfies Record<
  Status,
  boolean
>;

const canCancel = (status: Status, isPaid: boolean): boolean => !IsShipped[status] && isPaid;

// Correct: the `switch` groups the members that share a result, and each case holds its own test.
const canCancel = (status: Status, isPaid: boolean): boolean => {
  switch (status) {
    case 'open':
    case 'packed':
      return isPaid;
    case 'shipped':
      return false;
  }
};
```

A boolean-valued record stays legal where its value is data, such as a flag a component renders or
an option a call takes, because nothing branches on it where it is read.

## Approach 2: Extract to a Function With an Annotated Return Type

<!-- Rule-sync: a4fe8937dea2 code-quality/typescript/exhaustiveness/finite-dispatch-statements -->

Move the conditional into its own function, annotate a return type that does **not** include
`undefined`, and dispatch with a `switch` carrying no `default`. TypeScript then reports
`Function lacks ending return statement and return type does not include 'undefined'` for any path
that is not covered.

```typescript
type Status = 'active' | 'archived' | 'draft';

// Correct: the annotation excludes `undefined` and the `switch` covers the union, so adding a
// member to `Status` fails to compile here.
const getStatusLabel = (status: Status): string => {
  switch (status) {
    case 'active':
      return 'Active';
    case 'archived':
      return 'Archived';
    case 'draft':
      return 'Draft';
  }
};

// Disallowed: the annotation admits `undefined`, so it no longer proves the `switch` covers the
// union, and a member added to `Status` falls off the end into `undefined`.
const getStatusLabel = (status: Status): string | undefined => {
  switch (status) {
    case 'active':
      return 'Active';
    case 'archived':
      return 'Archived';
    case 'draft':
      return 'Draft';
  }
};
```

Approach 2 works only when the annotated return type excludes `undefined`. An annotation of
`string | undefined` reintroduces the fallthrough it was meant to prevent.

When a member genuinely produces nothing, annotate `| null` and `return null` from that member's own
`case`. The point is that "produces nothing" becomes a written-down decision rather than the
consequence of a missing branch, and the placement is what preserves it. A `return null` reached
from a trailing branch rather than from a `case` is a catch-all again: `null` satisfies the
annotation for every member nobody handled, so an added member produces nothing and compiles, which
is the exact defect the annotation was chosen to prevent. Prefer the narrowest annotation the
function can honor, and add `| null` (never `| undefined`) only for the cases that really produce
nothing. A member the function merely has no result for, whose work the caller then does behind a
test of the `null`, does not produce nothing: its work is in the wrong place, and
[Conditional Branching](./conditional-branching.md) moves the fork to the caller.

### Why the `switch` Is Not Incidental

The diagnostic is a **syntactic reachability** check, not a narrowing-to-`never` check, and that
single fact decides which branch structures are usable. Any structure in which every path returns
satisfies it, which is worth stating plainly because the two forms this section rejects both do: a
trailing unconditional `return` and a catch-all `else` each make the end of the function
unreachable, and each compiles.

What only a `switch` does is earn that credit **from covering the union it dispatches on**. Every
other way of earning it is a fallback, and a fallback is precisely the thing that absorbs the member
added later, which is why the two are rejected despite compiling. The credit is never extended to a
chain of conditions that has narrowed the value to `never` without returning on every path.

Two consequences follow, and both are counter-intuitive enough to be worth showing:

```typescript
// Disallowed: the trailing return is a catch-all, not a checked terminus. Adding 'deleted' to
// `Status` compiles cleanly and silently labels it 'Draft'. The end of the function is
// unreachable, but for the wrong reason.
const getStatusLabel = (status: Status): string => {
  if (status === 'active') {
    return 'Active';
  } else if (status === 'archived') {
    return 'Archived';
  }
  return 'Draft';
};

// Disallowed: the shape that looks like it should work. A chain of `if`s with no terminus reports
// "lacks ending return statement" even when it covers every member, so it cannot be written at
// all: there is no version of this form that both compiles today and breaks on an added member.
const getStatusLabel = (status: Status): string => {
  if (status === 'active') {
    return 'Active';
  }
  if (status === 'archived') {
    return 'Archived';
  }
  if (status === 'draft') {
    return 'Draft';
  }
};
```

A catch-all `else` behaves exactly like the trailing return above: it earns the reachability credit
and absorbs every future member while doing it. So where a `switch` genuinely cannot express the
dispatch, the chain must end in a `never` assertion, which is the one terminus a chain can be given
that the compiler checks:

```typescript
// Correct: the chain ends in the `never` assertion, so adding a member fails with "Argument of type
// '"deleted"' is not assignable to parameter of type 'never'".
const getStatusLabel = (status: Status): string => {
  if (status === 'active') {
    return 'Active';
  }
  if (status === 'archived') {
    return 'Archived';
  }
  if (status === 'draft') {
    return 'Draft';
  }
  return assertNever(status);
};
```

Two details of that shape are not stylistic. The assertion is **returned** rather than bound: the
inline `const _exhaustive: never = value` form used by Approach 3 leaves the branch falling through
to an end the function then genuinely lacks a return for, so it belongs only to a `void` switch. And
the assertion takes **no `else`**: `no-else-return` is `error` in
`tooling/eslint/src/configs/base/core.mjs`, so an `else` following a branch that returns fails lint,
and the linter's own fix is the form written above.

The chain also pays a cost the `switch` does not, and it is inherent rather than incidental. By the
time the third `if` runs, `status` is already narrowed to `'draft'`, so
`@typescript-eslint/no-unnecessary-condition` reports that comparison as always true. The redundancy
cannot be removed: testing every member explicitly is exactly what leaves `never` for the assertion
to catch, and dropping the last test hands the assertion a live member instead. A form whose
correctness depends on writing a condition the type checker calls unnecessary is a fallback, not a
peer of the `switch`. It also pays for its check with an uncoverable final branch, exactly as a
`never`-guarded `default` does, which is the cost weighed under
[Why the Gate Is Strict](#why-the-gate-is-strict).

### Dispatch Inside a React Component

A choice of what to render by a member of a finite set is not this approach's. A function that
switches on the member and returns a node is a component React never sees, so
[Render Functions Are Components](../react/render-functions-are-components.md) makes the choice a
record of components keyed by the set, and the record's key type gives the same compile-time check
the `switch` would, as [Approach 1](#approach-1-a-lookup-record-typed-over-the-union) argues. What
remains for this approach inside a component is a dispatch to a value: a class list, a label, a
size.

That dispatch has a trap of its own. The prop it feeds often accepts `undefined`, as `className`
does, so an annotation written to match the prop, `string | undefined`, admits falling off the end,
and a variant nobody handled compiles and renders unstyled. The annotation is set by what the
function must produce for every member, never by what the prop tolerates.

```tsx
type Variant = 'error' | 'success' | 'warning';

// Disallowed: the annotation matches `className`, which accepts `undefined`, so adding a variant
// compiles and that variant's badge renders unstyled.
const badgeClassName = (variant: Variant): string | undefined => {
  if (variant === 'success') {
    return 'bg-green-100 text-green-900';
  } else if (variant === 'warning') {
    return 'bg-amber-100 text-amber-900';
  }
};

// Disallowed: the annotation is right and the structure is not. `string` does exclude
// `undefined`, but the trailing return is a catch-all, so an added variant is styled as an error
// instead of failing the build.
const badgeClassName = (variant: Variant): string => {
  if (variant === 'success') {
    return 'bg-green-100 text-green-900';
  } else if (variant === 'warning') {
    return 'bg-amber-100 text-amber-900';
  }
  return 'bg-red-100 text-red-900';
};

// Correct: `string` excludes `undefined` and the `switch` covers the union, so an added variant
// fails to compile.
const badgeClassName = (variant: Variant): string => {
  switch (variant) {
    case 'error':
      return 'bg-red-100 text-red-900';
    case 'success':
      return 'bg-green-100 text-green-900';
    case 'warning':
      return 'bg-amber-100 text-amber-900';
  }
};
```

## Approach 3: `switch` With a `never` Guard (Last Resort)

This approach applies only where the gate on the `never` guard is met. There, use a `switch` whose
`default` exists solely to assert that the switched value has been narrowed to `never`. Because
every `case` narrows the value, the `default` is reachable (to the type checker) only if some member
was left unhandled, and assigning that residual member to `never` fails to compile.

The common mistake is reaching for this on a switch that returns from every case, where the guard is
redundant:

```typescript
// Disallowed: every case returns and the return type is annotated, so a missing member already
// fails to compile with "lacks ending return statement". The `default` buys nothing and costs a
// branch.
const applyTransition = (status: Status, item: Item): Item => {
  switch (status) {
    case 'active':
      return activate(item);
    case 'archived':
      return archive(item);
    case 'draft':
      return reset(item);
    default:
      return assertNever(status);
  }
};

// Correct: the same switch with the `default` deleted. A new member still fails to compile.
const applyTransition = (status: Status, item: Item): Item => {
  switch (status) {
    case 'active':
      return activate(item);
    case 'archived':
      return archive(item);
    case 'draft':
      return reset(item);
  }
};
```

Once the gate is genuinely met, two forms are acceptable.

1. **The `assertNever` helper, wherever the enclosing context can call it.** It proves
   exhaustiveness at compile time and throws at runtime if an out-of-band value reaches it (a value
   off an API response or a database column, for example). Where the switch does produce a value,
   its `never` return type satisfies the function's return type on that path, so no fallback has to
   be invented.

   ```typescript
   // Disallowed: the accumulator makes the `default` look required, and the gate is not met: the
   // dispatch lifts into a function taking one event, where the annotation does the checking.
   const summarize = (events: readonly SessionEvent[]): Summary => {
     const summary = createEmptySummary();
     for (const event of events) {
       switch (event.kind) {
         case 'created':
           summary.created += 1;
           break;
         case 'deleted':
           summary.deleted += 1;
           break;
         case 'renamed':
           summary.renames.push(event.to);
           break;
         default:
           assertNever(event);
       }
     }
     return summary;
   };
   ```

   The accumulator is what appears to meet the gate in `summarize`, and on inspection it does not. A
   `switch` dispatching on a single value is nearly always liftable into a function taking that
   value alone, where every case returns and the annotated return type does the checking, which is
   Approach 2, and it costs neither a `default` nor an uncoverable branch. Extracting splits the two
   jobs the loop had conflated: the loop keeps the accumulation, and the extracted function keeps
   the dispatch.

   ```typescript
   // Correct: `applyEvent` handles one event and returns on every branch, so its `switch` needs no
   // `default`, and adding a variant to `SessionEvent` fails to compile here.
   const applyEvent = (summary: Summary, event: SessionEvent): Summary => {
     switch (event.kind) {
       case 'created':
         return { ...summary, created: summary.created + 1 };
       case 'deleted':
         return { ...summary, deleted: summary.deleted + 1 };
       case 'renamed':
         return { ...summary, renames: [...summary.renames, event.to] };
     }
   };

   const summarize = (events: readonly SessionEvent[]): Summary =>
     events.reduce(applyEvent, createEmptySummary());
   ```

   Try extracting the dispatch into a function of one value before settling on the `default`, every
   time. What survives the extraction is a `switch` whose cases mutate several locals the rest of
   the function reads, where lifting them would mean threading that state through a signature that
   hides rather than states it. A value-producing switch that reaches for `assertNever` is itself
   the signal the extraction was never attempted.

2. **An inline `never` guard, where the switch produces nothing and there is nothing to throw.**

   ```typescript
   const emit = (status: Status): void => {
     switch (status) {
       case 'active':
         emitActive();
         break;
       case 'archived':
         emitArchived();
         break;
       case 'draft':
         emitDraft();
         break;
       default: {
         const _exhaustive: never = status;
       }
     }
   };
   ```

   The braces are not decoration: `no-case-declarations` is `error` in
   `tooling/eslint/src/configs/base/core.mjs`, and a lexical declaration sitting directly in a case
   clause fails it. The binding is named with a leading underscore so that
   `@typescript-eslint/no-unused-vars`, configured with `varsIgnorePattern: '^_'` in
   `tooling/eslint/src/configs/base/typescript.mjs`, does not report it. The form is available only
   in a function returning `void`: anywhere a value is returned, the branch falls through to an end
   the function then lacks a return for, which is why the chain fallback in Approach 2 returns
   `assertNever` instead.

`assertNever` is one line, and it is published from `@larder/lib/typeguards` rather than redeclared.
Every workspace may depend on `@larder/lib`, so a second copy has nothing to recommend it:

```typescript
import { assertNever } from '@larder/lib/typeguards';
```

The runtime throw `assertNever` carries is a backstop, never a design. Where the switched value
arrives from outside the program (an API response, a database row, a webhook), it should have been
validated into the union before the dispatch, per
[Untrusted Input at the Boundary](#untrusted-input-at-the-boundary-validate-first-then-dispatch), so
the throw fires only for a defect this repository introduced.

### What a `default` Must Never Do

Two `default` clauses are disallowed, one that returns a fallback and one that throws a generic
error:

```typescript
// Disallowed: the default absorbs every future member of `Status`.
switch (status) {
  case 'active':
    return activate(record);
  default:
    return record;
}

// Disallowed: throwing a generic error is still a runtime failure, not a compile-time one.
switch (status) {
  case 'active':
    return activate(record);
  default:
    throw new Error(`Unknown status: ${status}`);
}
```

The generic throw is the more tempting mistake. It looks defensive, but it defers to runtime exactly
the check the compiler was willing to perform for free. `assertNever` gives both: the compile-time
check _and_ the runtime throw.

## Subsets and Supersets of a Union

<!-- Rule-sync: 9f75d8b74c88 code-quality/typescript/exhaustiveness/union-subset-types -->

Exhaustiveness is only tractable if functions are typed against the set of members they actually
handle. A finite union is meant to be sliced: when logic applies to a subset, narrow the parameter
type to that subset rather than accepting the full union and handling the remainder with a fallback.

How the subset is **declared** then depends on one question: do its members exist at runtime? A
subset that is only ever a parameter type is sliced from the parent with `Subset` or `Exclude`. A
subset that is also iterated, rendered, or checked by a guard has runtime members, and there the
array is the declaration and the type is derived from it.

```typescript
// Correct: only the brands rendered in an admin table can be passed, so the record below is
// exhaustive over exactly the set the code supports.
type TabledBrand = Subset<Brand, 'company' | 'course' | 'skill'>;

export const PageSizes = {
  company: 8,
  course: 16,
  skill: 16,
} as const satisfies Record<TabledBrand, number>;

// Correct: everything except the terminal states.
type MutableStatus = Exclude<Status, 'archived' | 'deleted'>;

const applyEdit = (status: MutableStatus, record: ItemRecord): ItemRecord => {
  /* ... */
};

// Disallowed: the full union is accepted, so the function carries a fallback for an archived record
// that no caller passes.
const applyEdit = (status: Status, record: ItemRecord): ItemRecord => {
  if (status === 'archived') {
    return record;
  }
  /* ... */
};
```

A subset named by listing members is declared with `Subset`, and never with `Extract` or a bare
literal union. A tooling workspace imports it from `@tooling/lib/types` and every other workspace
from `@larder/lib/types`: a tooling package imports no product workspace, so the tooling library
declares the same type. `Subset<T, U extends T>` resolves to `U`, and its constraint is the whole
point: once `'company'` is renamed or removed in `Brand`, the subset's own declaration fails to
compile. `Extract<T, U>` is `T extends U ? T : never` and constrains nothing it lists, so the same
rename silently shrinks the subset to `'course'`, and the error, where one appears at all, surfaces
at whichever consumer happens to name `'company'`. A hand-written `'company' | 'course'` fails
differently: it keeps compiling as a union of strings, one of which no longer corresponds to
anything.

```typescript
// Correct: renaming 'company' in `Brand` is a compile error on this line.
type TabledBrand = Subset<Brand, 'company' | 'course'>;

// Disallowed: renaming 'company' in `Brand` leaves this compiling, as `'course'` alone.
type TabledBrand = Extract<Brand, 'company' | 'course'>;
```

`Extract` remains the tool for a subset selected by shape or by pattern, which lists no member for a
rename to strand: `Extract<SessionEvent, { kind: 'created' }>` picks the members whose discriminant
matches, and ``Extract<Channel, `device:${string}`>`` picks every channel under a prefix.

The payoff is that the caller, not the callee, is responsible for narrowing. A function accepting
`MutableStatus` can never be reached with an archived record, so it needs no defensive branch, and
the narrowing happens once at the boundary where the type is actually discriminated.

### A Subset With Runtime Members Is Declared as an Array

The moment the subset's members exist at runtime, `Extract` is the wrong declaration. It is not
unsound, but it produces a **second** statement of the same set. The members are declared once as a
`readonly` array constrained against the parent with `as const satisfies readonly Parent[]`, and the
type is read back off it. That form, and the ban on declaring the type and the array apart, are
owned by [Type Guards](./type-guards.md#subset-arrays-checked-against-a-parent-union). Building the
type with `Subset` does not redeem the separate declaration:

```typescript
// Disallowed: two declarations of one set. The annotation checks that each element is a
// `FilterableStatus`; it never checks that the array covers the union, so deleting 'draft' from the
// array compiles cleanly and the guard then rejects a member the type still admits.
export type FilterableStatus = Subset<Status, 'active' | 'draft'>;

export const FilterableStatuses: readonly FilterableStatus[] = ['active', 'draft'];
```

The annotation and the derivation differ in what the compiler is asked to prove, and the asymmetry
is the whole argument. An annotation proves **membership**: every element of the array belongs to
the type. It cannot prove **coverage**, because an array is not obliged to be full:
`readonly FilterableStatus[]` is satisfied by an array of one element, or of none. So the pair fails
silently in both directions: a member added to the type but not the array is admitted by every
signature and rejected by every guard, and a member added to the array but not the type is a compile
error at the array that a developer resolves by editing the type, which is the same edit made twice.

Derivation collapses that to a single point of change. The array is the source of truth, and the
type, the guard, every `Record<FilterableStatus, T>` lookup and every exhaustive dispatch over the
subset move with it: adding a member to the array is a compile error at each record and each switch
that has not caught up, which is the guarantee the rest of this page rests on. Nothing has to be
kept in step by hand, because nothing is stated twice.

The `satisfies` clause is what preserves the subset relationship while the derivation is happening.
It is checked against the parent, so an element the parent does not have fails at the array, and
renaming or removing a parent member fails there too: the same protection `Subset` gives, kept
without the second declaration.

### Deriving the Superset the Same Way

A parent union whose members also exist at runtime is declared the same way, and the subsets then
constrain against a parent that is itself array-derived. That form and the guards built from it are
owned by [Type Guards](./type-guards.md), which requires every finite union to be derived from its
runtime members rather than declared beside them.

Inverting an existing hand-written parent into an array is a deliberate change rather than a
cleanup. Every module importing the type keeps compiling either way, so the decision is about which
declaration owns the members, not about repairing a defect. It is made once, deliberately, rather
than as a side effect of touching a subset that happens to sit downstream of it.

## Discriminated Unions

The same rules apply when switching on a discriminant property, and the payoff is larger because
each `case` also narrows the object's shape:

```typescript
type SessionEvent =
  | { readonly kind: 'created'; readonly at: Date }
  | { readonly kind: 'renamed'; readonly from: string; readonly to: string }
  | { readonly kind: 'deleted'; readonly reason: string };

const describe = (event: SessionEvent): string => {
  switch (event.kind) {
    case 'created':
      return `Created at ${event.at.toISOString()}.`;
    case 'renamed':
      return `Renamed from ${event.from} to ${event.to}.`;
    case 'deleted':
      return `Deleted: ${event.reason}.`;
  }
};
```

When a variant is added to `SessionEvent`, that function fails to compile (as does every other
function switching on `kind`), which is precisely the list of places that need updating.

## Untrusted Input at the Boundary: Validate First, Then Dispatch

<!-- Rule-sync: 3e3fcc10c647 code-quality/typescript/exhaustiveness/validated-finite-dispatch -->

An untrusted value that is _supposed_ to be a member of a finite set (a form field, a query
parameter, a route param, an environment value, a webhook event name) is handled in exactly two
stages, in this order:

1. **Validate first, exit early.** Narrow the raw value with the type guard derived from its
   members, and let the failure branch exit immediately with the boundary's failure shape (a 400 for
   a request handler, a throw for an internal seam) before any dispatch logic runs.
2. **Dispatch exhaustively on the narrowed union.** After the guard, the value's type _is_ the
   union, and every branch over it is compiler-verified by the approaches above.

The two stages are never merged, and the reason is that they catch different bugs belonging to
different owners at different times.

Garbage input is a **runtime** concern that belongs to the boundary. It must produce the boundary's
failure shape and nothing else. A set member nobody handles is a **compile-time** concern that
belongs to the dispatch site: adding a member to the set must break the build at every switch that
has not caught up.

When one trailing `else` plays both roles, the second bug class is permanently disguised as the
first. A newly added member ships as a user-facing 400 instead of a build failure. That is precisely
the silent opt-out that exhaustive dispatch exists to prevent, reintroduced at the one place in the
program that sees untrusted input.

### One Trailing Branch Validating and Dispatching

In the following loader, one trailing branch plays both roles:

```typescript
// Disallowed: the trailing 400 absorbs BOTH garbage input AND any member later added to the set:
// adding 'archived' to the union compiles cleanly and silently 400s real requests.
const view = String(new URL(request.url).searchParams.get('view'));
if (view === 'summary') return loadSummary(request);
if (view === 'detailed') return loadDetailed(request);
throw data('Unknown view.', { status: 400 });
```

### A Guard Before an Exhaustive Dispatch

The guard owns the failure exit. The dispatch owns the members, and the enclosing function's return
type, annotated so that it excludes `undefined`, is what makes an unhandled member a compile error.
The guard itself is built by the `enumGuard` factory from `@larder/lib/typeguards`, never written
out, per [Type Guards](./type-guards.md):

```typescript
export enum OrdersView {
  Summary = 'summary',
  Detailed = 'detailed',
}

export const isOrdersView = enumGuard(OrdersView);

export const loader = async ({ request }: Route.LoaderArgs): Promise<OrdersViewData> => {
  const view = new URL(request.url).searchParams.get('view');
  if (!isOrdersView(view)) {
    throw data('Unknown view.', { status: 400 });
  }

  switch (view) {
    case OrdersView.Summary:
      return loadSummary(request);
    case OrdersView.Detailed:
      return loadDetailed(request);
  }
};
```

Note what is absent: there is no `default`. Every case returns and the annotated return type
excludes `undefined`, so a member added to `OrdersView` fails to compile here with
`Function lacks ending return statement and return type does not include 'undefined'`. This is
Approach 2, the approach that fits a route loader almost every time.

### `assertNever` Is Not a Substitute for the Guard

An `assertNever` in a `default` would buy nothing in the `loader` that validates `OrdersView`,
because the guard precedes the dispatch. The guard has already rejected everything outside the
union, so the runtime throw guards against nothing the boundary has not already refused, and it
costs an uncoverable branch.

The tempting inversion (skip the guard and let `assertNever` catch the garbage) mistakes the
backstop for the design. At a trust boundary the runtime throw looks like a feature: a value off an
API response, a database row or a webhook can sit outside the union at runtime no matter what the
type says, and the throw converts that into a loud error instead of a silent `undefined`. But the
boundary should already have validated the value into the union with an early failure exit, which
means an `assertNever` observed doing real runtime work is evidence that the validation upstream is
missing, not evidence that the switch needed the guard. The fix is to add the guard and the failure
exit, never to lean on the throw.

### The Guard Takes the Raw Value

The guard-first shape also keeps `String(...)` coercion out of the handler. The raw value goes
straight into the guard as `unknown`. A query parameter's `string | null` then fails validation when
the parameter is missing, rather than being stringified into `'null'` and compared against the
members. A form field's `FormDataEntryValue | null` fails it when a `File` is posted in that field,
rather than being stringified into `'[object File]'`.

```typescript
// Disallowed: coercion before validation. A missing parameter becomes the string 'null', which no
// case matches, so the boundary reports an unknown view for what is really an absent one.
const view = String(new URL(request.url).searchParams.get('view'));

// Correct: the raw value reaches the guard, which is typed to accept anything.
const view = new URL(request.url).searchParams.get('view');
if (!isOrdersView(view)) {
  /* ... */
}
```

### The Failure Exit Per Boundary

The shape of the early exit is the boundary's, not this page's:

- A **route loader** throws or returns a response under 400 for a value outside the set.
- A **route action** parses its submission with its form's schema, the field a `z.enum` of the set,
  and a failed parse answers through `answerInvalidSubmission(parsed.error)` from
  `@larder/api-contract/client`, as `{ invalid: true }` under 400, per
  [Refusals and Standard Errors](../../architecture/data-exchange/refusals-and-standard-errors.md).
  The app builds no failure payload of its own for it.
- A **controller** throws the framework's HTTP exception.
- An **internal seam** (a function called only by code in this repository, reached with a value that
  came from outside) throws a `TypeError` naming what was expected and what arrived.
- **Configuration read at boot** throws, because there is no sensible way to continue.

What is constant is that the exit happens **before** the dispatch, in its own statement, so the
dispatch below it is reasoning about a value that is already a member.

### Where the Set's Enum Lives and How a Control Names It

Two conventions go with validating a value before dispatching on it. The enum and the guard live in
a hyphen-case `lib` module rather than in the route file, so a surface can render controls that set
the value without importing the route. A control references a member as `value={OrdersView.Summary}`
rather than repeating the wire string:

```tsx
// Correct: the control names the member, so the wire string is declared once, in the enum.
<option value={OrdersView.Summary}>Summary</option>;

// Disallowed: the wire string is repeated, so a renamed member leaves the control setting a value
// the guard rejects.
<option value='summary'>Summary</option>;
```

## A Few Members Handled, and One Answer for the Rest

Some functions handle a few members of a finite union and give one answer for every other member,
and any member can reach them. A function that reads the root identifier of a syntax-tree expression
is the usual shape: it handles a handful of node types and returns `null` for the rest, and its
caller cannot narrow first, because any expression can arrive. Every form the rest of this page
offers fails there. A `switch` ending in `default: return null` is a `default` producing a real
value, an exhaustive `switch` over every node type is not practical, and a
`Partial<Record<Union, T>>` read with `??` gives up the key check.

The form that works is the one
[Untrusted Input at the Boundary](#untrusted-input-at-the-boundary-validate-first-then-dispatch)
already prescribes, applied to a value from inside the program. The handled members are declared
once as a set of their own, and the function runs in two stages:

1. **Exit early for every other member.** A guard derived from the declaration of the handled set
   tests whether the value is a handled member, and the function returns the one answer the rest
   take, in its own statement, before any dispatch.
2. **Dispatch exhaustively over the handled set.** The dispatch is a lookup record typed
   `Record<Handled, T>`, never `Partial`, or a `switch` over the narrowed value with no `default`,
   and the compiler verifies it as it verifies every other dispatch on this page.

```typescript
import type { Node } from 'estree';

import { enumGuard } from '@larder/lib/typeguards';

// Correct: the handled types are declared once and the guard is built from them, the early exit is
// the one place the rest are answered, and the `switch` has no `default`, so a type added to
// `RootBearingTypes` fails to compile until it has a case.
const RootBearingTypes = [
  'Identifier',
  'MemberExpression',
] as const satisfies readonly Node['type'][];

const isRootBearingType = enumGuard(RootBearingTypes);

export const rootNameOf = (node: Node): null | string => {
  if (!isRootBearingType(node.type)) {
    return null;
  }
  switch (node.type) {
    case 'Identifier':
      return node.name;
    case 'MemberExpression':
      return rootNameOf(node.object);
  }
};

// Disallowed: the `default` answers every other node type with a real value, so a type that needed
// a case of its own compiles and silently reads as `null`.
export const rootNameOf = (node: Node): null | string => {
  switch (node.type) {
    case 'Identifier':
      return node.name;
    case 'MemberExpression':
      return rootNameOf(node.object);
    default:
      return null;
  }
};
```

### Why the Two Stages Keep the Guarantee

The two stages separate two answers that a `default` merges. The early exit answers the members the
contract leaves out, and it is the only place they are answered. The dispatch answers the members
the function claims to handle, and its compiler check covers exactly those. A `default` returning a
real value, or a `Partial` record read with `??`, stays disallowed in this form, because either one
folds a member that needed a case of its own into the rest without a compile error.

Declaring the handled set once is what makes adding a member a single edit. The set is an `as const`
array constrained with `satisfies readonly Parent[]`, with its type derived from it, or the keys of
the lookup record, and the guard is derived from that one declaration rather than written beside it.
A member added to the set then passes the guard and reaches the dispatch, where the compiler reports
the missing case or the missing record key, so nothing has to be kept in step by hand.

### When the Form Applies

The form applies only where the function's contract is genuinely "these members, and one answer for
all others", and the caller cannot narrow before calling. Where the caller can narrow, the parameter
is typed as the handled members, per
[Subsets and Supersets of a Union](#subsets-and-supersets-of-a-union), and the function needs no
early exit at all.

The size of the union is not the test. A large union whose remainder needs different answers is
still dispatched member by member, and a small union whose remainder takes one answer by contract
qualifies. What qualifies a function is that every member outside the handled set takes the same
answer, by design rather than by default.

## A Boolean Is Never Switched On

<!-- Rule-sync: ebcf8f40aa7a code-quality/typescript/exhaustiveness/boolean-switch-statements -->

A `boolean` is branched on with an `if` or a ternary, and never with a `switch`, whatever the labels
under it say. The ban has no exception.

A `switch` earns its place on this page through one property: a member added to the union it covers
fails to compile. A boolean can never gain a member, so that property buys nothing. What remains is
an `if` and its `else` spelled out in more lines, with a `case true` and a `case false` that a
reader has to decode back into the test. A boolean discriminant, such as an `isOk` tag, is the same
value under another name, and an `if` narrows the union on it just as well.

```typescript
// Disallowed: the `switch` spells out an `if` and its `else`.
const labelOf = (isArchived: boolean): string => {
  switch (isArchived) {
    case true:
      return 'Archived';
    case false:
      return 'Active';
  }
};

// Correct: the boolean is the test.
const labelOf = (isArchived: boolean): string => (isArchived ? 'Archived' : 'Active');
```

`switch (true)` and `switch (false)` turn the construct inside out. The value switched on is a
constant, and each `case` holds a condition, so the cases are an `if` chain in which the order
decides the result and nothing about the labels is verified.

```typescript
// Disallowed: the cases are an `if` chain written as a `switch`.
const sizeOf = (count: number): string => {
  switch (true) {
    case count === 0:
      return 'empty';
    case count < 10:
      return 'small';
    default:
      return 'large';
  }
};

// Correct: each condition is the test of an `if`.
const sizeOf = (count: number): string => {
  if (count === 0) {
    return 'empty';
  } else if (count < 10) {
    return 'small';
  }
  return 'large';
};
```

A nullable boolean has three states, which can look like a union worth switching over. It is still a
boolean with an absent case, and the absent case is a guard of its own: once the guard has answered
it, an `if` or a ternary covers what is left.

```typescript
// Disallowed: a third label does not make the `switch` over a boolean allowed.
const labelOf = (isPublic: boolean | null): string => {
  switch (isPublic) {
    case null:
      return 'Unset';
    case true:
      return 'Public';
    case false:
      return 'Private';
  }
};

// Correct: the guard answers `null`, and the boolean that is left is the test.
const labelOf = (isPublic: boolean | null): string => {
  if (isPublic === null) {
    return 'Unset';
  }
  return isPublic ? 'Public' : 'Private';
};
```

[Conditional Branching](./conditional-branching.md) sets how the `if` that replaces the `switch` is
structured.

## Where This Does Not Apply

These rules govern **finite** types. A value typed `string`, `number` or an open-ended branded
string has no enumerable set of members, so a `default` or a final `else` is the only way to write
it and is expected. If a value that ought to be finite is typed as `string`, the fix is to give it a
finite type, not to accept the fallthrough.

## Applying the Convention

The rule governs new code and deliberate restructures. Parts of this repository predate it; do not
sweep it converting existing conditionals as a side effect of unrelated work. When a conditional
over a finite type is already being added, moved or rewritten, or when a member is being added to a
union, bring the affected sites into conformance as part of that change.

## Further Reading

TypeScript's official documentation on
[narrowing and exhaustiveness checking](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#exhaustiveness-checking).
