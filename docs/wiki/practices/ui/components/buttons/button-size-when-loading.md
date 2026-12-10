<!-- Rule-sync: 031c4de4296d -->

# Button Size When Loading

`Button` and `IconButton` from `@ui/base/components/buttons`, and the legacy `Button` from
`@ui/base/components/buttons/legacy`, show a loading state through `isLoading` alone, and a call
site neither reimplements it nor lets it move the layout. [Button Icons](./button-icons.md) covers
how the icon is declared. This page's rule does not reach a test file: a `*.test.*` or `*.spec.*`
file is outside it.

## Never Hand-Roll the Loading Swap

A conditional between a spinner and an icon reimplements what the button does, inconsistently, and
the text-only form of it lets the button change width at the moment it is meant to hold still:

```tsx
// Disallowed: three concerns hand-wired at the call site, and the button resizes as the label is
// replaced by a shorter spinner.
<Button aria-busy={isPending} disabled={isPending}>
  {isPending ? <Loader2 className='animate-spin' /> : <UserPlus />}
  Add to team
</Button>

// Correct: one flag, and the width does not move.
<Button icon={UserPlus} isLoading={isPending}>
  Add to team
</Button>
```

The width is the part worth dwelling on. A button whose label is replaced by a spinner is narrower
while it works, so everything laid out beside it shifts, at the exact moment the reader is watching
to see whether their click landed.

## A Loading State Moves Nothing

Entering or leaving a loading state changes nothing about a button that the layout around it can
feel. The label stays as it is, the button keeps its size and its variant, and no element appears or
disappears beside it. `isLoading` is the whole of how the state is shown: the spinner takes the
icon's slot, or covers the button at the width it already had.

```tsx
// Disallowed: "Connecting…" is a different width from "Start Session", so the button resizes, and
// everything beside it moves, the moment the reader presses it.
<Button disabled={isStarting}>{isStarting ? 'Connecting…' : 'Start Session'}</Button>

// Correct: the label names the action in both states, and the loading state is the button's own.
<Button isLoading={isStarting}>Start Session</Button>
```

The label names the action rather than its progress. A progress word ("Saving…", "Connecting…",
"Sending…") is a second label the button has to be sized for, and it is never the same width as the
first in any locale. Keeping one label means one width, and it means a reader returning to the
control finds it where they left it, saying what it said.

The same holds for everything that changes with the state, not only the text:

- **No element enters or leaves beside the button.** A status line or an inline spinner rendered
  only while the action runs pushes whatever follows it down, then pulls it back. Pending feedback
  that needs words goes in a region that holds its space in both states, or in a live region that
  takes none.
- **No change of size or variant.** A button that grows, shrinks or swaps `variant` while it works
  reads as a different control, and resizes the row it sits in.
- **No swap to another component.** Rendering a different button while the action runs remounts the
  control, drops its focus, and gives the layout a second footprint to settle.

A status line rendered beside the button is the commonest way an element enters and leaves:

```tsx
// Disallowed: the status line exists only while the action runs, so the row beneath it drops and
// then rises again.
<div className='flex flex-col gap-2'>
  <Button isLoading={isSaving}>Save</Button>
  {isSaving && <p>Saving your changes…</p>}
</div>

// Correct: a live region that is always mounted and takes no space announces the status.
<div className='flex flex-col gap-2'>
  <Button isLoading={isSaving}>Save</Button>
  <p aria-live='polite' className='sr-only'>
    {isSaving ? 'Saving your changes…' : ''}
  </p>
</div>
```

`isLoading` also marks the button `aria-disabled` and `aria-busy`, so a screen reader hears the
state without the label having to spell it out.
