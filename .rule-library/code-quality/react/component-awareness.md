---
description:
  "A component's props, docs, identifiers and outer spacing describe the component itself, never
  where or how a consumer uses it"
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/component-awareness.md -->

# Component Awareness

A component knows nothing of where it is used. Nothing in a component, defined on it or named on it
may encode how a consumer uses it.

- **A prop names what the component does or draws**, never what the consumer puts around, beneath or
  beside it. The consumer that knows its own arrangement decides which value to pass.
- **A finite set of modes is a string enum**, and
  `docs/wiki/practices/code-quality/react/enum-props.md` sets how the prop is typed from it.
- **A boolean named for a consumer's situation is the usual tell**: `isInSidebar`, `hasHeaderAbove`,
  `isOverlaid`.
- **Rename such a boolean for what the component changes.**
- **A boolean whose `false` is a second thing rather than an absence is not a boolean at all**, per
  "A Boolean Answers One Question About One Thing" in
  `docs/wiki/practices/code-quality/react/boolean-props.md`.
- **A JSDoc block, a constant, a data attribute and a type name describe the component itself**,
  never the page or the parent it sits in.
- **The component sets no outer margin and no position relative to its siblings.** The parent owns
  placement, per `docs/wiki/practices/code-quality/react/class-name.md`'s "The Parent Owns
  Placement, the Child Owns Its Interior", and siblings are spaced by the gap on their container,
  per `docs/wiki/practices/ui/styling/spacing.md`.
- **The test is that every prop name, doc sentence and class stays true when a different consumer
  renders the component in a different layout.** A piece that would not belongs to the consumer.

```typescript
// app/features/larder/components/types.ts, invented and declared here for the example.
export enum PortraitVignetteVariant {
  Edged = 'edged',
  Radial = 'radial',
}
```

```tsx
// Disallowed: the prop names what one consumer draws beneath the vignette, so the vignette knows
// the arrangement it is rendered into, and a consumer with no picture has to describe one.
interface PortraitVignetteProps {
  readonly hasPicture: boolean;
}

const PortraitVignette: FC<PortraitVignetteProps> = ({ hasPicture }) => (
  <div className={cn('absolute inset-0', hasPicture ? EdgedShade : RadialShade)} />
);

<PortraitVignette hasPicture={item.photoUrl !== undefined} />;

// Correct: the prop names the vignette's own output, and the consumer that knows about the
// picture decides which one it wants.
interface PortraitVignetteProps {
  readonly variant: PortraitVignetteVariant;
}

const PortraitVignette: FC<PortraitVignetteProps> = ({ variant }) => (
  <div
    className={cn(
      'absolute inset-0',
      variant === PortraitVignetteVariant.Edged ? EdgedShade : RadialShade,
    )}
  />
);

<PortraitVignette
  variant={
    item.photoUrl === undefined ? PortraitVignetteVariant.Radial : PortraitVignetteVariant.Edged
  }
/>;
```

```tsx
// Disallowed: the card spaces itself against whatever sits above it, so every layout that renders
// it first, or in a grid, inherits a gap it did not ask for.
const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='mt-6 rounded-lg p-4'>{/* ... */}</article>
);

// Correct: the card owns its interior, and the column that holds it owns the space between cards.
const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='rounded-lg p-4'>{/* ... */}</article>
);
```

## Applying the Convention

What a component's parent has to know about it, the wires, is
`docs/wiki/practices/code-quality/react/component-independence.md`.
