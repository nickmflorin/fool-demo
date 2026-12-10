---
description:
  'Several conditions that each yield a finding are a module-scope table of typed check objects run
  by one declarative pass, never a loop or an if-chain that pushes to an array'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.complexity', 'correctness.typing']
  - type: 'hold'
    severity: 'warn'
    when:
      'writing a function that tests several conditions and accumulates findings, errors, messages
      or classifications'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/check-tables.md -->

# Check Tables

Write a function that tests several conditions and collects what each one finds (validation errors,
advisories, a classification, a set of messages) as a table of checks and one pass over it:

- **Declare the context once as a named type**, holding everything any check reads, so every check
  is a function of the same input.
- **Declare each case as an element of a module-scope array typed with a `Check<Context>`
  interface.** The interface has an `applies` function that decides whether the case fires and a
  `message` function that builds what it reports, and both take the context.
- **Run the table with one declarative pass**, a `flatMap` that returns `[message(context)]` for a
  case that applies and `[]` for one that does not, in a single helper. In a `tooling/` workspace
  the owning model's method calls that helper, and the check type and the pass are `Check` and
  `findingsOf` from `tooling/monorepo/src/model/rules/review-engine.mts`, never a second
  declaration.
- **Never write the cases as a `for` loop, a `forEach`, or a run of `if` statements that push to an
  array.** The same ban covers appending to a string with `+=` and setting the fields of a result
  object one by one.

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

- **A check that differs by a member of a closed set sits in a `Record<Member, readonly Check<…>[]>`
  keyed by the whole set**, or in an exhaustive `switch`, per
  `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`, never behind a ternary or a `===`
  comparison.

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

- **A plain `map`, `filter` or `reduce` over data that has no cases to name is not a table.** The
  rule governs case-by-case accumulation, never every traversal.
