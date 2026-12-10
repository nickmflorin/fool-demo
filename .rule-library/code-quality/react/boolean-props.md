---
description:
  'Boolean props name a state, never identity, and answer one yes-or-no question about one thing,
  never a choice between two options; named with a predicate prefix'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components', 'simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/boolean-props.md -->

# Boolean Props

A boolean prop may name a **state** the same component can be in. It may never name **which
component this really is**.

```tsx
// Correct: each names a state one button can be in, and every combination is meaningful.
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

- **The test is whether the flag changes _what renders_ or _how the same thing behaves_.** Behavior
  is a state and a legitimate boolean where its `false` is that behavior's absence, per _A Boolean
  Answers One Question About One Thing_ below. A flag whose two values produce structurally
  different trees is identity, and identity means two components, per
  `docs/wiki/practices/code-quality/react/composition.md`.
- **Name a boolean prop with an `are`, `is`, `has`, `can`, `will` or `should` prefix followed by an
  uppercase letter**, the pattern `^asChild$|^(are|is|has|can|will|should)[A-Z]([A-Za-z0-9]?)+`. It
  governs how the prop reads, never whether it should exist.
- **`asChild` is the one name admitted outside the six prefixes**, because it is Radix UI's
  slot-merging prop and the upstream API fixes it.
- **A verb-first name is rejected**: `showTeamBadge`, `renderFooter` and `enableRetry` read as
  callbacks.

```tsx
// Correct: the name states a condition the component can be in.
readonly isTeamBadgeVisible?: boolean;
readonly hasActions?: boolean;

// Correct: `asChild` is Radix UI's own prop name, admitted for that reason and no other.
readonly asChild?: boolean;

// Disallowed: `show` and `with` read as an instruction and a modifier, not a state.
readonly showTeamBadge?: boolean;
readonly withActions?: boolean;
```

## A Boolean Answers One Question About One Thing

A boolean prop controls a yes-or-no decision about one thing, such as whether a piece of JSX renders
at all. It never toggles between two options or two values.

- **Its `false` is that thing's absence or opposite**: not visible, not loading, not animated. It is
  never a second thing.
- **Two alternatives are a union-typed prop, even exactly two**: a string enum, with the prop typed
  from it as `docs/wiki/practices/code-quality/react/enum-props.md` sets.
- **The test is to describe `false` without naming anything `true` does not do.** "No pulse" passes.
  "The radial style instead of the edged one" fails, and so does "a centered focus instead of a
  raised one".
- **A boolean named for the consumer's situation (`isInSidebar`, `hasHeaderAbove`) is the related
  failure** in `docs/wiki/practices/code-quality/react/component-awareness.md`.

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

## Enforced by Lint

<!-- forward-ref: LINT-9 (#1231) — the type-aware @eslint-react equivalents -->

> **Forward reference.** `react/boolean-prop-naming` is enabled through the legacy
> `eslint-plugin-react`, and the type-aware `@eslint-react` equivalent will replace it.

## Applying the Convention

- **Treat a third boolean arriving on an existing component as the signal to split it, not to extend
  it.**
