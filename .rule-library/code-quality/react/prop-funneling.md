---
description:
  'Wrapper components derive their props interface with Pick/Omit, destructure only what they use
  for themselves and do not pass on, and rest-spread the remainder'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/prop-funneling.md -->

# Prop Funneling

A wrapper component (a domain adapter, a specialization, any component that forwards props to a
child) derives its props interface and its body from the child rather than restating either.

- **Extend `Pick<ChildProps, ...>` for the props exposed untouched, or `Omit<ChildProps, ...>` where
  the exposed subset is most of the child's surface.**
- **Declare only the wrapper's own additions in the body of the interface.**
- **Destructure only the props the wrapper uses for itself and does not pass on.**
- **A prop the wrapper changes on its way to the child stays in `props`**, as
  `.rule-library/code-quality/spread-order.md` requires.
- **Everything else stays in `...props` and funnels onto the child as `{...props}`.**
- **Never destructure a pass-through prop merely to re-list it on the child.**
- **A prop the wrapper owns goes after the spread, where it visibly wins; a default the caller may
  override goes before it.** Position states precedence, as
  `.rule-library/code-quality/spread-order.md` sets for every object literal and JSX element.
- **Order by that intent even when the types make the collision impossible.**
- **A wrapper over a wrapper derives from its immediate child, never from the root.**
- **Use `Omit` when most of the child's props should stay externally controllable, so a new child
  prop flows through; use `Pick` when only a few named props are exposed, or the child's surface is
  large enough that listing the handful reads clearer than listing the exclusions.**
- **A value the wrapper reads and the child also needs stays in the rest and is read off `props` at
  the point of use, never destructured out and re-listed.**

```tsx
// Correct: four of the child's props exposed untouched, one addition, and a body stating only what
// it derives.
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

// Disallowed: four props declared a second time and four re-listed on the child by hand. A retype
// of `renderLink` on the shared card no longer reaches this file.
interface ItemCardProps {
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
  />
);
```

```tsx
// Correct: the team card picks from its immediate child, so a retype in `ItemCardProps` reaches it.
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
