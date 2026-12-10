<!-- Rule-sync: b77b3e743959 -->

# Variants and States

This page argues how a component's look and its states are separated: a variant is a recipe that
reads a color's roles, a control's states carry six fixed words and stack in one order, a look the
text cannot survive is a swap of the variant or the color. Together they keep a look declared once,
so a state cannot make a control unreadable and no caller has to rebuild the stacking order in a
class.

A color's palette of roles and its `data-color` attribute are argued in [Colors](./colors.md), and
where the members of each set are declared is argued in
[Shared Definitions](./shared-definitions.md). A closed set of variants is one `variant` prop rather
than booleans, as [Composition](../../../code-quality/react/composition.md) argues; this page
assumes it.

## A Variant Is a Recipe

A **variant** is a recipe: it says which color role paints which property in each state, such as
that `solid` paints its background with the color's fill and its text with the text drawn on a fill.
It is declared once in CSS, keyed on the `data-color` and `data-variant` attributes. A variant never
names a color, and a color never names a variant, so any variant applies to any color and the two
axes multiply instead of being enumerated.

Naming one in the other is the failure the rule rules out. A variant that names a color has to be
written again for each color, and a color that names the properties a variant paints cannot take
another variant without being edited. Each change of a color's value then reaches every variant that
copied it, and nothing reports the one that was missed.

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

The page carries the model and never the listing. The set of variants, and what each paints in each
state, is the stylesheet's to say; a table of every cell here would be a second declaration of it
that drifts the first time a recipe changes.

### Variants Several Controls Share and Variants One Control Keeps

A variant several controls share is declared in the theme's variant stylesheet. A variant only one
control carries is declared in that control's own stylesheet, so the shared file holds nothing a
single control reads.

A control with a variant set of its own reuses the shared variants' strings for the looks it shares.
A badge's `solid`, `soft`, `outlined` and `ghost` are the button's strings, so the shared recipes
paint a badge with no recipe of its own, and a change to one recipe reaches both. Its `compact`
variant has no shared counterpart: it draws no surface, no padding and no fixed height, and sits one
line of text tall, so its recipe sits in the badge's stylesheet.

A recipe responds to hover and active only on a pressable element: a button, a link, or a control
containing a press target, such as a badge holding a badge action. A control with no press target
does not respond to hover, because there is nothing for the pointer to press.

A boxless variant has no surface for an effect to animate, so a control that offers effects types
the effect prop to the surface variants. A badge accepts `halo` and `shimmer` on `solid`, `soft`,
`outlined` and `ghost`, and refuses them on `compact` at compile time.

## The Words for a Control's States

A control has six states, and the page uses the words CSS and Tailwind already use, so a term means
what the matching selector or variant means:

| Word       | Means                                                            |
| ---------- | ---------------------------------------------------------------- |
| `hover`    | The pointer is over it                                           |
| `focus`    | It has keyboard focus, as `:focus-visible`                       |
| `active`   | It is held down, as `:active`, and nothing else                  |
| `selected` | It is on, and also open: a trigger whose menu or popover is open |
| `disabled` | It cannot be used                                                |
| `loading`  | It reports work in progress                                      |

Two choices of word carry the weight. `active` means held down and nothing else, as Tailwind's
`active:` variant, which is defined as `&:active`, means it; a control that is on is `selected`,
never `active`, so the two cannot be confused in a prop, an attribute or a sentence.

`selected` covers open. A trigger whose popover, menu or drawer is open stands for something that is
currently showing, which is what a toggle that is on stands for, so it takes the same look through
the same word. A second word for it would force every look to be written twice and every caller to
learn which of the two a given component means.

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

A state changes a control's look in one of three ways, and keeping them apart is what lets each have
its own mechanism rather than one mechanism stretched over all of them.

1. **Interaction** (hover, active, focus) is a small change within the look the control has. Hover
   and active move only the properties the recipe paints to their hover and active forms, and never
   change layout: an edge that appears on hover is an outline, so nothing shifts. Focus draws the
   ring and nothing else.
2. **Selection** is a different look, not a change within one. A chip that is on is not an outlined
   chip being held down; it is a solid chip. Selection therefore swaps the variant, the color, or
   both.
3. **Availability** (disabled and loading) is a state of its own. It is not a variant, and
   [Disabled and Loading](#disabled-and-loading) says how it presents.

Treating selection as a stronger hover is the mistake the split prevents. A hover is a response the
pointer ends; a selection is a standing choice, so a control that is on must keep its look when the
pointer leaves and must answer hover from that look rather than from the one it left.

## A Swap Is for a Look the Text Cannot Survive

Whether a look is a state within a variant or a swap to another one is decided by one test: if the
text would have to change color to stay legible, the new look is another variant and the change is a
swap; if it would not, it is a state within the variant, and the recipe's hover or active form
carries it.

The test is about legibility because that is the only way a state makes a control unusable. A tint
behind text that does not change cannot hide the text, so the recipe can adjust the tint on its own.
A full fill of the color the text already is leaves nothing to read, so the look needs the other
variant's text color as well, and a recipe that changed the fill alone would ship that control.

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

A swap takes the target's look whole, fill and text together, which is why no swap can produce an
unreadable pairing. It stays among the boxed variants, the ones that draw a surface with a height
and padding: swapping into or out of a boxless variant would add or remove padding and height, and a
state never moves layout.

## The Swap Props

A **swap prop** gives a control another variant or another color while it is in one state. A
component exposes four, and no others:

| Prop              | Takes, in that state                                    |
| ----------------- | ------------------------------------------------------- |
| `hoverVariant`    | Another variant's look while hovered                    |
| `hoverColor`      | Another color's look while hovered, in the same variant |
| `selectedVariant` | Another variant's look while selected                   |
| `selectedColor`   | Another color's look while selected                     |

Only hover and selection have swaps, and the omission of the others is deliberate. Focus draws the
ring in one form on every control, so a keyboard user always finds it and never mistakes it for
hover. Active lasts as long as a press, and each color's active forms already give it its look. A
boxless control takes `hoverColor` and `selectedColor` alone, and the `inline` variant takes no
size, shape or weight either.

A color swap replaces a per-property map, which would let a caller turn the fill primary and leave
the text unchanged. The swap gives up that control for the guarantee that text and fill change
together; a per-property map returns only if a real call site needs one.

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

States combine, and a combination has exactly one answer because the states apply in a fixed order:

1. **Disabled overrides everything.** The control shows its look at rest, with no interaction. It
   takes no pointer events, so `:hover` and `:active` never match it, which is why a caller's hover
   class does not light up a disabled control.
2. **Selection picks the base look.** Unselected, the base is `variant` in `color`; selected, it is
   `selectedVariant` in `selectedColor`, each falling back to its unselected prop.
3. **Hover and active change the base.** They move the base look's properties to their hover and
   active forms. A hover swap replaces that change for an unselected control only, so hovering a
   selected control shows the selected look's own hover and a selected chip never flips back to its
   unselected swap under the pointer.
4. **Focus adds the ring** to whatever the other three produced, and changes nothing else.

An order is a rule rather than a convention because each pair of states otherwise needs a decision
at every call site: what a disabled, selected, hovered control shows has one answer here, and a
component that guessed differently would be a control that reads differently from its neighbors.

## Disabled and Loading

Neither disabled nor loading is a variant, and neither swaps one. A variant is a look a control
chooses; availability is something that happens to a control whatever look it chose.

Disabled shows the look at rest, dims it, and takes no interaction and no pointer events. A color
declares no disabled forms of its own, so the dimming is the control's. Loading keeps the look at
rest, marks the control busy, and shows a spinner in place of the icon where the control has one.
How a button presents loading, and what it does to focus and clicks, is argued in
[Buttons](../../components/buttons/index.md), which this page does not restate.

```tsx
declare const isDisabled: boolean;

// Correct: disabled is a state the component writes; the variant stays what it was.
interface ChipProps {
  readonly color: 'primary';
  readonly isDisabled?: boolean;
  readonly variant: 'soft';
}

<Chip color='primary' isDisabled={isDisabled} variant='soft' />; // soft, in its disabled forms

// Disallowed: disabled as a variant, so the look is chosen where the state is known.
interface ChipProps {
  readonly color: 'primary';
  readonly variant: 'soft' | 'disabled';
}

<Chip color='primary' variant={isDisabled ? 'disabled' : 'soft'} />; // chosen by the caller
```

A disabled variant would make each caller decide the look of a state the component already knows,
and it would leave the recipes unable to tell a disabled control from one that merely looks dim.

## The Choices and States Are Data Attributes

A component that carries color writes its choices as data attributes, and the looks key on them:
`data-color` and `data-variant`, written through `colorAttributes`. The state a component writes
today is `data-loading`. The component writes them, not the caller.

Attributes are the interface because one CSS selector can then read a combination of choices and
states, which a class on the element cannot do without being written per component. A component that
takes `color` always writes `data-color`, its default where the caller named none, so it never
inherits the palette of the element it sits in by accident. A child that should read its parent's
palette, such as an icon inside a chip, sets none of its own and inherits it deliberately.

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
