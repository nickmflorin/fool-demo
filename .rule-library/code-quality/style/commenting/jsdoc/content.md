---
description:
  'What a JSDoc block says: the what that opens it, the why that follows from outside the
  repository, the how it never carries, the thresholds, reach and vantage every application leaf
  cites, and the staleness and exactness bars it shares with a comment'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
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
    classifications: ['documentation.jsdoc', 'documentation.truth']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md -->

# What a Block Says

<!-- illustrative-names: @larder/environment -->

A documentation block carries two things and refuses a third. Which declarations earn one is decided
per leaf of the taxonomy in
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`; the definitions
those leaves cite are the section _Thresholds, Reach and Vantage_ below. The block's shape is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.

## The Three Terms

- **The what is the declaration's job, stated as one sentence.** It is the block's opening line.
- **The why is context no code in the repository states, such as a business rule, a product
  decision, an external system's constraint, a specification, a fact about production data, an
  observed failure.** The boundary is the repository, never the file. It follows the what, in its
  own paragraph.
- **The how is the mechanism (what the unit holds, what it calls, what happens when it runs, how its
  pieces relate), and it is never written, at any threshold, on any kind of declaration.** No
  importance, export breadth or architectural centrality earns it.

```typescript
/* Correct: the second paragraph is a why from outside the repository, a fact about production
   data. */
/**
 * Sorts the roster by the item's display name.
 *
 * The comparison is locale-aware because the roster ships with names carrying diacritics, and a
 * codepoint sort files them after `Z` — visible to the reader as a handful of larder stranded at
 * the bottom of an otherwise alphabetical list.
 */
const sortRoster = (roster: Item[]): Item[] => [...roster].sort(byLocaleDisplayName);
```

```typescript
/* Disallowed: the second paragraph is the how, which the body already shows. */
/**
 * Sorts the roster by the item's display name.
 *
 * The roster is copied with a spread and the copy is sorted with the locale-aware comparator, so
 * the array the caller passed in is left unmodified.
 */
const sortRoster = (roster: Item[]): Item[] => [...roster].sort(byLocaleDisplayName);
```

## The What Opens the Block

- **The opening sentence states the what, in the grammatical form the declaration's vantage fixes
  below (a function opens on a predicate, a property on a noun phrase).**
- **At every vantage the sentence has a subject the reader can identify.**

Two forms fail wherever the vantage wanted a verb:

- **A caption names a thing and withholds the verb: `The subscriber's journey, newest first.` on a
  function becomes `Loads the calling subscriber's journey, newest first.`, the noun phrase now the
  object.**
- **An interrogative opener (`Whether`, `Where`, `What`, `Which`, `When`, `How`) or a pronoun opener
  (`It`, `This`) leaves the reader without a subject.**

```typescript
// Disallowed: the answer to "which component?" is a component, not a sentence about one.
/**
 * Which component reads each kind of moment.
 */
```

```typescript
// Correct: the declaration is the subject, and the type it turns on is linked rather than implied.
/**
 * Defines the component that renders each {@link TimelineMomentKind}.
 */
```

- **`Whether` is a defect only where the vantage wanted a verb.** On a type,
  `Defines whether each {@link TimelineMomentKind} points back at a source.` is correct and
  `Whether a kind's moment points back at something.` is not. On a boolean prop,
  `Whether the bar animates as its value changes.` is finished, and prefixing a verb is the error.
- **A caption is a sentence missing a verb its vantage required, never one whose vantage never
  wanted a verb: `The number of milliseconds before the request is abandoned.` on a member is
  finished.**

## Thresholds, Reach and Vantage

- **Every leaf of the applications taxonomy states two thresholds, earned separately, and the pair
  decides both whether a block exists and what it may contain.** The argument is
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

### The What Threshold

- **The what threshold is a trigger, not a level.** Each value names what earns a standalone what,
  and a leaf takes one.
- **A `name-gap` declaration may carry a standalone what where the name and the type leave the
  meaning open.**
- **A `public-surface` declaration may carry a standalone what because the reader cannot see the
  body, whatever the name's quality.**
- **A `why-bound` declaration never carries a standalone what: the what exists only to open a block
  a why has already earned.**
- **A `none` declaration never carries a what, no why qualifies either, and the declaration carries
  no block.**

Which threshold a declaration sits at:

- **`public-surface` is the threshold of an exposed whole (a function, a class, a type, a contract's
  method), and of a script, which is a file run as a command.**
- **`name-gap` is the threshold of a part (a member, a parameter, an enum case) and of a class's own
  private method or static member; a default applied inside a body is such a gap, and `@default` is
  where it goes.**
- **`why-bound` is the threshold of a module-local declaration, a component props interface, a class
  list, a local variable, a constructor, a framework-contract export, a component, and the file.**
- **`none` is the threshold of a method written to satisfy a contract, documented once on the
  contract.**

- **A permitted what is a ceiling, not an invitation.** A block whose what is permitted and whose
  why does not clear the boundary is one sentence. A why that fails the radius turns a correct block
  into a wrong one, and the whole block then goes.

```typescript
// Correct: the what is permitted and there is no why from outside the code, so the block stops.
/**
 * Loads the calling subscriber's saved responses, newest first.
 */
```

```typescript
// Disallowed: the second paragraph was written because one sentence looked thin. It restates the
// signature and the body, so the block is now narration with a correct opening line.
/**
 * Loads the calling subscriber's saved responses, newest first.
 *
 * The query filters by subscriber and orders by creation date descending, returning an empty array
 * when the subscriber has saved nothing.
 */
```

### A Description That Restates the Name Is Deleted

- **The floor under every threshold: a description that only restates what the declaration already
  says is deleted, not improved, and `jsdoc/informative-docs` reports it at `error`.** The
  declaration is documented correctly by having no block at all.

```typescript
// Disallowed: each says what its own name says, and each fails `jsdoc/informative-docs`.
/**
 * The item's id.
 */
readonly itemId: string;

/**
 * Formats a name.
 */
const formatName = (name: string): string => {
  /* ... */
};

/**
 * Defines the props for SittingSummary.
 */
interface SittingSummaryProps {}
```

### The Why Threshold Is a Radius

- **The why threshold names the boundary the justification must clear.**
- **It is checked by deletion: remove everything inside the boundary and ask whether the sentence
  could still be known.**
- **A why at the `declaration` radius must not be derivable from this declaration and its own body,
  and it may still be about other code in the repository.**
- **A why at the `file` radius must not be derivable from anything in this file, and it may still be
  about other files and packages.**
- **A why at the `repository` radius must not be derivable from any code in the repository, and it
  may only be about the world outside it.**

- **Every JSDoc leaf sits at `repository`.** The two comment leaves of
  `docs/wiki/practices/code-quality/style/commenting/stylesheets/applications.md` are the only ones
  moved, to `declaration`.

### Reach

- **Reach is a level of the taxonomy, not a modifier: a leaf whose thresholds vary by reach splits
  into `exposed` and `internal` children, each stating its own pair.**
- **A declaration that is exported, or a public class member, is `exposed`; a module-local
  declaration, or a private or protected member, is `internal`.**

### The Opening Follows the Vantage

- **The first sentence says what the declaration is from the position the reader stands in when they
  meet it.** The rule fixes the frame and leaves the wording open.
- **An agent, which the reader invokes and which does something, opens on a predicate whose subject
  is the declaration.**
- **A value, which the reader reads a value off, opens on a noun phrase naming what the value is.**
- **A slot, which the reader supplies and which settles something when supplied, opens on a noun
  phrase naming what supplying it settles.**
- **A definition, which the reader refers to as a shape or a fixed quantity, opens on `Defines`, or
  on `Describes` for a shape mirroring something outside the code.**

- **The test is mechanical: put the declaration's own name in front of the sentence, with the
  connector its vantage takes, and see whether it parses.**

```text
Agent        sortRoster        →  sorts the roster by the item's display name.
Value        timeoutMs      is →  the number of milliseconds before the request is abandoned.
Slot         isAnimated     is →  whether the bar animates as its value changes.
Definition   CapturedMoment    →  describes a moment as it is stored.
```

- **A property opens on a noun phrase.** That holds for every member of an interface, a type or a
  class, props interfaces included, whoever supplies it. A static field is the exception: it is a
  constant reached through its class and opens as one. `Holds`, `Identifies`, `Records`, `Names` and
  `Defines` are all out on a property. `Whether …` is the boolean opener, and a timestamp takes
  `The instant …` rather than `When …`. A method takes the agent vantage, and a function, a
  component, a type and a constant keep their own verbs.

```typescript
// Disallowed: `Holds` is an agent's verb on a value, `Defines` is a definition's verb on a property
// that is not a shape, and `Records … when` opens on a verb and an interrogative.
/**
 * Holds the number of milliseconds before the request is abandoned.
 */
readonly timeoutMs: number;

/**
 * Defines the warmup portion of an instance.
 */
readonly warmupMs: number;

/**
 * Records when the artifact was produced, in epoch milliseconds.
 */
readonly producedAt: number;
```

```typescript
// Correct: each property opens on a noun phrase, the one a caller supplies included.
/**
 * The number of milliseconds to wait before this instance can be used.
 */
readonly warmupMs: number;

/**
 * The instant the artifact was produced, in epoch milliseconds.
 */
readonly producedAt: number;

/**
 * Whether the bar animates as its value changes.
 */
readonly isAnimated?: boolean;
```

- **Name a role, never a syntactic kind.** An opening may classify what it documents only where the
  classifier names a kind carrying its own contract. The list is closed: `A component that…`,
  `A hook that…`, `A type guard that…`, `A type assertion that…`, `A callback invoked…`,
  `An {@link Error} that…`, `An extension of {@link Base}…`. `class`, `method`, `function`,
  `property`, `interface`, `constant` and `variable` name the declaration form the reader is already
  looking at, and are stripped. An `Error` subclass may also open on `Thrown when…`.

```text
Correct: the classifier names a contract, or the sentence opens on its verb.
  A component that renders one kept response and the way back to its session.
  A type guard that narrows a payload arriving over the room's data channel.
  Owns the lifecycle of a subscriber's saved responses.

Disallowed: the classifier names the declaration form, which the reader can see.
  A class that owns the lifecycle of a subscriber's saved responses.
  A property on the props interface that holds the item's id.
```

- **Three things are fixed: the vantage, the ban on syntactic classifiers, and the floor that no
  opening restates the name.** Everything else is free, and two blocks at one leaf may open on
  different verbs.

### The Why Comes From Outside the Code

- **The why on any leaf is held to one test no threshold relaxes: no code anywhere tells you this.**
  Not this body, not another file, not another package, not the framework's source. A sentence about
  what the api does, what the capture agent sends or what the console renders is about code somebody
  can open.
- **A why comes from one of these, and a sentence that cannot name its source is not a why: a
  business rule; a product decision; an external system's constraint; a specification; a fact about
  the data in production; a failure that was observed.**
- **None of these qualifies, however phrased: what the body does, in any register; what a framework
  mechanism does; what another file does with this declaration; what another package does; what the
  type already says.**
- **Delete the repository and ask what survives.** A provider's rate limit, a plan's allowance, a
  signed agreement and the HTML specification survive; "the api keeps the id after the conversation
  is deleted" does not. A why that fails is narration, and the whole block goes with it.
- **Then ask what the reader would get wrong without it.** General knowledge of the platform
  survives the deletion (a request without a timeout can hang, a provider can be down) and is never
  a why. A why earns its place only where a competent reader of this stack would otherwise do
  something concrete wrong: violate a constraint, change a value, reverse a decision, reintroduce a
  failure. Where the honest answer is nothing, the sentence is deleted, and a block whose only why
  fails this test goes with it, the what included.

```typescript
// Disallowed: true, external, and known to everyone. Nothing in it changes what a reader does.
/**
 * Defines how long a roster request waits before it is abandoned, in milliseconds.
 *
 * A request without a timeout can hang indefinitely if the provider never responds.
 */
const RosterRequestTimeoutMs = 90_000;
```

```typescript
// Correct: a reader who did not know this would lower the value and report a healthy provider as
// down. The sentence says what they would get wrong.
/**
 * Defines how long a roster request waits before it is abandoned, in milliseconds.
 *
 * The roster provider holds a connection open for up to ninety seconds while it warms a cold index,
 * so a timeout under that reports a healthy provider as unavailable on the first request of the
 * day.
 */
const RosterRequestTimeoutMs = 90_000;
```

### A Block Attaches to the Narrowest Thing It Is About

- **A parent (a component, a class, a function, a file) carries a block only for what nothing inside
  it can own.**
- **An explanation about one prop or one field belongs on that member, inside the props interface or
  the type.**
- **An explanation about one value inside the body belongs on a named constant, extracted to carry
  it.**
- **An explanation about one element in the markup belongs on the component that renders that
  element.**
- **An explanation about one method's contract belongs on that method, never the class.**
- **An explanation about one parameter belongs on that parameter's `@param`.**
- **An explanation about nothing narrower than the whole belongs on the parent, and only here is the
  parent's block right.**

```tsx
// Disallowed: three sentences on the component, each about something inside it that could hold the
// sentence itself — a prop, a value, and a child element.
/**
 * Renders the sitting summary card.
 *
 * `allowed` is null when the plan is unmetered rather than zero. The card is capped at four lines
 * because a longer excerpt pushes the action row below the fold. The retake control is an anchor
 * rather than a button because it sits inside the row's link.
 */
export const SittingSummary: FC<SittingSummaryProps> = ({ sitting }) => {
  /* ... */
};
```

The correct form moves each sentence to the declaration it is about (the member, an extracted
constant and the child component), and the parent, having nothing left that only it can own, keeps
no block.

### A Block That Rescues a Name Is a Defect

- **When a block is needed to say what a declaration does, the response is a rename.** A block
  carrying a why does work no name can do and stays at any threshold; a block carrying a what the
  name should have carried does not.

```typescript
// Disallowed: the block says what the number means and that the sitting is not mutated, both of
// which belong in the name, where the call site can see them.
/**
 * Extends the sitting by the given number of minutes, returning a new sitting and leaving the
 * original untouched.
 */
export const extend = (sitting: Sitting, amount: number): Sitting => {
  /* ... */
};
```

```typescript
// Correct: the name carries both answers, so the block has nothing left to rescue.
export const extendedByMinutes = (sitting: Sitting, minutes: number): Sitting => {
  /* ... */
};
```

- **A floor, not a ceiling: a block that clears its leaf's thresholds is never removed for being
  unrequested.** What the thresholds delete is the block that fails them: the what standing alone at
  `why-bound`, the why inside the radius.
- **Never volunteered: a block is written because the declaration being changed earns one, never
  because a file looked undocumented.**
- **Unless explicitly requested, never add a file-level block to a file that has managed without one
  (a script excepted, which requires one), and never add a block to a declaration the change does
  not touch.**
- **A declaration being added or modified takes the block its leaf earns.**
- **Where an untouched file or declaration genuinely warrants a block, say so and let the developer
  decide.**

```typescript
/* Disallowed: the task was to fix the rate limit. The header documents a file nobody asked about,
   and every claim in it is now a thing that can go stale. */
/**
 * Reminder dispatch.
 *
 * Sends the reminder queue in batches and reports failures to the caller.
 */
const ReminderDispatchRatePerSecond = 10;
```

## The Why Carries Only What the Code Cannot Say

- **A sentence a competent reader could derive from the code (the lines in front of them, or any
  other file in the repository) goes.**
- **Implementation narration is the how wearing the why's clothes: prose restating the mechanism in
  better English than the code.**
- **A paragraph none of whose sentences survive was narration whatever its subject.**

```tsx
// Disallowed: the fetcher, the single prop and the revalidation are all visible directly below, so
// the block restates the file in prose.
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
// Correct: the release agreement is a signed document no file contains, and it constrains the
// composition, so no element inside the component can carry it.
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
```

This rule bans the **implementation** kind of narration;
`docs/wiki/practices/code-quality/style/commenting/comments.md` bans the **step** kind (`// First,`,
`// Now we…`).

## The What Line Stands or Falls With the Why

- **Wherever the what does not stand alone, a block is what-plus-why or it is nothing.**
- **When the why fails the test, the whole block goes, opener included: trimming a narrated block
  back to its opening line is the wrong repair every time.**
- **When the why survives, the what stays even though it is redundant.** The exception is a leaf
  whose what threshold lets the sentence stand alone.

## Nothing That Can Go Stale Without a Code Change

- **A block never carries information whose correctness is owned outside the file, on the terms
  `docs/wiki/practices/code-quality/style/commenting/comments.md` sets for a comment.**
- A tracker or spec reference is `docs/wiki/practices/code-quality/external-references.md`.
- **Historical context of every kind is left out: the bug it fixed, the incident that motivated it,
  what the code replaced, who asked for it, when it landed.**
- **Comparative phrasing, such as "a flatter version of the previous config", fails the same test.**
- **What a block says is what the declaration is and why it is shaped that way _today_.** An
  observed failure is still a why, stated as what happens today under its condition (a codepoint
  sort files names carrying diacritics after `Z`), never as the event that once happened.

```typescript
// Disallowed: the second paragraph is the history of the value, which goes wrong with nothing in
// this file edited.
/**
 * Defines how many reminders are dispatched each second.
 *
 * Lowered from twenty after the reminder backlog of the spring launch.
 */
const ReminderDispatchRatePerSecond = 10;

// Correct: the why is the constraint the value answers to today.
/**
 * Defines how many reminders are dispatched each second.
 *
 * The messaging provider rejects a sender that exceeds ten messages a second for the rest of the
 * minute, so a faster rate delays every reminder rather than speeding any of them up.
 */
const ReminderDispatchRatePerSecond = 10;
```

## A Block Is Only as Specific as Its Point

- **A block states a fact only as specifically as its purpose needs.** A count, an enumeration of
  members or callers, a version, a line number, a figure or a word such as "currently" that nothing
  generates or checks is replaced with the general statement.
- **A specific that is the block's point stays: a threshold the code enforces, or an external
  constant.** A tool produces or checks it.
- The specifics, the test and the argument are
  `docs/wiki/practices/documentation/durable-statements.md`.

```typescript
// Disallowed: the second paragraph counts and names the callers, which change without this file.
/**
 * Resolves the {@link Item} a {@link CapturedMoment} was recorded for.
 *
 * Three routes call it today: the transcript, the roster and the moment detail.
 */

// Correct: the block stops at the what, which no added caller makes false.
/**
 * Resolves the {@link Item} a {@link CapturedMoment} was recorded for.
 */
```

## A Block States Behavior Exactly

- **A block that is approximately true is worse than none: the wrong verb, a condition stated as an
  outcome, an error path left out.**

```typescript
// Disallowed: it resolves only if the room is already closed, and otherwise waits a fixed timeout
// and rejects.
/**
 * Resolves once the room has closed.
 */

// Correct: the two outcomes and the condition separating them are stated.
/**
 * Resolves immediately when the room is already closed, and otherwise rejects after the timeout
 * without waiting for a close that may still arrive.
 */
```

- **Changing described behavior means changing the block in the same edit; a block left behind is a
  defect that change introduced.** Nothing lints this; a review is its only checker.

## Ordering and Paragraphs

- **Write formal English, complete per `docs/wiki/practices/documentation/complete-sentences.md`.**
- **The first paragraph always states what the declaration does.**
- **Whatever else the reader needs (business context, a rationale, an edge case) follows in its own
  paragraph, separated by a blank line and never woven into the opening sentence, each further
  concern taking a paragraph of its own.** Most declarations stop after one paragraph.

```typescript
// Correct: the API description leads, and the business context lives in the second paragraph.
/**
 * Defines the error message shown when saving an {@link Experience} whose start date falls after
 * its end date.
 *
 * This is the only date-related error expected to reach the user, as every other violation in the
 * {@link ExperienceSchema} is prevented by the form's own mechanics.
 */
export const InvalidDateRangeErrorMessage = 'The start date must come before the end date.';
```

```typescript
// Disallowed: the block opens on how the value is used, so the reader has to infer what it is.
/**
 * This constant is keyed off in the form's submit handler, to log the case where schema validation
 * produced a submit-blocking error that was not expected.
 */
export const InvalidDateRangeErrorMessage = 'The start date must come before the end date.';
```

- **A block is prose, not a list of observations.** Each sentence follows from the one before it by
  continuing the thought, qualifying it, or drawing its consequence. A sentence that does not follow
  belongs in its own paragraph or not in the block. The `Stop` JSDoc check reports one case of this,
  a body paragraph after the opening one, of three or more sentences, in which no sentence after the
  first links back to the one before; the check is a net rather than the test, which stays the
  reader's, and its advice puts presence before shape.

```typescript
// Disallowed: four unrelated facts sharing a paragraph, none of them leading anywhere.
/**
 * Loads a subscriber's saved responses.
 *
 * The results are ordered newest first. A save outlives its conversation. Deleted conversations
 * leave their saves behind. The transcript route handles the missing case.
 */
```

```typescript
// Correct: one thought, carried through three sentences that each depend on the one before it.
/**
 * Loads a subscriber's saved responses, newest first.
 *
 * A save outlives the conversation it was taken from, because a subscriber keeps their saves for
 * the life of the account rather than the life of any one session. A save can therefore name a
 * conversation nobody can open, which callers handle rather than treat as corruption.
 */
```

- **A paragraph holds two to four sentences, then a break.** One sentence alone is a complete
  paragraph.
- **Past four sentences, break; two one-sentence paragraphs in a row want joining unless the
  ordering rule separated them.** Nothing lints this.
- **A block earns length by having more to say, never by saying the same thing at greater length.**
  Delete each sentence in turn and name what the reader no longer knows; a sentence whose deletion
  costs nothing is deleted, and a paragraph that is the one above it rephrased is never added.
- **Four prose habits are banned by name:**
  - **The aphorism is banned: a framing sentence that sounds like a thesis and states no fact, such
    as `Every constraint on a likeness is finally a constraint on what may appear beside it.`**
  - **Stacked asides are banned: one parenthetical mid-sentence is fine, and two turn the sentence
    into a puzzle the reader reassembles.** An aside sits in parentheses or commas, never between em
    dashes, per `docs/wiki/practices/documentation/prose-style.md`.
  - **The inversion is banned: a subordinate clause front-loaded and the subject withheld.**
    `A box shorter than the likeness is wide loses the difference from both ends` says
    `A short box crops the image at the top and the bottom`.
  - **State the purpose as a purpose rather than leaving the reader to work out which sentence was
    the point.**
  - **The literary closer is banned: a final flourish restating what the block already said in
    better clothes, such as `Order, in the end, is a local matter.`**

```typescript
/* Disallowed: an aphorism opens it, two em-dash asides split the middle sentence, and a flourish
   closes it. */
/**
 * Sorts the roster by the item's display name.
 *
 * A sort is only ever as good as the alphabet it assumes. The comparison — locale-aware rather than
 * the platform default — keeps the names carrying diacritics out of the tail — where a codepoint
 * sort files them, after `Z`. Order, in the end, is a local matter.
 */
```

```typescript
/* Correct: the same facts, in one sentence carrying one aside. */
/**
 * Sorts the roster by the item's display name.
 *
 * The comparison is locale-aware because the roster ships with names carrying diacritics, and a
 * codepoint sort files them after `Z` (visible to the reader as a handful of larder stranded at
 * the bottom of an otherwise alphabetical list).
 */
```

### A Discrete Set Inside a Block Is a List or a Table

A block is prose, and the ban on a list of observations is not a ban on a list. Four rules separate
the two:

- **No scattered fragments.** A paragraph of sentence fragments each aimed at one thing inside the
  declaration (`'min-h-0' because of X`, then in the same or the next paragraph
  `'max-w-full' because of Y`) is not prose. Each fragment belongs on the thing it is about, per _A
  Block Attaches to the Narrowest Thing It Is About_; where several genuinely belong on this
  declaration, they are a list, below, and never a paragraph of fragments.
- **A sentence opens on a capital letter, never on a code reference.** Not on a lowercase
  identifier, a path, a package name or a flag, and not on a quoted or backticked one. This holds
  for every sentence of the block, not only the first. A sentence that would open on a reference
  opens instead on a noun phrase naming what the reference is, with the reference inside it, so the
  block reads as prose rather than as a set of labelled notes:

  ```typescript
  // Disallowed: the second sentence opens on a lowercase path.
  /**
   * Resolves the entry the main process loads. `electron/` runs in Node, so the entry imports no
   * browser global.
   */

  // Correct: the second sentence opens on a noun phrase that names the path.
  /**
   * Resolves the entry the main process loads. The directory `electron/` runs in Node, so the entry
   * imports no browser global.
   */
  ```

- **Use a numbered list for a discrete set under one umbrella.** The what, then a sentence saying
  what the items represent, ending in a colon, then the items, each opening on a bold term where the
  items are cases, with continuation lines indented to the text:

  ```typescript
  /**
   * [The what.]
   *
   * [What the items below represent]:
   *
   * 1. **Item 1**: a description that runs past one line and continues indented to the text it
   *    belongs to
   * 2. **Item 2**: a description on one line
   * 3. **Item 3**: a description on one line
   */
  ```

- **The introducing sentence of a numbered list may be the what itself, where the items are the
  declaration's purpose.**

  ```typescript
  /**
   * An extension of {@link ThirdPartyClient} that adds the behavior the library leaves out:
   *
   * 1. **Typed events**: the {@link ThirdPartyClient} emits every event with an `any` payload, so
   *    the subclass declares the payload type per event name and rejects an unknown one at the
   *    boundary rather than letting it reach a handler.
   * 2. **Replay on reconnect**: the {@link ThirdPartyClient} drops the calls queued while its socket
   *    was down, so the subclass holds them and replays them once the session is re-established.
   */
  ```

- **The bold term of a numbered list item names a case: a frame the component renders in, a state
  the value takes, a branch the caller can be on.**

  ```typescript
  /* Correct: the items are cases, and each opens on the case it covers. */
  /**
   * The height the pane takes, by where the split falls:
   *
   * 1. **Below the split**: a share of the viewport, so the likeness never pushes the notice off
   * 2. **Above the split**: whatever the likeness needs
   */

  /* Disallowed: the same two cases, each buried mid-sentence, so both have to be read to find the
     one that applies. */
  /**
   * The height the pane takes, by where the split falls:
   *
   * 1. A share of the viewport below the split, so the likeness never pushes the notice off
   * 2. Whatever the likeness needs above the split
   */
  ```

- **Items that are not cases take no term: two properties of one behavior are a plain list.**

  ```typescript
  /* Disallowed: the items are two facts about one cap rather than two cases, so the terms invent a
     distinction the code does not make. */
  /**
   * How the cap is set:
   *
   * 1. **Share**: as a share of the viewport rather than as a fixed pixel count
   * 2. **Container**: against the container rather than against the window
   */

  /* Correct: the same two facts, as the plain list they are. */
  /**
   * How the cap is set:
   *
   * 1. As a share of the viewport rather than as a fixed pixel count
   * 2. Against the container rather than against the window
   */
  ```

- **Use a table where the content is two-dimensional or comparative.**
- **A sentence above a table says what it holds, ending in a colon, on the same terms as a list's.**
- **Every line of a table stays within 100 characters, with cell text shortened to fit (brevity over
  formal sentences inside a cell, as long as the meaning survives) and never the table abandoned and
  never a table that overflows.**

A list or a table is markdown-shaped text, not the HTML markup
`docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md` bans.

## A Block Annotates a Declaration

- **It annotates a declaration.** A `/** */` block on a statement inside a function body is an
  inline comment whatever its syntax, and so is one on a **property of an object literal**. The fix
  is never to demote the block to `//`: extract the logic into something that can be documented, or
  delete it where the literal's keys already say what they hold.
- **A declaration object is the one literal whose properties are declarations.** Where a typed
  factory turns each key of an object literal into a named member, and its type keeps each
  property's documentation, the property is that member's declaration and hover shows its block at
  every read. `createEnvironment`, from `@larder/environment`, is the case: each key becomes a
  property of the environment it returns. The block takes `record-types|data-shapes|members`, at
  `name-gap` and opening on a noun phrase. A property nested inside one of those keys is still one
  value in one expression.

  ```typescript
  // Correct: `bucket` becomes `env.bucket`, so hover shows the block wherever it is read.
  export const env = createEnvironment({
    /**
     * The bucket the evaluation runner writes each run's artifacts to.
     */
    bucket: { schema: nonEmptyString(), source: 'EVAL_BUCKET' },
  });

  // Disallowed: `source` is one value inside the declaration, and no read of `env` surfaces it.
  export const env = createEnvironment({
    bucket: {
      schema: nonEmptyString(),
      /**
       * The variable the deployment sets the bucket in.
       */
      source: 'EVAL_BUCKET',
    },
  });
  ```

- **Link, do not quote.** Use `{@link Name}` for any concrete construct and backticks only for
  literals, shapes and primitives.
- **Document members on the members.** An interface, type, class or enum is documented per member,
  never with `@property` tags or a bulleted list on the root block.

## Referencing a Construct With `{@link}`

- **Use `{@link}` liberally, for a concrete construct (a type, an interface, a class, a component, a
  function, a method, an enum, a constant) whether declared here, imported, or defined in a
  third-party package.**
- **A primitive or built-in shape (`string`, `number`, an inline object shape) never takes a link.**
- **A noun with no construct behind it is worth a second look: sometimes the thing has no name and
  should get one, per `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`;
  where it genuinely has none (the viewport, the reader, the split), plain prose is correct.**

```typescript
// Correct: the constructs are linked and the primitive is not.
/**
 * Resolves the {@link Item} a {@link CapturedMoment} was recorded for.
 *
 * @param {string} momentId The moment's id, as a `uuid`.
 *
 * @returns {Item | null} The item, or null when the sitting has been deleted.
 */
```

```typescript
// Disallowed: `string` has nothing behind it, and backticks on a real type withhold the reference.
/**
 * Resolves the `Item` a moment was recorded for.
 *
 * @param {string} momentId The moment's id, as a {@link string}.
 */
```

- **The reference does not have to resolve.** A `{@link}` naming something this file neither
  declares nor imports is correct. Never add an inline `import('./types').X` to make it resolve, and
  never add a type-only import for the block: `@typescript-eslint/no-unused-vars` reports it.

```typescript
// Correct: `AlignedMoment` is neither declared nor imported here, and the reference still stands.
/**
 * Describes a moment before the transcript has been aligned to the recording.
 *
 * The aligned form is {@link AlignedMoment}, which every read path returns.
 */
```

```typescript
// Disallowed: the import exists only so the block's link resolves, so the module appears to depend
// on a type it never uses.
import type { AlignedMoment } from './aligned-moment';
```

## Citing a Source With `@see`

- **`@see` cites a resolvable construct whose own documentation carries the explanation, with a
  sentence saying what the reader will find there.**
- **A URL is never cited: a specification or vendor page is an external reference, and the
  constraint the code answers to is stated in the block.**

```typescript
// Correct: the citation names a construct and says what the reader will find there.
/**
 * Formats a person's name for display.
 *
 * @see {@link FormatNameOptions} for the options available.
 */
```

```typescript
// Disallowed: the citation is a URL to the framework's own contract, which is never a why, and the
// constraint it stands for is left unstated.
/**
 * Debounces a callback, cancelling any call still pending when the component unmounts.
 *
 * @see {@link https://react.dev/reference/react/useEffect} — the cleanup contract this relies on.
 */
```

- **An argument is written once, on the declaration that owns it.** Every other block that needs it
  points with `@see {@link Other}` and adds nothing of its own. The recurring case is a parameter
  whose type is documented already.
- **A documented type is cited, never re-described.** When a parameter's type is itself a documented
  construct, the parameter's description says what the parameter is for in one sentence and stops:
  it never restates the type's purpose or enumerates its members.

```typescript
// Disallowed: the parameter's description re-documents the type and its members.
/**
 * Formats a person's name for display.
 *
 * @param {FormatNameOptions} [options]
 *   The options controlling the formatting. `casing` selects title, upper or lower case, and
 *   defaults to title case when it is not supplied.
 */
```

The tag `@see` is positioned by the linter: `jsdoc/sort-tags` moves it to the head of the block,
directly after the description, wherever it was typed, so a `@see` inside a parameter's description
is hoisted out.

- **A citation for the declaration is `@see`; a reference inside a sentence is `{@link}`, which the
  sorter never touches, so `…using the casing {@link FormatNameOptions} selects.` stays in its
  sentence while `@see {@link FormatNameOptions} for the options available.` lands at the head.**
