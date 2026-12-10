<!-- Rule-sync: 15fa56f3e1bc -->

# Precedence

This page argues which side wins when a component's styling prop and the caller's `className` both
set the same property, and why one shared helper decides it, so a caller can predict the result from
what it wrote rather than from the order a component happens to merge its classes.

An **appearance axis** is a styling prop with a fixed set of values, each mapped to classes: shape,
size, weight and variant are axes. Every axis resolves to classes, and those classes meet the
caller's `className` in `cn()`, which is tailwind-merge: where two classes set the same property,
the later one wins. Where the axis's classes sit relative to `className` is therefore the whole
question.

## Order the Axes Around `className`

Two cases, and the rule is the same for every axis:

- **A prop the caller passed applies after `className`.** The explicit prop is the caller's most
  specific statement, so its classes win a conflict with a class the caller also wrote.
- **A prop the caller omitted applies its default before `className`.** The default is the
  component's guess, so any class the caller writes replaces it.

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

Together the two halves and the report the third section describes make three tiers: a default loses
to the caller's `className`, a prop the caller passed beats `className`, and the helper warns about
each class of the caller's that it drops.

The ordering applies to the axes a component hands to `mergeAxes`. An axis a component keeps as a
`cva` record is outside the helper, and its author orders that axis against `className` by hand, the
default before it and an explicit value after it, so the caller sees the same result either way.

Each half answers a different failure. Were an omitted prop to apply nothing, a call site that
forgot the prop would render an unstyled component, and a caller styling the box entirely through
`className` would have no default to replace. Were a default to follow `className`, the caller could
not override the component's guess at all, and the only escape would be to pass the prop just to
defeat it. Were a passed prop to precede `className`, a caller who wrote both would get a result
that depends on which class the merge happened to keep, with no way to read the intent from the
call.

The cost is that a caller who passes a prop and also writes a conflicting class loses the class.
That is the point of the rule: the pair is contradictory, and the prop is the statement the caller
made on purpose.

## Let One Helper Order Every Axis

The ordering is implemented once, by `mergeAxes` in the package's `appearance/` module. It resolves
each axis through `axisClasses`, which splits an axis's classes into the default that precedes
`className` and the explicit value that follows it, and then makes the one merge. A component states
each axis's record, the value the caller passed and the default, and never calls `cn()` over its
axes itself.

```tsx
interface ChipProps extends ComponentProps<'span'> {
  readonly shape?: 'rounded' | 'square';
}

const ShapeClasses = { rounded: 'rounded-md', square: 'rounded-none' } as const;

// Correct: the component states the axis, and the helper orders it around `className`.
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

// Disallowed: the component orders its own axis. This happens to order it correctly, but each new
// axis is another place the order can be written differently.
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

A rule stated only in prose is applied by each author from memory, and the ordering is the kind of
detail that drifts: one component puts the default last, another puts every axis first, and a caller
can no longer predict either. A single implementation makes the rule a property of the helper rather
than of every call site, and it is also the only place that holds everything needed to report a
loss, as the next section requires.

## Report a Class the Merge Dropped

When a prop the caller passed beats a class the caller also wrote, the class is dropped, and without
a report that loss is silent. The helper needs no matcher per axis to report it: `cn()` already
decides what conflicts, so a class of the caller's that the merge drops is exactly a class the
component overrode. `mergeAxes` compares the caller's classes before and after the merge and reports
each dropped class through the package's logger, which is the one place that decides whether a
production build says anything.

The helper reports an override once per component, dropped class and winning value, not on every
render. A re-render with the same override is silent, an override that changes is a new report, and
fifty instances carrying the same override report it once. Only the call that holds the component's
name, the caller's `className` and each axis's prop and value can say which prop beat which class,
which is why the report belongs to the helper rather than to the merge.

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

A caller who means the override passes the axis prop instead of the class, which is the explicit
statement the report asks for.

## Teach the Merge Every Custom Class

The rule holds only where tailwind-merge recognizes both classes in a conflict as the same property.
A class it does not know never conflicts with anything: both classes reach the element and the
stylesheet's order decides, which is the outcome the rule exists to remove. Every custom class the
package adds, such as a control height, an icon size or a line height, is therefore registered with
the merge configuration, from the same arrays the records are built from.

```tsx
import { extendTailwindMerge } from 'tailwind-merge';

// Correct: `control-md` is registered under the height group, so the explicit `h-10` replaces it.
const cn = extendTailwindMerge({ extend: { classGroups: { h: [{ h: ['control-md'] }] } } });
cn('h-control-md', 'h-10'); // h-10

// Disallowed: nothing is registered, so the two never conflict and the stylesheet's order picks
// the winner.
const cn = extendTailwindMerge({});
cn('h-control-md', 'h-10'); // h-control-md h-10
```

## Leave an Axis Overridable, or Out of the Merge

An axis is not always a prop. A component can state an axis whose `value` is always `undefined`: the
axis then applies its fallback before `className` on every render, so it is a default that the
caller's classes always replace, and no prop exists that could beat them. A text size is the usual
case, since a caller restyling the type has no reason to go through a prop. The opposite mistake is
passing such an axis a constant value, which turns the default into an explicit statement: the
caller's `text-lg` is then removed and reported as a loss the caller never chose.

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

An axis can also be absent. A variant that draws no box has no dimensions, and an axis the variant
does not take belongs outside the object the helper receives rather than inside it with an empty
record. `pruneObject` builds that object, omitting every key whose value is `undefined`, so the
condition sits beside the axis it removes.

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

A stylesheet can define a utility that sets several properties at once, as `@utility chip-surface`
setting a radius, a border and a background does. To the merge such a utility is one class it has
never heard of, and an unrecognized class conflicts with nothing: it survives beside the caller's
`rounded-full`, and both reach the element. That outcome is the right one here, and it rests on the
compiled stylesheet. Tailwind emits a custom utility before the built-in single-property ones, so
the caller's utility wins on its one property by position and the rest of the bundle stays.

The tempting repair is to register the bundle under the group it sets a property of, so that the
merge settles the conflict instead of the stylesheet. `conflictingClassGroups` cannot express a
partial conflict: a class registered under the radius group is dropped whole when a later radius
follows it, and the border and background go with it. A bundle therefore stays unregistered.

```tsx
// @utility chip-surface { @apply rounded-md border bg-white; }

// Correct: the bundle is registered nowhere, so the caller's radius wins and the border stays.
const cn = extendTailwindMerge({});
cn('chip-surface', 'rounded-full'); // chip-surface rounded-full

// Disallowed: the bundle is registered under the radius group, so the merge drops all of it.
const cn = extendTailwindMerge({ extend: { classGroups: { rounded: ['chip-surface'] } } });
cn('chip-surface', 'rounded-full'); // rounded-full: the border and background are gone
```

Because the outcome depends on the order of the compiled output and not on any code in the merge,
only a build can show that it holds. A spec that compiles the stylesheet with Tailwind's compiler
and compares the positions of the bundle and of each overriding utility in the output pins it.

## State an Override at Every Prefix the Base States

The merge replaces a class only with one that carries the same variant prefix. `hover:bg-red-100`
replaces a base `hover:bg-gray-100`, and it does not touch `dark:bg-gray-900` or
`dark:hover:bg-gray-800`, because each of those is a different declaration under a different
condition. A caller who overrides a hover and writes it once leaves every other prefix of the base
in place. On a hovered element in dark mode the base's `dark:*` classes still match, they sit at the
same specificity as the hover, and the theme's order picks which paints. The caller therefore states
the override at every prefix the base states the property at, `dark:hover:` included.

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

The merge reads left to right, and a class removes the earlier classes of the groups it conflicts
with. A font size conflicts with the line height, since a size utility sets its own, so `text-base`
removes a `leading-*` placed before it. The reverse does not hold: a line height does not remove a
size. `text-base leading-[30px]` therefore keeps both, and `leading-[30px] text-base` keeps the size
alone.

```tsx
// Correct: the line height follows the size, so both survive.
cn('text-base leading-[30px]'); // text-base leading-[30px]

// Disallowed: the size follows the line height and removes it.
cn('leading-[30px] text-base'); // text-base
```

## Color Is the Exception

Color does not resolve through the helper. A variant's look is CSS beneath Tailwind's utilities
layer, and the color is a data attribute rather than a class, so nothing in `className` competes
with it. A caller's utility class beats the look whether or not a color was passed, and there is no
ordering to decide and no override to report.

That leaves the question of how a caller changes a color for one instance. The answer is a
`--role-*` custom property written as a class, such as `[--role-fill:var(--brand-gold)]`, because
the property changes a role that every part of the look reads, where a color utility such as
`bg-amber-500` paints the background alone and leaves the text drawn on it in the color's own
`on-fill`. The color's `-hover` and `-active` forms are declared by the color and are not derived
from the resting role, so a caller who wants the change to hold under the pointer overrides those
forms too. [Colors](./colors.md) argues why the roles are the unit of a color.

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

[The className Prop](../../../code-quality/react/class-name.md) makes the caller's `className` win
by default and lets a component place classes that are load-bearing after it. Classes from a prop
the caller explicitly passed are the second case it admits: the caller asked for them by name, so
they follow `className` without being a guarantee the component imposes. This page governs that
case, and the className page cites it.
