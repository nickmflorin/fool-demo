---
description:
  'A styling prop the caller passed wins over a conflicting className class, and a default the
  component applies loses to it, through the one shared helper'
paths:
  - '<frontend-workspace>/**/*.tsx'
  - '<ui-workspace>/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/styling/appearance/precedence.md -->

# Precedence

- A styling prop resolves to classes, and those classes meet the caller's `className` in `cn()`.
- **Place a prop the caller passed after `className`**, so its classes win a conflict with a class
  the caller also wrote.
- **Place the default for a prop the caller omitted before `className`**, so any class the caller
  writes replaces it.
- **Order every appearance axis the same way: shape, size, weight and variant alike.**
- Three tiers result: a default loses to `className`, a prop the caller passed beats `className`,
  and `mergeAxes` warns through the logger about each class of the caller's that it drops.
- **An axis a component keeps as a `cva` record is outside `mergeAxes`, and the component orders
  that axis against `className` by hand, the default before it and an explicit value after it.**

## Order the Axes Around `className`

```tsx
interface ChipProps extends ComponentProps<'span'> {
  readonly shape?: 'rounded' | 'square';
}

const ShapeClasses = { rounded: 'rounded-md', square: 'rounded-none' } as const;

// Correct: the default precedes `className` and an explicit shape follows it, so each call below
// reads the way the caller wrote it.
const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      shape: { fallback: 'rounded', record: ShapeClasses, value: shape },
    })}
  />
);
<Chip className='rounded-full' shape='square' />; // rounded-none: the explicit shape wins
<Chip className='rounded-full' />; // rounded-full: the class beats the default

// Disallowed: the shape's classes always precede `className`, so an explicit shape loses to the
// caller's class.
const Chip: FC<ChipProps> = ({ shape = 'rounded', ...props }) => (
  <span {...props} className={cn(ShapeClasses[shape], props.className)} />
);
<Chip className='rounded-full' shape='square' />; // rounded-full: the explicit shape is ignored
<Chip className='rounded-full' />; // rounded-full
```

## Let One Helper Order Every Axis

- **A component never orders its own `cn()` call over its axes.**
- `mergeAxes`, in the package's `appearance/` module, resolves each axis through `axisClasses` and
  makes the one merge.
- **A component states each axis's record, value and default, and the helper orders them.**

```tsx
interface ChipProps extends ComponentProps<'span'> {
  readonly shape?: 'rounded' | 'square';
}

const ShapeClasses = { rounded: 'rounded-md', square: 'rounded-none' } as const;

// Correct: the component states the axis's record, value and default, and the helper orders them.
const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      shape: { fallback: 'rounded', record: ShapeClasses, value: shape },
    })}
  />
);
<Chip className='rounded-full' shape='square' />; // rounded-none
<Chip className='rounded-full' />; // rounded-full

// Disallowed: the component orders the axis by hand. This happens to order it correctly, but the
// next axis it adds can order itself differently.
const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span
    {...props}
    className={cn(
      shape === undefined && ShapeClasses.rounded,
      props.className,
      shape && ShapeClasses[shape],
    )}
  />
);
<Chip className='rounded-full' shape='square' />; // rounded-none
<Chip className='rounded-full' />; // rounded-full
```

## Report a Class the Merge Dropped

- **`mergeAxes` reports through the package's logger every class of the caller's that the merge
  dropped.**
- **It reports once per component, class and winning value**: a re-render stays silent, and a
  changed override is reported again.
- **A caller whose class lost passes the prop instead of the class when it means the override.**

```tsx
interface ChipProps extends ComponentProps<'span'> {
  readonly shape?: 'rounded' | 'square';
}

const ShapeClasses = { rounded: 'rounded-md', square: 'rounded-none' } as const;

const Chip: FC<ChipProps> = ({ shape, ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      shape: { fallback: 'rounded', record: ShapeClasses, value: shape },
    })}
  />
);

// Correct: the merge reports the drop, naming the component, the class and the prop that beat it.
<Chip className='rounded-full' shape='square' />;
// rounded-none, and the logger prints:
// <Chip> dropped "rounded-full" from className: the shape prop sets "rounded-none".

// Disallowed: the merge drops the class and says nothing, so the caller sees only wrong corners.
<Chip className='rounded-full' shape='square' />;
// rounded-none, and nothing is printed
```

## Teach the Merge Every Custom Class

- The ordering decides a conflict only where tailwind-merge recognizes both classes as the same
  property.
- **Register every custom class the package adds, such as a control height or an icon size, with the
  merge configuration.**

```tsx
import { extendTailwindMerge } from 'tailwind-merge';

// Correct: `control-md` is registered under the height group, so `h-10` and it conflict.
const cn = extendTailwindMerge({ extend: { classGroups: { h: [{ h: ['control-md'] }] } } });
cn('h-control-md', 'h-10'); // h-10

// Disallowed: nothing is registered, so the two never conflict and the stylesheet's order picks
// the winner.
const cn = extendTailwindMerge({});
cn('h-control-md', 'h-10'); // h-control-md h-10
```

## Leave an Axis Overridable, or Out of the Merge

- **State an axis with `value: undefined` when it has no prop of its own that a caller may still
  restyle, such as a text size.** Such an axis is always a default, so the caller's `className`
  always overrides it and no prop can.
- **An axis passed a constant `value` is an explicit statement**, so it removes the caller's
  conflicting class and reports it.
- **Leave out of the object `mergeAxes` receives an axis that a variant does not take.** Build the
  object with `pruneObject`, which omits every key whose value is `undefined`.

```tsx
interface ChipProps extends ComponentProps<'span'> {
  readonly variant?: 'compact' | 'soft';
}

// Correct: `text` has no prop, so the caller's `text-lg` replaces the default.
const Chip: FC<ChipProps> = props => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      text: { fallback: 'sm', record: TextClasses, value: undefined },
    })}
  />
);
<Chip className='text-lg' />; // text-lg

// Disallowed: `text` is passed a value, so it counts as an explicit prop and removes `text-lg`.
const Chip: FC<ChipProps> = props => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      text: { fallback: 'sm', record: TextClasses, value: 'sm' },
    })}
  />
);
<Chip className='text-lg' />; // text-sm, and the logger reports the dropped "text-lg"
```

```tsx
// Correct: the compact variant has no dimensions, so the axis is left out of the merge.
const Chip: FC<ChipProps> = ({ variant = 'soft', ...props }) => (
  <span
    {...props}
    className={mergeAxes(
      'Chip',
      props.className,
      pruneObject({
        dimensions:
          variant === 'compact'
            ? undefined
            : { fallback: 'sm', record: DimensionClasses, value: 'sm' },
      }),
    )}
  />
);
<Chip variant='compact' />; // no dimension classes

// Disallowed: the axis is always passed, so the compact variant carries the dimensions it lacks.
const Chip: FC<ChipProps> = ({ variant = 'soft', ...props }) => (
  <span
    {...props}
    className={mergeAxes('Chip', props.className, {
      dimensions: { fallback: 'sm', record: DimensionClasses, value: 'sm' },
    })}
  />
);
<Chip variant='compact' />; // the soft variant's dimension classes
```

## Pass a Custom Utility Whole

- **Leave a utility the stylesheet defines to set several properties at once (an `@utility`) out of
  every class group.** It is one class to the merge, so it conflicts with nothing and survives
  beside the caller's single-property utility.
- The compiled stylesheet places such a utility before the built-in single-property utilities, so
  the caller's utility wins on its one property and the rest of the bundle stays.
- **Never register such a utility under a group it sets a property of**: `conflictingClassGroups`
  can only drop a class whole, so a caller's `rounded-full` would remove the bundle's border and
  background too.
- That order is read from the compiled output and not from the merge, so a spec that compiles the
  stylesheet and compares the positions of the classes is what pins it.

```tsx
// @utility chip-surface { @apply rounded-md border bg-white; }

// Correct: the bundle is registered nowhere, so the caller's radius wins and the border stays.
const cn = extendTailwindMerge({});
cn('chip-surface', 'rounded-full'); // chip-surface rounded-full

// Disallowed: the bundle is registered under the radius group, so the merge drops all of it.
const cn = extendTailwindMerge({ extend: { classGroups: { rounded: ['chip-surface'] } } });
cn('chip-surface', 'rounded-full'); // rounded-full: the border and background are gone
```

## State an Override at Every Prefix the Base States

- The merge replaces a class only with one carrying the same variant prefix.
- A bare `hover:*` therefore leaves the base's `dark:*` and `dark:hover:*` classes standing, and a
  resting `dark:*` declaration matches a hovered element at the same specificity as the hover.
- **A caller overriding a hover state also states it at `dark:` and at every other prefix the base
  states it at.**

```tsx
const Chip: FC<ComponentProps<'span'>> = props => (
  <span
    {...props}
    className={cn(
      'bg-white hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800',
      props.className,
    )}
  />
);

// Correct: both hover declarations are replaced.
<Chip className='hover:bg-red-100 dark:hover:bg-red-900' />;
// bg-white dark:bg-gray-900 hover:bg-red-100 dark:hover:bg-red-900

// Disallowed: the dark hover declaration survives, so the hover is not red in dark mode.
<Chip className='hover:bg-red-100' />;
// bg-white dark:bg-gray-900 dark:hover:bg-gray-800 hover:bg-red-100
```

## Order Classes Inside `cn`

- A font size removes a `leading-*` placed before it, because a size sets its own line height.
- **Place `leading-*` after the `text-*` size**: `text-base leading-[30px]` keeps both.

```tsx
// Correct: the line height follows the size, so both survive.
cn('text-base leading-[30px]'); // text-base leading-[30px]

// Disallowed: the size follows the line height and removes it.
cn('leading-[30px] text-base'); // text-base
```

## Color Is the Exception

- **Color does not resolve through `mergeAxes`.**
- A variant's look is CSS beneath Tailwind's utilities layer, and the color is a data attribute, so
  a caller's utility class beats the look whether or not a color was passed.
- **Write a per-instance change to a color as a `--role-*` custom property written as a class, such
  as `[--role-fill:var(--brand-gold)]`, never a color utility**: the property class changes a role
  every part of the look reads, where a color utility paints one property.
- **A caller overriding a role also overrides the `-hover` and `-active` forms the color declares
  for it**, because a role's `-hover` and `-active` forms stay the color's own.

```tsx
// Correct: the fill changes at rest and under the pointer, through the roles the look reads.
<Chip
  color='primary'
  className='[--role-fill-hover:var(--brand-gold)] [--role-fill:var(--brand-gold)]'
/>;

// Disallowed: the utility paints the background alone, so the text on it keeps primary's `on-fill`.
<Chip color='primary' className='bg-amber-500' />;
```

## Relation to the `className` Rule

- `docs/wiki/practices/code-quality/react/class-name.md` makes the caller's `className` win by
  default and lets a component place load-bearing classes after it.
- Classes from a prop the caller explicitly passed are the second case that rule admits, and this
  rule governs them.
