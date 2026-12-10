<!-- Rule-sync: 0d6042c0f52d -->

# The className Prop

This page sets the one channel a parent has for controlling how a child looks, and where that
channel stops.

## Content

A component that renders into someone else's layout faces a problem it cannot solve alone: it does
not know where it is. Column span, width and alignment are facts about the surrounding grid, and the
only party holding them is the parent. Left with no channel for those facts, a component grows props
for them one at a time, such as `isFullWidth` and `columnSpan`, until its API is half layout
parameters and every one of them is a wire.

`className` is the channel that keeps those layout props from accumulating. It is one prop, on the
root, merged with `cn()` so the caller's value wins, and it carries anything the parent needs to say
about placement. It is bounded on purpose: every class the caller passes is emitted, house-wide and
unconditionally, so nothing a caller writes disappears. The boundary between placement and interior
is held by review rather than by types, because no type can tell `w-full` from `p-8`.

### What Belongs Here

This page sets how `className` is exposed on the root and merged with `cn()`, the last-wins default
and the narrow case for overriding it, and the boundary between what a parent may style and what
belongs to the child.

### What Does Not

Three neighboring subjects have pages of their own:

- **Where a component's props interface comes from**: [Root Props](./root-props.md)
- **How a long class list is split across `cn()` arguments**: [Strings](../style/strings.md)
- **How data and callbacks flow between components**:
  [Component Independence](./component-independence.md)

## Expose It on the Root and Merge It Last

A component that renders a root element accepts `className`, merges it onto that root with `cn()`,
and places the caller's value last so it wins:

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

`cn()` is `twMerge(clsx(...))`, declared in `ui/base/src/lib/class-names.ts` and imported from
`@ui/base/lib`. The `twMerge` half is what makes last-wins mean anything: tailwind-merge knows which
utilities belong to the same family and drops the earlier one, so `cn('p-4', 'p-8')` yields `p-8`.
Plain concatenation emits both classes and hands the outcome to whichever rule the generated
stylesheet happens to order last, which the caller cannot see or control.

Two claims sit inside that merge, and only one of them is absolute. **Acceptance is house-wide and
unconditional**: `cn()` emits whatever the parent passes, so a component does not filter the
caller's classes, does not strip or parse them, does not accept them only in certain modes, and does
not decide which ones reach the DOM. This acceptance matches the tailwind-merge norm.

**Precedence is the component's to decide**, and last-wins is its default rather than its law. The
case for the exception, and the three constraints that keep it narrow, are in
[Precedence Is a Design Decision, Not a Law](#precedence-is-a-design-decision-not-a-law); none of it
weakens the first claim.

Acceptance and precedence both hold unchanged when the component's own classes come from a variant
function. The function's result takes the place of the literal, and the caller's value still goes
last:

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

Exposing the prop at all follows from [Root Props](./root-props.md): `ComponentProps<'div'>` already
declares `className`, so the remaining work is leaving it in the rest and merging it after the
spread as `props.className`, since `className` also reaches the root and a prop taken out of the
object says the child never receives it, as [Spread Order](../spread-order.md) argues.

## The Parent Owns Placement, the Child Owns Its Interior

Width, grid and flex placement, alignment and stacking order belong to the parent, because they
describe the parent's layout. Padding, typography, color, internal spacing and every descendant
belong to the child, because they describe the component itself. The space between a child and its
siblings belongs to neither: it is the gap on the container that holds them, because a margin the
parent passes through `className` lands on one child of that container and is a margin between
siblings, which [Spacing](../../ui/styling/spacing.md) disallows and which also says what a margin
is still for. A margin a component sets on itself to space against its neighbors breaks
[Component Awareness](./component-awareness.md) as well, because it assumes what sits beside the
component.

```tsx
// Correct: where the card sits and how wide it is are the grid's business, not the card's.
<ItemCard className='col-span-2 w-full' item={item} />;

// Disallowed: padding, type scale and color are the card's interior. Every later change to the
// card now has to find the call sites that fought it.
<ItemCard className='p-8 text-lg text-muted-foreground' item={item} />;
```

The reason interior classes are disallowed is not aesthetic. A call site that overrides the card's
interior has forked the card without saying so: the component's own future changes now have to be
checked against every site that fought them, and the fork is invisible from inside the component. A
caller that genuinely needs different interior treatment is asking for a **variant**, and the answer
is a variant component or a slot. [Composition](./composition.md) covers both.

Reaching **past** the root is out regardless of which side of the placement line it falls on. A
`classNames={{ body, header }}` grab bag hands the caller a key for every internal node and freezes
the internal structure as public API. An arbitrary variant selecting a descendant, `[&_h2]:text-lg`,
does the same thing without even naming what it depends on. A `className` threaded down two levels
to reach an interior node is the same fork spelled differently.

```tsx
// Correct: the caller reaches the card's root and nothing past it.
<ItemCard className='col-span-2' item={item} />;

// Disallowed: a key per internal node, so the card's internal structure is now public API.
<ItemCard classNames={{ body: 'p-8', header: 'text-lg' }} item={item} />;

// Disallowed: an arbitrary variant selects a descendant without naming what it depends on.
<ItemCard className='col-span-2 [&_h2]:text-lg' item={item} />;
```

The boundary is **convention, caught in review, and deliberately not enforced through types**. That
is a considered trade: `cn()` merges whatever arrives, no type distinguishes a placement utility
from an interior one, and the machinery that could tell them apart (a `placementClassName` prop, a
branded class string, a lint rule parsing Tailwind families) costs more than the review it would
replace. The line is stated so a reviewer can point at it.

## Precedence Is a Design Decision, Not a Law

Last-wins is the right default and remains the overwhelming majority case: a component's own classes
are guesses about how it will be used, and the parent laying it out knows more than the guess does.
What the default assumes is that everything a component brings is a preference. That assumption is
usually right and occasionally false.

Some classes are not preferences. They encode the contract the component exists to guarantee, or
they derive from its props, and a caller who overrides one has not customized the component: they
have broken it. Placing that group **after** `className` is what stops a merge order from quietly
retracting a guarantee the component was built to make.

The test is what the override produces. A **broken** component earns the trailing position; a
**differently-styled** one never does. Aesthetics fail the test by construction: padding, type scale
and color are exactly the classes
[The Parent Owns Placement, the Child Owns Its Interior](#the-parent-owns-placement-the-child-owns-its-interior)
hands to the caller, and a component that puts them last has decided its own taste outranks the call
site's knowledge of the page.

```tsx
// Correct: nothing the card brings is load-bearing, so the caller's value goes last and wins.
<div className={cn('rounded-lg border p-8 text-lg', className)} />;

// Disallowed: overriding the padding or the type scale yields a differently-styled card rather
// than a broken one, so neither group has any claim on the trailing position.
<div className={cn('rounded-lg border', className, 'p-8 text-lg')} />;
```

The exception is a single difference in merge order, and that position is the whole claim a
component makes about a class: ahead of `className` it is a default the caller may take over, behind
it a guarantee the caller cannot.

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

A live region announcing session state is one such case. `sr-only` is not how the region looks; it
is what the region is, and the announcement is written to be heard exactly once.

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

A caller passing `text-base` gets it, because the type scale is a preference the announcer has no
stake in. A caller passing `not-sr-only` does not: tailwind-merge resolves the two against each
other as one family, the trailing value wins, and the component's entire reason for existing is that
the text reaches a screen reader and nowhere else.

A layout module whose guarantee is scroll containment (one region scrolls and every other region
clips) is another case. Its components place their overflow classes after `className`, because a
caller who overrides them gets two scroll containers competing on one axis rather than a
differently-styled page.

The exception does not reopen the typed boundary. It moves one group of classes within a merge; it
adds no prop, brands no string, and asks no type to distinguish `w-full` from `p-8`. The reason
against typing the placement line, given under
[The Parent Owns Placement, the Child Owns Its Interior](#the-parent-owns-placement-the-child-owns-its-interior),
is untouched, and it is the same reason the exception is stated as a design decision a reviewer
reads rather than as machinery.

Three constraints keep the exception from becoming a general license to reorder, and each is what
separates a real guarantee from a component that merely prefers its own classes:

1. **The Trailing Group Stays Narrow**: only the conflict groups that are actually load-bearing go
   last
2. **The Reason Is Documented Where the Ordering Happens**: the trailing class carries its reason in
   JSDoc at the site that composes it
3. **The Exception Orders and Never Filters**: the caller's class is never removed

### The Trailing Group Stays Narrow

Only the conflict groups that are actually load-bearing go last. A component hands its layout,
sizing and spacing classes to the merge ahead of `className` and lets only the guaranteed group
follow, so a caller can still widen it, re-order it in a row, or change how it grows (everything
except the one property the guarantee depends on). A component that inverts its whole class list has
not applied the exception; it has stopped accepting `className` and kept the prop.

### The Reason Is Documented Where the Ordering Happens

The reason is written once, in JSDoc, wherever the trailing class is composed. This constraint is
what pays for the exception. An override that silently does nothing is the worst outcome available:
the caller writes a class, sees no change, and has no way to tell a deliberate component decision
from a Tailwind mistake of their own. What ends that dead end is a documented reason the caller can
reach from the composition site. Whether that JSDoc sits on a shared helper several components
compose through or on a per-component constant is an implementation choice this rule does not
legislate: one reachable statement of the reason per composition site is the requirement, and a
helper serving several components satisfies it as squarely as a copy on each of them would.

### The Exception Orders and Never Filters

The caller's class is never removed. Ordering is deterministic, is resolved by tailwind-merge's
documented family behavior, and leaves the losing class in the DOM where anyone inspecting the
element sees both and can work out what happened. Filtering would mean hand-parsing Tailwind, and
Tailwind is not a syntax anyone hand-parses correctly: variants (`md:overflow-auto`), arbitrary
values (`overflow-[clip]`) and important modifiers each hand the matcher a shape nobody anticipated,
and a class matcher that fails open fails by discarding the caller's input without saying so.
Ordering has no such failure mode: an unanticipated shape merges as it always would.

### Classes From a Prop the Caller Passed Follow `className` Too

Classes from a styling prop the caller passed also follow `className`, though overriding them would
break nothing: the caller asked for them, so a default is the only thing `className` beats.
[Precedence](../../ui/styling/appearance/precedence.md) governs that second case.

## This Is Not a Wire

[Component Independence](./component-independence.md) exists to remove props that plumb one
component to another, and this page prescribes a prop whose entire purpose is for a parent to reach
into a child. Read side by side, the pair looks like a contradiction. It is not, and the reason is
worth stating precisely, because a reader who resolves it the wrong way will delete `className` from
a component in the name of independence.

Component independence and this page govern different things, and presentation control flows in the
opposite direction from data:

- **Component independence governs data and behavior.** A component obtains what it renders and owns
  what it does, so a prop that exists only to relay a value or a callback comes out. A child that
  needs data can go and get it; a parent holding it on the child's behalf is plumbing.
- **This rule governs presentation control.** A component genuinely cannot obtain its own placement.
  Only the parent laying it out knows where it goes, so the parent has to be able to say where, and
  `className` is the one prop through which it says it.

Confining placement to that single channel is what keeps the child's API from accumulating layout
props, each of which really would be a wire. So `className` on the root is not a wire. A `className`
threaded two levels down to reach an interior node is one, and it is disallowed under both rules.

## Applying the Convention

This governs new components and deliberate restructures. It does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it. Do not sweep existing components as a side effect of unrelated
work; when a component's props or root element are already being rewritten, expose and merge
`className` as part of that change.
