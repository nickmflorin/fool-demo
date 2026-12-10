<!-- Rule-sync: 2b65893bdc6c -->

# Class Lists

This page applies extraction to class names: it decides when a styling decision is worth explaining,
and which declaration ends up carrying the explanation. It does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it.

## Content

A class list is the extraction case that goes wrong in both directions, which is why it earns a page
rather than a paragraph. Every other target fails one way: the explanation stays inline when it
should have moved. This one fails inward and outward with roughly equal frequency.

### What Belongs Here

This page sets the threshold a styling decision has to clear before anything leaves the markup,
which declaration carries the explanation once one does, and how much of the class list comes with
it.

### What Does Not

Three neighboring subjects have pages of their own:

- **The element the classes are on**: [Components](./components.md)
- **Which abstraction a class list becomes once extraction is settled, and where it lives**:
  [Class Name Abstractions](../../../../react/class-name-abstraction.md)
- **The mechanics of splitting a long list across lines**: [Strings](../../../strings.md)

## Three Forms, Worked in Order

This section writes one case three ways, the first two below and the third in
[Components](./components.md). The progression is worth reading before the arguments in the rest of
this page, because each step fixes a specific defect in the one before it and the defects are the
ones that recur.

The case is a file tile whose status region must not change height as an upload progresses, and that
constraint has to be recorded somewhere.

```tsx
// Disallowed: the whole class list is extracted so that one utility inside it can be documented.
// The block is about `min-h-8` and the constant is about all four classes, so a reader is told
// something important and not told which part of the value it governs.
const StatusRegionClasses = 'flex min-h-8 flex-col justify-center';

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <FileTileIcon kind={file.kind} />
    <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
      <p className='truncate text-sm font-medium'>{file.name}</p>
      <div className={StatusRegionClasses}>
        <FileTileStatus status={file.status} />
      </div>
    </div>
  </li>
);
```

```tsx
// Correct, where the element is not this file's to wrap: the constant holds exactly the class the
// block is about, and the other three stay in the markup where they are read. The block's subject
// and the declaration's value are now the same.
/**
 * Defines the floor height of a file tile's status region.
 *
 * A tile's status controls swap as the upload progresses — a progress bar gives way to a shorter
 * action row — and without the floor every tile beneath it jumps up the page mid-upload, so the
 * remove control a user is reaching for slides out from under the pointer and the tap lands on the
 * next file's.
 */
const StatusRegionMinHeight = 'min-h-8';

export const FileTile: FC<FileTileProps> = ({ file, ...props }) => (
  <li {...props} className={cn('flex items-center gap-3', props.className)}>
    <FileTileIcon kind={file.kind} />
    <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
      <p className='truncate text-sm font-medium'>{file.name}</p>
      <div className={cn('flex flex-col justify-center', StatusRegionMinHeight)}>
        <FileTileStatus status={file.status} />
      </div>
    </div>
  </li>
);
```

The third form moves the decision onto a component that owns the element, because the decision is
about an element rather than about characters. No caller can then build the region without the
floor, and the block sits on the thing it actually describes. [Components](./components.md) works
that form on this same file tile.

The third form is not always required. It is the right answer whenever there is an element to own,
and the second is what remains when there is not: the utility applies to an element that varies, or
to markup this file does not wrap. The component stays module-local and unexported unless something
else needs it, which is [Components](./components.md).

## Class List Extraction Fails in Both Directions

Of the two opposite directions a class list goes wrong in, the second costs more than the first. A
missed extraction leaves one comment in a body. An over-applied one leaves a permanent declaration,
a block that has to be maintained, and an indirection every future reader follows to find a string,
which is why over-application is the failure this page is mostly about. The two directions are:

1. **Missed**: the explanation stays above the markup, because markup does not look like a
   declaration
2. **Over-applied**: a list with nothing to explain is named, because the extracted form flatters
   itself

### Extraction Is Missed Because Markup Does Not Look Like a Declaration

A comment above a JSX attribute does not look like a declaration waiting to be named. The gate in
[Extraction](./index.md) reads naturally over a magic number and stops feeling applicable somewhere
inside a `className`, so an explanation that would never have survived above a constant survives
above an attribute.

### Extraction Is Over-Applied Because the Extracted Form Flatters Itself

Once an author has decided to name one class list, every class list starts to look nameable, and the
extracted form flatters itself. A constant with a block on it reads as more considered than the
markup it came out of, so the extraction feels like an improvement even when it has moved characters
around and added nothing.

## The Threshold Is the Why-Bound One

A class list stays in the markup. Staying is the default, and the overwhelming majority of class
lists end there, because the trigger for extracting one is not the list: it is an explanation that
already had to be written.

The bar is the one [Applications](../applications/index.md) sets for class lists in the taxonomy it
files every declaration under, where their entry is `values|class-lists`: `why-bound` at the
`repository` radius, where a block is written only for a why (context no code in the repository
states, and that matters enough to be worth carrying), held to the styling bar
[Components](../applications/components.md) fixes. A styling decision clears it in two cases and no
third:

- The construction is genuinely nonstandard or complex (a token that resolves to the wrong value
  under a theme this repository does not own, an override that silently loses), so that a competent
  reader of the utility vocabulary could not reconstruct its intent from the classes.
- Changing it without the reason would produce a critical defect: a control that cannot be reached,
  a recording that cannot be stopped, an interaction that fails silently.

A visual regression (a misaligned element, a wrong gap, a panel that resizes) never clears it,
because seeing the regression is the whole cost of removing the class, and a reader who sees it puts
the class back. A styling decision does not clear it because the list is long, because a name would
read tidily, or because the JSX would be shorter.

Nor does it clear the bar because the extraction is self-documenting. That claim is the one to
watch, because it sounds like a reason and is really a restatement of the objection: a name that
documents the list has said what the list says, which is the deletion test in _The Difference Is
Whether the Block Can Be Deleted, Not Quality of Writing_, and a name that documents something the
list does not say is carrying a why that would have earned the extraction on its own.

Nothing short of those two cases qualifies, and a class list that meets neither keeps its `cn()`
grouping as the only structure it gets.

### The Three Things That Earn a Name

Read together, the bar admits exactly three cases, and a class list matching none of them stays in
the markup:

- **It carries a documented decision.** It carries the why this section describes, and it is the
  case the rest of this page is about.
- **It is read by more than one module.** Sharing is a separate question with a separate answer:
  [Class Name Abstractions](../../../../react/class-name-abstraction.md) decides what a shared list
  becomes, and it is not necessarily a constant.
- **It is a distinct group inside a list long enough to be unreadable whole.** This is the narrow
  case _A Very Long List May Be Named by Group_ sets out.

The recurring mistake is naming a list that matches none of them: a single-use list, with nothing to
explain, of ordinary length. That constant costs a declaration, a name to keep accurate, and an
indirection every reader follows to find a string they could have read in place.

### A Very Long List May Be Named by Group

Length alone never earns a block, but past a point it does earn **structure**, and the structure a
long list gets first is the `cn()` grouping [Strings](../../../strings.md) prescribes (one argument
per logical group, in the order that page fixes).

A list running to twenty-five or more utilities exhausts what that grouping can do on its own (the
arguments are themselves long enough that a reader cannot tell where one concern ends), and there a
group may be lifted into a named constant for the name alone, with no block on it.

```tsx
// Justified: the full list runs past what `cn()` grouping can keep legible, so two groups are
// named. Neither constant carries a block, because neither carries a decision — the names are the
// structure, and inventing a block for them would be documentation written to justify a constant.
const DialogSurface = 'rounded-xl border border-border bg-card text-card-foreground shadow-lg';
const DialogMotion = 'data-[state=open]:animate-in data-[state=closed]:animate-out duration-200';

<div
  className={cn(
    'fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2',
    DialogSurface,
    DialogMotion,
  )}
/>;
```

```tsx
// Disallowed: the group is named for structure alone, yet it carries a block, and the block can
// only restate the name — deleting it loses the reader nothing.
/**
 * Defines the surface classes of the dialog.
 */
const DialogSurface = 'rounded-xl border border-border bg-card text-card-foreground shadow-lg';
const DialogMotion = 'data-[state=open]:animate-in data-[state=closed]:animate-out duration-200';

<div
  className={cn(
    'fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2',
    DialogSurface,
    DialogMotion,
  )}
/>;
```

Two limits keep this from swallowing the rule. The constant holds a **coherent group** (every class
in it answers to one concern) rather than an arbitrary slice taken to shorten a line. And a constant
named under this case takes **no block**: it carries no decision, so a block on it would be the name
restated, which `jsdoc/informative-docs` rejects and which the substitution test in _Extract the
Class Being Documented, Nothing Else_ fails.

## A Component Is the First Choice

What a list that clears the bar becomes, a component owning the element first and a constant only
where there is none, is [Class Name Abstractions](../../../../react/class-name-abstraction.md),
which argues that order and works the file tile both ways. This page settles whether anything leaves
the markup and, under _Extract the Class Being Documented, Nothing Else_, how much of the list comes
with it.

## Extract the Class Being Documented, Nothing Else

Where a constant is the answer, it holds **only the class the block is about**. It never holds the
element's list, the group the class sits in, or everything that happened to be in the `className`.

A block describes the declaration it annotates. When the constant is the whole list and the block
explains one token inside it, those two scopes disagree: the reader is told something important
about a value with seven parts and is not told which part. The other six have been moved behind a
name for no reason, and the block now has to be re-read against the string every time either
changes.

The case below is a constant rather than a component because the element is not this file's to wrap:
`Dialog` is owned elsewhere, and this file only configures it.

```tsx
// Disallowed: the block is about `z-[60]` and the constant is about all of it, so the reader
// cannot tell which token the explanation governs — and six classes moved behind a name that buys
// nothing.
/**
 * Defines the classes for the discard confirmation.
 *
 * `z-[60]` raises the dialog above the stop control, which the capture surface pins at `z-50`, so
 * a tap meant to dismiss the dialog cannot end the recording through the overlay.
 */
const LiveSittingDialogClasses = cn('z-[60] gap-4 rounded-lg border p-6', 'bg-card text-sm');

export const DiscardSittingDialog: FC<DiscardSittingDialogProps> = ({ onConfirm }) => (
  <Dialog className={LiveSittingDialogClasses}>{/* ... */}</Dialog>
);
```

```tsx
// Correct: the constant is exactly the thing being explained, so the block's subject and the
// declaration's value are the same, and the rest of the list stays where it is read.
/**
 * Defines the stacking layer the discard confirmation is raised to while a sitting is live.
 *
 * The capture surface pins its stop control at `z-50`, and a dialog beneath that layer leaves the
 * control pressable through the overlay — so an item dismissing the confirmation can end the
 * recording with the tap that was meant to close it.
 */
const LiveSittingDialogLayer = 'z-[60]';

export const DiscardSittingDialog: FC<DiscardSittingDialogProps> = ({ onConfirm }) => (
  <Dialog className={cn('gap-4 rounded-lg border p-6 bg-card text-sm', LiveSittingDialogLayer)}>
    {/* ... */}
  </Dialog>
);
```

The test is a substitution: read the block, then read the constant's value, and check that the value
is what the block is a description of.
`Defines the stacking layer the discard confirmation is raised to while a sitting is live.` over
`'z-[60]'` passes. The same sentence over seven utilities does not.

## The Difference Is Whether the Block Can Be Deleted, Not Quality of Writing

The `RowRailClasses` and `SectionKickerClasses` blocks in this section are written to the same
standard. That is exactly why the case needs a test that does not depend on how well the sentence
reads.

**Delete the block and ask what the reader lost.**

```tsx
// Disallowed: `group-last/row:hidden` sits in the value being documented and says exactly this, so
// the block is narration — and with nothing left to document, the constant has no reason to exist.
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

// Correct: the classes stay on the element they style, where `group-last/row:hidden` says what the
// block said, and no constant stands between the reader and the markup.
<span className={cn('absolute top-8 bottom-0 left-3.5 w-px bg-border', 'group-last/row:hidden')} />;
```

```tsx
// Correct: the answer lives in another file, nothing in the class list hints at it, and getting it
// wrong shrinks the tracking with no error anywhere.
/**
 * Defines the kicker treatment for a settings section heading.
 *
 * The kicker uses `tracking-[0.2em]` rather than `tracking-wide`, because the design source sets a
 * kicker's tracking at `0.2em` and the theme maps no named step onto that value. The named utility
 * therefore resolves to Tailwind's own `0.025em` here, a tenth of the design value, and nothing
 * reports it.
 */
const SectionKickerClasses = cn(
  'mb-4 px-2 text-xs font-semibold uppercase',
  'tracking-[0.2em] text-muted-foreground',
);

// Disallowed: the same constant with its block deleted. Nothing in the value says the named
// utility is wrong here, so the next reader swaps in `tracking-wide` and shrinks the tracking.
const SectionKickerClasses = cn(
  'mb-4 px-2 text-xs font-semibold uppercase',
  'tracking-[0.2em] text-muted-foreground',
);
```

`RowRailClasses` loses nothing when its block goes: the value already contains
`group-last/row:hidden`, which says the rail hides on the last row of a named group, and the prose
is a translation of that token into English. `SectionKickerClasses` loses the only statement
anywhere in the file that the obvious utility is wrong here.

Note that `SectionKickerClasses` also fails the substitution test in _Extract the Class Being
Documented, Nothing Else_: the tracking is the documented decision and the padding, weight and color
rode along with it. Passing one test does not excuse the other, and the narrower
`SectionKickerTracking = 'tracking-[0.2em]'` is what both tests want.

The same test decides the constant's fate along with the block's. Once a block is not worth keeping,
what remains is a name standing in front of a string, and the reader who wants to know what the
element looks like now opens a second declaration to find out. The block and the constant arrive
together and leave together.

## Self-Documenting Is Not a Justification

The recurring argument for extracting a list is that the name documents it: that `CardHeaderClasses`
tells the reader what the list is for and the markup reads better without it. Both halves are true
and neither is the bar.

A `className` attribute is already labelled by the element it sits on and the component it sits in.
A name in front of it restates that labelling one level of indirection away, and the JSX that reads
more cleanly reads more cleanly because information moved off the screen rather than because it
stopped being needed.

Where the list genuinely is long enough to hurt, the answer is `cn()` with one line per logical
group, which keeps the value where it is read and gives it structure. [Strings](../../../strings.md)
owns that grouping.

## Once Something Leaves the Markup

This page decides whether an explanation is worth placing and which declaration carries it. What
that declaration then becomes (the conditions under which the component form is required rather than
preferred, how a shared element is built, and where a surviving constant lives) is
[Class Name Abstractions](../../../../react/class-name-abstraction.md).
