---
description:
  'A mistake a later change can make is a compile error wherever the type system can make it one:
  the contract refuses misuse, and a runtime warning, throw or fallback is what remains only at a
  boundary'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/compile-time-errors.md -->

# Compile-Time Errors

Code is written so that the mistakes a later change can make fail to compile. Every guard, warning,
thrown error, fallback value and silent return inside typed code is held to one test: whether a type
could have refused the input instead. Where it could, the type is written and the runtime handling
is deleted.

This rule binds where no page under `docs/wiki/practices/code-quality/typescript/` names the case.

## A Mistake Is Any State the Code Should Not Reach

A mistake is any state the program can be in and should not be, and most fail nothing:

- **Output that is wrong without failing is a mistake**: a heading rendered above no content, a
  label beside a value that is absent, a total over a list that was never loaded
- **A branch that checks several things to learn one is a mistake**, because the type states the
  facts apart
- **A case the logic introduced and the data never had is a mistake**: `null`, `undefined` and `''`
  each meaning absent, or two booleans with four combinations of which three occur
- **A branch nothing can reach is a mistake**, written because the type admits what the program
  never produces

- **Repair each mistake by stating in the type the states that occur, and delete the code that
  existed to cope with the rest.**

Each has the same repair as a thrown error: the type states the states that occur, and the code that
existed to cope with the rest is deleted.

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

- **Read a unit for the states its types allow and the states that actually occur, and treat every
  difference between the two as this kind of mistake, whether or not anything throws.**

## The Order of Preference

- **Handle a mistake at the earliest of four points, reaching each later point only where the one
  above it cannot hold.**

1. **Make the mistake impossible to write where the type can.** The type has no value for the wrong
   thing, so the call, the object or the branch does not compile.
2. **Where it can be written, have the compiler name every site that has to respond.** A member
   added to a union, a field renamed, a key added: each consumer fails to compile until it handles
   the change.
3. **Refuse data arriving from outside the program once, at a boundary.** It is validated where it
   arrives, and is typed from there on.
4. **Handle a mistake at run time inside typed code only as the last resort.** The forms are a
   warning, a throw, a fallback or a silent return, and in code whose callers are all typed it is a
   defect in the signature.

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

## A Change Elsewhere Breaks the Build Here

- **Design against the mistake made later, in another file, so that it fails to compile at every
  dependent site.**
- **A fact is declared once and derived everywhere else**, so the copies cannot disagree: a union
  from its runtime array, a type from its schema, a set of keys from the type they index.
- **A dispatch over a finite set has no fall-through.** No `default` returning a real value, no
  trailing `else`, no unannotated lookup, so an added member is an error at each dispatch.
- **A collection that has to cover a set proves it.** An array annotated with a union proves each
  element is a member and never that every member is present.
- **Where coverage matters, key a record by the union and derive the collection from the record.**

```typescript
// Disallowed: a step added to `OnboardingStep` is missing from the order, and nothing reports it.
const StepOrder: readonly OnboardingStep[] = ['welcome', 'profile'];

// Correct: the record has to name every step, and the order is derived from it.
const StepRanks = { profile: 1, voice: 2, welcome: 0 } satisfies Record<OnboardingStep, number>;

const StepOrder = OnboardingSteps.toSorted((first, second) => StepRanks[first] - StepRanks[second]);
```

### Two Sets That Must Not Overlap Fail at the Overlapping Member

Where the members of one set of literals must never appear among the keys of a second declaration,
such as the fields a log line carries and the fields it redacts:

- **The second declaration's `satisfies` target is intersected with a mapped type** that types every
  member of the first set as a `never` key, so an overlapping key fails to compile on its own line.
- **Where the error should name its cause, make the mapped value a message string literal in place
  of `never`.**
- **Never use `Exclude` over a pattern type for this, because it proves nothing.** A pattern such as
  `` `user.${string}` `` is not a union of its members, so `Record<Exclude<Pattern, Member>, …>`
  removes no key.
- **A `[Extract<A, B>] extends [never]` check placed after both sets is not the form.** It fails the
  build, but reports the error away from the key that overlaps.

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

- **Where every member of a literal set must have a place in a consumer's shape, name for each
  member the key that carries it with a mapping `as const satisfies Record<Member, keyof Shape>`**,
  such as each status shown in a section of a report.
- **A member with no place fails to compile**, and so does a mapping naming no key of the shape.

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

- **A function, a component, a hook or a class makes its misuse unrepresentable, and never detects
  it at run time to log or throw.**
- **Replace a guard refusing a member the parameter admits with a parameter of the members handled
  (`type-widening.md`).**
- **Replace a check that two values were supplied together with one value holding both
  (`discriminated-unions.md`).**
- **Replace a check for a combination of options that makes no sense with a union of the
  combinations that do (`discriminated-unions.md`).**
- **Replace a lookup that misses because the wrong id was passed with a type per kind of id
  (`string-types.md`).**
- **Replace a string checked for its prefix or its format with a template literal or branded type
  (`string-types.md`).**
- **Replace a `default` for a member nobody handled with a keyed record or an exhaustive `switch`
  (`exhaustiveness.md`).**
- **Replace a generic argument validated against the others with `NoInfer` on the argument
  (`type-widening.md`).**

Each row is a runtime failure and the type that removes it:

| The runtime handling                                     | The type that removes it                 | Stated in                 |
| -------------------------------------------------------- | ---------------------------------------- | ------------------------- |
| A guard refusing a member the parameter admits           | A parameter of the members handled       | `type-widening.md`        |
| A check that two values were supplied together           | One value holding both                   | `discriminated-unions.md` |
| A check for a combination of options that makes no sense | A union of the combinations that do      | `discriminated-unions.md` |
| A lookup that misses because the wrong id was passed     | A type per kind of id                    | `string-types.md`         |
| A string checked for its prefix or its format            | A template literal or branded type       | `string-types.md`         |
| A `default` for a member nobody handled                  | A keyed record or an exhaustive `switch` | `exhaustiveness.md`       |
| A generic argument validated against the others          | `NoInfer` on the argument                | `type-widening.md`        |

## What Stays at Run Time

Three kinds of failure are not a type's to remove:

- **Untrusted data at a boundary is validated there once**, per
  `docs/wiki/practices/code-quality/typescript/type-coercion.md`
- **An expected failure of the world outside the program (a record that is not there, a service that
  refused) is returned as a typed result**, per
  `docs/wiki/practices/code-quality/error-handling/result-pattern.md`
- **An invariant no type can express throws as the defect it is**, per
  `docs/wiki/practices/code-quality/error-handling/custom-errors.md`
- **Find the type before keeping a runtime check outside those three.** Such a check is evidence
  about a type.

## Applying the Convention

- **Replacing a runtime guard with a type reaches every caller of the function it guards.**
