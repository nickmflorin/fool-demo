---
description:
  'JSDoc on a React component: why-bound, with the why filtered twice — extracted from the body,
  then narrowed to what no part of it can own'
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
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/components.md -->

# Components (code = `components`, path = `components`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This leaf covers a React component: any function that returns JSX or is typed as one, however it is
declared and however widely it is exported. Its props are a record type at
`record-types|component-props`, and its body is markup that extraction
(`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`) governs.

- **The what threshold is `why-bound`.** The surface is its props, which are typed, named and
  documented individually, so no position on it earns a standalone sentence. Being exported, being
  new and being a route's default export are not reasons.
- **The why radius is `repository`, filtered a second time:**
  - **The why is an explanation extracted out of the body, one that would otherwise have sat inline
    in the markup.**
  - **The why then survives the granularity test: a why about one prop goes on that prop, about one
    value on a constant extracted to hold it, about one element on the component that renders it.**
    What reaches this block is a constraint on the composition itself, which no part of it can own.
  - **The why is extracted and never summarized: a paragraph on how the pieces fit together is
    narration.**
  - **A why that holds for every wrapper of a vendored dependency, such as how the shadcn CLI
    refreshes a generated file, is not the component's own: it belongs to the page that documents
    the wrapping pattern, `docs/wiki/practices/workspaces/ui/base/generated-components.md` for the
    shadcn layer, and is never repeated in a wrapper's block.**
- Reader: someone at a JSX use site, who has the name and the props, and someone opening the file,
  who has the body. Neither needs to be told what it renders.
- **The opening is the agent vantage.**
- **`Renders…` and `A component that` followed by any predicate (`renders…`, `lays out…`,
  `is responsible for…`) are equally correct, and the object is what the component is for rather
  than the elements it emits.**
- **A bare caption, or a noun phrase restating the name, is never an opening.**
- **The block takes no tags.**
- **`@param` and `@returns` are disallowed outright.**
- **Never write a block describing what the component renders, which elements it uses, or how it is
  styled, nor a block documenting the props or the return.** Styling is not a why, with two
  exceptions and no third:
  - **The style is genuinely nonstandard or complex: its intent could not be reconstructed from the
    classes by a competent reader of the utility vocabulary.**
  - **Changing it without the reason would produce a critical defect: a control that cannot be
    reached, a live recording that cannot be stopped, a form that cannot be submitted, an
    interaction that fails silently.**
  - **A visual regression (a misaligned element, a wrong gap, a panel that resizes, a color that is
    off) never qualifies.**

- **A why explaining a standard utility applied for its ordinary purpose, or one whose loss would
  cost a visual defect, is deleted with its block.**
- **A styling decision that clears the bar belongs on the declaration that holds it
  (`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`).**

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

## A Why Is Tested for Presence, Then Shaped

A component's block is judged in two passes, and the order is fixed:

1. **Test presence sentence by sentence: each sentence is held to "The Why Comes From Outside the
   Code" and "The Why Carries Only What the Code Cannot Say" in
   `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, and to this leaf's styling
   bar.** A sentence that fails is deleted, never reworded or moved into a list.
2. **Shape what survives: one surviving why is one sentence.** Several separate ones are a lead-in
   sentence ending in a colon, then a numbered list, per "A Discrete Set Inside a Block Is a List or
   a Table" in the same file, and never a paragraph of sentences that do not follow from each other.

- **A block whose sentences all fail the presence pass goes entirely, opener included, because
  `why-bound` never lets the what stand alone.**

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
