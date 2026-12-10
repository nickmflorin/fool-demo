---
description: 'A lookup keyed by a union is typed over every member and never weakens its key'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Union-Keyed Lookup Records

This rule governs a lookup object keyed by the members of a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

## Approach 1: A Lookup Record Typed Over the Union

Two forms, chosen by what the values need:

- **Use `as const satisfies Record<Union, T>` where the values must stay narrow, to derive a type
  from them or to index into them, and for a table of string or number literals.**
- **Use a `Record<Union, T>` type annotation where the values carry no literal type to lose, such as
  components or functions.**

```typescript
type Brand = 'company' | 'course' | 'skill';

// Form 1: `as const satisfies` checks exhaustiveness and keeps literal value types. Use it when the
// values must stay narrow (to derive a type from them, or to index into them).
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

The record form extends to components (`Record<Variant, ComponentType<BadgeProps>>` in Form 1).

- **A record whose values are components or elements is never exported.** It sits unexported in the
  file of the one component that takes the member as a prop and renders its entry, per
  `.rule-library/code-quality/code-organization/component-files.md`.

- **Never weaken the key type: no `Record<string, T>`, no `Partial<Record<Union, T>>` and no
  unannotated lookup.**

```typescript
type Status = 'active' | 'archived' | 'draft';

// Disallowed: `string` keys accept anything and require nothing.
const Labels: Record<string, string> = { active: 'Active' };

// Disallowed: `Partial` makes every key optional, so a missing member is legal.
const Labels: Partial<Record<Status, string>> = { active: 'Active' };

// Disallowed: unannotated, so the key type is inferred from the contents and never disagrees with
// them.
const Labels = { active: 'Active' };

// Correct: every `Status` member is required, and an unrecognized key is an error.
const Labels = { active: 'Active', archived: 'Archived', draft: 'Draft' } as const satisfies Record<
  Status,
  string
>;
```

- **A record that applies to only some members is keyed by a subset type built with `Subset` or
  `Exclude` (`Extract` only where it selects by shape and lists no member), never by `Partial`.**
- **Read a record keyed by a union or an enum only as an output**: a function that is called or
  passed on (each member's function declared separately, with one signature), a component or a JSX
  element, an object literal, a label, an icon, a route, or any value consumed as data or returned.
- **Never read a record keyed by a union or an enum as a pivot**: never as the value a branch turns
  on. That is the record's value as the whole test of an `if`, a ternary or a loop, as an operand of
  `&&`, `||`, `!` or `??`, as a `switch` discriminant, or compared against a literal, whatever its
  value type (boolean, number or string).
- **A record's value compared with another input is data, never a pivot.** In
  `seats >= SeatLimits[tier]` the branch turns on `seats`, and the record supplies the limit it is
  measured against.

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

- **The pivot over a finite type is a `switch` or a narrowing test over the key itself.**
- **Never read a `Record<Union, boolean>` in a condition, whether or not it is named for one
  member.** A `switch` over the key groups the members that share a result, and each case holds its
  own test.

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

- **A boolean-valued record stays legal where its value is data**, such as a flag a component
  renders or an option a call takes.
