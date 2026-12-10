---
description:
  'A comparison or membership test never chooses on a finite type outside the named exceptions, and
  no function only answers membership'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-finite-set-branching']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Finite Member Comparisons

This rule governs a comparison or a membership test against a member of a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

Disallowed when branching on a finite type:

- **Never choose a value by comparing it against a member (`===`, `!==`, `==`, `!=`) or by a
  membership test on a fixed member list (`.includes`, `.has` on an array literal, a `new Set` over
  one, or a tuple).** A two-member union is treated the same way, and a membership test on a list
  built at runtime is not this violation.
- **A comparison or membership test that chooses a value becomes a `Record<Union, T>` lookup whose
  value is the result, and one that chooses a branch becomes a `switch` over the value that groups
  the members sharing a result.** The lookup is read where its answer is used, never wrapped in a
  function that only returns it.
- **Never write a `Record<Union, boolean>` named for the one member that differs**, such as a table
  that is true only for `Present`. It coins a term for what the member's own name already says.
  Switch over the value, group the members that share a result into one case body, and let the
  special member's case hold the rest of the function.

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

- **A comparison against `null` or `undefined` is this violation where the value's set has exactly
  one literal member beside its nullish ones, as in `reason === undefined` over
  `'unconfigured' | undefined`.** Over a set with two or more literal members it is a presence
  check, and is not this violation.
- **A chain ending in `assertNever`, a type-guard argument cast such as
  `Members.includes(value as Member)` and a `typeof` comparison such as `typeof value === 'string'`
  are not this violation.**
- **A guard clause that exits is not this violation only where a later statement of the same block
  pins what is left of the set**: a `value satisfies` statement naming each remaining member
  explicitly, an `assertNever(value)` call, a `never`-typed `const`, or a `switch` over the same
  value whose `default` holds a `never` pin over it. An unpinned guard stays a violation, because
  the code after it is the catch-all.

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

- **A `satisfies` pin names each remaining member explicitly.** Every constituent of its annotation
  is a single member: a literal type, `null`, `undefined`, an enum or frozen-object member such as
  `Role.Editor`, or `typeof X.Member`. A `satisfies` over the whole set, as in
  `role satisfies Role`, is not a pin, because the set grows with each added member.
- **A `switch` over the value is a pin only where its `default` holds a `never` pin over the same
  value**, as `const _exhaustive: never = value;` or `assertNever(value)`. A switch that covers some
  members and falls through is not a pin, because it leaves an added member unhandled.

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

- **A strict `===` or `!==` comparison that is the whole expression body of the arrow function
  passed as the first argument to `.filter`, `.find`, `.findLast`, `.findIndex`, `.findLastIndex`,
  `.some` or `.every`, with the union-typed operand read off the callback's own first parameter, is
  not this violation, as in `rows.filter(row => row.status === 'open')`.** `==` and `!=`,
  comparisons joined with `&&`, `||` or `!`, a membership test, a block-bodied callback and a
  comparison against an outer variable stay violations.
- **A strict `===` or `!==` comparison against one member that names a boolean is not this
  violation.** It names one where it is the initializer of a `const`, as in
  `const isStaff = role === Role.Admin`, or the value of an object-literal property or a class
  field.
- **Every other placement of that comparison stays a violation**: an `if` or ternary test, one
  joined with `&&`, `||` or `!`, comparisons against two or more members, `==` and `!=`, a function
  passed straight to a call, a membership test, and the body of a function, per _No Function That
  Only Answers Membership_. An `if` or ternary testing the named boolean is not a comparison.

## No Function That Only Answers Membership

- **Never declare a function, a method or a getter whose answer is only whether a value from a
  finite set is a given member, or one of a group of members.** A comparison, a `switch` returning
  only `true` and `false`, and a table read are each that function.
- **Switch over the value where the answer is used, in one switch tree whose cases hold the logic
  each member runs.** A guard that would ask the same question again belongs inside the case that
  already answered it, and a second finite value that matters to one member is switched inside that
  member's case.
- **A function that switches and returns what each branch produces is not this violation**, a
  boolean included where at least one case computes it from something besides the member.
- **A type guard that admits a value into a set declared once with its runtime members, such as one
  built by `enumGuard`, is not this violation.** A guard over a single member is.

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
