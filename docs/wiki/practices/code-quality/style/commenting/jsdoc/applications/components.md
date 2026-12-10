<!-- Rule-sync: acceab9ff9a4 -->

# Components (code = `components`, path = `components`)

A React component is any function that returns JSX or is typed as one, however it is declared and
however widely it is exported. The component is a leaf on its own, because it has no children in the
taxonomy: its props are a record type at `record-types|component-props`, and its body is markup that
[Extraction](../extraction/index.md) governs. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

A component is the hardest declaration in the taxonomy to document, and the reason is mechanical
rather than a judgment about its importance: its public surface is its props, which are typed, named
and documented individually, and its body is on screen. A block restating what it renders carries no
information a reader lacked, and `@param` on a component documents a props object the reader is
already looking at.

The what threshold this leaf states (`why-bound`) and the why radius (`repository`) are defined in
[Two Thresholds, Not One](./index.md#two-thresholds-not-one), and the vantage an opening is written
from in [The Opening Follows the Vantage](./index.md#the-opening-follows-the-vantage).

- **What**: `why-bound`. A component's surface is its props, which are typed, named and documented
  individually, so no position on that surface earns a standalone sentence. Being exported is not a
  reason, being new is not a reason, and being the default export of a route is not a reason. A
  route component describing the page it assembles is the restating block with a longer subject.
- **Why**: `repository`, and then a second filter no other leaf applies, which is what makes this
  the hardest bar in the taxonomy:
  - The why has to be **an explanation extracted out of the body**, one that would otherwise have
    sat inline in the markup, and naming that is what keeps the exception from swallowing the rule.
  - The why then has to survive the granularity test in [Applications](./index.md): a why about one
    prop belongs on that prop, a why about one value belongs on a constant extracted to hold it, and
    a why about one element belongs on the component that renders it. What reaches this block is the
    remainder: a constraint on the composition itself, which no part of it can own.
  - The why is extracted, never summarized: a paragraph describing how the pieces fit together is
    implementation narration whether it was composed in place or lifted out of the body, and the
    derivation test in [What a Block Says](../content.md) catches it either way.
  - The granularity test also runs upward: a why that holds for every wrapper of a vendored
    dependency, such as how the shadcn CLI refreshes a generated file, is not this component's own,
    so it belongs to the page that documents the wrapping pattern,
    [Generated Components](../../../../../workspaces/ui/base/generated-components.md) for the shadcn
    layer, and is never repeated in a wrapper's block. Repeated, it is one copy per wrapper of a
    fact none of them decides, and each copy goes stale on its own when the tool changes.
- **Reader**: someone at a JSX use site, who has the component's name and its props, and someone
  opening the file, who has the body. Neither needs to be told what it renders.
- **Opening**: the **agent** vantage. `Renders…` and `A component that` followed by any predicate
  (`renders…`, `lays out…`, `is responsible for…`) are equally correct, and the object of the
  sentence is what the component is for rather than the elements it emits. Both forms keep the
  component as the subject of a verb, which is what separates them from a bare caption or a noun
  phrase restating the name, neither of which is an opening.
- **Tags**: none. `@param` and `@returns` are disallowed outright, because both are visible in the
  signature, and on a component they are the mandated-documentation shape rather than documentation.
- **Never**: a block that describes **what the component renders, which elements it uses, or how it
  is styled**. The JSX is directly below and says all three, and a sentence explaining why a
  particular element or utility was chosen is the how at markup scale. Styling is not a why, and its
  two narrow exceptions (a style that is genuinely nonstandard and one whose loss would be a
  critical defect) are the whole of the exception. A styling decision that clears them belongs on
  the declaration that holds it, which is [Class Lists](../extraction/class-lists.md). The same ban
  covers a block documenting the props or the return.

```text
Correct: the component is the subject, and any predicate follows it.
  Renders the search field.
  A component that is responsible for distributing two regions, a header and the panel beneath it.
  A component that lays out an item's portrait beside the conversation.

Disallowed: a caption, and a noun phrase restating the name.
  The search field.
  The section component.
```

```tsx
// Disallowed: both sentences are recoverable from the signature and the body, and `@param` on a
// component documents a props object the reader is already looking at.
/**
 * Renders the sitting summary card.
 *
 * @param {SittingSummaryProps} props The props for SittingSummary.
 */
export const SittingSummary: FC<SittingSummaryProps> = ({ sitting }) => {
  /* ... */
};
```

```tsx
// Disallowed: the fetcher, the single prop and the revalidation are all visible directly below, so
// the block restates the file in prose and commits to keeping the restatement true.
/**
 * Renders the control that takes one response off the subscriber's shelf.
 *
 * A self-contained leaf: it owns its fetcher, its pending state and the endpoint it posts to, so
 * the row above it passes an id and learns nothing else. Nothing tells the lane the row is gone
 * either — the fetcher revalidates the loader and the list re-renders from the server.
 */
export const UnsaveResponseButton: FC<UnsaveResponseButtonProps> = ({ savedResponseId }) => {
  /* ... */
};
```

```tsx
// Disallowed: both paragraphs fail, and each fails differently. The markup rule is genuinely
// external but belongs on the control it governs, not on the row that contains it. The retention
// behavior is the api's code — another package is still code, and distance is not externality.
/**
 * Renders one kept response, and the way back to the session it came from.
 *
 * A button inside an anchor is invalid markup and a click on it both navigates and submits, which
 * is what keeps the unsave control outside the link rather than the whole row being one target.
 *
 * The api keeps a save's `conversationId` after the conversation is deleted, so this link can point
 * at a session that no longer exists; the transcript route answers its own not-found for that.
 */
export const SavedResponseListItem: FC<SavedResponseListItemProps> = ({ savedResponse }) => {
  /* ... */
};
```

```tsx
// Correct: the release agreement is a signed document that no file in the repository contains, and
// what it constrains is the composition — that the notice and the likeness ship together — so no
// element inside the component can carry it.
/**
 * Renders an item's portrait with the synthetic-likeness notice.
 *
 * The subject's release requires the notice wherever the likeness appears, so the two are one
 * component: a caller cannot render the portrait and omit the notice, and nothing in the markup would
 * report it if they could.
 */
export const ItemLikeness: FC<ItemLikenessProps> = ({ item }) => {
  /* ... */
};

// Disallowed: the same component, with a second paragraph saying how the pieces fit together, which
// the markup directly below already shows.
/**
 * Renders an item's portrait with the synthetic-likeness notice.
 *
 * The notice sits in a caption row under the portrait, and both read the item from the one prop.
 */
export const ItemLikeness: FC<ItemLikenessProps> = ({ item }) => {
  /* ... */
};
```

```tsx
// Disallowed: why a prop is renamed in a wrapper is true of every wrapper over the generated layer,
// so the page that documents the wrapping pattern states it once, and the block repeats it here.
// With it gone, the opener stands alone, which `why-bound` never allows.
/**
 * Renders the trigger that opens and closes one accordion item.
 *
 * The shadcn CLI writes the chevron flag as `showChevron`, and a rename in the generated file
 * would have to be carried against the registry by hand on every refresh, so the package's own
 * name for it is applied here.
 */
export const AccordionTrigger: FC<AccordionTriggerProps> = ({ isChevronVisible, ...props }) => (
  <GeneratedAccordionTrigger {...props} showChevron={isChevronVisible} />
);

// Correct: the wrapper carries no block, because the only why it had belongs to the pattern's page.
export const AccordionTrigger: FC<AccordionTriggerProps> = ({ isChevronVisible, ...props }) => (
  <GeneratedAccordionTrigger {...props} showChevron={isChevronVisible} />
);
```

A class list is the part of a component most tempting to explain and the part least worth
explaining, because the utility vocabulary is the explanation: a reader who knows Tailwind reads
`min-h-0` on a flex child and knows why it is there, and a sentence saying so is the how at markup
scale. So an explanation of why a class name or a style is applied is never a justifiable why on a
component, a styled element or a class-list constant, except where one of two things holds:

- **The style is genuinely nonstandard or complex**: a construction whose intent a competent reader
  of the utility vocabulary could not reconstruct from the classes themselves. An arbitrary value
  chosen against a theme token that resolves wrong is one, and a stacking order that answers to a
  layer another package owns is another.
- **Changing it without the reason would produce a critical defect**: a control that cannot be
  reached, a live recording that cannot be stopped, a form that cannot be submitted, an interaction
  that fails silently. A visual regression never qualifies: a misaligned element, a wrong gap, a
  panel that resizes, a color that is off.

A why that explains a standard utility applied for its ordinary purpose, or one whose loss would
cost a visual defect, is deleted with its block, and a class-list constant extracted only to carry
it goes with it. The bar is deliberately high because the cost of a styling why is paid on every
hover: a block on a component is surfaced at every use site, and a block saying "`min-h-0` lets a
child shrink" teaches every reader that this repository documents the obvious.

```tsx
// Disallowed: `min-h-0` on a flex child is the standard idiom for letting it shrink, and every
// reader of the utility vocabulary knows it. Nothing here survives the two exceptions.
/**
 * Renders the transcript pane.
 *
 * The pane carries `min-h-0` so the flex child can shrink below its content height and scroll
 * inside the column rather than pushing the controls off the bottom.
 */
export const TranscriptPane: FC<TranscriptPaneProps> = ({ moments }) => {
  /* ... */
};
```

```tsx
// Justified: what the class protects is the one control that ends a live recording, and a reader
// who removed it would ship a sitting nobody can stop from the device it runs on.
/**
 * Renders the capture controls for a live sitting.
 *
 * The stop control is pinned inside the visual viewport rather than the layout viewport, because a
 * phone's keyboard and browser chrome push a layout-viewport element below the fold — and a sitting
 * whose stop control is below the fold cannot be ended from the device recording it.
 */
export const CaptureControls: FC<CaptureControlsProps> = ({ sitting }) => {
  /* ... */
};

// Disallowed: the same component, with a styling why whose loss would cost only a visual defect,
// which neither exception admits.
/**
 * Renders the capture controls for a live sitting.
 *
 * The stop control is pinned to the bottom edge so it lines up with the transcript pane's footer
 * beside it.
 */
export const CaptureControls: FC<CaptureControlsProps> = ({ sitting }) => {
  /* ... */
};
```

## A Why Is Tested for Presence, Then Shaped

A component's block is judged twice, and presence comes before shape. Each sentence is first held,
one at a time, to the tests in _The Why Comes From Outside the Code_ and _The Why Carries Only What
the Code Cannot Say_ in [What a Block Says](../content.md), and to the styling bar above; a sentence
that fails is deleted. Only what survives is then shaped, per _A Discrete Set Inside a Block Is a
List or a Table_ on the same page: one why is one sentence, and several separate ones are a lead-in
ending in a colon and a numbered list, never a paragraph of sentences that do not follow from each
other.

The order matters because shape is cosmetic. A list makes a block faster to scan, and a how sentence
scanned faster is still the how. Reshaping first keeps the narration and dresses it as structure, so
the block reads as more deliberate than the paragraph it replaced and is harder to cut in review.
Filtering first also decides the shape. What remains is several whys, which take a list; one why,
which takes a sentence; or none, in which case the block goes entirely, opener included, because
`why-bound` never lets the what stand alone.

```tsx
// Disallowed: four sentences that do not follow from one another, and two of them (the focus
// bounds and the scrim's reach) are the how, which the body below states.
/**
 * Renders an item's headshot, faded into the page at its edges.
 *
 * Content laid across the foot raises the focus between two bounds above the middle, so the
 * initials stay clear of a short frame's chrome. The subject's release requires the
 * synthetic-likeness notice to stay legible wherever the likeness appears. The scrim darkens the
 * foot alone. The brand guidelines bar any overlay from crossing the subject's face.
 */
export const ItemHeadshot: FC<ItemHeadshotProps> = ({ item }) => {
  /* ... */
};

// Correct: the focus bounds and the scrim's reach are deleted, since the body states both, and the
// first also fails the styling bar, because initials under a short frame's chrome are a visual
// defect. The release and the brand guidelines survive the deletion test, and as two separate
// constraints they sit under a lead-in as a list.
/**
 * Renders an item's headshot, faded into the page at its edges.
 *
 * What may sit over the likeness answers to two documents no file in the repository contains:
 *
 * 1. The subject's release, which requires the synthetic-likeness notice to stay legible wherever
 *    the likeness appears
 * 2. The brand guidelines, which bar any overlay from crossing the subject's face
 */
export const ItemHeadshot: FC<ItemHeadshotProps> = ({ item }) => {
  /* ... */
};
```
