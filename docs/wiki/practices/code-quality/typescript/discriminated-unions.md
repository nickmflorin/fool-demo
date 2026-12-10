<!-- Rule-sync: d406eaeb27a8 -->

# Discriminated Unions

A type is the union of the shapes that actually occur. A property that exists in one form is absent
from the others (`?: never`), so the compiler carries the relationship between properties, and no
branch has to be written to reconstruct it.

## Content

A type built from independent optionals describes a space of combinations, and most of that space
never occurs. `heldAt` is set only when the session was held; `cancelReason` only when it was
cancelled; a `text` message has `text` and an `audio` message has `audioUrl`. Declaring those as
four optional properties on one interface makes `{ status: 'held', cancelReason }` a well-typed
value, and every function receiving the type then has to decide what to do with a combination the
data cannot produce. That decision is a branch, the branch is untestable because nothing can reach
it, and it is written again in every consumer.

The alternative is the type the data already has. Each form the value can take is one member of a
union, distinguished by a discriminant, holding exactly the properties that form carries. Narrowing
on the discriminant then hands the consumer the properties it may use and refuses the ones it may
not, which is the whole of the conditional logic the flattened type forced everyone to write.

### What Belongs Here

This page sets how a type with more than one form is declared: the discriminant, the member shapes,
the `?: never` closure, and the rule that the type follows the data.

### What Does Not

Four neighboring subjects have pages of their own:

- **The same discipline applied to a component's props**: [Composition](../react/composition.md),
  under _Props Encode Only the Valid Combinations_
- **How a union is branched on**: [Conditional Branching](./conditional-branching.md)
- **The proof that every member was handled**: [Exhaustiveness](./exhaustiveness.md)
- **The `Result<T, E>` union a function returns in place of a throw**:
  [The Result Pattern](../error-handling/result-pattern.md)

## Independent Optionals Encode Nothing

```typescript
// Disallowed: `{ status: 'scheduled', heldAt, cancelReason }` typechecks, and every reader of this
// type needs a branch for it.
interface SessionRecord {
  readonly id: string;
  readonly status: 'scheduled' | 'held' | 'cancelled';
  readonly heldAt?: DateTime;
  readonly cancelReason?: string;
}

// Correct: three shapes, one per status, and each carries only what that status has.
type SessionRecord = { readonly id: string } & (
  | { readonly status: 'scheduled'; readonly heldAt?: never; readonly cancelReason?: never }
  | { readonly status: 'held'; readonly heldAt: DateTime; readonly cancelReason?: never }
  | { readonly status: 'cancelled'; readonly heldAt?: never; readonly cancelReason: string }
);
```

The difference shows up in the consumer. Against the flattened type, a function summarizing a held
session checks `status` and then still has to check `heldAt`, because the type does not connect
them. Against the union, the first check does both, and
`@typescript-eslint/no-unnecessary-condition` reports the second as unnecessary, which confirms that
the relationship is now in the type.

```typescript
// Correct: one narrowing, and `heldAt` is a `DateTime` inside the branch.
const summarize = (session: SessionRecord): string => {
  if (session.status === 'held') {
    return `Held ${session.heldAt.toRelative()}`;
  }
  /* ... */
};

// Disallowed: the second check re-derives what the first should have established, and the `else`
// branch handles a state the data never has.
const summarize = (session: SessionRecord): string => {
  if (session.status === 'held' && session.heldAt !== undefined) {
    return `Held ${session.heldAt.toRelative()}`;
  }
  /* ... */
};
```

## `?: never` Closes Each Member

A member declaring `cancelReason?: never` says more than "this form has no cancel reason". It says a
value carrying one is not this form, which is what keeps the union discriminating for values that
are not object literals.

Excess property checking catches `{ status: 'held', cancelReason: 'x' }` when it is written inline
against the type. It does not catch a variable of a wider shape assigned to the type, because
structural typing permits extra properties on an assignment; without `?: never`, the `held` member
matches any object that has `status: 'held'` and a `heldAt`, whatever else it carries, and a
cancelled session's reason rides through into a held one. With `?: never`, the extra property fails
the assignment, and the union is closed for every value rather than for literals alone.

```typescript
interface ImportedSession {
  readonly status: 'held';
  readonly heldAt: DateTime;
  readonly cancelReason: string;
}

// Disallowed: nothing closes the member to `cancelReason`, so the wider value is accepted and a
// held session carries a cancel reason.
interface HeldSession {
  readonly status: 'held';
  readonly heldAt: DateTime;
}

const toHeld = (imported: ImportedSession): HeldSession => imported;

// Correct: `cancelReason?: never` closes the member, so the same return fails to compile.
interface HeldSession {
  readonly status: 'held';
  readonly heldAt: DateTime;
  readonly cancelReason?: never;
}

const toHeld = (imported: ImportedSession): HeldSession => imported;
```

The same closure is what makes a pair optional together rather than separately.
[Composition](../react/composition.md) shows it on the controlled and uncontrolled forms of a
dialog, where `isOpen` and `onOpenChange` are both present or both absent and `?: never` on the
absent member is what refuses one without the other.

## The Type Follows the Data

A type resembles the data structure it describes as closely as the type system allows, and where it
cannot be exact it errs toward the shape that makes narrowing shortest. The reason is that the
consumer's branches follow the type: a type with three forms produces three branches, and a type
with one form and four optionals produces a lattice of checks, one per optional, in every function
that reads it.

```typescript
// Correct: the payload has two forms, and the type has two members. A renderer switches on `kind`
// and is done.
type MomentPayload =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'audio'; readonly audioUrl: string; readonly durationMs: number };

// Disallowed: one form with everything optional, so a renderer checks `text`, then `audioUrl`,
// then `durationMs`, and still has an unreachable "neither" branch to write.
interface MomentPayload {
  readonly kind: 'text' | 'audio';
  readonly text?: string;
  readonly audioUrl?: string;
  readonly durationMs?: number;
}
```

The test for a type is the branch count in its simplest consumer. Where a reader has to check more
than the discriminant to use a property safely, the property belongs to a member the discriminant
selects, and the type is restated until it does.

## Values That Depend on Each Other Are One Value

Two values that are present together, absent together, or derived from one source are declared as
one value, so the type states the relationship and a consumer establishes it with one check. This is
the untagged form of the independent-optionals defect. Nothing selects between forms. Two values
move together, and declaring them apart (as two members, two parameters, two props or two pieces of
state) types each on its own. The type then admits one without the other, and every consumer checks
both to learn one fact.

```typescript
// Disallowed: `{ paidAt: null, paymentMethod: 'card' }` type-checks, and a reader of a paid invoice
// checks both members for what is one fact.
interface Invoice {
  readonly id: string;
  readonly paidAt: DateTime | null;
  readonly paymentMethod: PaymentMethod | null;
}

// Correct: the pair is one value, so one check narrows both and neither exists without the other.
interface Payment {
  readonly paidAt: DateTime;
  readonly method: PaymentMethod;
}

interface Invoice {
  readonly id: string;
  readonly payment: Payment | null;
}
```

No discriminant is needed where the group is present or absent: `| null` on the group is the whole
distinction. The separation usually happens at a boundary instead of in a type someone sat down to
design. A function computes two values from one input and returns them as two, or a parent holds one
value and hands a child two props cut from it, and from that point the relationship exists only in
the memory of whoever wrote both sides. So the rule reaches every place a type is declared: a
function that derives two values from one input returns them as one value, and a parent never splits
one value into two props for a child to reassemble.

The test is the consumer, as it is for a tagged union. Where using one value safely takes a check on
another, the two are one value, and the type is restated until the single check is enough.

## Applying the Convention

This governs new types and deliberate rewrites. A flattened type already in the tree is restated as
a union when a change is already touching it and its consumers; do not sweep for them as a side
effect of unrelated work, because each restatement changes every consumer's narrowing. The
convention does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.
