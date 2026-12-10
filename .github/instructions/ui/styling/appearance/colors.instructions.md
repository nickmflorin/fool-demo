---
applyTo: 'apps/pantry-console/**/*.tsx,packages/auth/**/*.tsx,apps/kitchen/**/*.tsx,apps/cookbook/**/*.tsx,ui/**/*.tsx,apps/pantry-console/**/*.css,apps/pantry-console/**/*.scss,apps/pantry-console/**/*.sass,packages/auth/**/*.css,packages/auth/**/*.scss,packages/auth/**/*.sass,apps/kitchen/**/*.css,apps/kitchen/**/*.scss,apps/kitchen/**/*.sass,apps/cookbook/**/*.css,apps/cookbook/**/*.scss,apps/cookbook/**/*.sass,ui/**/*.css,ui/**/*.scss,ui/**/*.sass'
description:
  'A color is a palette of purpose roles declared in the theme, resolved for light and dark in the
  tokens; a component names a color with data-color and never writes a color class'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/ui/styling/appearance/colors.md by `yarn rules:build` — edit the library file, never this one -->

# Colors

A color is a palette of purpose roles, declared once in the theme as CSS custom properties.

- A look reads the roles and never names a color.
- A component names its color with `data-color` and never writes a color utility class.
- Light and dark are resolved in the tokens, never at the component.

## A Color Is a Palette of Purpose Roles

- Each color declares its own value for every role.
- Each role is named for the job it does, never for a step on a scale.
- The role set is closed at seven.
- `fill`, `text`, `edge`, `wash` and `tint` each take a `-hover` and an `-active` form.
- A role may take a `-disabled` form, and a color may declare one.
- A look reads a role's `-disabled` form only through a fallback to that role's resting form
  (`var(--role-fill-disabled, var(--role-fill))`), so a color that declares none renders the resting
  role while disabled.

| Role      | The job                                                   |
| --------- | --------------------------------------------------------- |
| `fill`    | An opaque background                                      |
| `on-fill` | Text and icons drawn on the `fill`                        |
| `text`    | Text and icons drawn on the page or on a `wash`           |
| `edge`    | The outline                                               |
| `wash`    | A translucent tint behind `text`, transparent until hover |
| `tint`    | A background behind `text` that shows at rest             |
| `ring`    | The focus ring                                            |

- A role's name is its CSS variable less the `--role-` prefix: `fill-active` is
  `--role-fill-active`.
- A look never assumes a value from a role's name, because no color fills a role the way another
  does: one color's `fill` is a status tone's vivid step, another's is the brand token, another's is
  white.

```css
/* Correct: Chip's `success` color declares its own value for each role it needs. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-on-fill: var(--success-on-vivid);
  --role-text: var(--success-strong);
  --role-edge: var(--success-muted);
  --role-wash: transparent;
  --role-tint: var(--success-subtle);
  --role-ring: var(--success-muted);
}

/* Disallowed: the role is a step of a scale, so the block says nothing about the job it does. */
[data-color='success'] {
  --success-500: oklch(0.55 0.1 145);
  --success-100: oklch(0.95 0.03 145);
}
```

## A Color Declares Only What Differs

- A color declares the resting roles: `fill`, `on-fill`, `text`, `edge`, `wash`, `tint` and `ring`.
- A color declares a state's form of a role only where it differs from the form before it.
- Each form falls back to the one before it: `-active` to `-hover` to the resting role.
- The fallback is written into the looks that read the roles, never repeated in a color's block, so
  a color never restates a value to fill a gap.
- A form a color omits holds the form before it: a color with no `fill-hover` keeps its resting fill
  under the pointer, which is how a color opts out of a change.
- A variable set nowhere is not "no change" but an invalid value that drops the property to its
  initial one, and the fallback chain stops that.

```css
/* Correct: `success` declares a hover fill and no active one, so held down it keeps the hover. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-fill-hover: color-mix(in oklab, var(--success-vivid) 90%, var(--foreground));
}

/* Disallowed: every form restated, so a change to the resting fill leaves three stale copies. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-fill-hover: var(--success-vivid);
  --role-fill-active: var(--success-vivid);
}
```

How a look chains the fallback is
`docs/wiki/practices/ui/styling/appearance/variants-and-states.md`.

## Light and Dark Resolve in the Tokens

- A role block names the color's own tokens (`--success-vivid`, `--primary`, `--foreground`), which
  `:root` and `.dark` already redeclare per mode, so a block is written once and flips with the
  mode.
- A role block names those variables and not the `--color-*` names declared under `@theme inline`,
  which Tailwind is not established to emit as runtime variables.
- Where a role needs a different token in dark mode rather than a different value of one token, the
  theme gains one token for that role, declared under both `:root` and `.dark`, and the block names
  it. That is the only way a color adds a token.
- A component never carries a `dark:` variant on a color.

```css
:root {
  --success-vivid: oklch(0.55 0.1 145);
}
.dark {
  --success-vivid: oklch(0.72 0.1 145);
}

/* Correct: the block names the token, so `fill` is 0.55 in light and 0.72 in dark. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
}

/* Disallowed: the block branches on the mode itself, so the same two values are declared again. */
[data-color='success'] {
  --role-fill: oklch(0.55 0.1 145);
}
.dark [data-color='success'] {
  --role-fill: oklch(0.72 0.1 145);
}
```

```tsx
interface ChipProps {
  readonly children: ReactNode;
}

// Correct: Chip reads no mode, and the theme decides what its color is in each.
const Chip: FC<ChipProps> = ({ children }) => (
  <span data-color='success' className='rounded-full px-2'>
    {children}
  </span>
);
<Chip>Live</Chip>; // <span data-color="success" class="rounded-full px-2">Live</span>

// Disallowed: Chip picks a shade per mode, so a rebrand edits every component that did the same.
const Chip: FC<ChipProps> = ({ children }) => (
  <span className='bg-success-vivid dark:bg-success-strong rounded-full px-2'>{children}</span>
);
<Chip>Live</Chip>; // <span class="bg-success-vivid dark:bg-success-strong ...">Live</span>
```

## The Palettes Are Declared in the Base Layer

- Role blocks sit inside `@layer base`.
- A per-instance override of one role is a class on the element,
  `className='[--role-fill:var(--brand-gold)]'`, because a utility outranks the base layer.
- The component writes no inline style to allow an override.
- A block in a higher layer is disallowed, because it would outrank that class and leave the caller
  no way to override.

```css
/* Correct: the block is in the base layer, where a caller's utility class can override it. */
@layer base {
  [data-color='success'] {
    --role-fill: var(--success-vivid);
  }
}

/* Disallowed: outside every layer, so it outranks each utility and the override never applies. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
}
```

How the blocks are commented is `docs/wiki/practices/code-quality/style/commenting/stylesheets/`;
what they declare is this rule.

## A Component Names a Color and Never Paints One

- A component that carries a color writes it as a `data-color` attribute, its default where the
  caller named none, so a control never inherits the palette of the element around it by accident.
- A look (a variant's recipe) reads the roles that attribute selects, from a stylesheet rule keyed
  on `[data-color]` and `[data-variant]`.
- A component writes both attributes through `colorAttributes`, which takes the color and the
  variant and returns the `data-color` and `data-variant` pair to spread onto the root element.
- The component writes no color utility class: not a status tone's (`bg-error-vivid`), not a palette
  step's (`text-amber-900`), and not a record that maps a color to such classes.
- A child that should share its parent's palette sets no `data-color` and inherits it deliberately.
- The status colors are members of the same set, so a Chip that reports an error and a control that
  deletes something are one color, `error`, read through the same roles.
- This governs the color a component carries. The page's own surface tokens, such as `bg-background`
  and `text-foreground`, are not a color a component chooses.

```tsx
enum Color {
  Error = 'error',
  Warning = 'warning',
  /* ... */
}

interface ChipProps {
  readonly color: `${Color}`;
  readonly children: ReactNode;
}

// Correct: Chip names its color; the theme decides what `error` means in each role and mode.
const Chip: FC<ChipProps> = ({ color, children }) => (
  <span data-color={color} className='rounded-full px-2'>
    {children}
  </span>
);
<Chip color='error'>Failed</Chip>; // <span data-color="error" class="rounded-full px-2">...</span>

// Disallowed: Chip writes a utility class per color, so the palette is declared in the component
// and again in the theme.
const ChipClasses: Record<`${Color}`, string> = {
  error: 'bg-error-vivid text-error-on-vivid',
  warning: 'bg-amber-900 text-white',
  /* ... */
};
const Chip: FC<ChipProps> = ({ color, children }) => (
  <span className={cn('rounded-full px-2', ChipClasses[color])}>{children}</span>
);
<Chip color='error'>Failed</Chip>; // <span class="rounded-full px-2 bg-error-vivid ...">Failed</span>
```

## The Members Are One Shared Set

- The colors a component can name are the members of one shared enum, declared once, and a component
  takes its `color` prop from it.
- The members are the members of the `Color` enum: every `Status` tone, beside the colors that
  report no status, so a status is a color and not a second mechanism. A compile-time assertion
  beside the enum fails when a `Status` is not also a `Color`.
- Every member has one role block in the theme, keyed on its value.
- Where the enum lives, and how a component's prop narrows it, is
  `docs/wiki/practices/ui/styling/appearance/shared-definitions.md`; this rule restates neither.
- A color the enum lacks is added to the enum and to the theme together, as a member with its own
  role block, never as a one-off class in a component.

```tsx
enum Color {
  Error = 'error',
  Warning = 'warning',
  /* ... */
}

// Correct: Chip takes its color from the shared set.
interface ChipProps {
  readonly color: `${Color}`;
}

// Disallowed: Chip declares a color set of its own, which the theme has no blocks for.
interface ChipProps {
  readonly color: 'amber' | 'green' | 'red';
}
```

## What Changes Together

The color stylesheets are written by hand, and nothing checks that they agree with the enums. A
change to one side is made to the other in the same change.

- **A `Color` member** needs its `[data-color]` block in `roles.css` and every palette step the
  block names:
  - A status tone declares `-vivid`, `-strong`, `-on-vivid`, `-muted` and `-subtle` in `status.css`.
  - An accent hue declares its anchor, and `-vivid`, `-strong` and `-on-vivid` under both `:root`
    and `.dark`, in `index.css`. Its `-muted` and `-subtle` come from the block, which derives them
    from the `--alpha-muted` and `--alpha-subtle` steps `status.css` declares.
  - A color drawn from the page's tokens names tokens that exist in both modes.
- **A `ColorVariant` member** needs its rule sets in `variants.css`: the resting rule and the hover
  and active rules, each reading the roles through the fallback chain.
- **A `BadgeVariant` surface member** needs the `variants.css` rule sets of the same value. The
  `compact` member has its own rule sets in the badge stylesheet and none in `variants.css`.
- **A `ColorRole` member** needs the `--role-*` property in every `[data-color]` block that declares
  it, and a declaration in `variants.css` that reads it.
- **A member with no counterpart fails silently.** A `Color` with no block sets no role of its own,
  so the control renders in the palette of an ancestor that has one, or uncolored where none does,
  with no error from the compiler or the browser.

```text
Correct: the `teal` accent is declared at every place a color is named.
  Color enum      Teal = 'teal'
  index.css       --teal anchor, and --teal-vivid, --teal-strong and --teal-on-vivid under :root
                  and .dark
  roles.css       [data-color='teal'] { ... } declaring every resting role

Disallowed: the member is added and the stylesheets are not, so <Chip color='teal'> type-checks
and paints nothing.
  Color enum      Teal = 'teal'
```

## White Stands Against Neutral

- `neutral` is the page's foreground gray: dark in light mode and light in dark mode, so it flips
  with the mode.
- `white` is white in both modes, for a control drawn over imagery or a dark band, and it does not
  flip.
- A control that must read against the page uses `neutral`.
- A control that must stay white whatever the page does uses `white`.
- `white` is a color named for what it is, and there is no `inverse` color that would stand for the
  opposite of the page.

```tsx
import { Chip } from './Chip';

interface PhotoCardProps {
  readonly src: string;
}

// Correct: the Chip over the photo is white, so it reads the same in light and dark.
const PhotoCard: FC<PhotoCardProps> = ({ src }) => (
  <div className='relative'>
    <img src={src} alt='' />
    <Chip color='white'>Featured</Chip>
  </div>
);
<PhotoCard src='/larder/ada.jpg' />; // a white Chip on the photo in both modes

// Disallowed: neutral flips with the mode while the photo behind it does not, so its contrast
// against the photo changes with the page.
const PhotoCard: FC<PhotoCardProps> = ({ src }) => (
  <div className='relative'>
    <img src={src} alt='' />
    <Chip color='neutral'>Featured</Chip>
  </div>
);
<PhotoCard src='/larder/ada.jpg' />; // a dark Chip in light mode, a light one in dark
```
