---
description:
  'className is exposed on the root and merged with cn(), last-wins; the parent owns placement and
  the child owns its interior'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/class-name.md -->

# The className Prop

A component that renders a root element accepts `className`, merges it onto that root with `cn()`,
and places the caller's value **last** so it wins. `cn()` is `twMerge(clsx(...))`, declared in
`ui/base/src/lib/class-names.ts` and imported from `@ui/base/lib`; it resolves competing utilities
from one family by position, where string concatenation emits both and leaves the outcome to
stylesheet order.

```tsx
// Correct: the component's own classes first, the caller's last, so a conflict resolves in the
// caller's favor.
const Skeleton: FC<ComponentProps<'div'>> = props => (
  <div
    {...props}
    className={cn('animate-pulse rounded-md bg-accent', props.className)}
    data-slot='skeleton'
  />
);

// Disallowed: both classes ship, and the winner depends on stylesheet order rather than on the
// call site.
const Skeleton: FC<ComponentProps<'div'>> = props => (
  <div
    {...props}
    className={`animate-pulse rounded-md bg-accent ${props.className ?? ''}`}
    data-slot='skeleton'
  />
);
```

- **Accepting the caller's classes is house-wide and unconditional.**
- **A component never filters the caller's classes, strips or parses them, accepts them only in some
  modes, or decides which of them reach the DOM.** Only **where** they sit in the merge is the
  component's to decide, and last-wins is the default.
- **A variant function's result takes the place of the literal, and the caller's value still goes
  last.**
- **`ComponentProps<'div'>` already declares the prop, so exposing it is leaving it in the rest and
  merging it after the spread as `props.className`**, per
  `docs/wiki/practices/code-quality/react/root-props.md` and
  `.rule-library/code-quality/spread-order.md`.

```tsx
const NoticeVariants = cva('rounded-md border text-sm', {
  variants: { density: { comfortable: 'px-3 py-2', compact: 'px-2 py-1' } },
});

interface NoticeProps extends ComponentProps<'div'> {
  readonly density: 'comfortable' | 'compact';
}

// Correct: the variant's classes first, the caller's last, so a caller's `col-span-2` or `w-full`
// lands.
const Notice: FC<NoticeProps> = ({ density, ...props }) => (
  <div {...props} className={cn(NoticeVariants({ density }), props.className)} />
);

// Disallowed: the variant's classes follow the caller's, so the variant overrides every competing
// class the caller passed.
const Notice: FC<NoticeProps> = ({ density, ...props }) => (
  <div {...props} className={cn(props.className, NoticeVariants({ density }))} />
);
```

## The Parent Owns Placement, the Child Owns Its Interior

- **The parent owns width, grid and flex placement, alignment and stacking order.**
- **The child owns padding, typography, color, internal spacing and every descendant.**
- **The space between siblings is the gap on the container that holds them**, and what a margin is
  still for is `docs/wiki/practices/ui/styling/spacing.md`.
- **A margin a component sets on itself to space against its neighbors is disallowed**, because it
  also breaks `docs/wiki/practices/code-quality/react/component-awareness.md`.
- **Reaching past the root is out** on either side of that line: a `classNames={{ body, header }}`
  grab bag, an arbitrary variant selecting a descendant (`[&_h2]:text-lg`), a `className` threaded
  down to an interior node.
- **A caller needing a different interior asks for a variant component or a slot**, per
  `docs/wiki/practices/code-quality/react/composition.md`.
- Nothing enforces the line, and review catches it.
- **Never type the line with a `placementClassName` prop or a branded class string.**

```tsx
// Correct: where the card sits and how wide it is are the grid's business, not the card's.
<ItemCard className='col-span-2 w-full' item={item} />;

// Disallowed: padding, type scale and color are the card's interior. Every later change to the
// card now has to find the call sites that fought it.
<ItemCard className='p-8 text-lg text-muted-foreground' item={item} />;
```

## Precedence Is a Component Design Decision

- **The caller wins by default.**
- **A component may place a specific group of its own classes after `className` only when those
  classes are load-bearing**: they encode a contract the component exists to guarantee, or derive
  from its props.
- **A class earns the trailing position only where overriding it would break the component rather
  than restyle it.** One test decides it: would overriding the class produce a **broken** component,
  or a **differently-styled** one? Only broken earns the trailing position.
- **Padding, type scale and color never qualify for the trailing position**, and stay in the
  caller-last merge.

```tsx
// Correct: nothing the skeleton brings is load-bearing, so the caller's value goes last and wins.
<div className={cn('animate-pulse rounded-md bg-accent', className)} />;

// Disallowed: a caller overriding the padding and the type scale gets a differently-styled card
// rather than a broken one, so neither group has any claim on the trailing position.
<div className={cn('rounded-lg border', className, 'p-8 text-lg')} />;
```

The position a class ends up in is the whole claim the component makes about it:

```tsx
// Correct: everything ahead of `className` is a default, so a caller passing a competing utility
// takes it over.
cn(DefaultClasses, className);

// Correct: the trailing group is what the component guarantees, so it survives whatever the caller
// passes.
cn(DefaultClasses, className, GuaranteedClasses);

// Disallowed: the whole class list follows `className`, so the component has stopped accepting the
// prop while still declaring it.
cn(className, DefaultClasses, GuaranteedClasses);
```

A live region announcing session state is a load-bearing case: `sr-only` is what the region is, not
how it looks.

```tsx
interface SessionAnnouncerProps extends ComponentProps<'div'> {
  readonly room: Room;
}

// Correct: `sr-only` follows `className` because a caller who made the region visible would render
// the announcement a second time on screen and stop it being screen-reader-only — a broken
// component, not a restyled one.
const SessionAnnouncer: FC<SessionAnnouncerProps> = ({ room, ...props }) => (
  <div
    {...props}
    aria-live='polite'
    className={cn('text-sm', props.className, 'sr-only')}
    role='status'
  >
    {`Your session in ${room.name} is starting.`}
  </div>
);

// Disallowed: `sr-only` sits ahead of `className`, so a caller passing `not-sr-only` puts the
// announcement on screen and the component stops being the thing it exists to be.
const SessionAnnouncer: FC<SessionAnnouncerProps> = ({ room, ...props }) => (
  <div
    {...props}
    aria-live='polite'
    className={cn('text-sm sr-only', props.className)}
    role='status'
  >
    {`Your session in ${room.name} is starting.`}
  </div>
);
```

- **A layout module whose guarantee is scroll containment places its overflow classes after
  `className`** for the same reason: one region scrolls and every other clips.

These constraints keep the exception from becoming a loophole:

- **Only the conflict groups that are actually load-bearing go last.**
- **Layout, sizing and spacing classes stay ahead of `className`**, so a caller can still place and
  widen the component and change how it grows.
- **A component never inverts its whole class list.**
- **Document the reason where the ordering happens.** The reason is written once, in JSDoc, wherever
  the trailing class is composed, whether on a shared helper or a per-component constant. One
  reachable statement of the reason per composition site is the requirement.
- **The exception orders the caller's classes and never filters them.** The caller's classes are
  never stripped or parsed out, so the losing class stays visible in the DOM and no hand-written
  Tailwind matcher can fail open.

The exception adds no prop and changes no type: the component only decides where one group of its
own classes sits in the merge.

Classes from a styling prop the caller passed follow `className` as well, because the caller asked
for them: `docs/wiki/practices/ui/styling/appearance/precedence.md` governs that second case.

## This Is Not a Wire

`docs/wiki/practices/code-quality/react/component-independence.md` removes props that plumb data or
callbacks between components. `className` on the root is the one bounded channel for presentation
control, which only the parent laying the component out can supply.

- **A `className` threaded two levels down to reach an interior node is a wire**, and is disallowed
  under both rules.

## Applying the Convention

- **Converting an existing component exposes `className` on its root and merges it with `cn()`.**

How a long class list is split across `cn()` arguments is
`docs/wiki/practices/code-quality/style/strings.md`.
