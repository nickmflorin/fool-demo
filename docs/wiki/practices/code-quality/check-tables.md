<!-- Rule-sync: dbe3eba96eaf -->

# Check Tables

This page sets how a function that tests several conditions and collects what each one finds is
written.

## Content

A function that validates an input, raises advisories about it, classifies it or assembles a set of
messages from it runs the same shape of work once per case: decide whether the case fires, then say
what it reports. Written as a run of `if` statements pushing to an array, that shape is spelled out
again in control flow for every case, and nothing holds one case to the form of the next. Written as
a table, the shape is declared once as a type, each case is an element of an array, and one pass
runs them all.

The cases become data. Adding a case adds an element and touches no control flow, so a reviewer
reads a new check as one object with two functions rather than as a branch threaded into a body
whose other branches may read different variables or mutate the result in different ways.

### What Belongs Here

This page sets how case-by-case accumulation is written: the context every check reads, the check
type, the table, the one pass over it, and how checks that vary by a member of a closed set are
keyed.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a branch on a literal union is made compiler-verified**:
  [Exhaustiveness](./typescript/exhaustiveness.md)
- **How a branch tests the fact that discriminates it**:
  [Conditional Branching](./typescript/conditional-branching.md)

## A Check Table Declares the Shape Once

Every check in a table is a function of the same input. The context is a named type that holds
everything any check reads, and the check type pairs an `applies` function, which decides whether
the case fires, with a `message` function, which builds what it reports. A helper runs the table
with one declarative pass, a `flatMap` that returns `[]` for a case that does not apply, which
[Iteration Passes](iteration-passes.md) asks of a filter that only feeds a map. In a `tooling/`
workspace the owning model's method calls that helper, and the check type and the pass are the
`Check` and `findingsOf` that `tooling/monorepo/src/model/rules/review-engine.mts` already exports,
because a second declaration of the same pair would drift from the first. Elsewhere the table and
its pass take this shape:

```typescript
// Correct: the cases are data, and one pass runs them.
interface OrderContext {
  readonly label: string;
  readonly order: Order;
}

interface Check<Context> {
  readonly applies: (context: Context) => boolean;
  readonly message: (context: Context) => string;
}

const OrderChecks: readonly Check<OrderContext>[] = [
  {
    applies: ({ order }) => order.items.length === 0,
    message: ({ label }) => `${label} has no items`,
  },
  {
    applies: ({ order }) => order.shippingAddress === null,
    message: ({ label }) => `${label} has no shipping address`,
  },
];

const findingsOf = <Context>(checks: readonly Check<Context>[], context: Context): string[] =>
  checks.flatMap(check => (check.applies(context) ? [check.message(context)] : []));

const orderErrors = (order: Order, label: string): string[] =>
  findingsOf(OrderChecks, { label, order });
```

```typescript
// Disallowed: each check takes its own arguments, so no single context runs the table.
const OrderChecks = [
  {
    applies: (order: Order) => order.items.length === 0,
    message: (label: string) => `${label} has no items`,
  },
  {
    applies: (address: Address | null) => address === null,
    message: (label: string) => `${label} has no shipping address`,
  },
];
```

Declaring the context once is what keeps the cases uniform. Each check sees the same input under the
same names, so a check cannot quietly depend on a local variable that an earlier branch computed,
and any check can be lifted out, read and tested alone by handing it a context.

## An If-Chain Spreads Each Case Through Control Flow

The form this rule replaces writes each case as a branch that pushes to an accumulator:

```typescript
// Disallowed: each case is a branch pushing to an array, so a new case edits control flow.
const orderErrors = (order: Order, label: string): string[] => {
  const errors: string[] = [];
  if (order.items.length === 0) {
    errors.push(`${label} has no items`);
  }
  if (order.shippingAddress === null) {
    errors.push(`${label} has no shipping address`);
  }
  return errors;
};
```

The defect is mechanical. The accumulator is mutable state shared by every branch, so each case can
push zero, one or several entries, return early, or reorder what the others wrote, and the only way
to know which is to read every branch. A new case is an edit to the function body rather than an
addition beside its peers, and the diff that adds it is a diff to control flow. The same holds for a
`for` loop or a `forEach` over the cases, for a string grown with `+=`, and for a result object
whose fields are set one by one: each spreads the cases through statements instead of declaring
them.

## Checks That Vary by a Closed Set Are Keyed by It

Where the checks that apply depend on a member of a closed set, such as a channel, a status or a
kind, the table is a `Record` keyed by the whole set, or the choice is an exhaustive `switch`. Both
make the compiler refuse a member with no checks, which is the guarantee
[Exhaustiveness](./typescript/exhaustiveness.md) asks of every branch on a literal union:

```typescript
type Channel = 'email' | 'sms';

// Correct: the record is keyed by every channel, so a new channel without its checks fails to
// compile.
const ChannelChecks: Record<Channel, readonly Check<OrderContext>[]> = {
  email: [
    {
      applies: ({ order }) => order.email === null,
      message: ({ label }) => `${label} has no email address`,
    },
  ],
  sms: [
    {
      applies: ({ order }) => order.phone === null,
      message: ({ label }) => `${label} has no phone number`,
    },
  ],
};

const channelErrors = (order: Order, label: string, channel: Channel): string[] =>
  findingsOf(ChannelChecks[channel], { label, order });

// Disallowed: a ternary picks the checks, so a third channel silently takes the sms checks.
const channelErrors = (order: Order, label: string, channel: Channel): string[] =>
  findingsOf(channel === 'email' ? EmailChecks : SmsChecks, { label, order });
```

A ternary or an `===` comparison names one member and lets every other member fall into the
remaining branch, so a member added to the set later inherits checks written for a different one and
nothing reports it.

## Alternatives the Rule Rejects

The table is preferred over three other shapes for the same work:

| Alternative                               | Why the table wins                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| A `reduce` that folds each case in        | It keeps the accumulator and the per-case branching, moved into a callback, so a new case still edits control flow |
| A class per check behind an interface     | It adds a declaration and an instantiation per case for no capability the two-function object lacks                |
| One function per check, called in a chain | The caller assembles the calls in a fixed order, which the one pass over the table does on its behalf              |

## Applying the Convention

The rule governs case-by-case accumulation, never every traversal. A plain `map`, `filter` or
`reduce` over data that has no cases to name is not a table and stays as it is. The rule names the
act it applies to, writing such a function, rather than a pattern over the file, because no pattern
over a file's text tells a set of named cases from an ordinary loop.

An existing if-chain converts when a change already adds a case to it, moves it or rewrites it,
never in a sweep, per [Change Scope](../workflow/change-scope.md).
