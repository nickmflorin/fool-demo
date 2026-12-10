---
description:
  'Position against a spread states precedence: a default goes before it, a value the code owns goes
  after it, a copy with one change is the spread first, and a spread never only restates; a property
  is pulled out of an object only where this function alone uses it'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.data', 'simplicity.economy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/spread-order.md -->

# Spread Order

<!-- illustrative-names: @larder/lib -->

A spread communicates intent twice. Where a member sits against a spread says who wins, because a
later member overwrites an earlier one. What is pulled out of a spread says who uses it, because a
property taken out of an object is one the function keeps for itself. Both are chosen for that
meaning, in an object literal, a JSX element and a function signature alike, and never for
appearance.

## A Member Sits Where Its Precedence Says

- **A default goes before the spread**, where the spread may override it.
- **A value the code owns goes after the spread**, where it visibly wins.
- **Never place a member before a spread it is meant to override, and never after a spread it is
  meant to yield to.**
- **Order by that intent even where the spread can never carry the key.** The position still says
  which side has priority, and it stays right when a key is added later.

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

## A Property Is Pulled Out Only Where This Function Alone Uses It

- **Destructure a property out of an object only where this function, method or component uses it
  for itself and does not pass it on.** Pulling it out says the child never receives it.
- **A property the child also takes stays in the object, including one this function changes on the
  way through.** Spread the object onto the child and write the changed property after the spread,
  reading the original off the object as `props.className`.
- **The same holds wherever a function spreads an object into a function it wraps or chains**, not
  only in a component.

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

## Two Spreads State Which Source Is Weaker

- **One spread per literal is the norm.**
- **Where two spreads sit in one literal, the later wins on every key they share, and the order
  states that on purpose**: the weaker source comes first, as in `{ ...defaults, ...options }`.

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

## A Copy With One Change Is the Spread, Then the Change

- **A copy with one change writes the spread first and the change after**, never the change first.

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

## A Spread Never Only Restates

- **Remove a spread followed by members that re-assign every key it carries.**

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

- **Remove a spread of an object into a literal with nothing else in it where the object itself
  would do.**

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

- **A deliberate shallow copy that protects an input from mutation stays.**

## An `undefined` Member Still Overwrites

- **A member after a spread overwrites even with `undefined`.**
- **Write a conditional override as the property itself, falling back to the spread's value**, as
  `label: label ?? button.label`.
- **Where `null` is a value the override carries, test `undefined` alone**, as
  `note: note === undefined ? button.note : note`.
- **Where a whole object of optional overrides is applied, spread it through `pruneObject`, from
  `@larder/lib/primitives`**, as `{ ...order, ...pruneObject(overrides) }`, so a key holding
  `undefined` overwrites nothing.
- **Never write the override as a conditional spread, and never as the bare member after the
  spread.**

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

## JSX Props Follow the Same Rule

- **A prop in a JSX element sits against `{...props}` by the same precedence.** The wrapper's owned
  props go after the spread and the caller-overridable defaults before it, per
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

- **`perfectionist/sort-objects` and `perfectionist/sort-jsx-props` sort the members between two
  spreads and never move a member across one**, because each treats a spread as the boundary of a
  separate group. The order against a spread is the writer's.
- **`react/jsx-props-no-spread-multi` forbids spreading the same expression more than once in one
  JSX element.**
