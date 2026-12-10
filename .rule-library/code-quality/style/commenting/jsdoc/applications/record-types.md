---
description:
  'JSDoc on record types: data shapes, behavioral contracts and component props, and the members of
  each'
paths:
  - '**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/record-types.md -->

# Record Types (code = `record-types`, path = `record-types`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

A record type is any declaration whose public surface is a list of named members: an `interface`, a
`type` alias of an object shape, and a class whose members are decorated fields and nothing else
(the api's TypeORM entities and its GraphQL object and input types). The role places a declaration
here, never the keyword: a decorated entity class is documented like an interface.

Three roles sit beneath this category, divided by who reads the type. A **data shape** is read by
someone handling data; a **behavioral contract** by someone choosing or writing an implementation;
**component props** by a caller supplying them and by the component destructuring them. Each role
has a `self` and its members, and the block on each is written to that role's reader.

Not here: unions, enums and every type that is not a list of members (`types`); a class with
behavior of its own (`classes`); the component a props interface belongs to (`components`).

## Data Shapes (code = `data-shapes`, path = `record-types|data-shapes`)

A record type describing data (a row, a payload, a view model) with no methods on it. Interfaces,
object type aliases and decorated classes all land here; the absence of any method is what makes a
decorated class a shape.

### The Data Shape Itself (code = `self`, path = `record-types|data-shapes|self`)

- **The what threshold is `public-surface`.** A shape is met by name with no body behind it, so a
  sentence naming the concept is worth writing even where the name is good: which of two similar
  shapes a caller should reach for, a domain term with a precise meaning, what the shape corresponds
  to outside this code. The members carry themselves, so the sentence is never a summary of what is
  inside it.
- **The why radius is `repository`.** A constraint on the shape as a whole that no single member can
  carry, and that no code states: what the data is like in production, what an outside system
  guarantees about it, a rule about how the records are administered.
- Reader: someone choosing or handling the type by name (at an import, in a signature, as a generic
  argument) who has not opened the member list.
- **The opening is the definition vantage, where the reader refers to the shape by name: `Defines`
  for a shape this code owns, `Describes` for one that mirrors something outside it, a stored row or
  a wire format.**
- **The block takes no tags in the ordinary case.** `{@link}` in the body to the neighboring type is
  the recurring one.
- **`@property` is disallowed. Members are documented on the members.**
- **Never write a block that enumerates the members.** The list is directly below, does the
  enumerating, and stays correct on its own.
- **On a decorated class, a block restating what the decorators declare (the table, the columns, the
  keys) is the same enumeration in a longer form.**

```typescript
// Correct: the member list shows the shape and says nothing about which of two similar types a
// caller should reach for, which is the what. The why is a property of the capture hardware.
/**
 * Describes a moment as it is stored, before the transcript has been aligned to the recording.
 *
 * The capture device stamps each moment against its own clock, which drifts from the recording's,
 * so the times on this shape order moments against each other and against nothing else.
 */
export interface CapturedMoment {
  readonly id: string;
  readonly speaker: Speaker;
  readonly text: string;
}
```

```typescript
// Disallowed: the block enumerates the members, which the list directly below already does and
// keeps correct on its own.
/**
 * Describes a moment as it is stored, with its id, its speaker and its text.
 */
export interface CapturedMoment {
  readonly id: string;
  readonly speaker: Speaker;
  readonly text: string;
}
```

```typescript
/* Disallowed: the opening is a caption with no verb, the second sentence is the how — which columns
   carry a typed foreign key is what the decorators say — and the third is change context, which a
   doc is no more allowed to carry than a comment is. */
/**
 * Polymorphic per-resource access grant. `user_id` is the only typed FK; `resource_id` references
 * whichever table `resource_type` names (no typed FK). Replaces cookbook's separate
 * item_access / cookbook_access tables.
 */
@Entity('resource_access')
export class Access {
  /* ... */
}
```

```typescript
/* Correct: `Describes` because the shape mirrors a stored row, and the second paragraph is a rule
   about how access is administered, which no decorator and no other file states. */
/**
 * Describes one grant of a role on a resource to a user.
 *
 * Access is granted and revoked as deliberate acts by an administrator, so a grant naming a
 * resource nobody can reach any more is expected rather than a row that failed to be cleaned up.
 */
@Entity('resource_access')
export class Access {
  /* ... */
}
```

### Data Shape Members (code = `members`, path = `record-types|data-shapes|members`)

- **The what threshold is `name-gap`.** A member is met beside its neighbors in a list the reader is
  already scanning, so a sentence earns its place only by saying what the name and the type leave
  open: the unit, what `null` or absence means, where a default is applied, which table an id points
  into.
- **The why radius is `repository`.** A business rule fixing the value's range, or a fact about the
  data in production that the type cannot express. A why is rare on a member, and the ordinary
  member has none.
- Reader: someone at a use site of the type (reading `plan.allowed` in a component, hovering it in
  an editor) who has the name and the type and nothing else.
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A member of a shape the reader receives is read, never supplied, so `Holds`, `Names` and
  `Records` prepend an agent's verb to a phrase that already read correctly.**
- **A member of a shape the reader constructs (an input type, a DTO, a form payload) is a slot
  instead, and opens on a noun phrase naming what supplying it settles.**
- **The block takes `@default` where a default is applied somewhere the signature does not show
  it.**
- **No tag other than `@default` is written; the annotation is the type.**
- **Never write a restatement of the name and the type.** `The item's id.` on `itemId: string` says
  what the name says, and is deleted rather than kept for consistency with its neighbors.
- **On a decorated field, the block never repeats what the decorator says; a column's name, type and
  nullability are declared directly beneath it.**

```typescript
// Correct: `null` meaning unmetered rather than zero is what the type leaves open.
interface CycleUsage {
  /**
   * The number of sessions the plan allows in the current period, or null when the plan is
   * unmetered.
   */
  readonly allowed: null | number;
}
```

```typescript
// Disallowed: the first restates the name and the type, and the second prepends a verb to a phrase
// that had already said what the value means.
interface CycleUsage {
  /**
   * The item's id.
   */
  readonly itemId: string;
  /**
   * Holds the number of sessions the plan allows in the current period.
   */
  readonly allowed: null | number;
}
```

```typescript
// Disallowed: the sentence restates the decorator directly beneath it.
/**
 * The uuid primary key.
 */
@PrimaryGeneratedColumn('uuid')
id!: string;
```

```typescript
// Correct: which table the id points into is what no decorator on this field can say.
/**
 * The id of the resource this grant applies to, in the table {@link Access.resourceType} names.
 */
@Column({ name: 'resource_id', type: 'uuid' })
resourceId!: string;
```

## Behavioral Contracts (code = `behavioral-contracts`, path = `record-types|behavioral-contracts`)

A record type whose members are methods (a service contract, a store, a port an adapter implements)
and an abstract class in the same role. The members separate it from a data shape: a contract
promises behavior, and a shape promises data.

### The Contract Itself (code = `self`, path = `record-types|behavioral-contracts|self`)

- **The what threshold is `public-surface`.** A contract exists to be met by someone who cannot see
  any implementation, so a sentence saying what it is for is worth writing without waiting for the
  name to fail.
- **The why radius is `repository` (an obligation every implementation carries that no method
  signature states and no implementation demonstrates, such as an ordering the domain forces or a
  guarantee promised outside the code).** An obligation the contract itself defines is the what
  rather than the why.
- Reader: someone choosing an implementation to inject, or writing one (met at a constructor
  parameter, a module registration, an `implements` clause) who has not read the method list.
- **The opening is the definition vantage, and always `Defines`.**
- **A contract is something this code owns, so it mirrors nothing and never takes `Describes`.**
- **The block takes no tags in the ordinary case.** `{@link}` to the neighboring contract is the
  exception, where two are easily confused.
- **`@property` is disallowed. Methods are documented on the methods.**
- **Never write a block that recites the methods.** The list is directly below and stays correct on
  its own, and a sentence per method is the how at contract scale.

```typescript
/* Correct: what the contract is for, then an obligation every implementation carries that no method
   signature states. */
/**
 * Defines the store a transcript route reads captured moments from.
 *
 * An implementation returns moments in capture order and a caller may rely on it without sorting.
 * The order is the contract because a store reading a sitting still in progress cannot know where a
 * moment finally falls.
 */
export interface IMomentStore {
  /* ... */
}
```

```typescript
// Disallowed: three sentences recounting the method list, which is directly below.
/**
 * Defines the moment store. Provides methods to load moments for a sitting, append a captured
 * moment, and mark a moment as aligned.
 */
export interface IMomentStore {
  /* ... */
}
```

### Contract Methods (code = `methods`, path = `record-types|behavioral-contracts|methods`)

- **The what threshold is `public-surface`.** A contract method has no body **anywhere** the caller
  can reach, so the sentence is the only account of what it does. What it settles is what the
  signature cannot: which of several plausible orderings applies, what a miss returns, whether a
  call is idempotent.
- **The why radius is `repository`.** The why is a guarantee to the caller that comes from outside
  the code, not from any implementation. The recurring near-miss is a sentence describing what one
  implementation happens to do, which is that class's body at a distance.
- Reader: a caller who sees the signature and nothing else (there is no body on a contract to see)
  and, secondarily, the implementer who has to honor what the sentence promises.
- **The opening is the agent vantage, where the reader calls it, so it is a predicate whose subject
  is the method: `Loads`, `Records`, `Resolves`.**
- **Never classify a contract method as one: `A method that loads…` names the syntax the reader is
  looking at.**
- **The block takes `@param`, `@returns` and `@throws` as on a function, on the terms
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` sets: include one where it
  adds what the signature does not, and if one parameter is documented, all of them are.**
- **Never write a second copy on the implementing class.**
- **A method declared on a contract is documented once, on the contract; the implementation is
  `classes|methods|implementing`, whose answer is to write nothing.**

```typescript
// Correct: the signature does not say which of several plausible orderings applies, so the what
// alone earns the block — and it is written here, on the contract.
export interface ISavedResponseStore {
  /**
   * Loads the calling subscriber's saved responses, newest first.
   */
  loadAll(subscriberId: string): Promise<SavedResponse[]>;
}
```

```typescript
// Disallowed: the sentence describes how one implementation reads the saves, which is that class's
// body at a distance, and an implementation that keeps them in memory has no table to query.
export interface ISavedResponseStore {
  /**
   * Queries the `saved_responses` table for the subscriber's rows, ordered by `created_at`
   * descending.
   */
  loadAll(subscriberId: string): Promise<SavedResponse[]>;
}
```

### Contract Properties (code = `properties`, path = `record-types|behavioral-contracts|properties`)

- **The what threshold is `name-gap`.** A property is a member like any other, met in a list beside
  its neighbors, so it earns a sentence only where the name and the type leave something open: the
  unit, what `null` or absence means, whether the value is stable across calls.
- **The why radius is `repository` (what the value promises across every implementation, sourced
  outside the code rather than from any one of them).**
- Reader: a caller reading the value off an instance (`store.capacity`) who has the name and the
  type and nothing else, and no implementation to consult.
- **The opening is the value vantage, a noun phrase completing "this member is".**
- **A caller reads the property off an implementation and never sets it, so `Holds` and `Defines`
  are both wrong here.**
- **The block takes `@default` where an implementation is expected to supply one and the interface
  cannot show it.**
- **No tag other than `@default` is written.**
- **Never write a restatement of the name and the type, nor a sentence describing how any one
  implementation computes the value.** That is the how, and it belongs to no contract.

```typescript
// Correct: that the value is fixed for the store's lifetime is what the type leaves open.
export interface IMomentStore {
  /**
   * The number of moments the store retains before the oldest is evicted, fixed for the store's
   * lifetime.
   */
  readonly capacity: number;
}
```

```typescript
// Disallowed: the first restates the name and the type; the second describes one implementation.
export interface IMomentStore {
  /**
   * The capacity.
   */
  readonly capacity: number;
  /**
   * Holds the age limit read from the `MOMENT_STORE_MAX_AGE_MS` environment variable at startup.
   */
  readonly maxAgeMs: number;
}
```

## Component Props (code = `component-props`, path = `record-types|component-props`)

A component's props interface is read by the component's author, who destructures it, and by every
caller, who supplies it. Its members take `name-gap` and the interface itself is `why-bound`. A
**callback** is a prop typed as a function; a **property** is every other prop.

### The Props Interface Itself (code = `self`, path = `record-types|component-props|self`)

- **The what threshold is `why-bound`.** A props interface is the one record type whose members are
  all documented individually, so a sentence about the whole has nothing left to add and restates
  the interface's own name. `The props for SittingSummary.` is the canonical noise block.
- **Export breadth is not a reason here: a props interface is public by construction.**
- **The why radius is `repository`, and the why must additionally span members that no single member
  can carry, and that the type could not have expressed instead.**
- **Check the second condition first: a pair of props that must appear together is a discriminated
  union rather than a sentence.**
- Reader: someone meeting the type by name (at the component's signature, in a wrapper that spreads
  it) who is about to read the members anyway.
- **The opening is the definition vantage, `Defines`, where a block exists at all.**
- **The block takes no tags.**
- **`@property` is disallowed. Members are documented on the members.**
- **Never write the restating block, in any of its forms: `The props for X.`,
  `Props for the X component.`, `Defines the props of X.` standing alone with no why beneath it.**

```tsx
// Disallowed: the sentence restates the interface's own name, and the members inside it are where
// documentation effort belongs.
/**
 * The props for SittingSummary.
 */
export interface SittingSummaryProps {
  readonly sitting: Sitting;
}
```

```tsx
// Correct: the why is a rule of the HTML specification that no member could carry, and the
// `extends` clause shows the consequence without saying the reason.
/**
 * Defines the props of {@link SavedResponseLink}.
 *
 * A button inside an anchor is invalid markup, and this control sits inside the row's link, so it
 * is an anchor that reads as a button rather than a button.
 */
export interface SavedResponseLinkProps extends ComponentProps<'a'> {
  readonly savedResponseId: string;
}
```

```tsx
// Disallowed: the why is a constraint the type could have expressed. Two props that must appear
// together are a discriminated union, not a sentence.
/**
 * Defines the props of {@link SittingSummary}.
 *
 * `onRetake` and `retakeLabel` are supplied together or not at all: a summary with a handler and no
 * label renders an unlabeled control.
 */
export interface SittingSummaryProps {
  readonly sitting: Sitting;
  readonly onRetake?: () => void;
  readonly retakeLabel?: string;
}
```

```tsx
// Correct: the pairing is in the type, so the compiler rejects the half-supplied case and nothing
// is left for a block to say.
type RetakeProps =
  | { readonly onRetake: () => void; readonly retakeLabel: string }
  | { readonly onRetake?: never; readonly retakeLabel?: never };

export type SittingSummaryProps = RetakeProps & { readonly sitting: Sitting };
```

### Callback Props (code = `callbacks`, path = `record-types|component-props|callbacks`)

- **The what threshold is `name-gap`, and what the type most often leaves open is when the handler
  fires.**
- **A callback prop is still a member.** A prop typed as a function does not take the function's
  trigger because its type contains an arrow; it is met in the props list beside every other member.
- **The why radius is `repository` (the product rule behind when the handler fires, or the platform
  event it mirrors).** When the component body chooses not to call it is the body, not a why.
- Reader: a caller wiring the handler at a JSX use site, who has the name and the arrow type and
  nothing else.
- **The opening is the slot vantage, where the caller supplies the handler, so the opening is a noun
  phrase:** `The handler invoked once the query has settled.` and
  `A callback invoked once the query has settled.` are both correct. `callback` is a role rather
  than a syntactic kind, so it may open the sentence.
- **The block takes no tags.**
- **`@param` and `@returns` are not written: the arrow type is the signature, and the member's
  sentence says when the handler runs rather than what its arguments are.**
- **Never write a function's block on a member (a verb opening, a `@param` list), nor a restatement
  of the name.** `Called when the query changes.` on `onQueryChange` says what the name says.

```typescript
// Correct: when the handler fires is what the type leaves open.
interface TranscriptSearchProps {
  /**
   * The handler invoked once the query has settled, rather than on each keystroke.
   */
  readonly onQueryChange: (query: string) => void;
}
```

```typescript
// Disallowed: the sentence restates the member's own name, and `@param` documents an argument the
// arrow type already declares.
interface TranscriptSearchProps {
  /**
   * Handles a change to the search query.
   *
   * @param {string} query The new query.
   */
  readonly onQueryChange: (query: string) => void;
}
```

### Value Props (code = `properties`, path = `record-types|component-props|properties`)

- **The what threshold is `name-gap`: the unit, what `null` or absence means, and, in the recurring
  case, where a default is applied.** A default is the clearest gap there is, since the value lives
  in a body the caller never opens.
- **The why radius is `repository`.** The why is a business rule fixing the value's range, or a fact
  about production the type cannot express. Most props have none.
- Reader: a caller supplying the prop at a JSX use site, who has the name and the type and nothing
  else. A default applied inside the component body is invisible from there.
- **The opening is the slot vantage, where a caller supplies the prop, and supplying it settles
  something about the component, so the opening is a noun phrase naming what supplying it settles:**
  `The number of sessions the plan allows.`, or `Whether the bar animates.` on a boolean.
- **`Defines`, `Holds` and `Names` are wrong: they are verbs on something that does nothing.**
- **The block takes `@default` where the component body applies one, which a reader cannot recover
  from the signature at all, and this is where it goes.**
- **No tag other than `@default` is written.**
- **Never write a restatement of the name and the type.** `The sitting.` on `sitting: Sitting` says
  what the name says, and is deleted rather than kept for consistency with its neighbors.

```typescript
// Correct: the default is applied inside the component body, which the caller cannot see.
interface CycleUsageProps {
  /**
   * Whether the bar animates as its value changes.
   *
   * @default true
   */
  readonly isAnimated?: boolean;
}
```

```typescript
// Disallowed: the first restates the name and the type; the second buries the default in prose the
// editor cannot surface as a default.
interface CycleUsageProps {
  /**
   * The sitting.
   */
  readonly sitting: Sitting;
  /**
   * Whether the bar animates as its value changes. Defaults to true.
   */
  readonly isAnimated?: boolean;
}
```
