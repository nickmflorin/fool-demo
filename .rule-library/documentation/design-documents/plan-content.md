---
description:
  "A plan carries the core implementation alone; verification checks and a developer's steps around
  a pull request are never a phase, task, checklist item or exit check, a checklist item states one
  result judgeable from the code, a pull request ticks the Done When items it completes, and an item
  or a tracked issue that landed in part is split rather than left partial"
paths:
  - 'docs/engineering-journal/plans/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.placement']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/design-documents/plan-content.md -->

# Plan Content

A plan under `docs/engineering-journal/plans/` describes the core implementation: the work that
changes the product, the tooling or the documentation. It lists no work whose subject is checking
that implementation or carrying it through a pull request.

- **No verification work.** A plan has no phase, task, step, checklist item, section or exit check
  whose work is running the typechecker, the linter, the formatter, the spelling check, a test
  suite, coverage, a repository validator, `local-verifying` or a read of CI.
- **No pull request steps.** A plan has no phase, task, step or checklist item whose work is opening
  or readying a pull request, committing, pushing, watching CI, updating the pull request body,
  requesting or answering a review, or merging.
- **No closing phase for either.** A plan has no phase named for verification, finishing or being
  ready, and a phase has no checklist of commands to run.
- **An exit states a result.** A phase ends with what the implementation delivers, such as a file
  that exists, a symbol that is exported or a behavior a reader can observe, and never with a
  command to run.
- **A check the plan builds is core work.** Adding a validator, a lint rule or a spec is
  implementation and belongs in a phase. Running it afterward is not.
- Where the other work lives. Which checks run, when and on whose initiative is
  `docs/wiki/practices/workflow/verification-commands.md`. Commits and pushes are the invariant in
  the root `CLAUDE.md`, and the pull request body is
  `docs/wiki/practices/workflow/pr-descriptions.md`.
- **An existing plan converts when a change edits it**, per
  `docs/wiki/practices/workflow/change-scope.md`, and is never swept on its own.

```markdown
<!-- Correct: the phase ends with what it delivers, which a reader can observe. -->

## Exit

- The `./csv` subpath exports `createCsvFormat`.
- A CSV with a header and two records reads as two rows, and a blank line between them is skipped.

<!-- Disallowed: the phase ends with commands to run and the developer's pull request steps. -->

## Finishing Phase 4

- [ ] Run the package's typecheck and coverage
- [ ] Open the pull request, push, and watch CI
```

## A Checklist Item States One Result

These requirements bind every checklist item of a plan created from now on, and every item an
amendment adds to an existing plan:

- **An item states one result.** An item joining two results with `and` is two items.

```markdown
<!-- Correct: one result, named by its behavior, with the command that reaches it. -->

- [ ] The `import` command reads a CSV with a header row as one record per line.

<!-- Disallowed: three results and a check in one item, led by a file name. -->

- [ ] `csv.mts` exports `parseCsv` and the row types, specs cover them, and the fixtures exist.
```

- **The behavior comes before the file name.** Name a file only where the file is the deliverable,
  such as a rule, a skill or a page, and otherwise name the behavior and the symbol that shows it.
- **An item names what calls, registers or reads its result**, so a result built and never wired is
  not done.
- **An item is judgeable from the code, a page or the tracker's state**, never from the plan's own
  statement of it.
- **No box for a decision, a check, a GitHub action or work outside the repository.** A decision's
  state is its status in the plan's decisions, an issue to file is a row of the plan's roadmap, and
  machine-local work is never a plan item.
- **No nested boxes.** A group of items is a bold line or a sub-heading, and the only lines nested
  under a box are the plain-bullet dated sub-items the next section sets.

```markdown
<!-- Correct: the group is a bold line, and each box under it is one result. -->

**The importer**

- [ ] The `import` command reads a CSV with a header row as one record per line.
- [ ] The `import` command skips a blank line between two records.

<!-- Disallowed: a parent box over child boxes counts one result twice. -->

- [ ] **Build the importer**
  - [ ] The `import` command reads a CSV with a header row as one record per line.
```

- **A phase carries 3 to 12 items.** A phase that needs more is several phases.
- **No heading in a phase is named for verification or finishing**, as no phase is.

## A Pull Request Ticks the Items It Completes

A plan's Done When checklist records what has shipped, so the pull request that completes an item
ticks it in that pull request.

- **Tick an item only where it holds in full**, on the evidence of the code, the rule, the skill or
  the page the item names on the branch's tree, or of the issue or milestone state the item names,
  read from the tracker, and never on a belief. An item whose only evidence is a statement in the
  plan stays open.
- **Append a dated note to the ticked line** naming the pull request, as
  `(<date>: landed in #<pull request number>)`, and never rewrite the item's text apart from the
  split the next requirement sets.
- **Split an item that holds in part, and never leave it partial.** Replace it with two items in its
  place: the landed part, ticked with its landing note, then the remaining part, unticked, whose
  first sub-item is `Split <date> from: <the original text, verbatim>`. The original's other nested
  lines stay under the remaining item.
- **Write each part as a self-contained item**, one result each, per the section before this one.
- **Never split off or tick work found only in another open or draft pull request.** That work has
  not landed, so the item stays as it is until the pull request that lands it ticks or splits it.
- **A sync confirms a partial with the refuting read before it edits the item**, as it confirms a
  tick.
- **The split is the one rewrite of an item a progress update makes.** The edit audit admits that
  shape alone and refuses every other rewrite, removal or untick.
- **An older `(<date>) Partly landed` sub-item is still read**, and the next sync that applies a
  partial to its item splits the item and drops that sub-item.
- **Leave an item a later decision or design replaced unticked**, and add a dated sub-item that
  starts `Superseded:` and names what replaced it. The amendment that later rewrites or removes the
  item, and every other edit a plan admits, follow
  `docs/wiki/practices/documentation/design-documents/document-edits.md`.
- **Leave a ticked item that no longer holds ticked**, and add a dated sub-item that starts
  `No longer holds:` and says what changed. Unticking it is the developer's call.
- **Name a pull request that has no number yet in the first push after it opens.**
- **Correct a status line the pull request made false**, such as a phase's status or a Today
  statement, in the same pull request.

```markdown
<!-- Correct: the item holds on the branch, so it is ticked with the pull request that landed it. -->

- [x] The `./csv` subpath exports `createCsvFormat`. (<date>: landed in #<pull request number>)

<!-- Correct: only half the item shipped, so it is split, and the open part keeps the original. -->

- [x] A CSV reads its header and records as rows. (<date>: landed in #<pull request number>)
- [ ] The CSV reader skips a blank line between two records.
  - Split <date> from: A CSV with a header and two records reads as two rows, and a blank line is
    skipped.

<!-- Correct: a replaced item and a tick that stopped holding each keep their box and say why. -->

- [ ] A CSV importer retries a failed row three times.
  - (<date>) Superseded: the queue retries the whole file.

- [x] The `./csv` subpath exports `createCsvFormat`. (<date>: landed in #<pull request number>)
  - (<date>) No longer holds: the subpath was folded into `./formats`.

<!-- Disallowed: the box is flipped, and the reason is lost. -->

- [x] A CSV importer retries a failed row three times.

<!-- Disallowed: only the header and records landed, and the box is ticked anyway. -->

- [x] A CSV with a header and two records reads as two rows, and a blank line is skipped.

<!-- Disallowed: the item is left partial, with a sub-item narrating what landed. -->

- [ ] A CSV with a header and two records reads as two rows, and a blank line is skipped.
  - (<date>) Partly landed in #<pull request number>: the header and the two records read.

<!-- Disallowed: the pull request completed the item and left its box empty. -->

- [ ] The `./csv` subpath exports `createCsvFormat`.
```

## A Plan's Partly Done Issue Is Split

An issue a plan tracks is never left open over work that landed in part:

- **Narrow the issue to what landed and close it**, and move the remainder into one or more new
  issues, each with its full title, body, template and milestone.
- **Place every acceptance criterion of the original** in the closed issue or in a new one, and show
  that mapping in the proposal, so nothing of the concept is dropped.
- **Repoint the plan references the remainder moves to**: the sentence naming the issue a phase
  lands as, the phase table, the roadmap and the sequencing diagram.
- **Flag, and never split, an issue an open pull request is set to close**, or one whose remainder
  that pull request covers.
- **Write to GitHub only on the developer's word, as one approved batch.** The plan's references are
  repointed after that batch lands.
