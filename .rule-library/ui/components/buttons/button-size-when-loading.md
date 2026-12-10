---
description:
  'A loading button is never hand-rolled and a loading state changes neither the label nor the size
  of the button nor anything beside it'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.layout', 'ux.feedback']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/buttons/button-size-when-loading.md -->

# Button Size When Loading

`Button` and `IconButton` from `@ui/base/components/buttons`, and the legacy `Button` from
`@ui/base/components/buttons/legacy`, show a loading state through `isLoading` alone, and a call
site neither reimplements it nor lets it move the layout.
`.rule-library/ui/components/buttons/button-icons.md` covers how the icon is declared.

## Never Hand-Roll the Loading Swap

A conditional between a spinner and an icon reimplements what the button does, and a text-only one
lets the button change width while it is meant to hold still.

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

## A Loading State Moves Nothing

Entering or leaving a loading state changes nothing about a button that the layout around it can
feel. `isLoading` is the whole of how the state is shown.

- **The label names the action, never its progress.** A progress word is a second label the button
  has to be sized for.
- **No element enters or leaves beside the button.** Pending feedback that needs words goes in a
  region that holds its space in both states, or in a live region that takes none.
- **No change of size or variant, and no swap to another component** while the action runs.

```tsx
// Disallowed: "Connecting…" is a different width from "Start Session", so the button resizes, and
// everything beside it moves, the moment the reader presses it.
<Button disabled={isStarting}>{isStarting ? 'Connecting…' : 'Start Session'}</Button>

// Correct: the label names the action in both states, and the loading state is the button's own.
<Button isLoading={isStarting}>Start Session</Button>
```
