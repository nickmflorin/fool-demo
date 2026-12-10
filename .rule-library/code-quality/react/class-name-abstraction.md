---
description:
  'What a class list pulled out of markup becomes: a component wherever there is an element to own,
  a documented constant only where there is none, a named group with no block only for a list too
  long to group, and never a constant other modules import'
paths:
  - '**/*.tsx'
  - '**/*.jsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/class-name-abstraction.md -->

# Class Name Abstractions

A class list pulled out of markup is a value, and two questions decide what it becomes: how many
modules read it, and what kind of element each puts it on.

Whether a class list leaves the JSX at all is settled first, by
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`: it leaves only
when it carries context a reader cannot obtain from the code. A long list is not a reason for a
block; past what `cn()` grouping keeps legible it earns a named group with no block, and nothing
more. This rule decides what the lists that do leave become.

## A Component When Several Modules Share One Element

The component form is required only when both conditions hold:

- **The class list is read by more than one module.**
- **Every use applies it to the same general element type**, every one a `span` or every one a
  `div`.
- **Where both hold, the classes go inline in the component with its `cn()` merge, never into a
  constant the component then reads.** A constant beside its only consumer is a second name for one
  value.
- **Key `data-slot` through a `Record` over the union**, so a kind added later fails to compile at
  the record.
- **The threshold is duplication a reader would notice.** Three elements sharing
  `flex items-center gap-2` stay as they are.

```tsx
// Disallowed: four modules import the constant and each rebuilds the same span around it. The
// classes are shared and the element is not, so a change to the box means editing four files.
export const MarkerBoxClasses = 'relative z-10 flex size-7.5 flex-none items-center justify-center';

export const GoalSetMarker: FC<Omit<ComponentProps<'span'>, 'children'>> = ({
  className,
  ...props
}) => (
  <span {...props} aria-hidden className={cn(MarkerBoxClasses, className)} data-slot='goal-set'>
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
```

## Styles Are Shared Through Components, Never Through Exported Constants

- **A class list read by more than one module is never shared as an exported constant**, whatever
  elements the modules render.
- **The modules share the component that applies the treatment**, so the classes, the element and
  the merge have one definition.
- **The one exception is a treatment no single element owns**, such as a focus ring or a press state
  that any control wears. A reusable UI package declares it in a style module, per
  `docs/wiki/practices/monorepo/structure/packages/ui/style-modules.md`.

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

- **Sharing decides whether the component form is required; at a single call site the component is
  still preferred**, because an explanation about how an element behaves belongs on the element.
- **A constant survives only where the file renders no element to own**: the decision applies to
  markup another module owns and this file only configures.
- **A class list that cleared no bar in `class-lists.md` never becomes a documented constant.**
- **A class list becomes an undocumented constant in exactly one case**: a group named out of a list
  too long for `cn()` grouping to keep legible, per _A Very Long List May Be Named by Group_ in
  `class-lists.md`.
- **A constant carries the class being documented and nothing else**, which `class-lists.md`
  decides.

```tsx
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

// Preferred: the decision is about how the tile behaves, so it lives on the component that renders
// the tile, and no caller can build the tile without it.
/**
 * Renders one file in the upload list.
 *
 * The tile holds a floor height because its controls swap as the upload progresses — the progress
 * bar gives way to a shorter action row — and without the floor the tile shrinks mid-upload and
 * every tile beneath it jumps up the page, so the remove control a user is reaching for slides out
 * from under the pointer and the tap lands on the next file's.
 */
const FileTile: FC<FileTileProps> = ({ children }) => (
  <div className='flex min-h-8 items-center gap-2 rounded-md border px-2'>{children}</div>
);
```

```tsx
// @ui/base/components/dialog/Dialog.tsx — invented, declared here for the example.
export interface DialogProps {
  readonly children?: ReactNode;
  readonly className?: string;
}

// features/sittings/DiscardSittingDialog.tsx
import { Dialog, type DialogProps } from '@ui/base/components/dialog';

// Correct: `Dialog` is owned elsewhere and this file only configures it, so there is no element
// here to wrap, and the constant carries the explanation.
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

// Disallowed: a wrapper whose only job is to pass one class to an element another module owns is an
// indirection rather than an owner, and the explanation sits on a component that renders nothing of
// its own.
/**
 * Renders a dialog raised above the capture surface's stop control while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay — so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialog: FC<DialogProps> = props => <Dialog {...props} className='z-[60]' />;
```

## A Class List Never Lives in a types.ts

- **A class list never lives in a `types.ts`**: a `types.ts` holds types, and a class list is a
  `string`.
- **`constants.ts` is the fallback rather than the destination**: check the two conditions above
  first, and use it only for a value that is not a class list shared on one element type, such as a
  duration, a breakpoint or a threshold.

```text
Disallowed: a value exported from the module that holds the module's types.
  components/markers/types.ts        -> export const MarkerBoxClasses = '...'

Correct, where the constant genuinely stays a constant:
  components/markers/constants.ts    -> export const MarkerBoxClasses = '...'

Correct, where the two conditions above hold:
  components/markers/Marker.tsx      -> the classes live inside the component
```

## Applying the Convention

- **Converting an existing constant into a component applies the two questions above to it.**
