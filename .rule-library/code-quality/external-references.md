---
description:
  'Issue numbers, PR numbers, ticket ids and tracker links never appear in a comment, a JSDoc block,
  a string literal or a test title, only in commit messages, PR bodies and the engineering journal,
  and a pointer to a gitignored path appears in no tracked file and no outbound prose'
paths:
  - '**/*'
select:
  acts: ['fence', 'design-document']
  text: ['comment', 'jsdoc', 'string']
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
    classifications: ['documentation.comments', 'documentation.prose']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/external-references.md -->

# External References

An **external reference** is a pointer to something a tracker owns rather than the repository: an
issue or pull request number, a ticket id, a link to an issue, a review thread or a spec, or prose
standing in for one ("per the review", "as discussed on the PR").

- **None appears anywhere in the tree except the three exemptions below, and three further things
  that look like references are not references at all.**
- **The ban covers every comment, JSDoc block, string literal, `it` or `test` or `describe` title,
  error message, log line and configuration comment.**
- **State the constraint the reference stood for.** The history lives in commit messages, pull
  request and issue bodies and the tracker, and `git blame` connects any line to all three.
- Historical context that goes stale the same way is banned by
  `docs/wiki/practices/code-quality/style/commenting/comments.md`.

## Test and Describe Titles

- **A title states the behavior under test.** A failing test prints its title and nothing else.

```typescript
// Disallowed: the reader learns a number, and still has to open the tracker to learn the behavior.
it('carries the teaser budget through when dispatch metadata has one (#794)', () => {});

// Correct: the title says what must hold, which is what the failure output needs to carry.
it('carries the teaser budget through when dispatch metadata declares one', () => {});
```

## Comments and JSDoc

```typescript
/* Disallowed: the number is the only thing tying the guard to its reason, and it resolves to a
   closed pull request. */
// #224: a progress event on the dead turn must not advance the counter.

/* Correct: the constraint is stated, so it stays true until the code changes and needs no second
   lookup. */
// A progress event arriving after the turn is cancelled must not advance the counter, because the
// caption stream is already torn down and the index would address a turn nobody is rendering.
```

## Never Transcribe a Specification

- **Never reproduce a specification's text in a comment, a block, a string or a test title.**
- **State the constraint the code turns on and stop.**
- **Naming the specification and its section beside that sentence is not an exception: it adds a
  document to open.**

```typescript
/* Disallowed: eleven lines of a specification, of which the code implements two paragraphs. The
   reader who needs this needs the whole document, and the copy is not maintained here. */
/* Base64 encoding represents 24-bit groups of input bits as output strings of 4 encoded
   characters. Proceeding from left to right, a 24-bit input group is formed by concatenating 3
   8-bit input groups. These 24 bits are then treated as 4 concatenated 6-bit groups, each of
   which is translated into a single digit in the base64 alphabet ... */

// Correct: the constraint is stated, so a reader of this line needs nothing else. Naming the RFC
// would add a lookup rather than information — the reason the alphabet differs is the whole point.
/**
 * Encodes the captured audio for transport in a JSON payload.
 *
 * The output uses the URL-safe alphabet rather than the standard one, because the value is carried
 * in a path segment where `+` and `/` would need escaping again downstream.
 */
```

## A Gitignored Path Is a Reference Too

A path git ignores (a `CLAUDE.local.md`, a `.local.`-marked rule, anything under `.claude/local/`)
exists on one machine.

- **A pointer to such a path is banned on every surface above and in outbound prose: a pull request
  or issue body, a review comment, a commit message.**
- **None of the three exemptions below admits one outside a labelled example.**
- `git check-ignore -v <path>` decides whether a path is ignored, and names the file that ignores
  it.

```markdown
<!-- Disallowed: a link into a file only its author's checkout holds. -->

The reviewer's own overrides are in [review-overrides.local.md](../../review-overrides.local.md).

<!-- Correct: the local layer is named as a category, and the reader is sent nowhere. -->

Local rules, in files carrying the `.local.` marker, outrank existing code and are outranked by the
committed rules.
```

- **Naming the local layer as a category stays legal, as
  `docs/wiki/practices/workflow/rule-precedence.md` does to describe precedence.**
- **Naming the conventional per-machine location a reader is told to create or write stays legal,
  such as `.claude/settings.local.json` in a how-to that says where a hook's mode is set.**
- **A pointer that sends the reader to read one ignored file the author made is banned.**
- **Put its substance in the tracked text, or commit the file first and link that.**

## Three Things That Are Not References

Three things look like references and are not: a path inside this repository, a format named as what
something is, and an attributed quotation in documentation prose.

### A Path Inside This Repository

- **A tracked repository path is owned here, found by `git grep` and corrected here when it moves,
  so it is outside this rule's scope.**
- **Naming one is how a reason that is a configuration stays actionable, and
  `docs/wiki/practices/code-quality/guardrails/escape-hatches.md` effectively requires it.**
- **Write a path because the reason needs it, never as decoration; a path naming a file that does
  not exist is a defect.**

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

### A Format Named as What Something Is

- **A standard's name used as a descriptor is a noun, like `UUID` or `base64url`.**
- **The test is what the name is doing in the sentence.**

```text
Correct: the name is the format, and the sentence needs it to say what the value is.
  Parses an RFC 3339 timestamp, which the capture agent emits with a mandatory offset.

Disallowed: the name is a citation appended to a constraint that was already complete.
  The offset is mandatory so timestamps order across zones. See RFC 3339 §5.6.
```

### An Attributed Quotation in Documentation Prose

- **Naming the author and title of a published work beside a sentence quoted from it is attribution,
  not a pointer.**
- **The scope is documentation prose, the wiki and the rule trees that mirror it.**
- **A comment, a block, a string literal and a test title still carry none, and the transcription
  ban above is untouched: this admits a sentence quoted and credited, never a specification
  reproduced.**

```text
Correct: the words are someone else's, and the sentence says whose.
  > The proper use of comments is to compensate for our failure to express ourself in code.
  >
  > — Robert C. Martin, Clean Code (Prentice Hall, 2008), p. 54

Disallowed: nothing is quoted, so the title is a lookup appended to a finished constraint.
  A comment is a last resort. See Clean Code, chapter 4.
```

- **Anything reproduced verbatim carries its attribution.** A quotation runs inside quote marks
  where it sits in a sentence, or in a blockquote where it stands on its own, and either way the
  author and the work are named beside it.

## The Three Exemptions

- **Outside these three, nothing in a rule file, a wiki page or a `CLAUDE.md` may carry a
  reference.**
- **The engineering journal, everything under `docs/engineering-journal/`, may carry a reference.**
  It holds dated artifacts that record a decision at a moment and are superseded rather than
  updated.
- **A `forward-ref` marker, which `docs/wiki/practices/documentation/forward-references.md`
  requires, carries an issue number.** The issue number is the marker's payload, which a downstream
  sweep greps for, and the marker is deleted once its target exists.
- **A labelled example of prose that lives outside the tree may carry a number.** A pull request
  body, an issue body and a commit message are not files here, and
  `docs/wiki/practices/workflow/work-attribution.md` opens no pull request without an issue link. An
  example showing the required form carries the number the real body carries.
- **The label marks it: a number inside a block labelled `Correct:` or `Disallowed:` that shows
  prose written somewhere this rule does not reach is a demonstration, and the same number in
  surrounding prose or in a comment doing real work is a violation.**

```markdown
<!-- forward-ref: LINT-9 (#1231): the type-aware @eslint-react equivalents -->
```

```text
Correct: the body line a closing keyword acts on, as the real body carries it.
  Closes #424

Disallowed: the number is scrubbed, so no closing keyword can act on the body.
  Closes the dunning issue
```

## Applying the Convention

- **`larder/no-external-references` reports the token forms at `error` in every workspace**: a bare
  `#` followed by an issue or pull request number, the `GH-` form, and a GitHub issue, pull request
  or review-thread URL, in every comment, string, template literal and run of JSX text in the code.
- **`larder/no-external-references-in-specs` takes its place in a spec**, where it reads the
  comments and the `it`, `test` and `describe` titles, and leaves every other string alone as
  fixture data.
- **`yarn docs:references:check` reports the same token forms in every markdown file outside the
  engineering journal.**
- **Both rules and the docs validator skip a `forward-ref` marker and a labelled example**:
  everything from the first line that opens on `Correct:`, `Disallowed:`, `Justified:`, `Preferred:`
  or `Error:` to the end of that comment for the rules, and to the end of that fenced block for the
  docs validator.
- **Neither the rules nor the docs validator reaches prose standing in for a reference, a
  transcribed specification or a pointer to a gitignored path**, so those parts bind on their own.
