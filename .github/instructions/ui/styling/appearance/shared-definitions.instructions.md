---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'Every appearance axis more than one control carries is declared once, in a module no component
  owns, and a subset is narrowed with Extract; no component declares a color class, or a scale for a
  shared axis, of its own'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/ui/styling/appearance/shared-definitions.md by `yarn rules:build` — edit the library file, never this one -->

# Shared Definitions

- Declare every appearance axis that more than one control carries (color, shape, weight, font and
  the rest) once, in the `appearance/` folder at the root of the UI package's sources.
- No component owns `appearance/`.
- No component declares a member, a props type, a scale or a color class of its own for an axis it
  shares with another.
- An axis only one control carries may stay in that control's folder, as a badge's size and variant
  do. A second control that needs the axis moves it into `appearance/` first.
- Nothing enforces this rule.

## Where the Definitions Live

`appearance/` sits beside `components/`, `features/`, `lib/` and the generated layer, and holds what
every component on an axis reads and nothing that renders:

- **The members**, as string enums
- **The props types** an axis offers
- **The class records**, keyed by each axis, such as a shape-to-radius record
- **The data attributes** a colored component writes
- **The precedence helper** every axis resolves through

```text
ui/base/src/
├── appearance/   # one file per kind above or per axis
├── components/
├── features/
├── lib/
└── …
```

### The Import Direction

- `components/` and `features/` import from `appearance/`.
- `appearance/` imports from `lib/` and `logger/`.
- `appearance/enums.ts` is pure data and imports nothing.
- A component imports the concrete file it needs and never `appearance/index.ts`, which re-exports a
  chosen subset.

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

- Declare every member of a shared axis as a string enum in `appearance/enums.ts`.
- How a prop is typed from the enum, and why a component the package exposes takes the enum's
  template literal, is `docs/wiki/practices/code-quality/react/enum-props.md`.
- A record keyed by an axis is keyed by that template literal, as `ShapeClasses` is.

## A Component Types an Axis Prop From the Shared Members

- Type the prop of each shared axis the component carries from the shared enum, either by extending
  the shared props type of the axis or by declaring the prop as the enum's template literal.
- A component supporting only some members narrows the shared type with `Extract` through the enum's
  members, so a member renamed upstream is a compile error at the narrowing.
- A component never declares a union of string literals of its own for a shared axis.
- A control whose looks or sizes no other control shares keeps its own enum, as a badge keeps
  `BadgeVariant` and `BadgeSize`, and narrows that enum with `Exclude` or `Extract` the same way.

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

- Derive the data attributes a colored component writes once, in `appearance/attributes.ts`
  (`colorAttributes`), and spread the result onto the element.
- `colorAttributes` is generic over the variant strings, so a control with a variant set of its own
  passes that set and a control on `ColorVariant` passes that.
- The component resolves its color and variant, defaults included, before it calls the function. The
  function takes both as required values and fills in no default.
- A component never writes `data-color` or `data-variant` by hand.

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

- Resolve each axis's classes through the shared precedence helper, never through the component's
  own ordering of `className` and defaults.
- The helper decides which class wins when a caller's `className` and an axis prop disagree, the
  same way for every component.
- The ordering rule is `docs/wiki/practices/ui/styling/appearance/precedence.md`.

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

- **A color class**: a component sets its color through the data attributes and never writes a class
  such as `bg-error-vivid`
- **A scale of its own for a shared axis**: no weights, radii, font families or font sizes, and no
  heights or icon sizes, which the shared size scale's records hold
  - An icon-sized control may take its size as a number of pixels, which is the one exception.
  - The control applies a pixel size through an inline custom property that one fixed class reads.
  - A pixel-sized control's icon takes the shared scale's nearest step unless the caller names an
    icon size.
  - The scale's records still hold every named size, and the exception adds no member to a shared
    union.
- **A member added to a shared union for itself**: a member every reader needs is added to the union
  and to every record on the axis, which the compiler then enforces
- **Its own ordering against `className`**: the helper decides it, for every axis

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

## The Class Records Are the Exception to a Class List Belonging to Its Component

- A class list belongs to the component that applies it, per
  `docs/wiki/practices/code-quality/react/class-name-abstraction.md`.
- The class records in `appearance/` are the exception, because each one is a scale read by every
  component on its axis whatever element that component renders, so no single element owns it.
- Only a record keyed by an axis qualifies.
- A class list for one element stays in that element's component.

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
