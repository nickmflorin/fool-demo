<!-- Rule-sync: ce837454d987 -->

# Colors

This page argues that a color is a palette of purpose roles declared once in the theme, that light
and dark are resolved in the tokens that palette names, and that a component names its color with an
attribute and never writes a color class, so that a rebrand, a new mode or a new status changes the
theme and no component.

A **color** here is one of a closed set of named palettes — the brand color, the page's gray, a
status tone — that a control can wear. A **role** is one job a color does on a control: the fill
behind it, the text drawn on that fill, the outline. A **look** is what a variant paints from the
roles, and it is another page's subject. This page owns the color side of that line: what a color
declares, where, and what a component may say about it.

## A Color Is a Palette of Purpose Roles

A color is not a single value. A control in one color needs a background, the text that reads on
that background, a tint, the text that reads on that tint, an edge and a focus ring, and no one of
those follows from another. The error tone's text on the page is a dark step, its text on its own
solid fill is white, and its tint is a low-opacity wash of the fill, so naming "the error color"
gives a look nothing it can paint with.

So each color declares its own value for a fixed set of roles, and each role is named for the job it
does rather than for a step on a scale:

| Role      | The job                                                   |
| --------- | --------------------------------------------------------- |
| `fill`    | An opaque background                                      |
| `on-fill` | Text and icons drawn on the `fill`                        |
| `text`    | Text and icons drawn on the page or on a `wash`           |
| `edge`    | The outline                                               |
| `wash`    | A translucent tint behind `text`, transparent until hover |
| `tint`    | A background behind `text` that shows at rest             |
| `ring`    | The focus ring                                            |

`wash` and `tint` are two roles because they do two jobs: a wash is transparent at rest and shows
only once the control is hovered, which is what an outlined or ghost look wants, and a tint is the
background a soft look shows before anything happens, so it is never transparent.

`fill`, `text`, `edge`, `wash` and `tint` each take a `-hover` and an `-active` form, which are the
form while the control is hovered and the form while it is held down. A role may also take a
`-disabled` form, which a color may declare and a look reads only through a fallback to the resting
role, so a color that declares none renders its resting role while disabled. Because the looks read
the disabled forms, a color gains a disabled value in its own block alone, with no look edited. A
role's name is the name of its CSS variable less the `--role-` prefix, so `fill-active` is
`--role-fill-active`.

Naming the roles for their jobs is what lets colors differ in structure and not only in value.
Nothing assumes that one color fills a role the way another does: the error color's `fill` is the
error tone's vivid step, the brand color's is the brand token itself, white's is white, and the
brand color's `wash` under the pointer is the brand token at a low opacity where a status color's is
its subtle step. A scale name would have forced them all through one ladder of steps, and a color
whose role does not sit on the ladder would have been wedged into it.

The role set is closed at seven. Judging a rendered control may change the values a color declares
or add a state form a color declares, never a role: a role added for one control is one more thing
every color must answer for and every look must decide whether to read.

```css
/* Correct: `success` declares its own value for each role, named for its job. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-on-fill: var(--success-on-vivid);
  --role-text: var(--success-strong);
  --role-edge: var(--success-muted);
  --role-wash: transparent;
  --role-tint: var(--success-subtle);
  --role-ring: var(--success-muted);
}

/* Disallowed: the variables are steps of a scale, so a look cannot tell which one is the fill and
   which is the text on it. */
[data-color='success'] {
  --success-500: oklch(0.55 0.1 145);
  --success-100: oklch(0.95 0.03 145);
}
```

## A Color Declares Only What Differs

Each state's form of a role falls back to the form before it: `-active` to `-hover`, and `-hover` to
the resting role. A color therefore declares the resting roles — all seven — and a state's form only
where it differs from the one before it.

The fallback is what makes an absent form safe, and it is also how a color opts out of a change. A
color that declares no `fill-hover` keeps its resting fill while hovered, so hovering it changes
nothing; that is a decision the color makes by declaring nothing, and it needs no flag. White does
this for its edge: it declares no `edge-hover`, so a white outline does not change on hover.

The reason the fallback exists is a property of CSS custom properties. A variable set nowhere is not
"no change" but an invalid value: a declaration that reads it with no fallback is invalid at
computed-value time, and the property drops to its initial value, so a background reading an
undeclared `--role-fill-active` becomes transparent. With the chain written into the looks that read
the roles, every property resolves to a value the color did declare.

The chain lives in the looks and not in the color's block. A block that restated the resting value
under each state's name would carry one value in several places, so a change to the resting fill
would leave the copies stale, and the block would no longer show which states the color actually
changes. Declaring only the difference keeps the block a record of what is distinctive about the
color.

```css
/* Correct: `success` changes its fill on hover and says nothing else, so held down it keeps the
   hover fill. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-fill-hover: color-mix(in oklab, var(--success-vivid) 90%, var(--foreground));
}

/* Disallowed: the hover value copied into the active form, so a change to the hover leaves a stale
   copy and the block no longer shows which forms differ. */
[data-color='success'] {
  --role-fill: var(--success-vivid);
  --role-fill-hover: color-mix(in oklab, var(--success-vivid) 90%, var(--foreground));
  --role-fill-active: color-mix(in oklab, var(--success-vivid) 90%, var(--foreground));
}
```

How a look chains the fallback, and which role it reads for which property in each state, is
[Variants and States](./variants-and-states.md).

## Light and Dark Resolve in the Tokens

A role block names the color's own tokens — `--success-vivid`, `--primary`, `--foreground` — and
those tokens are already redeclared per mode, under `:root` and `.dark`. A block is therefore
written once and flips with the mode, because the variables it names do. The theme is the one place
that knows what a color is in dark mode, so a mode is added, or a color's dark value changed, by
editing tokens and no component.

A block names these variables and not the `--color-*` names declared under `@theme inline`: whether
Tailwind emits those as runtime variables is not established, and a block that read one would depend
on the answer.

Where a role needs a different token in dark mode rather than a different value of one token, the
theme gains one token for that role, declared under both `:root` and `.dark`, and the block names
it. A token declared per mode is how a role differs by mode, and it is the only way a color adds a
token; a block never branches on the mode itself.

The component takes no part in any of this, and that is the reason a color class with a `dark:`
variant is disallowed. A `dark:` variant on a color in a component is a second declaration of what
the color is in dark mode, written where the theme cannot see it. It is correct on the day it is
written, and nothing reports the day the theme changes and the component does not.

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

The role blocks sit inside `@layer base`, one block per color. The layer is chosen for what it
leaves possible. Utilities outrank the base layer, so a caller who wants one instance to differ
overrides a single role with a class, `className='[--role-fill:var(--brand-gold)]'`, and the
component writes no inline style to make room for it. A block outside the layers would outrank that
class and leave the caller the inline style the design avoids.

Each block is written once, with the tokens it names doing the mode work, so the layer carries
exactly the palette and nothing a look decides.

```css
/* Correct: the block is in the base layer, where a caller's utility class can override a role. */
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

## A Component Names a Color and Never Paints One

A component that carries a color writes it as a `data-color` attribute, and a look reads the roles
the attribute selects. The component writes its choice and nothing it derives from the choice: no
color utility class for a status tone (`bg-error-vivid`), none for a step of a palette
(`text-amber-900`), and no record that maps a color to such classes.

Every class a component writes for a color is a copy of the palette in the component. Tailwind
generates only a class whose full name is written in the source, so a component that paints by class
writes one per color per property, and the copies drift: the theme changes a tone, a mode or a role,
and each component that spelled the old answer keeps it. A `data-color` attribute is the whole of
what the component knows, so the palette has one owner.

The status colors are members of the same set, with no second mechanism for them. A control that
deletes something and a message that reports an error are one color, `error`, read through the same
roles, so changing what error looks like changes both together.

A component that takes a `color` always writes `data-color`, its default where the caller named
none. Without the attribute a control inherits the palette of whichever element it sits in, which is
an accident that changes when it is moved. A child that should share its parent's palette — an icon
inside a Chip — sets no `data-color` of its own and inherits it deliberately.

A component writes the attribute through `colorAttributes`, which takes the color and the variant
and returns the `data-color` and `data-variant` pair to spread onto the root element. The looks read
that pair from stylesheet rules keyed on `[data-color]` and `[data-variant]`, so the component
states what it is and the stylesheet decides how it paints.

This governs the color a component carries. The page's own surface tokens, such as `bg-background`
and `text-foreground`, are not a color a component chooses, and are outside it.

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

The colors a component can name are the members of one enum, `Color`, and a component takes its
`color` prop from it. The set is closed: it holds every status tone beside the colors that report no
status, such as the brand color, the page's grays and white. A status is a member like the others
and not a parallel set, which is what lets a status and an action share a color. A compile-time
assertion beside the enum fails when a `Status` is not also a `Color`, so the two cannot drift
apart. Each member has one role block in the theme, keyed on its value.

Where the enum is declared, how a component's prop narrows it, and why no component declares a set
of its own is [Shared Definitions](./shared-definitions.md); this page asks only that the set exist
once. The argument for that is the same as for the palette: a component that declares its own
`'red' | 'amber' | 'green'` has named colors the theme holds no blocks for, so a value that
type-checks paints nothing.

A color the set lacks is added to the enum and to the theme together, as a member with its own role
block. It is never a one-off class in a component, since that is the mechanism the previous section
disallows.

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

The color stylesheets are written by hand and not generated from the enums, and nothing checks that
the two agree. The only relationship an assertion holds is that every status is a color; no check
reads a role block, a palette step or a variant rule against the enums. The author of a change is
therefore the check, and each enum member has a counterpart in the stylesheets that the same change
adds. The pairings are:

1. **A `Color` member**: its `[data-color]` block and the palette steps that block names
2. **A `ColorVariant` member**: its rule sets in the variants stylesheet
3. **A `BadgeVariant` surface member**: the variants stylesheet's rule sets of the same value
4. **A `ColorRole` member**: its `--role-*` property in each block and the declarations that read it

A missing counterpart fails without a message. A `data-color` value with no block sets no role of
its own, so the control renders in the palette of an ancestor that has one, or uncolored where none
does, and neither the compiler nor the browser reports it. That is the cost of hand-written files,
and it is why the pairings are listed here and not left to be rediscovered from a blank control.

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

### A Color Member Needs Its Block and Its Palette Steps

Every `Color` member has one `[data-color]` block in `roles.css`, and the block names tokens that
must exist for both modes. Where those tokens come from depends on the kind of color:

- **A status tone** declares `-vivid`, `-strong`, `-on-vivid`, `-muted` and `-subtle` in
  `status.css`, from one anchor, and its block reads each of them.
- **An accent hue** declares its anchor, and `-vivid`, `-strong` and `-on-vivid` under both `:root`
  and `.dark`, in `index.css`. Its block derives the muted and subtle forms from the `--alpha-muted`
  and `--alpha-subtle` steps `status.css` declares, so the hue needs no `-muted` or `-subtle` token
  of its own.
- **A color drawn from the page's tokens**, such as the brand color, the grays and white, names the
  tokens the theme already redeclares per mode, and adds none.

### A Variant Member Needs Its Rule Sets

Every `ColorVariant` member has its rule sets in `variants.css`: a resting rule and the hover and
active rules, each reading the roles through the fallback chain. A `BadgeVariant` surface member
shares its value with a `ColorVariant` member and reads those rule sets. The badge's `compact`
member is the exception, since its look is the text in the badge's color and nothing else, and its
rule sets sit in the badge stylesheet and not in `variants.css`.

### A Role Member Needs Its Property and Its Readers

A `ColorRole` member is a `--role-*` property that each `[data-color]` block declares and that a
rule set in `variants.css` reads. A role added to the enum alone has no value in any block, and a
role declared in the blocks alone is read by no look. This is also why the role set is closed: a
role added for one control is one more thing every color must answer for and every look must decide
whether to read.

## White Stands Against Neutral

Two members are easily mistaken for each other, and the difference is whether they follow the mode.
`neutral` is the page's foreground gray: dark in light mode and light in dark mode, for every action
that is not the primary one. `white` is white in both modes, for a control drawn over imagery or a
dark band, where the surface behind it does not follow the page's mode either.

`white` is therefore named for what it is. A color called `inverse` would be defined by what it is
not — the opposite of the page — and would have to mean something different in each mode, which is
the thing a role block, written once against fixed tokens, cannot express. `white` names one fixed
value, so its block is written once and never branches. `neutral` is the other half: the color that
reads against the page whatever mode the page is in.

The choice is made by what the control sits on. A control on the page wears `neutral`, or `muted`
when it should recede beside its neighbors, which also flips with the mode. A control on a surface
that does not change with the mode wears `white`. Using `neutral` on that surface ties the control's
contrast to a mode the surface ignores.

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

## What the Rule Costs

A caller who wants one instance to differ does not write a color class on the component. The
override is a role set on the element, as the base-layer section shows. That is more ceremony than
`className='bg-red-500'`, and it is deliberate: a one-off color class paints one property and leaves
the control's other roles in the old palette, so an overridden fill sits beside an `on-fill` chosen
for a different background.

A color needs a block before it can be used, so adding a member costs the enum entry and a block
that answers for every resting role. The cost is a handful of lines per color, paid once, against a
missing role found as a transparent background on a rendered control.

The rule rules out the shortcut of reading a tone straight from its tokens in a component. Reading
`--error-vivid` through a class is cheaper to write than a block, and it is the copy of the palette
this page exists to stop.

## How This Page Sits Beside the Others

This page governs what the theme's color blocks declare and what a component may say about a color.
[Variants and States](./variants-and-states.md) governs how a variant reads the roles, how a state
swaps them, and where the fallback chain is written, and this page stays on the color side of that
line. [Shared Definitions](./shared-definitions.md) governs where the color set's members are
declared.

The theme's blocks are also stylesheet text, and how stylesheet text is commented, structured and
formatted is the
[stylesheet comment rules](../../../code-quality/style/commenting/stylesheets/index.md). Those rules
govern how a block is commented and never what it declares; this page governs what it declares and
never how it is commented.
