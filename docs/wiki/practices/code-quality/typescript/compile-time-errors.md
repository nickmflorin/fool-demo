<!-- Rule-sync: 4fc89843c199 -->

# Compile-Time Errors

A mistake a later change can make is a compile error wherever the type system can make it one. The
contract refuses misuse, and a runtime warning, throw or fallback is what remains only at a
boundary.

## Content

Most bugs in a codebase this size are not written in the file that breaks. Someone adds a member to
a union, renames a field, passes an id of the wrong kind or calls a function with a value it was
never meant for, and the code that depended on the old state goes on compiling. What happens next
depends on how that code was written. Where it checked at run time, the mistake surfaces as a log
line, an exception or an empty screen, on a path a test has to find and often in production. Where
its types refused the mistake, the change does not build, and the person who made it is told which
lines have to respond, before the change leaves their machine.

The second outcome is available far more often than it is taken, because the runtime check is the
shorter thing to write: a guard and a warning are three lines in the file already open, and the type
means changing a signature and its callers. This page fixes the direction. A runtime guard inside
typed code is treated as a type that was not written.

### What Belongs Here

This page sets the principle that a mistake is moved to compile time, the order in which the ways of
handling one are preferred, and what legitimately remains at run time.

### What Does Not

Two neighboring subjects have pages of their own:

- **The constructs that carry the principle**: [Exhaustiveness](./exhaustiveness.md),
  [Discriminated Unions](./discriminated-unions.md), [Type Widening](./type-widening.md),
  [String Types](./string-types.md) and [Type Guards](./type-guards.md), one page each
- **What a `catch` does with a failure that really is a runtime one**:
  [Error Handling](../error-handling/index.md)

## One Test for Every Runtime Check

Code is written so that the mistakes a later change can make fail to compile. Every guard, warning,
thrown error, fallback value and silent return inside typed code is held to one test: whether a type
could have refused the input instead. Where it could, the type is written and the runtime handling
is deleted.

The test is the principle the other pages of this module each apply to one construct. It binds where
none of them names the case, which is the reason it is stated separately: a list of constructs
covers the cases someone thought of, and the test covers the rest.

## A Mistake Is Any State the Code Should Not Reach

The mistake this page is about is never only an exception, and reading it as "turn a throw into a
type error" misses most of what it covers. A thrown error is the loud minority. The mistake is any
state the program can be in and should not be, and most of them fail nothing:

- **Output that is wrong without failing**: a heading rendered above no content, a label beside a
  value that is absent, a total over a list that was never loaded
- **A branch that checks several things to learn one**, because the type states the facts apart
- **A case the logic introduced and the data never had**: `null`, `undefined` and `''` each meaning
  absent, or two booleans with four combinations of which three occur
- **A branch nothing can reach**, written because the type admits what the program never produces

None of these raises anything. A user sees an empty section, a reader works through a condition with
three clauses, a reviewer wonders what the unreachable branch is for, and a later change takes the
impossible combination as a real case and builds on it. Each has the same repair as a thrown error:
the type states the states that occur, and the code that existed to cope with the rest is deleted.

```tsx
// Disallowed: nothing fails. A caller passing an empty list renders a heading above nothing, and
// the only repair open to the component is a branch that hides what it was handed.
interface ResultsSectionProps {
  readonly results: readonly Result[];
  readonly title: string;
}

// Correct: the section takes at least one result, so the empty heading cannot be rendered, and a
// caller holding a list that may be empty decides what an empty one shows.
interface ResultsSectionProps {
  readonly results: readonly [Result, ...Result[]];
  readonly title: string;
}
```

Read a unit for the states its types allow and the states that actually occur, and treat every
difference between the two as this kind of mistake, whether or not anything throws.

## The Order of Preference

A mistake is handled at the earliest of four points, and each later point is reached only where the
one above it cannot hold:

1. **It cannot be written.** The type has no value for the wrong thing, so the call, the object or
   the branch does not compile.
2. **It is written, and the compiler names every site that has to respond.** A member added to a
   union, a field renamed, a key added: each consumer fails to compile until it handles the change.
3. **It is refused once, at a boundary.** Data arriving from outside the program is validated where
   it arrives, and is typed from there on.
4. **It is handled at run time inside typed code.** A warning, a throw, a fallback or a silent
   return. This is the last resort, and in code whose callers are all typed it is a defect in the
   signature.

```typescript
// Disallowed: a misspelled or retired step compiles, and is discovered when a user reaches it.
const StepTitles: Record<string, string> = { profile: 'Your profile', welcome: 'Welcome' };

const stepTitle = (step: string): string => {
  const title = StepTitles[step];
  if (title === undefined) {
    logger.warn(`No title is declared for the onboarding step "${step}".`);
    return '';
  }
  return title;
};

// Correct: a step with no title and a title for no step both fail to compile, and the function has
// no case left to refuse.
const OnboardingSteps = ['profile', 'voice', 'welcome'] as const;

type OnboardingStep = (typeof OnboardingSteps)[number];

const StepTitles = {
  profile: 'Your profile',
  voice: 'Your voice',
  welcome: 'Welcome',
} satisfies Record<OnboardingStep, string>;

const stepTitle = (step: OnboardingStep): string => StepTitles[step];
```

The first form looks the more careful of the two, since it handles the missing case and says so in a
log. That is what makes it the form to distrust: the care is spent on reporting a mistake at run
time that the second form does not let anyone make.

## A Change Elsewhere Breaks the Build Here

The mistake worth designing against is the one made later, in another file, by someone who never
opens this one. A type earns its keep when that change fails to compile at every site that depends
on it:

- **A fact is declared once and derived everywhere else**, so the copies cannot disagree: a union
  from its runtime array, a type from its schema, a set of keys from the type they index.
- **A dispatch over a finite set has no fall-through.** No `default` returning a real value, no
  trailing `else`, no unannotated lookup, so an added member is an error at each dispatch.
- **A collection that has to cover a set proves it.** An array annotated with a union proves each
  element is a member and never that every member is present. Where coverage matters, key a record
  by the union and derive the collection from the record.

```typescript
const OnboardingSteps = ['profile', 'voice', 'welcome'] as const;

type OnboardingStep = (typeof OnboardingSteps)[number];

// Disallowed: a step added to `OnboardingStep` is missing from the order, and nothing reports it.
const StepOrder: readonly OnboardingStep[] = ['welcome', 'profile'];

// Correct: the record has to name every step, and the order is derived from it.
const StepRanks = { profile: 1, voice: 2, welcome: 0 } satisfies Record<OnboardingStep, number>;

const StepOrder = OnboardingSteps.toSorted((first, second) => StepRanks[first] - StepRanks[second]);
```

The same design reaches a pair of declarations as well as one. Two cases recur, and each takes a
construct of its own, set out in the two subsections that follow: two sets that must never share a
member, and a set whose every member a shape elsewhere must carry.

### Two Sets That Must Not Overlap Fail at the Overlapping Member

Some sets must never share a member with the keys of another declaration: the fields a log line
carries and the fields it redacts, where a field on both would be logged and treated as redacted at
once. The second declaration's `satisfies` target is intersected with a mapped type that types every
member of the first set as a `never` key. An overlapping key then fails to compile on its own line,
so the person who typed it is told at the place they typed it. Where the error should also name its
cause, the mapped value is a message string literal in place of `never`, and the compiler quotes
that message in the error.

Two forms look equivalent and are not:

- **`Exclude` over a pattern type proves nothing.** A pattern such as `` `user.${string}` `` is not
  a union of its members, so excluding one literal from it leaves the pattern whole, and
  `Record<Exclude<Pattern, Member>, …>` admits the very key it was meant to refuse.
- **A `[Extract<A, B>] extends [never]` check placed after both sets** does fail the build, but it
  reports the error at the check rather than at the key, so the reader learns that some overlap
  exists and has to find which.

```typescript
type FieldPath = `${string}.${string}`;
type LoggedField = 'order.id' | 'user.email';

// Disallowed: `Exclude` leaves the pattern whole, so 'user.email' compiles on both sides.
const RedactedFields = { 'user.email': 'personal data' } satisfies Partial<
  Record<Exclude<FieldPath, LoggedField>, string>
>;

// Correct: 'user.email' fails on its own line, because the intersection types its key `never`.
const RedactedFields = { 'user.email': 'personal data' } satisfies Partial<
  Record<FieldPath, string>
> & { readonly [F in LoggedField]?: never };

// Correct: the error on 'user.email' quotes its cause, because its key is typed as a message.
const RedactedFields = { 'user.email': 'personal data' } satisfies Partial<
  Record<FieldPath, string>
> & { readonly [F in LoggedField]?: 'logged, so it cannot also be redacted' };
```

### A Set Proves Its Consumer Carries Every Member

A set and the shape that consumes it drift apart the way an array drifts from its union: a member
added to the set compiles whether or not the shape has anywhere to put it, and the gap surfaces as
data silently left out. Where every member of a literal set must have a place in a consumer's shape,
such as each status shown in a section of a report, a mapping
`as const satisfies Record<Member, keyof Shape>` names, for each member, the key that carries it. A
member with no place is then a missing property, and a mapping naming no key of the shape is a type
error, so the drift fails to compile in both directions.

```typescript
type Status = 'active' | 'archived' | 'pending';

interface Report {
  readonly current: readonly Item[];
  readonly history: readonly Item[];
}

// Disallowed: nothing ties the statuses to the report, so 'pending' has no section and compiles.
const ReportSections: readonly (keyof Report)[] = ['current', 'history'];

// Correct: each status names its section, so 'pending' fails to compile until it is given one.
const ReportSections = {
  active: 'current',
  archived: 'history',
} as const satisfies Record<Status, keyof Report>;
```

## The Contract Refuses Misuse

A function, a component, a hook or a class makes its misuse unrepresentable, and never detects it at
run time to log or throw. A signature is the one part of a unit every caller reads and the compiler
enforces, so what it admits is what the unit has promised to handle. Each row is a runtime failure
and the type that removes it:

| The runtime handling                                     | The type that removes it                 | Stated in                                         |
| -------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------- |
| A guard refusing a member the parameter admits           | A parameter of the members handled       | [Type Widening](./type-widening.md)               |
| A check that two values were supplied together           | One value holding both                   | [Discriminated Unions](./discriminated-unions.md) |
| A check for a combination of options that makes no sense | A union of the combinations that do      | [Discriminated Unions](./discriminated-unions.md) |
| A lookup that misses because the wrong id was passed     | A type per kind of id                    | [String Types](./string-types.md)                 |
| A string checked for its prefix or its format            | A template literal or branded type       | [String Types](./string-types.md)                 |
| A `default` for a member nobody handled                  | A keyed record or an exhaustive `switch` | [Exhaustiveness](./exhaustiveness.md)             |
| A generic argument validated against the others          | `NoInfer` on the argument                | [Type Widening](./type-widening.md)               |

The table is where the principle has already been worked out, never its extent. A runtime check with
no row is held to the same test.

## What Stays at Run Time

Three kinds of failure are not a type's to remove:

- **Untrusted data at a boundary**, which is validated there once, per
  [Type Coercion](./type-coercion.md)
- **An expected failure of the world outside the program** (a record that is not there, a service
  that refused), which is returned as a typed result, per
  [The Result Pattern](../error-handling/result-pattern.md)
- **An invariant no type can express**, which throws as the defect it is, per
  [Custom Errors](../error-handling/custom-errors.md)

A runtime check outside those three is evidence about a type. Find the type before keeping the
check.

## Applying the Convention

This governs new code and deliberate rewrites. A runtime guard already in the tree is replaced by a
type when a change is already touching the function and its callers; do not sweep for them as a side
effect of unrelated work, because each replacement reaches every caller. The convention does not
reach a test file: a `*.test.*` or `*.spec.*` file is outside it.
