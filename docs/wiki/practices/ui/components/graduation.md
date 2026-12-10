<!-- Rule-sync: 3e4a792cda72 -->

# Graduating a Component

This page argues what decides whether a component moves from an app into the shared UI package, and
why the usual test (how many apps need it) is the wrong one.
[Component Placement and Naming](./placement.md) covers where a component sits once it is in a
workspace, and [UI Packages](../../monorepo/structure/packages/ui/contract.md) covers what a UI
package may declare at all.

## Content

The question arrives as "is this shared?", which sounds like a question about usage and is really a
question about the component. Answering it by counting consumers produces two failures that look
opposite and have the same cause.

A component used once stays in the app and gets copied into the second app when that app needs it.
The two copies diverge on the first edit: nobody was allowed to promote it until there were two, and
by the time there were two, there were two.

A component used twice gets promoted with its domain intact, and the shared package now knows what a
item is. Every app importing that package inherits the concept, and the next app that wants a card
finds one that renders a rate and an availability window.

### What Belongs Here

This page sets what decides whether a component may move, where the seam is when it is partly
general, and when the move happens. The rule does not reach a test file: a `*.test.*` or `*.spec.*`
file is outside it.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                     | It goes here instead                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------- |
| Which folder a component sits in             | [Component Placement and Naming](./placement.md)                            |
| Whether a module is a primitive or a feature | [UI Folders](../../monorepo/structure/ui-workspaces/folders.md)             |
| What a UI package may declare                | [UI Packages](../../monorepo/structure/packages/ui/contract.md)             |
| Which packages a workspace may depend on     | [Dependency Direction](../../monorepo/dependencies/dependency-direction.md) |

## Two Tests, Both About the Component

A component is promoted when both hold:

1. **Its dependencies are ones the shared package already has.** A component reaching for an app's
   router, its data client, its session or its configuration cannot move without taking that
   dependency into a package every app imports.
2. **It is general rather than a concrete instance.** A component that states a _shape_ (a card, a
   row, a field) is general. One that states _which_ shape, with a domain's fields and labels wired
   in, is a concrete instance of a general thing.

Both are properties of the component, readable from its source without knowing who imports it. That
is the whole reason for preferring them: a fact about the component stays true, and a count of
consumers is a fact about this week.

### One Consumer Is Enough

A component used by one app is promoted when both tests pass. The question is whether another
consumer **could** use it. A general component with no app-specific dependency already is the shared
package's kind of thing, whatever the current import count says.

Waiting for a second consumer of such a component buys nothing and costs the copy. The second app
does not discover the component in the first app's tree; it writes its own, and the repository now
has two cards that were the same card on the day the second one was written.

```text
Correct: general, with no app dependency, and promoted while one app uses it.
  A card exposing a header, a body and a footer slot, styled and nothing else, in the shared
  package.

Disallowed: the same card held in its app until a second consumer appears, which copies it instead.
  A card exposing a header, a body and a footer slot, styled and nothing else, in one app's tree.
```

### Two Consumers Is Not a Reason

A component used by two apps is **not** promoted when either test fails. Two consumers of a
domain-bound component are two consumers that both wanted the domain, and moving it makes every
other app carry that domain to get at the styling.

```text
Correct: domain-bound, so it stays out of the shared package although two apps use it.
  A card rendering an item's name, rate and availability, kept outside the shared package.

Disallowed: promoted because a second app wanted it, with the domain intact.
  A card rendering an item's name, rate and availability, in the shared package.
```

## Split Along the Seam Rather Than Deciding Whole

Most real components are part general and part specific, and the framing that gets this wrong is "is
this component coupled to business logic?", which invites a yes-or-no answer about a thing that is
both. The useful question is **where the seam is**: the line that leaves a general half worth
sharing and a specific half worth keeping.

```tsx
// Disallowed: the whole component moves, so the shared package now knows what an item is.
// packages/ui/src/components/cards/ItemCard.tsx — invented, in the shared UI package
export const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='rounded-xl border p-4 shadow-sm'>
    <h3>{item.displayName}</h3>
    <p>{item.headline}</p>
  </article>
);

// Correct: the shared half states the shape, and the app's half states which shape.
// packages/ui/src/components/cards/Card.tsx — invented, in the shared UI package
export const Card: FC<CardProps> = ({ children, ...rest }) => (
  <article className='rounded-xl border p-4 shadow-sm' {...rest}>
    {children}
  </article>
);

// apps/web/app/features/larder/ItemCard.tsx — invented, in an app
export const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <Card>
    <h3>{item.displayName}</h3>
    <p>{item.headline}</p>
  </Card>
);
```

Asked as a yes-or-no, the item card is coupled and stays put. Asked as a seam, it is a `Card` the
whole repository wanted and an `ItemCard` that composes it, and the split takes one edit.

A component that genuinely resists splitting is one whose styling and whose domain are the same
decision: the border, the spacing and the emphasis exist _because_ of what the content is. That is a
finding rather than a failure: it stays where it is, and the next consumer that wants it is the
evidence that the seam was real after all.

## Timing Follows Specificity

The two tests decide whether a component may move. What decides **when** is which kind it is:

- **A domain-free primitive is promoted early**, ahead of a second consumer. There is nothing to
  untangle, so promoting costs a move, and leaving it costs the second app a second copy.
- **A domain-bound component waits.** Promoting it means designing the seam against a guess about
  what a second consumer will want, and a seam designed for one hypothetical consumer is usually
  wrong for the real one. Waiting costs a little duplication for a while; guessing costs an API the
  next consumer has to work around. Once the second consumer arrives, the component is split along
  the seam that consumer shows.

The asymmetry between the two timings is deliberate. Promoting a primitive early is cheap to
reverse: it moves back. An abstraction designed for a consumer that never arrives is not, because by
then something depends on it.

```text
Correct: domain-bound, so it waits in its one app until a second consumer arrives.
  A booking summary card, kept in the app that renders it.

Disallowed: the same card promoted now, its props generalized for a consumer nobody has seen.
  A booking summary card in the shared package, with a `variant` prop no app passes.
```

## What the Shared Package May Not Take

The package is imported by every app, so a dependency it declares is one every app carries.
Promoting a component never adds an app's router, data client, session or configuration to it, and
[UI Packages](../../monorepo/structure/packages/ui/contract.md) states what a UI package may
declare. Where a component needs one of those, the value arrives as a prop and the app supplies it.
That is usually the seam that splitting a part-general component looks for.
