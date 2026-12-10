---
description:
  'Extraction as it applies to class names: a class list stays in the markup unless a why earns a
  name, and a constant holds only the class the block is about'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
  text: ['jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'tool'
    by: ['eslint:jsdoc/informative-docs']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md -->

# Class Lists

This rule applies extraction to class names: it decides when a styling decision is worth explaining
and which declaration carries the explanation.
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/components.md` covers the
element; what a list becomes once extraction is settled is
`docs/wiki/practices/code-quality/react/class-name-abstraction.md`.

## Three Forms, Worked in Order

This section works through one case in three forms: a file tile whose status region must not change
height as an upload progresses. The component form, which is the answer whenever there is an element
to own, is worked in `components.md`; the constant form is what remains when there is none, because
the utility applies to an element that varies or to markup this file does not wrap.

```tsx
// Disallowed: the whole list is extracted so one utility inside it can be documented. The block is
// about `min-h-8` and the constant is about all four classes.
const StatusRegionClasses = 'flex min-h-8 flex-col justify-center';

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <div className={StatusRegionClasses}>
      <FileTileStatus status={file.status} />
    </div>
  </li>
);
```

```tsx
// Correct, where the element is not this file's to wrap: the constant holds exactly the class the
// block is about, and the other three stay in the markup.
/**
 * Defines the floor height of a file tile's status region.
 *
 * A tile's status controls swap as the upload progresses, and without the floor every tile beneath
 * it jumps up the page mid-upload, so the remove control a user is reaching for slides out from
 * under the pointer and the tap lands on the next file's.
 */
const StatusRegionMinHeight = 'min-h-8';

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <div className={cn('flex flex-col justify-center', StatusRegionMinHeight)}>
      <FileTileStatus status={file.status} />
    </div>
  </li>
);
```

## The Threshold Is the Why-Bound One

- **A class list stays in the markup.** The trigger for extracting one is an explanation that
  already had to be written, never the list.

The bar is the one `values|class-lists` (the class-list entry in the taxonomy
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md` files every
declaration under) sits at: `why-bound` (a block is written only for a why) at the `repository`
radius (context no code in the repository states), held to the styling bar
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/components.md` fixes.

- **A styling decision clears it in two cases and no third.**
- **The construction is genuinely nonstandard or complex: a token that resolves to the wrong value
  under a theme this repository does not own, an override that silently loses.**
- **Changing it without the reason would produce a critical defect: a control that cannot be
  reached, a recording that cannot be stopped, an interaction that fails silently.**
- **A visual regression (a misaligned element, a wrong gap, a panel that resizes) never clears the
  bar.** Nor does it clear the bar because the list is long, a name would read tidily, the JSX would
  be shorter, or the extraction is "self-documenting": a name that documents the list has said what
  the list says, and where the list is long enough to hurt the answer is `cn()` with one line per
  logical group.
- **Exactly three cases earn a name, and a list matching none stays in the markup.**
- **It carries a documented decision.** It meets one of the two cases listed earlier in this
  section.
- **It is read by more than one module.**
  `docs/wiki/practices/code-quality/react/class-name-abstraction.md` decides what a shared list
  becomes, and it is not necessarily a constant.
- **It is a distinct group inside a list long enough to be unreadable whole.** The case below.

### A Very Long List May Be Named by Group

- **Length never earns a block, but past a point it earns structure, and the first structure is the
  `cn()` grouping `docs/wiki/practices/code-quality/style/strings.md` prescribes.**
- **A list running to twenty-five or more utilities exhausts that grouping, and there a group may be
  lifted into a named constant for the name alone, with no block.**
- **The constant holds a coherent group, every class in it answering to one concern, never a slice
  taken to shorten a line.**

```tsx
// Justified: the list runs past what `cn()` grouping keeps legible, so two groups are named, and
// neither carries a block because neither carries a decision.
const DialogSurface = 'rounded-xl border border-border bg-card text-card-foreground shadow-lg';
const DialogMotion = 'data-[state=open]:animate-in data-[state=closed]:animate-out duration-200';
```

```tsx
// Disallowed: the group is named for structure alone, yet it carries a block that can only restate
// the name, which `jsdoc/informative-docs` rejects.
/**
 * Defines the surface classes of the dialog.
 */
const DialogSurface = 'rounded-xl border border-border bg-card text-card-foreground shadow-lg';
```

## A Component Is the First Choice

What a list that clears the bar becomes, a component owning the element first and a constant only
where there is none, is `docs/wiki/practices/code-quality/react/class-name-abstraction.md`.

## Extract the Class Being Documented, Nothing Else

- **Where a constant is the answer, it holds only the class the block is about, never the element's
  list or the group the class sits in.** The test is substitution: read the block, then the
  constant's value, and check that the value is what the block describes. The case below is a
  constant because `Dialog` is owned elsewhere and this file only configures it.

```tsx
// Disallowed: the block is about `z-[60]` and the constant is about all of it, so the reader cannot
// tell which token the explanation governs.
/**
 * Defines the classes for the discard confirmation.
 *
 * `z-[60]` raises the dialog above the stop control, which the capture surface pins at `z-50`, so
 * a tap meant to dismiss the dialog cannot end the recording through the overlay.
 */
const LiveSittingDialogClasses = cn('z-[60] gap-4 rounded-lg border p-6', 'bg-card text-sm');
```

```tsx
// Correct: the constant is exactly the thing being explained, and the rest of the list stays where
// it is read.
/**
 * Defines the stacking layer the discard confirmation is raised to while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay, so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialogLayer = 'z-[60]';

export const DiscardSittingDialog: FC<DiscardSittingDialogProps> = ({ onConfirm }) => (
  <Dialog className={cn('gap-4 rounded-lg border p-6 bg-card text-sm', LiveSittingDialogLayer)}>
    {/* ... */}
  </Dialog>
);
```

## The Difference Is Whether the Block Can Be Deleted, Not Quality of Writing

- **Delete the block and ask what the reader lost.**
- **The block and the constant arrive together and leave together: once a block is not worth
  keeping, what remains is a name in front of a string, and the constant goes with it.**

```tsx
// Disallowed: `group-last/row:hidden` sits in the value and says exactly what the block says, so
// the block is narration and the constant has no reason to exist.
/**
 * Defines the classes for the rail connecting one moment's marker down to the next.
 *
 * Hidden on the final row through a named group rather than a bare `last:`, because the rail is a
 * child of the row and only the row knows whether it is the last one.
 */
const RowRailClasses = cn(
  'absolute top-8 bottom-0 left-3.5 w-px bg-border',
  'group-last/row:hidden',
);
```

```tsx
// Correct: the answer lives in another file, nothing in the list hints at it, and getting it wrong
// shrinks the tracking with no error anywhere.
/**
 * Defines the tracking of a settings section's kicker.
 *
 * The kicker uses `tracking-[0.2em]` rather than `tracking-wide`, because the design source sets a
 * kicker's tracking at `0.2em` and the theme maps no named step onto that value. The named utility
 * therefore resolves to Tailwind's own `0.025em` here, a tenth of the design value, and nothing
 * reports it.
 */
const SectionKickerTracking = 'tracking-[0.2em]';
```

## Once Something Leaves the Markup

What the declaration then becomes (when the component form is required rather than preferred, how a
shared element is built, where a surviving constant lives) is
`docs/wiki/practices/code-quality/react/class-name-abstraction.md`.
