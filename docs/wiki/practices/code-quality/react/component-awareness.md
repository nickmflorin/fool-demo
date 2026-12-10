<!-- Rule-sync: b517e283822f -->

# Component Awareness

This page sets what a component may know about the consumers that render it, which is nothing about
where or how they use it.

## Content

[Component Independence](./component-independence.md) counts what a parent has to know about its
child. The same coupling runs the other way when the child knows about the parent: a prop named for
the consumer's arrangement, a doc sentence about the page around it, a margin that spaces it from
whatever sits above. Nothing in a component, defined on it or named on it may encode how a consumer
uses it, and that reaches its styling as much as its props.

The test for every piece is a second consumer. Render the component somewhere else, in a different
layout, and read each prop name, each doc sentence and each class again. Whatever stops being true
was written for the first consumer, and it belongs to that consumer rather than to the component.

### What Belongs Here

This page sets how a component's props, docs, identifiers and outer spacing stay descriptions of the
component itself rather than of the page or parent it sits in.

### What Does Not

Three neighboring subjects have pages of their own:

- **What a parent has to know about its child**:
  [Component Independence](./component-independence.md)
- **Which booleans a component may take**: [Boolean Props](./boolean-props.md)
- **Which classes a parent may pass**: [The className Prop](./class-name.md)

## A Prop Names What the Component Draws

A prop describes what the component does or draws, never what the consumer puts around, beneath or
beside it. Take a vignette laid over a portrait box, whose shading is softer over a set of initials
than over a photograph. Named for its first consumer, its prop asks whether a picture fills the box
beneath, and the vignette now carries a fact about the box it was dropped into. A second consumer
that wants the softer shading over something that is not initials has to claim there is no picture
to get it.

The finite set of shadings is declared once, as a string enum:

```typescript
// app/features/larder/components/types.ts, invented and declared here for the example.
export enum PortraitVignetteVariant {
  Edged = 'edged',
  Radial = 'radial',
}
```

```tsx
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

// Disallowed: the prop names what one consumer draws beneath the vignette, so the vignette knows
// the arrangement it is rendered into, and a consumer with no picture has to describe one.
interface PortraitVignetteProps {
  readonly hasPicture: boolean;
}

const PortraitVignette: FC<PortraitVignetteProps> = ({ hasPicture }) => (
  <div className={cn('absolute inset-0', hasPicture ? EdgedShade : RadialShade)} />
);

<PortraitVignette hasPicture={item.photoUrl !== undefined} />;
```

The two forms render the same pixels today, and the difference is where the decision sits. In the
correct form the photograph-or-initials question is answered once, by the consumer that rendered the
photograph, and the vignette states only the two shadings it can draw. How the prop is typed from
the enum is [Enum Props](./enum-props.md).

A boolean named for the consumer's situation is the usual tell: `isInSidebar`, `hasHeaderAbove`,
`isOverlaid`. Each one answers a question about the page, and the component then branches on the
page's answer. Renaming it for what the component changes moves the question back to the consumer.
The rename often shows the prop was never a boolean: where its `false` is a second thing rather than
an absence, it is a union-typed prop, as
[A Boolean Answers One Question About One Thing](./boolean-props.md#a-boolean-answers-one-question-about-one-thing)
sets out.

## Docs and Identifiers Describe the Component

The same line runs through everything a component declares. A JSDoc block that says the component
"sits under the item header" goes false the day a second page renders it elsewhere, and nothing in
the component's own code changed to make it false. A constant, a data attribute or a type named for
the page (`SidebarPortraitSize`, `data-in-sidebar`) does the same in a form a search turns up as
though it were a fact about the component. Each one describes the component itself, so it stays true
wherever the component goes.

## The Component Sets No Outer Margin

A component that sets its own outer margin, or positions itself against its siblings, has decided
what sits next to it. That decision is the parent's, by
[The Parent Owns Placement, the Child Owns Its Interior](./class-name.md#the-parent-owns-placement-the-child-owns-its-interior),
and the space between siblings is the gap on the container that holds them, per
[Spacing](../../ui/styling/spacing.md).

```tsx
// Correct: the card owns its interior, and the column that holds it owns the space between cards.
const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='rounded-lg p-4'>{/* ... */}</article>
);

// Disallowed: the card spaces itself against whatever sits above it, so every layout that renders
// it first, or in a grid, inherits a gap it did not ask for.
const ItemCard: FC<ItemCardProps> = ({ item }) => (
  <article className='mt-6 rounded-lg p-4'>{/* ... */}</article>
);
```

The margin is the styling form of the `hasPicture` prop. `mt-6` assumes something sits above the
card at that distance, which is true of the first column it was written for and false at the top of
a page, in a grid, or inside a dialog with its own padding.

## Applying the Convention

This governs new components and deliberate restructures. It does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it. A component already carrying a prop, a doc or a margin written for
its first consumer is brought into line when a change already edits it.
