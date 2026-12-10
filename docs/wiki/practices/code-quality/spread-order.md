<!-- Rule-sync: 34f241d35dcf -->

# Spread Order

<!-- illustrative-names: @larder/lib -->

This page argues why the order of a spread against the members beside it is chosen for the
precedence it states, and what each ordering of a default, an owned value and a copy means.

## Content

An object literal and a JSX element resolve a key by position: the last member written for a key is
the one that survives. Every spread therefore carries a question about what sits on each side of it,
and the answer is a statement about who wins. A reader who finds that answer in the order alone
reads the literal in one pass, and a reader who has to consult the spread's type to learn it reads
the literal twice.

A spread communicates intent a second time through what is pulled out of it. A property taken out of
an object says that the function keeps it for itself, so a reader learns from the signature which
properties belong to this function and which belong to the function it calls. Position and
extraction are both chosen for that meaning, and never for appearance.

### What Belongs Here

This page decides where a member sits against a spread, how two spreads in one literal are ordered,
when a spread is removed, and which properties a function pulls out of an object it spreads on.

### What Does Not

Two neighboring subjects have pages of their own:

- **The React detail of a wrapper's owned props and caller-overridable defaults**:
  [Prop Funneling](./react/prop-funneling.md)
- **Where a derived value is applied in a flow**: [Data Transformations](./data-transformations.md)

## Position States Precedence

The statement is general on purpose, so that it decides a case no example names: in an object
literal and in a JSX element, a later member overwrites an earlier one, so where a member sits
against a spread says who wins, and the order is chosen for that meaning and never for appearance.
Everything below is an instance of it.

### A Member Sits Where Its Precedence Says

A default goes before the spread, where the spread may override it. A value the code owns goes after
the spread, where it visibly wins. The reverse placements read as the opposite of what they do: a
default after a spread erases whatever the caller passed, and an owned value before a spread hands
the caller a way to replace it.

```typescript
interface RequestOptions {
  readonly retries?: number;
  readonly timeoutMilliseconds?: number;
}

// Correct: the defaults come first so the caller's options override them, and the code-owned
// `method` comes last so nothing overrides it.
const requestFrom = (options: RequestOptions) => ({
  retries: 3,
  timeoutMilliseconds: 5000,
  ...options,
  method: 'GET',
});

// Disallowed: the defaults follow the spread, so they erase the caller's options, and the code-owned
// `method` precedes it, so a caller can replace it.
const misorderedRequestFrom = (options: RequestOptions) => ({
  method: 'GET',
  ...options,
  retries: 3,
  timeoutMilliseconds: 5000,
});
```

A member written the wrong way round is a bug whenever the spread can carry its key, and a hazard
whenever a later change to the spread's type can make it carry that key. Ordering by intent removes
both without anyone checking the type. The order is therefore chosen by intent even where the spread
can never carry the key: putting a member before or after a spread communicates whether the code
expects the spread to override it, and that statement stays right when a key is added later.

### Two Spreads State Which Source Is Weaker

One spread per literal is the norm, because a second spread asks the reader to work out which source
wins on each key. Where two are needed, the later one wins on every key they share, so the weaker
source comes first, as in `{ ...defaults, ...options }`. Written that way the order reads as a
ranking of the sources, and no key needs inspecting.

```typescript
interface Theme {
  readonly accent: string;
  readonly density: 'comfortable' | 'compact';
}

declare const defaults: Theme;
declare const chosen: Partial<Theme>;

// Correct: the defaults come first, so the chosen values win on every key the two share.
const theme = { ...defaults, ...chosen };

// Disallowed: the defaults come second, so they overwrite every value that was chosen.
const defaulted = { ...chosen, ...defaults };
```

### A Copy With One Change Is the Spread, Then the Change

A copy with one change writes the spread first and the change after. The change is the point of the
copy, so it sits where it wins, and the reader sees the one overridden key at the end of the literal
rather than hunting for it before the spread.

```typescript
interface Order {
  readonly id: string;
  readonly status: 'open' | 'shipped';
}

declare const order: Order;

// Correct: the change comes after the spread, where it wins.
const shipped = { ...order, status: 'shipped' };

// Disallowed: the change comes first, so the spread's `status` overwrites it.
const stillOpen = { status: 'shipped', ...order };
```

### A Spread Never Only Restates

A spread followed by members that re-assign every key it carries copies a value it then discards,
and a reader must compare the two to learn that nothing of the spread survives.

```typescript
interface Point {
  readonly x: number;
  readonly y: number;
}

declare const point: Point;

// Correct: the members alone, since they set every key the point carries.
const shifted = { x: point.x + 1, y: point.y };

// Disallowed: both keys the spread copies are re-assigned after it, so nothing of it survives.
const restated = { ...point, x: point.x + 1, y: point.y };
```

A spread of an object into a literal with nothing else in it produces a new object equal to the one
already in hand.

```typescript
interface Point {
  readonly x: number;
  readonly y: number;
}

declare const point: Point;

// Correct: the point itself is passed, since nothing is added to it.
plot(point);

// Disallowed: the spread builds a new object equal to the point already in hand.
plot({ ...point });
```

Both are removed. A deliberate shallow copy that protects an input from mutation stays, since the
new object is the point.

### An `undefined` Member Still Overwrites

A key assigned `undefined` after a spread is still assigned: the spread's value for that key is
gone, and the property is present with no value. A conditional override is therefore written as the
property itself, falling back to the spread's value, so one line names both places the value can
come from. Where `null` is a value the override carries, the fallback tests `undefined` alone,
because `??` would discard the `null` too. A conditional spread reaches the same result and is never
written: it hides the property inside a branch, and a reader has to evaluate the spread to learn
which key it sets.

Where a whole object of optional overrides is applied, the object is spread through `pruneObject`
from `@larder/lib/primitives`, as in `{ ...button, ...pruneObject(overrides) }`. The pruned spread
drops every key holding `undefined`, so the overrides given are applied and the rest overwrite
nothing, and the call names the intent that a conditional spread would hide.

```typescript
interface Button {
  readonly label: string;
  readonly note: null | string;
}

// Correct: the property states both sources, so the button keeps its own label when none is given.
const relabeled = (button: Button, label: string | undefined) => ({
  ...button,
  label: label ?? button.label,
});

// Correct: `null` clears the note, so only `undefined` falls back to the button's own.
const annotated = (button: Button, note: null | string | undefined) => ({
  ...button,
  note: note === undefined ? button.note : note,
});

// Correct: every override is optional, so the pruned spread applies only the ones given.
const overridden = (button: Button, overrides: Partial<Button>) => ({
  ...button,
  ...pruneObject(overrides),
});

// Disallowed: an undefined `label` is written after the spread and erases the button's label.
const unlabeled = (button: Button, label: string | undefined) => ({
  ...button,
  label,
});

// Disallowed: the override hides in a conditional spread, so no line names the property's sources.
const spreadRelabeled = (button: Button, label: string | undefined) => ({
  ...button,
  ...(label === undefined ? {} : { label }),
});
```

## A Property Is Pulled Out Only Where This Function Alone Uses It

Destructuring a property out of an object communicates that the property is specific to this
function, method or component, and that the child it calls never receives it. Spreading `className`
out of the props therefore says the prop is only for the parent, which is false whenever the child
takes a `className` too. The point of pulling a property out is to mark what belongs to this body
and not to the child's.

A property the child also takes stays in the object, including one this function changes on the way
through. The object is spread onto the child, and the changed property is written after the spread,
where it visibly wins, reading the original off the object as `props.className`. The position says
the function overrides the property, and the signature says nothing was taken from it. The same
holds for any function that spreads an object into a function it wraps or chains, and a component is
one instance of it.

```tsx
// Correct: `className` passes through to the element, so it stays in `props` and is overridden
// after the spread.
const Panel: FC<PanelProps> = props => (
  <div {...props} className={cn('rounded', props.className)} />
);

// Disallowed: pulling `className` out says the element never receives it, and it does.
const PulledPanel: FC<PanelProps> = ({ className, ...props }) => (
  <div {...props} className={cn('rounded', className)} />
);
```

```typescript
interface SearchOptions {
  readonly limit?: number;
  readonly query: string;
  readonly verbose?: boolean;
}

// Correct: `verbose` is this function's alone, so it is pulled out, and `limit` passes through
// with its cap written after the spread.
const searchOrders = ({ verbose = false, ...options }: SearchOptions) => {
  if (verbose) {
    logger.info(options.query);
  }
  return runSearch({ ...options, limit: Math.min(options.limit ?? MaxLimit, MaxLimit) });
};

// Disallowed: `limit` is pulled out and re-listed, which says `runSearch` takes no `limit`.
const pulledSearchOrders = ({ limit, verbose = false, ...options }: SearchOptions) => {
  if (verbose) {
    logger.info(options.query);
  }
  return runSearch({ ...options, limit: Math.min(limit ?? MaxLimit, MaxLimit) });
};
```

## JSX Props Follow the Same Rule

A JSX element resolves a prop the same way an object literal resolves a key, so a prop sits against
`{...props}` by the same precedence. The wrapper's owned props go after the spread and the
caller-overridable defaults before it. The wrapper-specific detail, including why the order holds
even where the types make a collision impossible, is argued on the page for
[Prop Funneling](./react/prop-funneling.md) and stated in
`.rule-library/code-quality/react/prop-funneling.md`.

```tsx
interface SubmitButtonProps {
  readonly label: string;
  readonly variant?: 'primary' | 'secondary';
}

// Correct: `variant` is a default the caller may override, and `type` is the wrapper's own value.
const SubmitButton: FC<SubmitButtonProps> = props => (
  <Button variant='primary' {...props} type='submit' />
);

// Disallowed: the default follows the spread and erases the caller's variant, and the owned `type`
// precedes it, so a caller can replace it.
const MisorderedSubmitButton: FC<SubmitButtonProps> = props => (
  <Button type='submit' {...props} variant='primary' />
);
```

## What the Tooling Checks

The sorters leave the order against a spread to the writer. `perfectionist/sort-objects` and
`perfectionist/sort-jsx-props`, both part of the `recommended-natural` preset the base configuration
extends, sort the members between two spreads and never move a member across one: each starts a new
group at every spread, so a member that sits before a spread stays before it. The ordering is
therefore a decision the sorter preserves and never makes.

`react/jsx-props-no-spread-multi` is set to `error` in the React configuration and forbids spreading
the same expression more than once in one JSX element. It does not forbid two different spreads, so
the one-spread norm for a JSX element rests on this rule's text and on review.
