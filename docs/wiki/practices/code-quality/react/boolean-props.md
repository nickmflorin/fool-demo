<!-- Rule-sync: de60ae5f9c97 -->

# Boolean Props

This page sets what a boolean prop may mean and how it is named.

## Content

Props are a component's type, and a boolean is the cheapest possible way to widen that type, which
is exactly why booleans accumulate. Each one doubles the notional state space while adding at most
one real configuration, so a component carrying six of them advertises sixty-four combinations of
which perhaps four are legal. Nothing in the type says which four, and the body fills with
conditionals that no single caller exercises.

One question keeps the count down: does the flag change _what renders_, or _how the same thing
behaves_? Behavior is a state, and a state is a legitimate boolean as long as its `false` is the
state's absence rather than a second behavior. Structure is identity, and identity is a second
component wearing the first one's name.

<!-- forward-ref: LINT-9 (#1231) — the type-aware @eslint-react equivalents -->

> **Forward reference.** `react/boolean-prop-naming` is enabled through the legacy
> `eslint-plugin-react`, and the type-aware `@eslint-react` equivalent will replace it.

Boolean-prop naming is enforced rather than carried by review. `@tooling/eslint` reports
`react/boolean-prop-naming` at `error` from its base React module, so it applies to every workspace
spreading the base regardless of which React overlay it names, except where a workspace's
`GrandfatheredRuleIds` lists it, and `ui/base` turns it off under `src/shadcn/`. A boolean prop must
match `^(are|is|has|can|will|should)[A-Z]`, with Radix UI's `asChild` the one name admitted beside
it.

### What Belongs Here

This page sets which booleans a component may take: a state rather than an identity, one yes-or-no
question about one thing rather than a choice between two options, and a predicate-prefixed name.

### What Does Not

Three neighboring subjects have pages of their own:

- **Writing the variants out once a flag is identity**: [Composition](./composition.md)
- **A boolean named for where a consumer uses the component**:
  [Component Awareness](./component-awareness.md)
- **One typed state value rather than parallel flags**: [State Modeling](./state-modeling.md)

## Boolean Props Select State, Never Identity

A boolean that describes a **state** the same component can be in is correct and expected, and one
that turns the component into a different element is not:

```tsx
// Correct: each names a state one button can be in, and the combinations are all meaningful.
interface ButtonProps {
  readonly isDisabled?: boolean;
  readonly isLoading?: boolean;
}

// Disallowed: `isLink` renders an anchor instead of a button, so the flag selects which component
// this is, and `href` means nothing whenever it is false.
interface ButtonProps {
  readonly href?: string;
  readonly isDisabled?: boolean;
  readonly isLink?: boolean;
}
```

A component carrying several identity booleans multiplies the problem:

```tsx
// Disallowed: four booleans is sixteen notional states, of which four are real. Every reader
// has to work out which combinations are legal, and nothing in the type stops an illegal one.
interface ComposerProps {
  readonly isThread?: boolean;
  readonly isDMThread?: boolean;
  readonly isEditing?: boolean;
  readonly isForwarding?: boolean;
  readonly channelId?: string;
  readonly dmId?: string;
}
```

The test is whether the flag changes what renders or how the same thing behaves. If two values of
the flag produce structurally different trees, they are two components.

Naming is a separate question from existence. A boolean prop is named with one of six prefixes
(`are`, `is`, `has`, `can`, `will`, `should`) followed by an uppercase letter, which governs how it
reads and says nothing about whether the prop is justified. A well-named identity flag is still an
identity flag.

`react/boolean-prop-naming` enforces exactly that set at `error`, configured in
`tooling/eslint/src/configs/base/react.mjs` with the pattern
`^asChild$|^(are|is|has|can|will|should)[A-Z]([A-Za-z0-9]?)+`, so this half of the rule fails lint
rather than review wherever no workspace grandfathers it.

The alternation is the pattern's one concession, and it buys a name rather than a category.
`asChild` is Radix UI's slot-merging prop: the name is fixed by the upstream API, so a component
wrapping a Radix primitive, or re-declaring the prop to forward it, has no predicate-prefixed
alternative to reach for. Nothing else is admitted, and the next upstream prop that collides with
the six prefixes is argued on its own terms rather than added by precedent.

The prefixes are not interchangeable with a verb. A verb-first name reads as a callback, because
that is what verb-first props overwhelmingly are (`onSelect`, `renderHeader`, `formatValue`), so a
reader meeting `showTeamBadge` in a props list has to reach for the type to learn that no function
is involved.

```tsx
// Correct: each name states a condition the component can be in.
interface ItemCardProps {
  readonly hasActions?: boolean;
  readonly isTeamBadgeVisible?: boolean;
}

// Correct: `asChild` is Radix UI's own prop name, admitted for that reason and no other.
interface ItemCardProps {
  readonly asChild?: boolean;
}

// Disallowed: `show` reads as an instruction and `with` as a modifier, and neither reads as state.
interface ItemCardProps {
  readonly showTeamBadge?: boolean;
  readonly withActions?: boolean;
}
```

The rename is usually the whole fix: `showTeamBadge` becomes `isTeamBadgeVisible`, which describes
the badge rather than instructing the component. Where no such rename exists because the prop really
is telling the component to do something, the prop is worth a second look, because it is usually the
identity flag this section opened with.

## A Boolean Answers One Question About One Thing

A boolean prop controls a yes-or-no decision about one thing, and its `false` is that thing's
absence or opposite. `isTeamBadgeVisible` says whether the badge renders, and `false` means no
badge. A boolean that chooses whether the component shows X or Y is never right, because the type
does not say X or Y. It says X, and leaves Y to be inferred from the body.

The test is to describe `false` without naming anything `true` does not do. "No pulse" passes: the
pulse is the one thing the flag is about, and `false` is its absence. "The radial style instead of
the edged one" fails, because `false` names a style of its own, and the prop's name carries only the
other. Two alternatives are a union-typed prop however few there are, declared once as a string
enum:

```typescript
// app/features/larder/components/types.ts, invented and declared here for the example.
export enum PortraitVignetteVariant {
  Edged = 'edged',
  Radial = 'radial',
}

export enum PortraitFocus {
  Centered = 'centered',
  Raised = 'raised',
}
```

```tsx
// Correct: `false` is the absence of the pulse, so the flag answers one question about one thing.
interface PortraitVignetteProps {
  readonly isPulsing?: boolean;
  readonly variant: PortraitVignetteVariant;
}

const PortraitVignette: FC<PortraitVignetteProps> = ({ isPulsing = false, variant }) => (
  <div
    className={cn(
      variant === PortraitVignetteVariant.Edged ? EdgedShade : RadialShade,
      isPulsing && 'animate-pulse',
    )}
  />
);

// Disallowed: `false` is the radial style rather than no style, so the flag chooses between two
// options and its name says only one of them.
interface PortraitVignetteProps {
  readonly hasPicture: boolean;
  readonly isPulsing?: boolean;
}

const PortraitVignette: FC<PortraitVignetteProps> = ({ hasPicture, isPulsing = false }) => (
  <div className={cn(hasPicture ? EdgedShade : RadialShade, isPulsing && 'animate-pulse')} />
);
```

A reader meeting `hasPicture={false}` at a call site learns that there is no picture, and nothing
about what the vignette then draws. `variant={PortraitVignetteVariant.Radial}` says what it draws.
The named form also leaves room for a third style without turning one flag into two that can
contradict each other, which is the multiplication
[Boolean Props Select State, Never Identity](#boolean-props-select-state-never-identity) counts.

The failure is not confined to styles. A flag choosing between two positions is the same choice in
another form:

```tsx
// Disallowed: `false` is a centered focus rather than no focus, so `isOverlaid` picks between two
// positions without naming either.
interface ItemPortraitProps {
  readonly isOverlaid: boolean;
}

const ItemPortrait: FC<ItemPortraitProps> = ({ isOverlaid }) => (
  <img className={isOverlaid ? 'object-[50%_30%]' : 'object-center'} /* ... */ />
);

// Correct: the two positions are named, and the consumer passes the one it wants.
interface ItemPortraitProps {
  readonly focus: PortraitFocus;
}

const ItemPortrait: FC<ItemPortraitProps> = ({ focus }) => (
  <img
    className={focus === PortraitFocus.Raised ? 'object-[50%_30%]' : 'object-center'} /* ... */
  />
);
```

How the prop is typed from the enum is [Enum Props](./enum-props.md). `isOverlaid` fails a second
way as well: it is named for where the consumer puts the portrait rather than for anything the
portrait does, which [Component Awareness](./component-awareness.md) covers.

## Applying the Convention

This governs new components and deliberate restructures. It does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it. A boolean already on a component is brought into line when a
change already edits that component's props.

A third boolean arriving on an existing component is the signal to split it, not to extend it.
