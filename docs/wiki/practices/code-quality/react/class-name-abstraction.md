<!-- Rule-sync: 846fd1d37eb2 -->

# Class Name Abstractions

This page sets what a class list becomes once it leaves the markup, and places that choice after the
prior question of whether the list should leave at all.

## Content

A class list pulled out of markup is a value, and two questions decide what to do with it: how many
modules read it, and what kind of element each of them puts it on.

Most class lists answer neither, because most never leave the JSX. Whether a class list leaves the
JSX is settled first, and elsewhere:
[Class Lists](../style/commenting/jsdoc/extraction/class-lists.md) governs extraction, and its bar
is deliberately high — a class list leaves the markup only when it carries context a reader cannot
obtain from the code and that matters enough to be worth carrying. A long list is not a reason for a
JSDoc block — past what `cn()` grouping can keep legible it earns a named group with no block, and
nothing more. A name that would read tidily is not a reason either. This page picks up after the
Class Lists page has already answered yes, and decides what the survivors become.

### What Belongs Here

This page decides which abstraction a class list takes once extraction is settled, a component or a
constant, and where each one lives.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                                   | It goes here instead                                               |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Whether a class list is extracted at all, and how much of it comes with it | [Class Lists](../style/commenting/jsdoc/extraction/class-lists.md) |
| How `className` is exposed and merged                                      | [The className Prop](./class-name.md)                              |
| How a long class list is split across `cn()`                               | [Strings](../style/strings.md)                                     |

## A Component When Several Modules Share One Element

Both conditions have to hold before the component form is required:

- The class list is read by **more than one module**.
- Every use applies it to the **same general element type** — every one a `span`, every one a `div`.

Where both hold, a constant is an abstraction that stopped halfway. It names the characters and
leaves the element rebuilt at each call site, so the tag, its `aria-hidden`, its `data-slot` and its
`cn()` merge are duplicated everywhere and drift independently.

```tsx
// Disallowed: four modules import the constant and each rebuilds the same span around it. The
// classes are shared and the element is not, so a change to the box means editing four files.
export const MarkerBoxClasses = 'relative z-10 flex size-7.5 flex-none items-center justify-center';

export const GoalSetMarker: FC<Omit<ComponentProps<'span'>, 'children'>> = ({
  className,
  ...props
}) => (
  <span
    {...props}
    aria-hidden
    className={cn(MarkerBoxClasses, className)}
    data-slot='goal-set-marker'
  >
    <span className='size-2 rounded-full bg-primary' />
  </span>
);
```

```tsx
// Correct: the element owns its own classes, so a call site supplies only what differs — the slot
// it identifies as, and the shape it draws inside.
interface MarkerProps extends Omit<ComponentProps<'span'>, 'data-slot'> {
  readonly kind: TimelineMomentKind;
}

const MarkerSlots: Record<TimelineMomentKind, string> = {
  [TimelineMomentKind.FirstSession]: 'session-marker',
  [TimelineMomentKind.GoalReached]: 'goal-reached-marker',
  [TimelineMomentKind.GoalSet]: 'goal-set-marker',
  [TimelineMomentKind.GrowthRecap]: 'observed-marker',
  [TimelineMomentKind.SessionMilestone]: 'session-marker',
  [TimelineMomentKind.ThemeEmerged]: 'observed-marker',
};

export const Marker: FC<MarkerProps> = ({ children, kind, ...props }) => (
  <span
    {...props}
    aria-hidden
    className={cn(
      'relative z-10 flex size-7.5 flex-none items-center justify-center',
      props.className,
    )}
    data-slot={MarkerSlots[kind]}
  >
    {children}
  </span>
);

export const GoalSetMarker: FC<Omit<MarkerProps, 'children' | 'kind'>> = props => (
  <Marker {...props} kind={TimelineMomentKind.GoalSet}>
    <span className='size-2 rounded-full bg-primary' />
  </Marker>
);
```

The classes go **inline in the component**, not into a constant the component then reads. A constant
beside its only consumer is a second name for one value, and the component is already the name.

Keying `data-slot` through a `Record` over the union keeps the identifier a compile-time fact: a
kind added later fails to compile at the record rather than rendering a marker nothing can query.

### The Threshold Is Noticeable Duplication, Not Any Repetition

Three elements sharing `flex items-center gap-2` are not a component waiting to happen. That list is
short, readable where it sits, and cheaper repeated than indirected — a component would cost an
import, a file and a name, and would buy a reader nothing they could not already see.

What earns the component is a list long or particular enough that a reader comparing two call sites
could not tell at a glance whether they match, and an element carrying decisions beyond the classes:
the accessibility attributes, the slot identifier, the merge order.

## Styles Are Shared Through Components, Never Through Exported Constants

Two conditions decide when the component is required: more than one module reads the class list, and
every use puts it on the same element type. They leave one case open: two modules wanting the same
treatment on different elements. A class list read by more than one module is still never shared as
an exported constant. A module of class strings has no owner and no surface, so every importer
composes the strings its own way — one merges `className` first, one adds a hover the others lack —
and the treatment drifts with nothing to report it. The shared thing is the component that applies
the treatment, so the classes, the element and the merge each have one definition.

The one exception is a treatment no single element owns, such as a focus ring or a press state that
any control wears. There is no element to turn it into a component of, and a component per control
would repeat it. A reusable UI package declares it in a style module, which gives it an owner and a
surface; [Style Modules](../../monorepo/structure/packages/ui/style-modules.md) argues why.

```tsx
// Both halves share one quiet treatment between two modules that render different elements, and
// both modules take the props below.
// features/notices/DismissNotice.tsx
interface DismissNoticeProps {
  readonly className?: string;
  readonly onDismiss: () => void;
}

// features/onboarding/MaybeLaterLink.tsx
interface MaybeLaterLinkProps {
  readonly className?: string;
  readonly href: string;
}

// Disallowed: the treatment is a string of classes, so each module rebuilds its own element around
// it and merges it its own way — one lets the caller override, the other does not.
// ui/action-classes.ts
export const QuietActionClasses = 'inline-flex items-center rounded-md bg-muted px-2';

// features/notices/DismissNotice.tsx
import { QuietActionClasses } from '~/ui/action-classes';

export const DismissNotice: FC<DismissNoticeProps> = ({ className, onDismiss }) => (
  <button className={cn(QuietActionClasses, className)} onClick={onDismiss} type='button'>
    Dismiss
  </button>
);

// features/onboarding/MaybeLaterLink.tsx
import { QuietActionClasses } from '~/ui/action-classes';

export const MaybeLaterLink: FC<MaybeLaterLinkProps> = ({ className, href }) => (
  <a className={cn(className, QuietActionClasses)} href={href}>
    Maybe later
  </a>
);

// Correct: the treatment is a component that owns the classes and the merge, and the caller
// chooses the element with `asChild`.
// ui/QuietAction.tsx
import { Slot } from '@radix-ui/react-slot';

interface QuietActionProps extends ComponentProps<'button'> {
  readonly asChild?: boolean;
}

export const QuietAction: FC<QuietActionProps> = ({ asChild = false, ...props }) => {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      {...props}
      className={cn('inline-flex items-center rounded-md bg-muted px-2', props.className)}
    />
  );
};

// features/notices/DismissNotice.tsx
import { QuietAction } from '~/ui/QuietAction';

export const DismissNotice: FC<DismissNoticeProps> = ({ className, onDismiss }) => (
  <QuietAction className={className} onClick={onDismiss} type='button'>
    Dismiss
  </QuietAction>
);

// features/onboarding/MaybeLaterLink.tsx
import { QuietAction } from '~/ui/QuietAction';

export const MaybeLaterLink: FC<MaybeLaterLinkProps> = ({ className, href }) => (
  <QuietAction asChild className={className}>
    <a href={href}>Maybe later</a>
  </QuietAction>
);
```

## A Constant Survives Only Where There Is No Element to Own

Sharing decides whether the component form is **required**. It does not decide whether it is
**preferred**, and at a single call site the component is still the better home — because what is
being placed is an explanation, and an explanation about how an element behaves belongs on the
element rather than on a string the element happens to read.

The surviving constant is therefore narrower than "one module, one use". It is the case where there
is no element to own at all: the decision applies to markup this file does not render, so there is
nothing here to wrap.

Where this file renders the element, the explanation goes on the component that renders it:

```tsx
interface FileTileProps {
  readonly children: ReactNode;
}

// Disallowed: this file renders the tile, so the decision belongs on the component. The constant
// names the characters and leaves the element behind, which is the half the explanation is about.
/**
 * Defines the floor height of a file tile.
 *
 * The tile's controls swap as the upload progresses — the progress bar gives way to a shorter
 * action row — and without the floor the tile shrinks mid-upload and every tile beneath it jumps,
 * so the remove control a user is reaching for slides out from under the pointer.
 */
const FileTileMinHeight = 'min-h-8';

const FileTile: FC<FileTileProps> = ({ children }) => (
  <div className={cn('flex items-center gap-2 rounded-md border px-2', FileTileMinHeight)}>
    {children}
  </div>
);

// Correct: the explanation sits on the component that renders the tile, so it describes the
// element whose behavior it is about, and the floor stays inline beside the classes it joins.
/**
 * Renders one uploaded file as a tile.
 *
 * The tile holds a floor height because its controls swap as the upload progresses — the progress
 * bar gives way to a shorter action row — and without the floor the tile shrinks mid-upload and
 * every tile beneath it jumps, so the remove control a user is reaching for slides out from under
 * the pointer.
 */
const FileTile: FC<FileTileProps> = ({ children }) => (
  <div className='flex min-h-8 items-center gap-2 rounded-md border px-2'>{children}</div>
);
```

Where the element is owned by another module and this file only configures it, there is nothing to
wrap, and the constant is the right form:

```tsx
// @ui/base/components/dialog/Dialog.tsx — invented, declared here for the example.
export interface DialogProps {
  readonly children?: ReactNode;
  readonly className?: string;
}

export const Dialog: FC<DialogProps> = ({ children, className }) => {
  /* ... */
};

// features/sittings/DiscardSittingDialog.tsx
import { Dialog, type DialogProps } from '@ui/base/components/dialog';

// Correct: `Dialog` is owned by another module and this file only configures it, so there is no
// element here to wrap, and the constant carries the explanation.
/**
 * Defines the stacking layer the discard confirmation is raised to while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay — so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialogLayer = 'z-[60]';

export const DiscardSittingDialog: FC<DiscardSittingDialogProps> = ({ onConfirm }) => (
  <Dialog className={LiveSittingDialogLayer}>{/* ... */}</Dialog>
);

// Disallowed: a wrapper whose only job is to pass one class to an element another module owns is
// an indirection rather than an owner, and the explanation now sits on a component that renders
// nothing of its own.
/**
 * Renders a dialog raised above the capture surface's stop control while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay — so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialog: FC<DialogProps> = props => <Dialog {...props} className='z-[60]' />;

export const DiscardSittingDialog: FC<DiscardSittingDialogProps> = ({ onConfirm }) => (
  <LiveSittingDialog>{/* ... */}</LiveSittingDialog>
);
```

The extraction bar in [Class Lists](../style/commenting/jsdoc/extraction/class-lists.md) is what
decides whether the constant exists at all, and the ordering matters: a class list with no such
context never becomes a documented constant, and becomes an undocumented one in exactly one case — a
group named out of a list too long for `cn()` grouping to keep legible, which the Class Lists page
admits under _A Very Long List May Be Named by Group_ and which is the only class-list constant that
carries no block. This page is reached only after the Class Lists page has answered yes, so "should
this be a component or a constant?" is never the first question. The first question is whether
anything leaves the markup — and the Class Lists page also decides how much of the list comes with
it, which is the class being documented and nothing else.

## A Class List Never Lives in a types.ts

A `types.ts` holds types. A class list is a `string`, so a module named for types that exports one
misfiles it, and a reader looking for the value has no reason to open that file.

```text
Disallowed: a value exported from the module that holds the module's types.
  components/markers/types.ts        -> export const MarkerBoxClasses = '...'

Correct, where the constant genuinely stays a constant:
  components/markers/constants.ts    -> export const MarkerBoxClasses = '...'

Correct, where several modules put the class list on one element type:
  components/markers/Marker.tsx      -> the classes live inside the component
```

`constants.ts` is the fallback rather than the destination. Reaching for it is the signal to check
the two conditions that require a component first: a class list shared across modules on one element
type belongs in a component, and the constants module is right only for a value that genuinely is
not one — a duration, a breakpoint, a threshold.

## Why the Component Wins

A named constant abstracts the **characters** and leaves the **element** duplicated, which is the
half carrying the accessibility attributes, the slot identifier and the merge order. Every call site
re-derives that half, and each is free to get it slightly wrong: one forgets `aria-hidden`, another
merges `className` first so the caller can no longer override, a third invents a slot name nothing
queries.

A component abstracts both halves at once. The call site supplies only what actually differs, so the
shared decisions have one definition and one place to change. That is also why the constant form
reads as finished when it is not: it removes the visible duplication — the long string — and leaves
the invisible duplication, which is the part that actually breaks.

## Applying the Convention

This governs new class lists and deliberate restructures. It does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it. Do not sweep existing constants into components as a
side effect of unrelated work; when a class list is already being extracted, moved or rewritten,
apply the two questions then.
