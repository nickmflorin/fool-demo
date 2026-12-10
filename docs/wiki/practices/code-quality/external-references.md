<!-- Rule-sync: 5de3388c3c06 -->

# External References

This page argues why an issue number is worth less inside the tree than it looks, where it belongs
instead, and the three places it is still correct.

## Content

An external reference points at something a tracker owns rather than the repository: an issue or
pull request number, a ticket id, a link to an issue, a review thread or a spec, or prose standing
in for one ("per the review", "as discussed on the PR").

The argument is the one [Comments and Deferred Work](./style/commenting/comments.md) makes about
anything whose correctness is owned outside the file, and that page bans the historical context that
goes stale the same way. The reference ban itself is this page's, for comments and docs as much as
for every other surface. A reference is no more durable inside a string literal, an error message or
a test title than inside a comment, and those surfaces are where it survives longest: nobody
re-reads a passing test, so a title carrying a closed issue number outlives every comment that ever
pointed at the same work.

What makes the reference weak is not that it is external but that nothing keeps it true. It goes
stale when the issue closes, when a tracker migration renumbers it, or when the work is superseded
under a different number. None of those touch this repository, so no compiler, test or linter ever
reports the drift.

### What Belongs Here

This page sets where an issue number, a ticket id or a tracker link may appear, what is written in
its place everywhere else, and why a pointer to a gitignored path appears nowhere a reader meets it.

### What Does Not

Two neighboring subjects have pages of their own:

- **Whether a comment is justified at all, and what else it may not carry**:
  [Comments and Deferred Work](./style/commenting/comments.md)
- **How a forward reference is marked**:
  [Forward References](../documentation/forward-references.md)

## The Ban Covers Every Surface, Not Just Comments

The ban reaches every comment, JSDoc block, string literal, `it`, `test` or `describe` title, error
message, log line and configuration comment. The exemptions under _The Three Exemptions_ are the
whole of the exception, and the three things under _Three Things That Are Not References_ look like
references without being any.

## A Test Title Is the Worst Place for a Reference

A failing test prints its title and nothing else. That makes the title the highest-value text in a
spec file, and a number spends its characters on a lookup rather than on what broke.

```typescript
// Disallowed: the reader learns a number, and still has to open the tracker to learn the behavior.
it('carries the teaser budget through when dispatch metadata has one (#794)', () => {});
```

```typescript
// Correct: the title says what must hold, which is what the failure output needs to carry.
it('carries the teaser budget through when dispatch metadata declares one', () => {});
```

The instinct behind the number is sound: the author wants the regression to stay connected to the
thing it regressed. The connection is real, but the number is the wrong carrier for it. What keeps a
regression test honest is a title stating the invariant precisely enough that breaking it reads as a
defect rather than as a puzzle.

## A Comment or JSDoc Block States the Constraint, Not the Number

A comment carrying a number ties the code to its reason through a lookup, and the reason itself
stays in the tracker:

```typescript
/* Disallowed: the number is the only thing tying the guard to its reason, and it resolves to a
   closed pull request. */
// #224: a progress event on the dead turn must not advance the counter.
```

```typescript
/* Correct: the constraint is stated, so it stays true until the code changes and needs no second
   lookup. */
// A progress event arriving after the turn is cancelled must not advance the counter, because the
// caption stream is already torn down and the index would address a turn nobody is rendering.
```

The rewrite is longer, and that is the trade being made deliberately: a reader gets the reason
without leaving the file, and the sentence stays true for as long as the code does.

## Where an External Reference Belongs

An external reference belongs in commit messages, pull request and issue bodies, and the tracker
itself. None of that information is lost by keeping it out of the source: `git blame` connects any
line to the commit, the commit to its pull request, and the pull request to its issue. The chain
already exists, and it is maintained by tooling rather than by hand.

## Never Transcribe a Specification

A specification's text is never reproduced in a comment, a block, a string or a test title. State
the constraint the code turns on and stop.

Transcription fails on both counts prose beside code is judged on. The reader who needs the
specification needs the whole of it and goes to the source; the reader who does not is scrolling
past a wall of prose to reach the code. And the transcript is a second copy of a document this
repository does not own, which nothing here keeps in step with an erratum or a revision.

Transcription is the failure an agent produces most readily, because transcribing a specification is
cheap and reads as thorough.

```typescript
/* Disallowed: eleven lines of a specification, of which the code implements two paragraphs. The
   reader who needs this needs the whole document, and the copy is not maintained here. */
/* Base64 encoding represents 24-bit groups of input bits as output strings of 4 encoded
   characters. Proceeding from left to right, a 24-bit input group is formed by concatenating 3
   8-bit input groups. These 24 bits are then treated as 4 concatenated 6-bit groups, each of
   which is translated into a single digit in the base64 alphabet ... */
```

```typescript
// Correct: the constraint is stated, so a reader of this line needs nothing else. Naming the RFC
// would add a lookup rather than information — the reason the alphabet differs is the whole point.
/**
 * Encodes the captured audio for transport in a JSON payload.
 *
 * The output uses the URL-safe alphabet rather than the standard one, because the value is carried
 * in a path segment where `+` and `/` would need escaping again downstream.
 */
```

Citing the specification is not the exception it looks like. Naming the specification and its
section beside the constraint the block states adds a document to open, and what the reader needed
was the constraint, which is already there. That is the same reasoning the rest of this page applies
to an issue number, and a specification is not exempt from it because its correctness happens to be
stable.

## A Gitignored Path Is a Reference Too

Everything above concerns content a tracker owns. A gitignored file is the same defect with a
different owner: it sits in its author's working tree, but on no branch, so a `CLAUDE.local.md`, a
`.local.`-marked rule or anything under `.claude/local/` exists on one machine and nowhere else. A
link to it resolves for the person who wrote it and is dead for everyone who clones the repository,
reads the pull request, or opens the file a year later. Its author never sees it break, because on
their machine the file is always there.

The ban therefore reaches further than the tracker ban does. An issue number belongs in a pull
request body; a pointer to an ignored file belongs in none, nor in an issue body, a review comment
or a commit message, because the readers of all four lack the file. None of the three exemptions
below admits one outside a labelled example. Whether a path is ignored is a question for git rather
than for memory, and `git check-ignore -v <path>` answers it with the file that ignores it.

```markdown
<!-- Disallowed: a link into a file only its author's checkout holds. -->

The reviewer's own overrides are in [review-overrides.local.md](../../review-overrides.local.md).

<!-- Correct: the local layer is named as a category, and the reader is sent nowhere. -->

Local rules, in files carrying the `.local.` marker, outrank existing code and are outranked by the
committed rules.
```

Naming the local layer as a category stays legal. [Rule Precedence](../workflow/rule-precedence.md)
cannot describe precedence without describing that layer, and it asks the reader to open nothing.
The test is whether the sentence sends the reader to read one ignored file the author made. Naming
the conventional per-machine location a reader is told to create or write is not that: a how-to that
says a hook's mode is set in `.claude/settings.local.json` points at a file every developer has
their own copy of, and asks them to write it rather than to read someone else's. Where that file's
substance matters, the substance goes into the tracked text, or the file is committed first and then
linked. The reference is never blurred into "a local draft" or "my notes", which spends the reader's
attention on something they still cannot reach.

## Three Things That Are Not References

Each of the three things in this section looks like the thing this page bans and is not, and each is
stated as a rule of its own, because an exception shown only by example is the weakest way for
anything on this page to be true. The three are:

1. **A Path Inside This Repository**: a pointer to something the repository owns, corrected here
   when it moves
2. **A Format Named as What Something Is**: a standard's name used as a noun, pointing at nothing
3. **An Attributed Quotation in Documentation Prose**: credit for quoted words, fixed at publication

### A Path Inside This Repository

An external reference is a pointer to something **a tracker owns rather than the repository**. A
tracked repository path is therefore outside this rule's scope rather than exempted from it, and the
failure profile is what separates them: an issue number goes stale with nothing in the tree
changing, while `tooling/tsconfig/src/tsconfig.base.json` is owned here, found by `git grep`, and
corrected here when it moves.

Naming a repository path is the only way to write a reason a reader can act on when the reason is a
configuration, which is why the escape hatch contract in
[Escape Hatches](./guardrails/escape-hatches.md) effectively requires it: a directive explaining a
false positive cannot say what is false without naming the configuration that causes it.

```typescript
/* Correct: the configuration is what makes the report wrong, and the path is where a reader checks
   that claim. Nothing outside the repository owns it. */
/* eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- noUncheckedIndexedAccess
   is off in tooling/tsconfig/src/tsconfig.base.json, so the compiler cannot see that an index access
   can be undefined. */

/* Disallowed: the reason points at a pull request instead of the configuration, so the claim goes
   stale with nothing in the tree changing, and the reader cannot check it from here. */
/* eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- the compiler cannot see
   that an index access can be undefined; see #1187. */
```

```yaml
# Correct: the same move in a workflow. The constraint lives in a file this repository owns, and
# naming it is how the reader verifies the claim.
# `enableConstraintsChecks` in .yarnrc.yml runs `yarn constraints` as part of every install, which
# is why the cache is never allowed to skip this step.
- run: yarn install --immutable

# Disallowed: the constraint is reached through a pull request, which goes stale with nothing in the
# tree changing.
# The cache is never allowed to skip this step; see #1187.
- run: yarn install --immutable
```

A path still earns its place the way any other content does. It is written because the reason needs
it, never as a decoration, and a path naming a file that does not exist is a defect like any other
stale claim.

### A Format Named as What Something Is

A standard's name used as a **descriptor** is a noun, not a footnote. "Parses an RFC 3339 timestamp"
names the format the way `UUID` or `base64url` names one, and removing it makes the sentence vaguer
rather than cleaner. Nothing is being pointed at, so nothing can go stale.

The line is what the name is doing in the sentence:

```text
Correct: the name is the format, and the sentence needs it to say what the value is.
  Parses an RFC 3339 timestamp, which the capture agent emits with a mandatory offset.

Disallowed: the name is a citation appended to a constraint that was already complete.
  The offset is mandatory so timestamps order across zones. See RFC 3339 §5.6.
```

### An Attributed Quotation in Documentation Prose

Naming the author and title of a published work beside a sentence quoted from it is **attribution**,
not a pointer. Nothing about it can go stale (a book's text, its author and its year are fixed at
publication), which is precisely the property every reference this page bans lacks.

What separates an attribution from a citation is the job the name is doing. A banned citation
appends a lookup to a constraint that was already complete, so its characters buy the reader a
second document to open. An attribution answers a different question, whose words these are, and a
reader who never follows it has lost nothing: the argument beside it is stated in full either way.
Leaving it out does not make the page cheaper to read, it makes the page pass someone else's
sentences off as its own.

The scope is documentation prose: the wiki and the rule trees that mirror it. A comment, a block, a
string literal and a test title still carry none, and the ban in _Never Transcribe a Specification_
is untouched: what attribution admits is a sentence quoted and credited, never a specification
reproduced.

```text
Correct: the words are someone else's, and the sentence says whose.
  > The proper use of comments is to compensate for our failure to express ourself in code.
  >
  > — Robert C. Martin, Clean Code (Prentice Hall, 2008), p. 54

Disallowed: nothing is quoted, so the title is a lookup appended to a finished constraint.
  A comment is a last resort. See Clean Code, chapter 4.
```

The corollary is a requirement rather than a permission: **anything reproduced verbatim carries its
attribution.** A quotation runs inside quote marks where it sits in a sentence, or in a blockquote
where it stands on its own, and either way the author and the work are named beside it. Unattributed
borrowed prose is the defect this clause exists to prevent, and it is worse than the citation the
rest of this page bans, because a stale issue number merely wastes a lookup.

## The Three Exemptions

An exemption is a place where a reference either cannot go stale in the way this page is about, or
is the content itself rather than a pointer beside it. Outside the three, nothing in a rule file, a
wiki page or a `CLAUDE.md` may carry a reference. The three are:

1. **The Engineering Journal**: dated artifacts, superseded rather than updated
2. **`forward-ref` Markers**: the issue number is the payload a sweep greps for
3. **A Labelled Example of Prose That Lives Outside the Tree**: a demonstration of a body that
   carries a number by requirement

### The Engineering Journal

The engineering journal is everything under `docs/engineering-journal/`. Architecture decision
records (ADRs), plans, specs, spikes and their registers are dated artifacts recording a decision at
a moment, and a plan that cannot name the issue it plans records nothing. The zone is superseded
rather than updated, so a reference that stops resolving there is a historical fact rather than a
defect, which is exactly the property the rest of the tree lacks.

### `forward-ref` Markers

A `forward-ref` marker is required by [Forward References](../documentation/forward-references.md)
and is therefore present in the rule trees and the wiki:

```markdown
<!-- forward-ref: LINT-9 (#1231): the type-aware @eslint-react equivalents -->
```

In a marker, the issue number is the payload rather than decoration: a downstream sweep greps for
the token to find what a newly landed artifact now governs, so a marker without its number cannot do
its job. The marker is also deliberately temporary, deleted once its target exists, which means it
cannot go stale in the way this page is about.

### A Labelled Example of Prose That Lives Outside the Tree

A pull request body, an issue body and a commit message are not files in this repository, and the
first two carry an issue link by requirement: [Work Attribution](../workflow/work-attribution.md)
opens no pull request without one. A rule that shows the required form has no way to show it except
with a number in it:

```text
Correct: the body line a closing keyword acts on, as the real body carries it.
  Closes #424

Disallowed: the number is scrubbed, so no closing keyword can act on the body.
  Closes the dunning issue
```

The exemption is narrow, and the label is what draws its edge. A number inside a block marked
`Correct:` or `Disallowed:`, showing the shape of prose written somewhere this page does not reach,
is a demonstration. The same number loose in the surrounding argument, or in a comment doing real
work, is a violation: the reader cannot tell an illustrative number from a live pointer, and the
label is the only thing that tells them.

The labelled-example exemption is also what makes this page legal under its own rule: its blocks
quote issue numbers to show what is banned.

## Applying the Convention

Two lint rules hold the token forms of the ban at `error` in every workspace: a bare `#` followed by
an issue or pull request number, the `GH-` form, and a GitHub issue, pull request or review-thread
URL. `larder/no-external-references` reads every comment, string, template literal and run of JSX
text in the code. `larder/no-external-references-in-specs` takes its place in a spec, where it reads
the comments and the `it`, `test` and `describe` titles and leaves every other string alone, because
the remaining strings of a spec are its fixture data. The docs validator,
`yarn docs:references:check`, reports the same token forms in every markdown file outside the
engineering journal.

Both rules and the docs validator skip a `forward-ref` marker, and all three read the
labelled-example exemption as their skip rule. Everything from the first line that opens on
`Correct:`, `Disallowed:`, `Justified:`, `Preferred:` or `Error:` is a demonstration, to the end of
that comment for the rules and to the end of that fenced block for the docs validator.

Neither the rules nor the docs validator reaches prose standing in for a reference ("per the
review", "as discussed on the PR"), a transcribed specification or a pointer to a gitignored path.
Those parts of the convention bind on their own.
