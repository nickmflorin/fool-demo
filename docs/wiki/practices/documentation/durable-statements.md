<!-- Rule-sync: b3b30f916595 -->

# Durable Statements

<!-- illustrative-paths: docs/business docs/protocols -->

This page argues why a wiki page, a rule, a comment or a JSDoc block states a fact only as
specifically as its purpose needs, and when a specific earns its place anyway.

## Content

A sentence is written once and read for as long as it exists. A sentence that names "the nine
workspaces" is true on the day it is written, and it goes false the day a tenth is added, through a
change that never touches the sentence and whose author has no reason to look for it. Nothing fails
when that happens. The sentence keeps its confident tone, and a reader who trusts it acts on a fact
that stopped being one.

The general statement does not have that failure. "Every workspace that ships an image" stays true
as workspaces come and go, because it names what decides membership rather than the members. It
tells the reader less on the day it is written, and it tells the truth on every later day.

### What Belongs Here

This page decides how specific a single statement is, wherever it appears in the wiki, the rule
library or the comments and blocks in source, and what holds a specific true where one has to stay.

### What Does Not

Neighboring subjects have pages of their own:

- **Whether a reference page or section earns its upkeep at all**:
  [Reference Value](./reference-value.md)
- **How a state other than the present is written**:
  [Transitional Content](./transitional-content.md)
- **History and facts owned outside the file, in a comment or a block**: the staleness sections of
  [Comments and Deferred Work](../code-quality/style/commenting/comments.md) and
  [What a Block Says](../code-quality/style/commenting/jsdoc/content.md)
- **How exact a surviving detail is**: the Precision section of [Prose Style](./prose-style.md)

## The Cost Is Upkeep Nobody Schedules

Every specific a sentence carries is a promise that someone will edit the sentence when the thing it
describes changes. Nobody schedules that edit. The change that makes the sentence false is about
something else, such as adding a workspace, renaming a file or moving a caller, and its author
searches for what the change obviously touches. A count three directories away is not obvious.

The cost therefore lands on nobody until it lands on a reader. Each specific adds a small, invisible
maintenance debt, and the debt compounds: a page carrying ten counts is wrong somewhere after a few
months of ordinary work, and a reader cannot tell which of the ten went false.

## A False Specific Misleads Where a General Statement Stays True

A stale specific is worse than no specific. "Three callers read it" invites a reader to check three
places and stop. When a fourth caller exists, the reader stops one short, and the sentence was the
reason. "Several callers read it" would have sent the same reader to search, and the search would
have found all four.

The same holds for a word like "currently" or "for now". It asserts that the writer checked the
present, and it keeps asserting that long after the present moved. The general statement makes no
claim it cannot keep.

## The Test Is the Next Ordinary Change

The question for each specific is whether the next ordinary change to the thing described would make
the sentence false without anyone touching the sentence. An ordinary change is the kind the thing
undergoes routinely: a member added to a set, a file split, a version bumped. Where the answer is
yes, and the specific is not what the sentence is for, the sentence says what kind of thing it is
about, that there are several, or what the code enforces.

## A Specific That Is the Point Stays, and Is Held True

Some specifics are the reason the sentence exists. A threshold the code enforces, a provider's rate
limit and a number the reader acts on all lose their meaning when generalized: "the provider limits
the send rate" tells a reader nothing about whether ten a second is safe.

Such a specific stays, and a tool holds it true: a generated table, a validator,
`yarn docs:paths:check` or a spec that pins the value makes the drift fail loudly, so the specific
is as durable as the general statement. A specific no tool holds is the failure this page exists to
prevent, so a specific nobody can hold true by a tool is put to the developer rather than written,
and the developer decides whether a tool holds it or the sentence generalizes.

A dated measurement is not a second way to keep one. A figure that names where it came from and when
it was measured is true once, on the day it was taken, and nobody re-measures it afterwards. The
date does not help the reader either: a stale figure and a current one read the same, so the reader
cannot tell which one they have. That is the failure this page removes, written with a date beside
it.

## A Dated Artifact Is Outside the Rule

The rule reaches the wiki and the rule library, and never `docs/engineering-journal/`,
`docs/protocols/` or `docs/business/`. A plan, a specification, a design document, a decision record
and a protocol each describe the moment they were written, and they are superseded rather than
updated. Their counts and figures are the record: a plan sized against 483 sites says what it was
sized against, and generalizing the figure would erase the reason the plan took the shape it did.
The wiki and the rule library are the opposite case, since they describe the repository as it stands
at every commit, so a specific there is a claim about the present that has to stay true.

## How This Differs From Its Neighbors

Neighboring rules also guard against prose going stale, each on a different axis:

- **[Reference Value](./reference-value.md)** weighs upkeep at the scale of a page: whether a
  reference page or section is worth keeping true at all. This rule works at the scale of one
  statement, on any page that exists, and in comments and blocks as well as pages.
- **[Transitional Content](./transitional-content.md)** governs a statement about a state other than
  the present, and admits it only inside a region that names its expiry. This rule governs a
  statement about the present that is more specific than it needs to be, and a region's content is
  held to both.
- **The comment and JSDoc staleness rules** ban history and facts owned outside the file. A present,
  file-owned fact can pass both bans and still carry a count that the next change makes false, which
  is the gap this rule closes.
