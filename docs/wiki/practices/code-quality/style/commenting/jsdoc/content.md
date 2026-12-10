<!-- Rule-sync: aa144aeecc5d -->

# What a Block Says

<!-- illustrative-names: @larder/environment -->

A documentation block carries two things and refuses a third. Getting that division right settles
most of what is hard about writing one, and the two thresholds in
[Applications](./applications/index.md) are statements about when the first may stand alone and how
far outside the code the second has to come from. That page also splits a leaf into `exposed` and
`internal` children by who meets a declaration's name without its body: anyone importing an exported
declaration, or holding an instance of a class, meets a public member by its name and type alone,
while a reader of a module-local declaration or of a private or protected member is already in the
file.

## Content

The three terms this page defines (the what, the why and the how) are used throughout this module,
and they are worth fixing precisely, because the failures that survive review are the ones where a
writer believed they were producing one and produced another.

### What Belongs Here

This page defines the what, the why and the how, and sets the test that separates a genuine why from
prose restating the code, the order the two permitted parts appear in, the sentence-level
conventions a description follows, and the bars against a block that goes stale or is only
approximately true.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether a given declaration earns a block at all**: [Applications](./applications/index.md)
- **The delimiters, tags and wrapping**: [Format](./format.md)

## The Three Terms

Everything a block could say falls under one of three terms. Two are what a block carries and the
third is what it refuses:

1. **The What**: the declaration's job, in one sentence
2. **The Why**: context no code in the repository states
3. **The How**: the mechanism, which no block carries

### The What

The what is the declaration's job, stated as one sentence. It answers what the reader is looking at,
and it is the block's opening line.

### The Why

The why is context no code in the repository states: a business rule, a product decision, an
external system's constraint, a specification, a fact about production data, a failure that was
observed. The boundary is the repository, never the file: a sentence about what another file or
another package does is a sentence about code somebody can open, and
[Applications](./applications/index.md) fixes how far outside the code a why has to come from. It
follows the what, in its own paragraph.

### The How

The how is the mechanism: what the unit holds, what it calls, what happens when it runs, how its
pieces relate. It is never written, at any threshold, on any kind of declaration.

### The Three Together

```typescript
/* Correct: the first paragraph is the what, the second is a why that comes from outside the
   repository — a fact about the data in production. Nothing in either describes how the sort is
   performed. */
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
/* Disallowed: the second paragraph is the how — it narrates what the body and the comparator do,
   which a reader can see in the code, rather than a fact from outside the repository. */
/**
 * Sorts the roster by the item's display name.
 *
 * The roster is copied with a spread and the copy is sorted with the locale-aware comparator, so
 * the array the caller passed in is left unmodified.
 */
const sortRoster = (roster: Item[]): Item[] => [...roster].sort(byLocaleDisplayName);
```

The asymmetry between the three is the point. The what is always permitted and is sometimes
sufficient on its own. The why is what most blocks are written for and is held to a bar that moves
by application. The how is disallowed unconditionally, and no amount of importance, export breadth
or architectural centrality earns it.

## The What Opens the Block

The opening sentence states the what, and **which grammatical form it takes depends on the
declaration**, not on a rule that can be stated once here. A function opens on a predicate, because
a caller invokes it and the verb is what separates a function that **loads** a journey from one that
formats, caches or invalidates one. A member read off an instance opens on a noun phrase, because a
member does nothing and a verb in front of it describes an act that never happens. A prop the caller
supplies opens on one too, for the reason worked through at the end of this section. A static field
is the one class member that does not: it is a fixed quantity reached through its class's name
rather than read off an instance, which is the definition vantage, so it opens on `Defines` as a
constant does.

That variation is not a free choice. It is decided per kind of declaration by the vantage rule in
[Applications](./applications/index.md#the-opening-follows-the-vantage), the vantage being the
position the reader stands in when they meet the declaration. The rule fixes the frame the sentence
is written in and leaves the wording open inside it. What this page owns is what holds at every
vantage: the sentence has a subject, and the reader can tell what it is.

Two forms fail wherever the vantage wanted a verb, and they fail for one reason: neither leaves the
reader a subject to attach the sentence to.

A **caption** is the first. It names a thing and leaves the reader to supply the relationship
between the name and what is being said about it. The defect is easy to miss because a caption is
not wrong about anything: `The subscriber's journey, newest first.` on a function describes the
return value accurately and reads as English, and what it withholds is the verb.
`Loads the calling subscriber's journey, newest first.` costs a word and settles it. The noun phrase
survives the correction; it becomes the sentence's object.

An **interrogative** opener is the second, and the same defect in a more visible form. `Whether`,
`Where`, `What`, `Which`, `When` and `How` each begin the answer to a question the reader was never
asked, and a pronoun (`It`, `This`) begins a sentence whose subject the reader has to reconstruct:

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

`Whether` deserves its own note, because whether it is a defect depends entirely on the vantage. On
a type, which takes the definition form, opening with it is a caption:
`Defines whether each {@link TimelineMomentKind} points back at a source.` is correct and
`Whether a kind's moment points back at something.` is not, and the only difference between them is
which word comes first. On a boolean prop, which is a property,
`Whether the bar animates as its value changes.` is the finished sentence and prefixing a verb to it
is the error.

The general shape of the caption failure is worth stating once, so neither half of this section is
over-applied. A caption is a sentence **missing a verb its vantage required**. It is never a
sentence whose vantage never wanted one, and
`The number of milliseconds before the request is abandoned.` on a member is finished as it stands.

The convention is stated in words rather than left to the examples, because an example teaches by
pattern, and a pattern nobody names is one a writer misses without ever disobeying anything. A
writer who follows every stated rule still breaks a convention the examples only show.

## The Why Carries Only What the Code Cannot Say

Saying a block needs a why is not enough on its own, because the failing blocks all have one: a
second paragraph, fluent and abstract, that looks exactly like a rationale. What separates a real
why from that impostor is where its information comes from.

The impostor is **implementation narration**, and it is the how wearing the why's clothes. It is
prose restating the mechanism in better English than the code states it in. It is seductive
precisely because it is well written: abstraction reads as insight, and a sentence like "a
self-contained leaf that owns its fetcher and its pending state" sounds like something learned
rather than something observed. It was observed, from the twenty lines directly below it, and every
reader could observe the same.

Two costs follow, and the second is the worse one. The block buys nothing, since its content was
already on screen. And it commits the repository to maintaining a second description of the
mechanism, which nothing checks and which is wrong the first time the body changes.

Underneath both is the premise that makes the ban absolute rather than a matter of degree:

> Truth can only be found in one place: the code. Only the code can truly tell you what it does. It
> is the only source of truly accurate information.
>
> Robert C. Martin, _Clean Code: A Handbook of Agile Software Craftsmanship_ (Prentice Hall, 2008),
> p. 54

A block describing the mechanism is not a shortcut to that truth, it is a **rival account** of it.
The rival is the one nothing verifies. That is the answer to the objection this ban attracts, which
is that a well-written summary spares a reader twenty lines. It does not spare them anything they
can rely on.

One test settles each sentence: **could a competent reader derive this from the code (the lines in
front of them, or any other file in the repository)?** If yes, the sentence goes. A paragraph none
of whose sentences survive was narration whatever its subject, and however carefully it was phrased.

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
```

```tsx
// Disallowed: the second paragraph narrates the markup below it, so the release agreement the
// component exists to honor is replaced by a description of how its two elements are laid out.
/**
 * Renders an item's portrait with the synthetic-likeness notice.
 *
 * The portrait and the notice render side by side in one row, and the notice reads the item's
 * name off the same prop the portrait does.
 */
export const ItemLikeness: FC<ItemLikenessProps> = ({ item }) => {
  /* ... */
};
```

The near-miss the test exists for is a sentence about another package (what the api retains, what
the agent sends). It reads as outside knowledge because the reader of this file cannot see it, and
it still fails, because the information is code somebody can open. Distance is not externality;
[Applications](./applications/index.md) works the case in full.

Narration is the family name, and it is always qualified by kind. This module bans the
**implementation** kind; [Comments and Deferred Work](../comments.md) bans the **step** kind:
`// First,`, `// Now we…`. Separating them is worth the two words: step narration describes the
writing of the code and is recognizable on sight, while implementation narration describes what the
code **is**, in the register of a design document, and survives review precisely because it reads
like the most thoughtful thing in the file.

## The What Line Stands or Falls With the Why

The two halves of a block are not independently justified, which is the part that decides what to do
once narration is found. Wherever the what does not stand alone, a block is what-plus-why or it is
nothing.

When the why fails the test, the whole block goes (opening line included). The what was only ever
there to introduce something that should not exist, and standing alone it restates the declaration's
own name. Trimming a narrated block back to its opener is therefore the wrong repair every time:
deleting the narration from the disallowed `UnsaveResponseButton` block and keeping
`Renders the control that takes one response off the subscriber's shelf` leaves a block saying
precisely what `UnsaveResponseButton` says.

When the why survives, the what stays, _even though it is redundant_. Its redundancy is not a defect
to trim, because a reason means nothing to a reader who does not yet know what the thing is. The
what earns its place by making the why readable, and it has no other claim.

The exception is a kind of declaration whose what threshold lets the sentence stand alone, because
there is no body for it to compete with. Each kind is a leaf of the taxonomy in
[Applications](./applications/index.md), and that page sets out where the line falls.

## Nothing That Can Go Stale Without a Code Change

A block is prose in a source file, and like a comment it has no mechanism keeping it true: nothing
fails when the world it describes moves and the file does not. So a block never carries information
whose correctness is owned outside the file, on the terms
[Comments and Deferred Work](../comments.md#nothing-that-can-go-stale-without-a-code-change) sets
for a comment. A tracker or spec reference is
[External References](../../../external-references.md), and the rest is historical context of every
kind: the bug it fixed, the incident that motivated it, what the code replaced, who asked for it,
when it landed. Comparative phrasing such as "a flatter version of the previous config" fails the
same test, and is wrong once the thing it compares against is gone.

None of that is lost by leaving it out, since commit messages, pull request bodies and the tracker
hold it and `git blame` reaches all three. What a block says is what the declaration is and why it
is shaped that way _today_. An observed failure stays a legitimate why, because it is stated as what
happens today under its condition (a codepoint sort files names carrying diacritics after `Z`)
rather than as the event that once happened, and the event is what goes stale.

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

A block can clear every staleness test above and still go false with nothing in its file edited,
because it counted or listed something the next ordinary change adds to. A block states a fact only
as specifically as its purpose needs: a count, an enumeration of members or callers, a version, a
line number, a figure or a word such as "currently" that nothing generates or checks becomes the
general statement. The specifics that stay are the ones the block exists to carry, such as a
threshold the code enforces or an external constant, and each is held by a tool. The argument, which
reaches pages and comments as well as blocks, is
[Durable Statements](../../../../documentation/durable-statements.md).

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

A block that is approximately true is worse than none, for the reason
[Comments and Deferred Work](../comments.md#a-comment-states-behavior-exactly) gives for a comment,
and it costs more: a doc is surfaced on hover at every use site, so a reader meets the imprecise
sentence wherever the name is used and never sees the body that would correct it. Imprecision is not
vagueness. It is a sentence close enough to read as correct and different enough to act on wrongly:
the wrong verb, a condition stated as an outcome, an error path left out.

```typescript
// Disallowed: it resolves only if the room is already closed, and otherwise waits a fixed timeout
// and rejects. A caller reading this on hover awaits it in a hot path.
/**
 * Resolves once the room has closed.
 */

// Correct: the two outcomes and the condition separating them are stated.
/**
 * Resolves immediately when the room is already closed, and otherwise rejects after the timeout
 * without waiting for a close that may still arrive.
 */
```

The obligation follows the code. Changing described behavior means changing the block in the same
edit, and a block left behind by a change is a defect that change introduced. Nothing lints a
block's precision, and a review is its only checker.

## Ordering and Paragraphs

Write formal English, in sentences
[Complete Sentences](../../../../documentation/complete-sentences.md) holds complete. A description
is one paragraph or several, and what fixes the shape is not a count but an order: **the first
paragraph always states what the declaration does**. Whatever else the reader needs (business
context, a rationale, an edge case) follows in its own paragraph, separated by a blank line and
never woven into the opening sentence, with each further distinct concern taking a paragraph of its
own.

Most declarations have nothing to add beyond what they are, and stop after one paragraph. That is
the common case rather than an impoverished version of a two-paragraph ideal. The rule is only that
context never arrives first, and never arrives fused to the sentence that identifies the thing.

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
// Disallowed: opens with how the value is used, so the reader has to infer what it is.
/**
 * This constant is keyed off in the form's submit handler, to log the case where schema validation
 * produced a submit-blocking error that was not expected.
 */
export const InvalidDateRangeErrorMessage = 'The start date must come before the end date.';
```

### A Block Is Prose, Not a List of Observations

The ordering rule fixes which paragraph says what. It does not make the sentences inside one hold
together, and that is the failure showing up most often in blocks written quickly: three or four
true statements about the declaration, each a complete sentence, assembled into a paragraph with
nothing connecting them. It reads as a set of notes that happen to share an indent.

A paragraph is prose. Each sentence follows from the one before it by continuing the thought,
qualifying it, or drawing its consequence, and a reader who covers the last sentence can predict
roughly what it will be about. Where a sentence does not follow, it belongs in its own paragraph,
which is the ordering rule doing its job, or it does not belong in the block at all.

```typescript
// Disallowed: four unrelated facts sharing a paragraph. Every sentence is true and none of them
// leads anywhere, so the reader assembles the relationship the writer declined to state.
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

The disallowed form is the one worth recognizing by shape, because every sentence in it passes
inspection on its own. What fails is the joins, and joins are what a reader uses to work out which
fact is the point and which are its supporting detail. The `Stop` JSDoc check reports one case of
it, a body paragraph after the opening one, of three or more sentences, in which no sentence after
the first links back to the one before; the check is a net rather than the test, which stays the
reader's, and its advice puts presence before shape, since a paragraph whose sentences are the how
is deleted rather than joined.

### Two to Four Sentences, Then a Break

A paragraph runs **two to four sentences**, and the count moves with their length: four short ones
or two long ones is the same paragraph's worth of reading. One sentence alone is a complete
paragraph and the most common shape in the corpus, since most blocks stop there.

Past four, break. A paragraph that keeps going has started a second thought without announcing it,
and the break is where the announcement goes. Under two, check the reverse: two one-sentence
paragraphs in a row want joining, unless the ordering rule is what separated them.

The two-to-four count is a shape guideline rather than a limit to count against. Nothing lints it,
and a paragraph is not wrong because it reached five short sentences that genuinely belong together.
What the count catches is the block that has quietly become a list, which is the list of
observations wearing a longer paragraph.

A block earns its length by having more to say, never by saying the same thing at greater length,
and the distinction is easy to lose while writing because both produce more text. The test is
subtractive: delete each sentence in turn and name what the reader no longer knows. A sentence whose
deletion costs nothing is deleted, however true it is and however well it reads. The same test
applied one level up catches the paragraph that is the paragraph above it rephrased, which is the
form the failure takes once a writer has learned to keep each paragraph short.

### Four Habits That Read as Insight

A block is written to be used, not admired. The ordering and paragraph rules shape what a block says
and how its sentences join, and four habits survive all of them, because each reads as insight and
is therefore the last thing a writer suspects. Each costs the reader a second pass over prose they
had already understood:

1. **The aphorism**: a framing sentence that sounds like a thesis and states no fact, such as
   `Every constraint on a likeness is finally a constraint on what may appear beside it.` It is the
   hardest of the four to cut, because it is the sentence the writer was pleased with.
2. **Stacked asides**: two parentheticals in one sentence. One mid-sentence is ordinary punctuation;
   two suspend the main clause twice, and the reader reassembles the sentence rather than reading
   it. An aside sits in parentheses or commas, never between em dashes, which
   [Prose Style](../../../../documentation/prose-style.md) bans outright.
3. **The inversion**: a subordinate clause front-loaded and the subject withheld.
   `A box shorter than the likeness is wide loses the difference from both ends` takes two passes,
   and `A short box crops the image at the top and the bottom` takes one. The same instinct leaves a
   purpose implied, so state the purpose as a purpose rather than leaving the reader to work out
   which sentence was the point.
4. **The literary closer**: a final flourish restating what the block already said in better
   clothes, such as `Order, in the end, is a local matter.` It is a sentence written because the
   paragraph felt unfinished, which is a feeling about the prose rather than a gap in the
   information.

```typescript
/* Disallowed: an aphorism opens it, two em-dash asides split the middle sentence, and a flourish
   closes it. The facts are the ones the block at the head of this page states plainly. */
/**
 * Sorts the roster by the item's display name.
 *
 * A sort is only ever as good as the alphabet it assumes. The comparison — locale-aware rather than
 * the platform default — keeps the names carrying diacritics out of the tail — where a codepoint
 * sort files them, after `Z`. Order, in the end, is a local matter.
 */
```

```typescript
/* Correct: the same facts, in one sentence that parses at speech pace, carrying one aside. */
/**
 * Sorts the roster by the item's display name.
 *
 * The comparison is locale-aware because the roster ships with names carrying diacritics, and a
 * codepoint sort files them after `Z` (visible to the reader as a handful of larder stranded at
 * the bottom of an otherwise alphabetical list).
 */
```

Neither block is wrong about the diacritics. What the first costs is the reader working out which of
its three sentences carries the constraint they have to respect, and the answer is the middle one,
under two asides.

### A Discrete Set Inside a Block Is a List or a Table

The prose rule on this page bans a list of observations, and it is worth saying plainly that it does
not ban a list. The two look alike on the page and are opposites in kind: a list of observations is
a paragraph of unrelated facts with the joins missing, and a list is a set of complete items that
share one umbrella and are presented as the set they are. The first fails because it withholds the
relationship; the second states it in the introducing sentence and then enumerates.

One reconciliation keeps this page and [Format](./format.md) from reading as a contradiction. Format
bans markup inside a block, and the ban is on HTML (`<p>`, `<b>`, `<pre>`), which a list or a table
is not: both are markdown-shaped text, read as text wherever the block is read. And the prose rule
on this page bans disconnected fragments, which a list of complete items sharing one umbrella is the
opposite of. Neither rule is loosened by this section.

Four rules keep a block on the right side of the line between a list and a list of observations, and
the first two are where blocks written quickly go wrong:

1. **No Scattered Fragments**: a paragraph of fragments, each aimed at one thing inside the
   declaration, is never written
2. **A Sentence Never Opens on a Code Reference**: a sentence opens on a word, and the reference
   lands inside it
3. **A Numbered List Carries a Discrete Set**: a set under one umbrella is a numbered list, its
   items opening on a bold term where they are cases
4. **A Table Carries Two-Dimensional Content**: content that is two-dimensional or comparative is a
   table, held within 100 characters

#### No Scattered Fragments

A paragraph of sentence fragments each aimed at one thing inside the declaration
(`'min-h-0' because of X`, then in the same paragraph or the next `'max-w-full' because of Y`) is
not prose. It breaks the rule that a block attaches to the narrowest thing it is about, which
[Applications](./applications/index.md#a-block-attaches-to-the-narrowest-thing-it-is-about) sets,
and it breaks it twice over: each fragment belongs on the thing it is about, and where several
genuinely belong on this declaration they are a numbered list and never a paragraph of fragments.

#### A Sentence Opens on a Capital Letter, Never on a Code Reference

Every sentence of a block opens on a capital letter, and the requirement reaches each sentence, not
only the first. The ban covers a lowercase identifier, a path, a package name and a flag, and a
quoted or backticked reference alike. A sentence that would open on one opens instead on a noun
phrase naming what the reference is, with the reference inside it: "The directory `electron/` runs
in Node", never "`electron/` runs in Node". The noun phrase costs two words and tells a reader who
does not know the reference what kind of thing it is, so the block reads as prose rather than as a
set of labelled notes. For the same reason, a comment does not open on the expression it explains.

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

#### A Numbered List Carries a Discrete Set

A discrete set under one umbrella takes a numbered list. The block opens on the what, then a
sentence saying what the items represent, ending in a colon, then the items, each opening on a bold
term where the items are cases, with continuation lines indented to the text:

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

The introducing sentence may be the what itself, where the items are the declaration's purpose:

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

The bold term is not decoration, and what it is for decides when it belongs. It names a **case**: a
frame the component renders in, a state the value takes, a branch the caller can be on, so a reader
who arrived knowing which case they are in finds their item without reading the others. That is the
whole of its job, and an item whose case is buried mid-sentence gives none of it back.

```typescript
// Correct: the items are cases, and each opens on the case it covers.
/**
 * The height the pane takes, by where the split falls:
 *
 * 1. **Below the split**: a share of the viewport, so the likeness never pushes the notice off
 * 2. **Above the split**: whatever the likeness needs
 */
```

```typescript
// Disallowed: the same two cases, each buried mid-sentence, so both have to be read to find the one
// that applies.
/**
 * The height the pane takes, by where the split falls:
 *
 * 1. A share of the viewport below the split, so the likeness never pushes the notice off
 * 2. Whatever the likeness needs above the split
 */
```

The converse is the one worth stating, because a writer who has learned the form applies it to every
list. Items that are not cases take no term. Two properties of one behavior are a plain list, and a
term in front of each announces a distinction the code does not make, which the reader then spends a
moment looking for.

```typescript
// Disallowed: the items are two facts about one cap rather than two cases, so the terms invent a
// distinction the code does not make.
/**
 * How the cap is set:
 *
 * 1. **Share**: as a share of the viewport rather than as a fixed pixel count
 * 2. **Container**: against the container rather than against the window
 */
```

```typescript
// Correct: the same two facts, as the plain list they are.
/**
 * How the cap is set:
 *
 * 1. As a share of the viewport rather than as a fixed pixel count
 * 2. Against the container rather than against the window
 */
```

#### A Table Carries Two-Dimensional Content

Content that is two-dimensional or comparative takes a table. A sentence above the table says what
it holds, ending in a colon, on the same terms as a list's. A table is used only where every line
stays within 100 characters, because nothing wraps a block and an overflowing table is unreadable in
the one place a block is read. Cell text is shortened to fit (brevity over formal sentences inside a
cell, as long as the meaning survives) rather than the table abandoned because the first draft
overflowed, and never a table that overflows.

## A Block Annotates a Declaration

Four further conventions follow from JSDoc being API documentation rather than commentary:

- **A block annotates a declaration.** A `/** */` block on a statement inside a function body is an
  inline comment whatever its syntax, and so is one on a **property of an object literal**: the
  second is the one that looks legitimate, because the syntax is identical to documenting a member
  of a type. The difference is what the block reaches: a member belongs to a named type and an
  editor surfaces its documentation at every use of that type, while a literal's property is one
  value in one expression and nothing surfaces anything. The fix is not to demote the block to `//`
  but to [extract](./extraction/index.md) the logic into something that can be documented, or, for a
  literal whose keys already say what they hold, to delete it.
- **A declaration object is the one literal whose properties are declarations.** The argument above
  turns on what a block reaches, and one kind of literal reaches as far as a type's member does. A
  typed factory that turns each key of an object literal into a named member, through a type that
  keeps each property's documentation, carries the block from the property to the member, so hover
  shows it at every read. `createEnvironment`, from `@larder/environment`, is the case: each key of
  the declaration becomes a property of the environment it returns, and the declaration is the only
  place that property is written down. A block there is a member's block in every sense that
  matters, so it takes `record-types|data-shapes|members`, at `name-gap` and opening on a noun
  phrase. The exception stops at the keys the factory turns into members: a property nested inside
  one of them is one value in one expression again.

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

  The condition on the factory's type carries the exception. A mapped type that iterates a computed
  key set, such as `Extract<keyof C, string>`, drops the documentation, and a block hover never
  shows is back to reaching nothing; a mapped type over `keyof C` whose keys an `as` clause filters
  keeps it.

- **Link, do not quote.** Use `{@link Name}` for any concrete construct and backticks only for
  literals, shapes and primitives. The rules are
  [Referencing a Construct](#referencing-a-construct-with-link) below.
- **Document members on the members.** An interface, type, class or enum is documented per member,
  never with `@property` tags or a bulleted list on the root block. Per-member blocks are what an
  editor surfaces at each use site, and a root-block list is not, which is the mechanical reason a
  member's what is triggered by a gap in its name rather than by a stylistic preference.

## Referencing a Construct With `{@link}`

Use `{@link}` liberally, and for one class of thing, a **concrete construct** (a type, an interface,
a class, a component, a function, a method, an enum, a constant). Each is something a person could
open. It applies whether the construct is declared in this file, imported into it, or defined in a
third-party package.

What never takes a link is a primitive or a built-in shape. `string`, `number`, `boolean`, an object
literal shape written inline: these are backtick material, because there is nothing to open and a
link on one is punctuation pretending to be a reference.

A noun the block cannot link is worth a second look before it is left as prose. Often the thing has
a name and the writer did not reach for it; sometimes it has no name and should get one, which
[Extraction](./extraction/index.md) governs. Where it genuinely has none (the viewport, the reader,
the split), plain prose is correct, and the second look cost one sentence.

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
// Disallowed: `string` has nothing behind it, and backticks on a real type withhold a reference the
// reader would otherwise follow.
/**
 * Resolves the `Item` a moment was recorded for.
 *
 * @param {string} momentId The moment's id, as a {@link string}.
 */
```

### The Reference Does Not Have to Resolve

A `{@link}` naming something this file neither declares nor imports is **correct**, and the
convention deliberately gives up editor cross-linking to keep it that way. That is a considered
trade rather than an oversight, because both ways of making such a reference resolve are worse than
the thing they fix.

An **inline import** resolves and is unreadable: `{@link import('./types').CapturedMoment}` spends
most of a 100-character line on machinery, and nothing checks that the path stays correct as files
move.

A **type-only import added for the block** resolves and lies. It puts a name in the import list that
no code uses, which reads as a dependency the module does not have, and
`@typescript-eslint/no-unused-vars` reports it. Making that pass would mean turning the rule off in
favour of a `tsconfig` setting that understands JSDoc. That trades a precise check for a looser one,
to buy an import that misrepresents the file.

So the requirement is relaxed. A `{@link}` marks a named construct that exists; whether the editor
can jump to it is a convenience, and the accepted casualty is that sometimes it cannot.

```typescript
// Correct: `AlignedMoment` is neither declared nor imported here, and the reference still stands.
/**
 * Describes a moment before the transcript has been aligned to the recording.
 *
 * The aligned form is {@link AlignedMoment}, which every read path returns.
 */
export interface UnalignedMoment {
  /* ... */
}
```

```typescript
// Disallowed: the import exists only so the block's link resolves, so the module appears to depend
// on a type it never uses.
import type { AlignedMoment } from './aligned-moment';

/**
 * Describes a moment before the transcript has been aligned to the recording.
 *
 * The aligned form is {@link AlignedMoment}, which every read path returns.
 */
export interface UnalignedMoment {
  /* ... */
}
```

## Citing a Source With `@see`

`@see` points at a **construct** whose own documentation already carries the explanation, so this
block does not have to repeat it. It cites a resolvable symbol and nothing else. A URL is never
cited: a specification or a vendor page is an external reference, which
[External References](../../../external-references.md) bans on every surface, and the constraint the
code answers to is stated in the block rather than pointed at.

```typescript
// Correct: the citation names a construct, and carries a sentence saying what the reader will find
// there rather than a bare name they have to open to find out whether it is relevant.
/**
 * Formats a person's name for display.
 *
 * @see {@link FormatNameOptions} for the options available.
 */
```

```typescript
// Disallowed: the citation is a URL, so the reader is sent to a document to learn a constraint the
// block should have stated.
/**
 * Formats a person's name for display.
 *
 * @see {@link https://www.unicode.org/reports/tr35/} for the casing rules the formatting follows.
 */
```

A link to a framework's documentation fails on a second count, because what it points at is the
framework's own contract, and a framework mechanism is never a why.

### An Argument Is Written Once

`@see` earns its place from a rule about the corpus rather than about any one block: an argument is
written once, on the declaration that owns it, and every other block that needs it points. The
pointing block adds nothing of its own: no summary of the argument, no restatement in shorter words,
since both are the same commitment in a smaller font.

What makes this stricter than it sounds is that two copies do not stay two copies of one thing. One
of them is edited, the other is not, and afterwards a reader holding both has no way to tell which
is current; the copy they happen to open is the one they believe. A pointer cannot drift, because it
has nothing of its own to be wrong about.

### A Documented Type Is Cited, Never Re-Described

When a parameter's type is itself a documented construct, the parameter's description says what the
parameter is **for** in one sentence and stops. It does not restate the type's purpose, and it never
enumerates the type's members: those are documented on the members, and a second copy here drifts
from them on the first change.

```typescript
/**
 * Defines options controlling how a name is formatted for display.
 */
interface FormatNameOptions {
  /**
   * The casing the resulting name is formatted in.
   */
  readonly casing: 'title' | 'upper' | 'lower';
}

// Correct: the options parameter gets a sentence, and the type it names carries the rest.
/**
 * Formats a person's name for display, accounting for multi-part names that are not a first and a
 * last name.
 *
 * @see {@link FormatNameOptions} for the options available.
 *
 * @param {string} name The name to format.
 * @param {FormatNameOptions} [options] The options controlling the formatting.
 *
 * @returns {string} The formatted name.
 */
export const formatName = (name: string, options?: FormatNameOptions): string => {
  /* ... */
};

// Disallowed: the parameter's description re-documents the type and its members, so two places now
// describe one thing and only one of them is where a reader of the type will look.
/**
 * Formats a person's name for display, accounting for multi-part names that are not a first and a
 * last name.
 *
 * @see {@link FormatNameOptions} for the options available.
 *
 * @param {string} name The name to format.
 * @param {FormatNameOptions} [options]
 *   The options controlling the formatting. `casing` selects title, upper or lower case, and
 *   defaults to title case when it is not supplied.
 *
 * @returns {string} The formatted name.
 */
export const formatName = (name: string, options?: FormatNameOptions): string => {
  /* ... */
};
```

### A `@see` Tag Is Positioned by the Linter

`@see` is a block tag, so `jsdoc/sort-tags` moves it to the head of the block, immediately after the
description. That holds however it was written: a `@see` typed inside a parameter's description is
hoisted out of it rather than left there, because the rule sorts every tag it is given and offers no
per-tag exemption.

The consequence is a division worth knowing while writing. A citation for the declaration is `@see`,
and it lands at the top whether or not it is typed there. A reference **inside** a sentence is
`{@link}`, which is an inline tag the sorter never touches, so it stays exactly where the prose puts
it.

```typescript
// Correct: the citation is a block tag at the head, and the in-sentence reference is an inline
// link.
/**
 * Formats a person's name for display, using the casing {@link FormatNameOptions} selects.
 *
 * @see {@link FormatNameOptions} for the options available.
 *
 * @param {FormatNameOptions} [options] The options controlling the formatting.
 */
```

```typescript
// Disallowed: the citation is typed inside the parameter's description, so `jsdoc/sort-tags`
// hoists it to the head of the block, away from the parameter it was written beside.
/**
 * Formats a person's name for display, using the casing {@link FormatNameOptions} selects.
 *
 * @param {FormatNameOptions} [options]
 *   The options controlling the formatting.
 *   @see {@link FormatNameOptions} for the options available.
 */
```
