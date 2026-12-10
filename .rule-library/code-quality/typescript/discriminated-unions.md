---
description:
  'A type is the union of the shapes that occur, each member closed with ?: never on the properties
  it does not carry'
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

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/discriminated-unions.md -->

# Discriminated Unions

A type is the union of the shapes that actually occur, and each member is closed with `?: never` on
every property it does not carry. Independent optionals are not used to describe forms.

- **Each form a value can take is one member of a union, distinguished by a discriminant, holding
  exactly the properties that form carries.**
- **A property that exists in one form is declared `?: never` on every member without it, so a value
  carrying it is not that form, whether it is an object literal or a variable of a wider shape.**
- **A pair that is present or absent together is declared `?: never` on the absent member, so one
  cannot appear without the other.**
- **A type resembles the data it describes, erring toward the shape that makes narrowing shortest.**
- **Where a reader checks more than the discriminant to use a property safely, the property belongs
  to a member the discriminant selects, and the type is restated until it does.** The test is the
  branch count in its simplest consumer.
- **Values that are present together, absent together or derived from one source are declared as one
  value, whether as two members, two parameters, two props or two pieces of state.**
- **A function that derives two values from one input returns one value, and a parent never splits
  one value into two props for a child to reassemble.**
- **A group that is present or absent needs no discriminant: `| null` on the group is the whole
  distinction.**
- **Restating a flattened type as a union changes every consumer's narrowing, so it is made together
  with its consumers.**
- **Existing flattened types convert when a change already touches them, never in a sweep.**

Four neighboring subjects have their own pages:

- A component's props: `docs/wiki/practices/code-quality/react/composition.md`, _Props Encode Only
  the Valid Combinations_
- Branching on a union: `docs/wiki/practices/code-quality/typescript/conditional-branching.md`
- Proving every member handled: `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`
- The `Result<T, E>` union returned in place of a throw:
  `docs/wiki/practices/code-quality/error-handling/result-pattern.md`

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

Against the union, one check on `status` narrows `heldAt`, and a second check on it is reported by
`@typescript-eslint/no-unnecessary-condition`.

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

- **Close each member with `?: never`, because that is what closes it for every value rather than
  for literals alone.**

Excess property checking does not reach a variable of a wider shape assigned to the type, so
`?: never` is what closes the member for every value rather than for literals alone.

```typescript
interface ImportedSession {
  readonly status: 'held';
  readonly heldAt: DateTime;
  readonly cancelReason: string;
}

// Disallowed: nothing closes the member to `cancelReason`, so the wider value is accepted.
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

## The Type Follows the Data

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

## Values That Depend on Each Other Are One Value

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
