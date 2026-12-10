<!-- Rule-sync: 54a9786adc7a -->

# Prop Funneling

This page sets how a wrapper component declares and forwards the props it does not consume.

## Content

A wrapper (a domain adapter, a specialization, anything that forwards props to a child) has two
surfaces that could restate the child: its props interface and its body. Restating either one turns
the wrapper into a second place that has to be kept in step with the child, and the compiler reports
nothing when it drifts. Rename a prop on the child and the wrapper keeps compiling against its own
copy, silently no longer passing the thing it appears to pass.

Both surfaces have a derived form. The interface extends `Pick` or `Omit` of the child's props, so
the pass-through subset tracks the child's types automatically and a rename surfaces as a compile
error in the wrapper. The body destructures only what the wrapper uses for itself and rest-spreads
the remainder onto the child, so the wrapper reads as exactly the value it adds and nothing else.

Deriving both surfaces is the component analogue of the derived-object-literal rule in
[Object Mapping](../typescript/object-mapping.md): destructure what is consumed, spread the rest,
and write only the difference between input and output.

### What Belongs Here

This page sets how a wrapper derives its props interface with `Pick` or `Omit`, rest-spreads the
remainder onto its child, orders its own props around the spread, and handles a prop that is both
consumed and forwarded.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether the wrapper should exist at all**: [Decomposition](./decomposition.md)
- **What a prop is allowed to mean**: [Composition](./composition.md)

## Interface, Implementation and Order

A funneling wrapper derives three things from its child:

- **Interface**: extend `Pick<ChildProps, ...>` (or `Omit<ChildProps, ...>` where the exposed subset
  is most of the child's surface) for the props exposed untouched, and declare only the wrapper's
  own additions in the body. Chains nest: a grand-wrapper picks from the wrapper's props, not from
  the root's.
- **Implementation**: destructure only the props the wrapper uses for itself and does not pass on. A
  prop the wrapper changes on its way to the child stays in `props` and is written after the spread,
  read as `props.className`, as [Spread Order](../spread-order.md) argues. Everything else stays in
  `...props` and funnels onto the child as `{...props}`, and a pass-through prop is never
  destructured merely to be re-listed on the child.
- **Order**: position states precedence. A prop the wrapper owns goes **after** the spread, where it
  visibly wins; a default the caller is meant to be able to override goes **before** it. The same
  precedence governs every object literal and JSX element, as [Spread Order](../spread-order.md)
  argues.

## Order by Intent, Not by What the Types Allow

The ordering rule is about reading, so it holds even where the collision it describes cannot happen.
A prop destructured out of `props` cannot reappear in the rest, so writing it after the spread
overrides nothing, and writing it before the spread would also be harmless. Order it after anyway.

```tsx
// Correct: `actionsLocation` is the wrapper's own value, so it sits after the spread and reads as
// "this wins" without the reader consulting the destructure.
<SharedItemCard {...props} name={item.name} actionsLocation='top-left' />;

// Disallowed: the same behavior, read backwards. A reader has to check that `name` was destructured
// out of `props` before concluding the spread cannot overwrite it.
<SharedItemCard name={item.name} actionsLocation='top-left' {...props} />;
```

The reader has no cheaper way to recover the intent. Establishing that a prop written before the
spread survives means finding the destructure, confirming the key was pulled out, and confirming the
props type does not reintroduce it: three lookups to answer a question the ordering answers for
free. Where the value genuinely is a default the caller may replace, the same convention
communicates that by putting it before the spread.

## A Domain Adapter Over a Shared Card

Take an item card that adapts a shared design-system card to the item domain. It exposes four of the
child's props untouched, adds one of its own, and its body states only what it derives:

```tsx
// Correct: the four pass-through props are picked from the child, and the body lists only what the
// adapter derives from `item`.
export interface ItemCardProps extends Pick<
  SharedItemCardProps,
  'className' | 'renderLink' | 'footer' | 'closeButton'
> {
  readonly item: Item;
}

export const ItemCard: FC<ItemCardProps> = ({ item, ...props }) => (
  <SharedItemCard
    {...props}
    name={item.name}
    imageUrl={getItemImageUrl(item)}
    initials={parseInitials(item.name)}
    actionsLocation='top-left'
  />
);
```

The restated form is what to avoid. It compiles, and it is wrong the moment the child changes:

```tsx
// Disallowed: four props declared a second time, and four re-listed on the child by hand. A
// retype of `renderLink` on the shared card no longer reaches this file.
export interface ItemCardProps {
  readonly className?: string;
  readonly renderLink?: (children: ReactNode) => ReactNode;
  readonly footer?: ReactNode;
  readonly closeButton?: ReactNode;
  readonly item: Item;
}

export const ItemCard: FC<ItemCardProps> = ({
  className,
  renderLink,
  footer,
  closeButton,
  item,
}) => (
  <SharedItemCard
    className={className}
    renderLink={renderLink}
    footer={footer}
    closeButton={closeButton}
    name={item.name}
    imageUrl={getItemImageUrl(item)}
    initials={parseInitials(item.name)}
    actionsLocation='top-left'
  />
);
```

## Chains Nest

A wrapper over a wrapper derives from its immediate child, never from the root. A team card wrapping
the item card shows the chained form, picking from `ItemCardProps` rather than from the shared
card's props:

```tsx
// Correct: the team card picks from its immediate child, so a retype in `ItemCardProps` reaches
// it.
export interface TeamItemCardProps extends Pick<
  ItemCardProps,
  'item' | 'renderLink' | 'className'
> {
  readonly isDefault: boolean;
}

// Disallowed: the team card skips its immediate child and picks from the shared card, so it
// restates `item` and a retype in `ItemCardProps` never reaches it.
export interface TeamItemCardProps extends Pick<SharedItemCardProps, 'renderLink' | 'className'> {
  readonly item: Item;
  readonly isDefault: boolean;
}
```

`Omit` of the immediate child's props is equally valid in a chain, and the choice between the two is
a real decision rather than a default. What decides it is the surface the wrapper should expose.
`Omit` keeps the child's props externally controllable by construction (a prop added to the child
tomorrow flows through the wrapper without anyone editing it), which is what a thin specialization
over a stable child usually wants. `Pick` inverts that: the wrapper exposes an enumerated handful
and everything else is sealed, which reads clearer when the child's surface is large and only a few
of its props make sense to control from outside. The question to ask is how much of the parent's
surface should be controllable externally, and how many props that is: a mostly-open surface argues
`Omit`, a mostly-sealed one argues `Pick`.

## A Prop May Be Both Consumed and Forwarded

Consuming a prop does not require destructuring it out. When the wrapper needs a value and the child
needs it too, leave it in the rest and read it off `props` at the point of use:

```tsx
// Correct: `item` is read twice and still forwarded, because it stays in the rest.
export const TeamItemCard: FC<TeamItemCardProps> = ({ isDefault, ...props }) => (
  <ItemCard
    {...props}
    closeButton={<RemoveFromTeamIconButton itemId={props.item.id} />}
    footer={<SetDefaultItemButton itemId={props.item.id} isDefault={isDefault} />}
  />
);

// Disallowed: `item` is pulled out of the rest, so it has to be re-listed on the child.
export const TeamItemCard: FC<TeamItemCardProps> = ({ isDefault, item, ...props }) => (
  <ItemCard
    {...props}
    item={item}
    closeButton={<RemoveFromTeamIconButton itemId={item.id} />}
    footer={<SetDefaultItemButton itemId={item.id} isDefault={isDefault} />}
  />
);
```

`item` is read twice in `TeamItemCard` and still forwarded, because it was never destructured out of
the rest. Pulling it out would have forced it to be re-listed on the child.

The same holds for a prop the wrapper changes on its way to the child. Pulling `className` out says
the child never receives it, and the child does, so it stays in the rest and is merged after the
spread:

```tsx
// Correct: `className` reaches the child, so it stays in `props` and is merged after the spread.
export const ProductCard: FC<ProductCardProps> = ({ product, ...props }) => (
  <SharedProductCard {...props} className={cn('rounded', props.className)} name={product.name} />
);

// Disallowed: `className` is pulled out, which says the child never receives it, and it does.
export const ProductCard: FC<ProductCardProps> = ({ className, product, ...props }) => (
  <SharedProductCard {...props} className={cn('rounded', className)} name={product.name} />
);
```

## Applying the Convention

This governs new wrappers and deliberate restructures. Do not rewrite existing wrappers as a side
effect of unrelated work; when a wrapper is already being extended or retyped, derive its interface
as part of that change. The convention does not reach a test file: a `*.test.*` or `*.spec.*` file
is outside it.
