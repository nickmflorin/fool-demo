---
applyTo: 'apps/pantry-console/**/*.tsx,packages/auth/**/*.tsx,apps/kitchen/**/*.tsx,apps/cookbook/**/*.tsx,ui/**/*.tsx,apps/pantry-console/**/*.css,apps/pantry-console/**/*.scss,apps/pantry-console/**/*.sass,packages/auth/**/*.css,packages/auth/**/*.scss,packages/auth/**/*.sass,apps/kitchen/**/*.css,apps/kitchen/**/*.scss,apps/kitchen/**/*.sass,apps/cookbook/**/*.css,apps/cookbook/**/*.scss,apps/cookbook/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'A variant is a recipe over the color roles; states are named one way, stack in one order, and
  swap the variant only where the look must change'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/ui/styling/appearance/variants-and-states.md by `yarn rules:build` — edit the library file, never this one -->

# Variants and States

- A variant is a recipe: a look that reads a color's roles and names no color.
- A control's states carry fixed words, stack in one order, and change the look in one of three
  ways.
- A look that needs its text to change color is a swap of the variant or the color, never an
  adjustment inside the recipe.

Scope:

- A color's palette and `data-color` belong to
  `docs/wiki/practices/ui/styling/appearance/colors.md`.
- Where the members are declared belongs to
  `docs/wiki/practices/ui/styling/appearance/shared-definitions.md`.
- A closed set of variants is one `variant` prop, as
  `docs/wiki/practices/code-quality/react/composition.md` requires.

## A Variant Is a Recipe

- A variant says which color role paints which property in each state, and is declared once in CSS,
  keyed on the `data-color` and `data-variant` attributes.
- A variant never names a color, and a color never names a variant: any variant applies to any
  color.
- A recipe is never listed in a rule or a page, because the stylesheet is the listing.
- A variant several controls share is declared in the theme's variant stylesheet. A variant only one
  control carries is declared in that control's own stylesheet.
- A control with a variant set of its own reuses the shared variants' strings for the looks it
  shares, so the shared recipe paints it, and declares a recipe only for a look the shared set
  lacks.
- A recipe applies its hover and active forms to a pressable element only: a button, a link, or a
  control that contains a press target. A control with no press target does not respond to hover.
- A boxless variant has no surface, so it takes no variant swap and no surface effect. A control
  that offers animated effects types `effect` to the surface variants.

```tsx
type ChipColor = 'primary' | 'neutral';

// Correct: color and variant are two props, so the soft recipe is written once and any color
// takes it.
interface ChipProps {
  readonly color: ChipColor;
  readonly variant: 'soft' | 'outlined';
}

<Chip color='primary' variant='soft' />; // the soft recipe, reading primary's roles
<Chip color='neutral' variant='soft' />; // the same recipe, reading neutral's roles

// Disallowed: a variant that names a color, so the soft look is written again for each color.
interface ChipProps {
  readonly variant: `${ChipColor}-${'soft' | 'outlined'}`;
}

<Chip variant='primary-soft' />; // a soft recipe written for primary alone
<Chip variant='neutral-soft' />; // the same recipe, written again for neutral
```

```tsx
type ChipColor = 'primary' | 'neutral';

interface ChipProps {
  readonly className?: string;
  readonly color: ChipColor;
  readonly variant?: 'soft' | 'outlined';
}

// Correct: the look is the variant's, so the same color turns outlined by changing one prop.
<Chip color='primary' variant='soft' />; // soft
<Chip color='primary' variant='outlined' />; // outlined

// Disallowed: a color that names the properties a variant paints, so each look is a rewrite.
<Chip className='bg-primary-fill text-primary-on-fill' color='primary' />; // soft
<Chip className='border-primary-edge text-primary-text' color='primary' />; // outlined
```

## The Words for a Control's States

A control's states have six names. Use these words and no synonym, in props, attributes, comments
and prose:

| Word       | Means                                                            |
| ---------- | ---------------------------------------------------------------- |
| `hover`    | The pointer is over it                                           |
| `focus`    | It has keyboard focus, as `:focus-visible`                       |
| `active`   | It is held down, as `:active`, and nothing else                  |
| `selected` | It is on, and also open: a trigger whose menu or popover is open |
| `disabled` | It cannot be used                                                |
| `loading`  | It reports work in progress                                      |

- A control that is on is `selected`, never `active`.
- A trigger whose menu is open is `selected`, never `open` or `expanded` as a look of its own.

```tsx
declare const isOn: boolean;
declare const isOpen: boolean;

// Correct: a toggle that is on is selected, and a menu trigger that is open takes the same state.
interface ToggleProps {
  readonly isSelected: boolean;
}

interface MenuTriggerProps {
  readonly isSelected: boolean;
}

<Toggle isSelected={isOn} />; // the selected look
<MenuTrigger isSelected={isOpen} />; // the same selected look

// Disallowed: "active" for on, and "open" as a state of its own beside selected.
interface ToggleProps {
  readonly isActive: boolean;
}

interface MenuTriggerProps {
  readonly isOpen: boolean;
  readonly openVariant: 'solid';
}

<Toggle isActive={isOn} />; // on, in the word that means held down
<MenuTrigger isOpen={isOpen} openVariant='solid' />; // open, a look written beside selected's
```

## The Three Kinds of State

A state changes the look in one of three ways, and each has its own mechanism:

1. **Interaction** (hover, active, focus) is a small change within the look. Hover and active move
   the properties the recipe paints to their hover and active forms and never change layout. Focus
   draws the ring and nothing else.
2. **Selection** is a different look. Selection swaps the variant, the color, or both.
3. **Availability** (disabled, loading) is a state of its own and is not a variant. It is handled
   under Disabled and Loading, below.

## A Swap Is for a Look the Text Cannot Survive

Apply the legibility test to a look that changes on a state:

- If the text would have to change color to stay legible, the new look is another variant and the
  change is a swap.
- If the text stays as it is, the change is a state within the variant, and the recipe's hover or
  active form carries it.

```tsx
interface ChipProps {
  readonly className?: string;
  readonly color: 'primary' | 'white';
  readonly hoverVariant?: 'solid';
  readonly variant: 'outlined';
}

// Correct: a faint tint behind unchanged text is the outlined recipe's own hover, so no prop.
<Chip color='primary' variant='outlined' />; // hover tints the chip, the text stays primary

// Disallowed: the recipe's own tint written again as a class at the call site.
<Chip className='hover:bg-primary-tint' color='primary' variant='outlined' />; // tint, twice

// Correct: a full fill under the text needs the text to change too, so it is a swap to solid.
<Chip color='white' hoverVariant='solid' variant='outlined' />; // hover fills, the text changes

// Disallowed: a fill the white text cannot be read on, as a hover class.
<Chip className='hover:bg-white' color='white' variant='outlined' />; // white text on white
```

- A swap takes the target's look whole, fill and text together.
- A swap stays among the boxed variants (those that draw a surface, with a height and padding), and
  never swaps into or out of a boxless variant.

## The Swap Props

A component exposes four swap props, and no others:

| Prop              | Takes, in that state                                    |
| ----------------- | ------------------------------------------------------- |
| `hoverVariant`    | Another variant's look while hovered                    |
| `hoverColor`      | Another color's look while hovered, in the same variant |
| `selectedVariant` | Another variant's look while selected                   |
| `selectedColor`   | Another color's look while selected                     |

- There is no `focusVariant`, `focusColor`, `activeVariant` or `activeColor`.
- Focus draws the ring in one form on every control, and each color's active forms already cover a
  press.
- A boxless control takes `hoverColor` and `selectedColor` alone, and the `inline` variant takes no
  size, shape or weight either.

```tsx
declare const isOn: boolean;

interface ChipProps {
  readonly color: 'white' | 'neutral';
  readonly hoverColor?: 'primary';
  readonly hoverVariant?: 'solid';
  readonly isSelected?: boolean;
  readonly selectedVariant?: 'solid';
  readonly variant: 'outlined';
}

// Correct: a color swap, so the border and text turn primary together.
<Chip color='neutral' hoverColor='primary' variant='outlined' />; // border and text both primary

// Disallowed: a per-property map, which lets the fill change and leave the text unreadable.
// `hover` is not a prop of ChipProps.
<Chip color='neutral' hover={{ background: 'primary' }} variant='outlined' />; // the fill alone

// Correct: swaps on hover and selection only, outlined at rest and solid in both.
<Chip
  color='white'
  hoverVariant='solid'
  isSelected={isOn}
  selectedVariant='solid'
  variant='outlined'
/>;

// Disallowed: swaps for held and focused, states with none. Neither prop is in ChipProps.
<Chip activeVariant='solid' color='white' focusVariant='solid' variant='outlined' />;
```

## States Stack in One Order

A combination of states has exactly one answer, from this order, and no code depends on another
order:

1. **Disabled overrides everything.** The control shows its look at rest, with no interaction.
2. **Selection picks the base look.** Unselected, the base is `variant` in `color`; selected, it is
   `selectedVariant` in `selectedColor`, each falling back to its unselected prop.
3. **Hover and active change the base.** A hover swap applies to an unselected control only; a
   selected control shows the selected look's own hover.
4. **Focus adds the ring** to whatever the rest produced and changes nothing else.

A hover swap that survives selection is code that depends on another order.

## Disabled and Loading

- Neither disabled nor loading is a variant, and neither swaps one.
- Disabled shows the look at rest, dims it, and takes no interaction and no pointer events, so a
  caller's hover class never lights a disabled control.
- Loading keeps the look at rest, marks the control busy and shows a spinner, in place of the icon
  where the control has one.
- How a button presents loading is `docs/wiki/practices/ui/components/buttons/index.md`.

```tsx
declare const isDisabled: boolean;

// Correct: disabled is a state the component writes; the variant stays what it was.
interface ChipProps {
  readonly color: 'primary';
  readonly isDisabled?: boolean;
  readonly variant: 'soft';
}

<Chip color='primary' isDisabled={isDisabled} variant='soft' />; // soft, dimmed

// Disallowed: disabled as a variant, so the look is chosen where the state is known.
interface ChipProps {
  readonly color: 'primary';
  readonly variant: 'soft' | 'disabled';
}

<Chip color='primary' variant={isDisabled ? 'disabled' : 'soft'} />; // chosen by the caller
```

## The Choices and States Are Data Attributes

- A component that carries color writes its choices as data attributes, and the looks key on them.
- The choices are `data-color` and `data-variant`, written through `colorAttributes`; the state a
  component writes today is `data-loading`.
- A component that takes `color` always writes `data-color`, its default where the caller named
  none, so it never inherits the palette of the element it sits in by accident.

```tsx
interface ChipProps {
  readonly color: 'primary';
  readonly isLoading: boolean;
  readonly variant: 'soft';
}

// Correct: the component writes its choices and its state, and one CSS selector reads them.
const Chip: FC<ChipProps> = ({ color, isLoading, variant }) => (
  <span data-color={color} data-loading={isLoading || undefined} data-variant={variant} />
);

<Chip color='primary' isLoading variant='soft' />; // <span data-color data-loading data-variant>

// Disallowed: the state carried by a class the stylesheet cannot key on across components.
const Chip: FC<ChipProps> = ({ color, isLoading, variant }) => (
  <span className={`chip-${color} chip-${variant}${isLoading ? ' chip-busy' : ''}`} />
);

<Chip color='primary' isLoading variant='soft' />; // <span class="chip-primary chip-soft chip-busy">
```
