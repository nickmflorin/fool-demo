---
description:
  'A component moves into the shared UI package on dependencies and specificity, never on a count of
  consumers; where it is partly specific, it is split along the seam rather than left or moved whole'
paths:
  - '**/components/**/*.tsx'
  - '**/features/**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'tree']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'architecture.boundaries']
  - type: 'hold'
    severity: 'warn'
    when: 'moving, copying or promoting a component into or out of the shared UI package'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/graduation.md -->

# Graduating a Component

A component moves from an app into the shared UI package when both of two properties of the
component hold. A count of the apps using it is neither property.

1. **Its dependencies are ones the shared package already has.** A component reaching for an app's
   router, data client, session or configuration cannot move without taking that dependency into a
   package every app imports.
2. **It is general rather than a concrete instance.** A component that states a shape (a card, a
   row, a field) is general. One with a domain's fields and labels wired in is a concrete instance.

## One Consumer Is Enough, and Two Is Not a Reason

- **A component used by one app is promoted where both tests pass.**
- **The question is whether another consumer could use a component, not whether one does.**
- **A component used by two apps is not promoted where either test fails: moving a domain-bound
  component makes the shared package carry that domain for everyone.**

```text
Correct: general, with no app dependency, and one consumer today.
  A card exposing a header, a body and a footer slot, styled and nothing else.

Disallowed: promoted because a second app wanted it, with the domain intact.
  A card rendering an item's name, rate and availability, in the shared package.
```

## Split Along the Seam Rather Than Deciding Whole

- **A component that is part general and part specific is split at the seam, the line that leaves a
  general half worth sharing and a specific half worth keeping.**
- **A component whose styling and domain are the same decision resists the split: it stays where it
  is, as a finding.**

```tsx
// Disallowed: the whole component moves, so the shared package now knows what an item is.
export const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='rounded-xl border p-4 shadow-sm'>
    <h3>{item.displayName}</h3>
    <p>{item.headline}</p>
  </article>
);

// Correct: the shared half states the shape, and the app's half states which shape.
export const Card: FC<CardProps> = ({ children, ...rest }) => (
  <article className='rounded-xl border p-4 shadow-sm' {...rest}>
    {children}
  </article>
);

export const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <Card>
    <h3>{item.displayName}</h3>
    <p>{item.headline}</p>
  </Card>
);
```

## Timing Follows Specificity

- **A domain-free primitive is promoted early**, before a second consumer asks.
- **A domain-bound component waits** for a second consumer, and is split then, along the seam that
  consumer shows.

```text
Correct: domain-bound, so it waits in its one app until a second consumer arrives.
  A booking summary card, kept in the app that renders it.

Disallowed: the same card promoted now, its props generalized for a consumer nobody has seen.
  A booking summary card in the shared package, with a `variant` prop no app passes.
```

## What the Shared Package May Not Take

- **Promoting a component never adds an app's router, data client, session or configuration to the
  shared package.**
- **Where a component needs an app's router, data client, session or configuration, the value
  arrives as a prop and the app supplies it.**

`docs/wiki/practices/monorepo/structure/packages/ui/contract.md` states what a UI package may
declare.
