<!-- Rule-sync: b7c37e4993a7 -->

# Shared Definitions

This page argues that every appearance axis a control shares is declared once, in a folder no
component owns, so that two components given the same prop look the same by construction, and that a
component takes what it needs from that folder instead of declaring a scale, a color class or an
ordering of its own.

An **appearance axis** here is one dimension along which a control's look varies and which more than
one component exposes as a prop: color, shape, weight, font and the rest. A **member** is one value
on an axis, such as `rounded` on the shape axis. An axis that only one control carries is not
shared, and stays with that control.

## The Definitions Live in a Folder No Component Owns

The definitions live in `appearance/`, a folder at the root of the UI package's sources beside
`components/`, `features/`, `lib/` and the generated layer. It holds everything a component on an
axis reads, and nothing that renders:

- **The members**, as string enums
- **The props types** an axis offers
- **The class records**, keyed by each axis, such as a shape-to-radius record
- **The data attributes** a colored component writes
- **The precedence helper** every axis resolves through

`Badge`, `Button` and `IconButton` read their color, shape and weight classes and their data
attributes from the folder, and the two buttons read their heights, text sizes and icon sizes from
the control size scale's records there. Nothing enforces this page.

```text
ui/base/src/
├── appearance/   # one file per kind above or per axis
├── components/
├── features/
├── lib/
└── …
```

The folder is separate from every component because the alternative gives the declaration an owner,
and an owner makes the other readers guests. When the first component to carry an axis declares it,
a second component either imports the first one's file, which couples two components that have
nothing else in common, or declares its own copy, which agrees with the first on the day it is
written and drifts afterwards. A chip, a button and an input given `shape='rounded'` read one
declaration under this layout, so their shapes match because nothing else is possible, not because
two files were kept in step.

The rule reaches an axis once a second control carries it. An axis only one control carries may stay
in that control's folder, and a badge's size scale and variant set are declared beside `Badge` for
that reason: no other control reads them, so they have no second reader to drift from. A second
control that needed either would move it into `appearance/` first. The shared enums say as much, as
the control size scale excludes a badge, which keeps a scale of its own.

## The Import Direction Is One-Way

`components/` and `features/` import from `appearance/`, and `appearance/` imports from `lib/` and
`logger/`. The direction keeps the shared module below everything that renders: a component can
import any of its files without asking whether that file imports the component back, and a cycle
needs an edge pointing up, which the rule forbids. `appearance/enums.ts` is pure data and imports
nothing, so every other file can read the members without taking a dependency on anything.

A component imports the concrete file it needs and never `appearance/index.ts`, which re-exports a
chosen subset. A barrel hides which module declares a record, and it pulls every sibling module into
the import graph of a component that needs one of them, which is how a cycle gets in unnoticed.

```ts
// ui/base/src/appearance/shapes.ts
export const ShapeClasses = {
  [Shape.Rounded]: 'rounded-full',
  [Shape.Square]: 'rounded-md',
} as const satisfies Record<`${Shape}`, string>;

// ui/base/src/appearance/index.ts
export * from './shapes';
export * from './weights';

// ui/base/src/components/chips/Chip.tsx
// Correct: the concrete file, so the import names the module that declares the record.
import { ShapeClasses } from '../../appearance/shapes';

// Disallowed: a barrel, which hides which module a record comes from and invites a cycle.
import { ShapeClasses } from '../../appearance';
```

```ts
// ui/base/src/appearance/enums.ts
export enum Shape {
  Rounded = 'rounded',
  Square = 'square',
}

// ui/base/src/components/chips/Chip.tsx
export { Shape } from '../../appearance/enums';

// ui/base/src/appearance/shapes.ts
// Correct: the shared module reads the members from its own enums, which import nothing.
import { Shape } from './enums';

// Disallowed: the shared module reads the members through a component, so that component cannot
// import this module back.
import { Shape } from '../components/chips/Chip';
```

## Members Are Enums, and Props Take Their Values

Every member of a shared axis is a string enum in `appearance/enums.ts`, beside every other axis's,
so a component finds an axis's members where it finds the axis's props type and records.

How a prop is typed from the enum is not this page's to argue, because it binds every prop whose
values come from an enum and not only the appearance axes.
[Enum Props](../../../code-quality/react/enum-props.md) argues it, including why a component the
package exposes takes the enum's template literal. A record an axis prop indexes is keyed by that
same template literal type, as `ShapeClasses` is.

## A Component Types an Axis Prop From the Shared Members

A component types the prop of each shared axis it carries from the shared enum, either by extending
the axis's shared props type or by declaring the prop as the enum's template literal. The members
are the contract between the component and its callers, so a second declaration of them is a second
contract: two components exposing a `shape` prop with different members make the same word mean two
things at the call site.

A component that supports only some members narrows the shared type with `Extract`, through the
enum's members. The narrowing names the members it keeps, so a member renamed upstream is a compile
error at the narrowing. A union the component writes itself names nothing the compiler can check:
after a rename it matches no value and reports nothing, and a member added upstream is a second
place to edit.

A control whose looks or sizes no other control shares keeps its own enum, and the same narrowing
applies to it. A badge keeps `BadgeVariant` and `BadgeSize` for that reason, and narrows its
variants with `Exclude` where one of them takes no effect.

```ts
// ui/base/src/appearance/enums.ts
export enum ColorVariant {
  Ghost = 'ghost',
  Outlined = 'outlined',
  Solid = 'solid',
}

// ui/base/src/components/chips/Chip.tsx
import type { ColorVariant } from '../../appearance/enums';
import type { ColorProps, ShapeProps } from '../../appearance/types';

// Correct: the subset is carved out of the shared members, so a rename upstream fails here.
type ChipVariant = Extract<`${ColorVariant}`, `${ColorVariant.Outlined | ColorVariant.Solid}`>;

export interface ChipProps extends ColorProps, ShapeProps {
  readonly variant?: ChipVariant;
}

// Disallowed: a union of the component's own, which silently matches nothing once a member is
// renamed and adds a second place to edit when a member is added.
type ChipVariant = 'outlined' | 'solid';

export interface ChipProps extends ColorProps, ShapeProps {
  readonly variant?: ChipVariant;
}
```

## Every Colored Component Writes the Same Data Attributes

The looks of a colored control are keyed on data attributes, so the attributes are part of the
contract between the stylesheet and every component that carries color. They are derived once, in
`appearance/attributes.ts` (`colorAttributes`), and each component spreads the result onto its
element.

Writing them by hand fails quietly. Two components that each write the attributes can disagree on
their names, and the stylesheet then matches one component and misses the other with no error
anywhere. One function that every component calls makes that decision once.

The function is generic over the variant strings, because a control with a variant set of its own
writes the same `data-variant` attribute as a control on `ColorVariant`, and the stylesheet's
recipes match on the string. It takes the color and the variant as required values and fills in no
default, so the component resolves its defaults first and the attribute is never absent.

```tsx
// ui/base/src/appearance/attributes.ts
export const colorAttributes = <V extends string>({ color, variant }: ColorAttributesArgs<V>) => ({
  'data-color': color,
  'data-variant': variant,
});

// ui/base/src/components/chips/Chip.tsx
import { colorAttributes } from '../../appearance/attributes';
import { Color } from '../../appearance/enums';

enum ChipVariant {
  Compact = 'compact',
  Soft = 'soft',
}

interface ChipProps extends ComponentProps<'span'> {
  readonly color?: `${Color}`;
  readonly variant?: `${ChipVariant}`;
}

// Correct: the attributes come from the shared function, after the component resolved its defaults.
export const Chip: FC<ChipProps> = ({
  children,
  color = Color.Neutral,
  variant = ChipVariant.Soft,
  ...props
}) => (
  <span {...props} {...colorAttributes({ color, variant })}>
    {children}
  </span>
);
<Chip>Item</Chip>; // <span data-color="neutral" data-variant="soft">

// Disallowed: the component names the attributes itself, so no color or variant recipe matches it.
export const Chip: FC<ChipProps> = ({ children, color, variant, ...props }) => (
  <span {...props} data-chip-color={color} data-chip-variant={variant}>
    {children}
  </span>
);
<Chip>Item</Chip>; // <span data-chip-color data-chip-variant>, which no stylesheet rule reads
```

## Every Axis Resolves Through One Helper

Each axis's classes are resolved through the shared precedence helper. The helper decides which
class wins when a caller's `className` and an axis prop disagree, and a component that orders them
itself decides differently from its neighbor: a caller's `rounded-none` then wins on one component
and loses on the next, and the caller has no way to know which. The ordering itself, and why it is
the one chosen, is argued in [Precedence](./precedence.md); this page requires only that no
component carries its own.

```tsx
// ui/base/src/appearance/shapes.ts
export const ShapeClasses = {
  [Shape.Rounded]: 'rounded-full',
  [Shape.Square]: 'rounded-md',
} as const satisfies Record<`${Shape}`, string>;

// ui/base/src/components/chips/Chip.tsx
import { Shape } from '../../appearance/enums';
import { mergeAxes } from '../../appearance/precedence';
import { ShapeClasses } from '../../appearance/shapes';
import { cn } from '../../lib/class-names';

interface ChipProps extends ComponentProps<'span'> {
  readonly shape?: 'rounded' | 'square';
}

// Correct: the helper orders the axis's classes against the caller's.
export const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      shape: { fallback: Shape.Square, record: ShapeClasses, value: shape },
    })}
  />
);
<Chip className='rounded-none' shape='rounded' />; // rounded-full
<Chip className='rounded-none' />; // rounded-none

// Disallowed: the component picks its own order, so its default follows the caller's class and
// overrides it.
export const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span {...props} className={cn(props.className, ShapeClasses[shape ?? Shape.Square])} />
);
<Chip className='rounded-none' shape='rounded' />; // rounded-full
<Chip className='rounded-none' />; // rounded-md
```

## What a Component Never Declares

Four things stay out of every component, each because declaring it there gives the axis a second
source:

- **A color class**: a component sets its color through the data attributes and never writes a class
  such as `bg-error-vivid`. A color class in a component is a color the stylesheet does not know
  about, so changing the palette misses it.
- **A scale of its own for a shared axis**: no component declares its own weights, radii, font
  families or font sizes, nor heights or icon sizes, which the shared size scale's records hold. A
  private scale drifts from the one every other control on the axis uses, and two controls set side
  by side stop lining up. An icon-sized control's pixel size is the one exception, argued below.
- **A member added to a shared union for itself**: a member that only one component needs is a
  member of that component, not of the axis. A member every reader needs is added to the union and
  to every record on the axis in one change, and the compiler then reports each record that lacks
  it.
- **Its own ordering against `className`**: the helper decides it, for every axis, as the section
  above argues.

```tsx
// ui/base/src/appearance/weights.ts
export const WeightClasses = { medium: 'font-medium', bold: 'font-bold' } as const;

// ui/base/src/components/chips/Chip.tsx
import { mergeAxes } from '../../appearance/precedence';
import { WeightClasses } from '../../appearance/weights';
import { cn } from '../../lib/class-names';

interface ChipProps extends ComponentProps<'span'> {
  readonly fontWeight?: 'medium' | 'bold';
}

// Correct: the component hands the shared record to the helper and names no weight of its own.
export const Chip: FC<ChipProps> = ({ fontWeight, ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      fontWeight: { fallback: 'medium', record: WeightClasses, value: fontWeight },
    })}
  />
);
<Chip fontWeight='bold' />; // font-bold, level with every other control at bold

// Disallowed: a private scale, which drifts from the weights every other control on the axis uses.
const ChipWeights = { medium: 'font-medium', bold: 'font-extrabold' };

export const Chip: FC<ChipProps> = ({ fontWeight, ...props }) => (
  <span {...props} className={cn(props.className, ChipWeights[fontWeight ?? 'medium'])} />
);
<Chip fontWeight='bold' />; // font-extrabold, a step heavier than the font-bold beside it
```

### An Icon-Sized Control May Take a Pixel Size

An icon-sized control may take its size as a number of pixels, because a dense surface such as a
item card's control column can need a size that falls between two steps of the shared scale. The
control applies the number through an inline custom property that one fixed class reads, since a
class cannot be built from a number at run time. Its icon still takes the scale's nearest step
unless the caller names an icon size, so the icon never leaves the shared scale. The exception adds
no member to a shared union, and the scale's records still hold every named size.

## The Class Records Are a Scale, Not a Class List

[Class Name Abstractions](../../../code-quality/react/class-name-abstraction.md) keeps a class list
with the component that applies it. The class records in `appearance/` are the exception: each
record is a scale keyed by an axis, read by every component on that axis whatever element it
renders, so no single element owns it and no component is the right home.

The exception is narrow. A record qualifies when it is keyed by an axis and more than one component
reads it. A class list that lays out one element has an owner, which is the component that renders
that element, and it stays inline there.

```ts
// ui/base/src/appearance/shapes.ts
import { Shape } from './enums';

// Correct: the module holds a scale keyed by the axis, read by every component with a shape.
export const ShapeClasses = {
  [Shape.Rounded]: 'rounded-full',
  [Shape.Square]: 'rounded-md',
} as const satisfies Record<`${Shape}`, string>;

// Disallowed: the module also holds one element's layout classes, which belong inline in the
// component that renders that element.
export const ShapeClasses = {
  [Shape.Rounded]: 'rounded-full',
  [Shape.Square]: 'rounded-md',
} as const satisfies Record<`${Shape}`, string>;
export const ChipLayoutClasses = 'inline-flex items-center gap-1';
```

## What the Rule Costs

A component that wants a look no axis offers cannot add it locally. It adds the member to the shared
union and to every record on the axis, which touches every component that reads the axis, and a
one-off cannot be added any cheaper. That cost is the rule working: a look worth having on one
control is a look the other controls on the axis either want or have a reason to refuse, and the
compiler asks each of them the question.

The folder also becomes a dependency of every control. A change to a record reaches every component
that reads it, so a change to `appearance/` is reviewed as a change to all of them, with the call
sites found first.
