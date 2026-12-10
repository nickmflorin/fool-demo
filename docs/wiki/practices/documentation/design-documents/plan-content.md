<!-- Rule-sync: 38cf063a21c2 -->

# Plan Content

A plan under `docs/engineering-journal/plans/` describes the core implementation: the work that
changes the product, the tooling or the documentation. It lists no work whose subject is checking
that implementation or carrying it through a pull request.

## Why a Plan Leaves Out Checks and Pull Request Steps

A plan is read to learn what will be built and in what order. A phase about running the typechecker,
the test suites or the validators does not say what will be built, and it competes with the rule
that already decides when those checks run. `docs/wiki/practices/workflow/verification-commands.md`
sets that schedule: the checks run once, when the work is done, on the developer's request or by the
repository's own hooks. A plan that lists them as a phase gives a second schedule, and the two
disagree as soon as either moves.

A step around the pull request has the same flaw. Opening or readying a pull request, pushing,
watching CI, updating the body and requesting a review are things a developer asks for before or
after the work. They are not tasks of the implementation, and a plan that lists them pads its phase
count with work nobody plans, which makes the plan look longer than the build is.

A command written into a plan also goes stale, because the command set is declared once in the
workspace manifests and the check schedule. A copy in a plan is a second declaration that nothing
compares, which `docs/wiki/practices/code-quality/single-source-of-truth.md` rules out.

## What a Plan Still Carries

A plan keeps every piece of work that changes something. A new validator, a lint rule or a spec is
implementation, so the phase that builds it stays in the plan. Running it afterward is the part a
plan omits.

A phase ends with a result a reader can observe, such as a file that exists, a symbol a subpath
exports or a behavior a call produces. It does not end with a command to run.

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

## Why a Checklist Item States One Result

A checklist item is judged twice: by the pull request that ticks it and by the sync that reads the
plan against the code. Both judgments are a yes or a no about one result, so an item that carries
several results can only come out partial, however much of the work has landed. Partial is the
verdict built phases most often receive, and the cause is usually an item that joined results with
`and` rather than work left unfinished.

### Behavior Before the File Name

An item that names a file where a behavior was meant fails a correct implementation that put the
code somewhere else. "The order statuses are declared once" survives a refactor, and "`statuses.mts`
is the one declaration of the order statuses" does not, so the behavior leads and the file is named
only where the file is itself the deliverable, as a rule, a skill or a page is.

```markdown
<!-- Correct: one result, named by its behavior, with the command that reaches it. -->

- [ ] The `import` command reads a CSV with a header row as one record per line.

<!-- Disallowed: three results and a check in one item, led by a file name. -->

- [ ] `csv.mts` exports `parseCsv` and the row types, specs cover them, and the fixtures exist.
```

### An Item Names What Reaches It

A module that exists and that nothing calls has not delivered anything, and a judge that reads only
whether the module exists ticks it anyway. Naming the caller, the registration or the reader in the
item puts the wiring inside what is judged, so built-but-unwired stays open. The same reasoning
makes an item judgeable only from the code, a page or the tracker's state: a statement in the plan
of what should be true is the claim being checked, never its evidence.

### What Never Takes a Box

A decision, a check, a GitHub action and machine-local work are not results the code can show. A
decision's state already lives in its heading in the plan's decisions, so a box beside it is a
second copy that drifts from the heading. An issue to file is a row of the plan's roadmap. A check
is the schedule `docs/wiki/practices/workflow/verification-commands.md` sets, and work outside the
repository is something no judge can read.

### No Nested Boxes, and a Budget per Phase

A parent box over child boxes counts one result twice, and the two disagree as soon as one child is
open. A group is therefore a bold line or a sub-heading, and the only lines nested under a box are
the plain-bullet dated sub-items that record progress, which
[A Pull Request Ticks the Items It Completes](#why-a-pull-request-ticks-the-items-it-completes)
sets.

```markdown
<!-- Correct: the group is a bold line, and each box under it is one result. -->

**The importer**

- [ ] The `import` command reads a CSV with a header row as one record per line.
- [ ] The `import` command skips a blank line between two records.

<!-- Disallowed: a parent box over child boxes counts one result twice. -->

- [ ] **Build the importer**
  - [ ] The `import` command reads a CSV with a header row as one record per line.
```

A phase carries 3 to 12 items. Fewer means the phase is a step of a larger one, and a phase with
dozens of items is several phases, or carries its tasks as though they were results. A heading in a
phase named for verification or finishing is the closing phase this page already rules out, moved
one level down.

## Why a Pull Request Ticks the Items It Completes

A Done When checklist is the plan's record of what has shipped. When nothing ticks an item as the
pull request that completes it merges, the record stays at zero while the work lands, and the
checklist then misleads whoever reads it to decide what to build next.

### The Pull Request Holds the Evidence

The pull request that completes an item is the one place that holds the evidence: the code, the rule
or the page the item names is in its tree. Ticking there keeps the claim and the proof in one
change, and a reviewer can read the tick against the diff. An item that names tracker state with no
file behind it, such as an issue closed as not planned or a milestone's membership, takes that state
as its evidence, read from the tracker. A tick made later from memory, or from the plan's own
statement of what should be true, is a belief rather than evidence, so an item ticks only where it
holds in full, and an item whose only evidence is a statement in the plan stays open.

The ticked line keeps its original text, apart from the split the next section sets, and gains a
dated note naming the pull request, which lets a reader find the change that delivered it. A pull
request that opens before it has a number names itself in the first push after it opens.

### A Partial Item Is Split

An item that holds in part is split into two items in its place: the landed part, ticked with its
landing note, and the remaining part, unticked. A box ticked over half the work claims the whole
item shipped, and the part still missing drops out of the record. A box left open over half the work
hides what did ship, so every later reader and every later sync re-derives the gap. After the split,
every box is a whole result again, which a reader can judge done or open.

The remaining item's first sub-item reads `Split <date> from:` and carries the original text
verbatim, and the original's other nested lines stay under it. The original text is what the sync
keyed the item by and what the plan's history refers to, so keeping it word for word lets a reader,
and the edit audit, tie both new items back to the one they replaced. Each part is written as a
self-contained item, because each now stands as a result on its own.

```markdown
<!-- Correct: the item holds on the branch, so it is ticked with the pull request that landed it. -->

- [x] The `./csv` subpath exports `createCsvFormat`. (<date>: landed in #<pull request number>)

<!-- Correct: only half the item shipped, so it is split, and the open part keeps the original. -->

- [x] A CSV reads its header and records as rows. (<date>: landed in #<pull request number>)
- [ ] The CSV reader skips a blank line between two records.
  - Split <date> from: A CSV with a header and two records reads as two rows, and a blank line is
    skipped.

<!-- Disallowed: only the header and records landed, and the box is ticked anyway. -->

- [x] A CSV with a header and two records reads as two rows, and a blank line is skipped.

<!-- Disallowed: the item is left partial, with a sub-item narrating what landed. -->

- [ ] A CSV with a header and two records reads as two rows, and a blank line is skipped.
  - (<date>) Partly landed in #<pull request number>: the header and the two records read.

<!-- Disallowed: the pull request completed the item and left its box empty. -->

- [ ] The `./csv` subpath exports `createCsvFormat`.
```

#### Only Landed Work Is Split Off

The landed part is work on the base the plan is judged against. Work found only in another open or
draft pull request has not landed: it can still change in review or be abandoned, so splitting it
off as landed would tick a result that may never ship. The item stays as it is, and the pull request
that lands the work ticks or splits it in its own tree. A sync confirms a partial with the same
refuting read it uses for a tick before it edits anything, because a split, like a tick, records a
claim about the code that a wrong verdict would make false.

#### The One Rewrite a Progress Update Makes

A split is the one place a progress update changes an item's text. The edit audit admits exactly
that shape, a ticked landed part followed by an unticked remaining part whose first sub-item carries
the original verbatim, and still refuses every other rewrite, removal or untick, so a sync cannot
reword an item under cover of a split. An item that already carries an older
`(<date>) Partly landed` sub-item is still read as partial, and the next sync that applies a partial
to it splits the item and drops that sub-item, so the old form converts when the work is next judged
rather than in a sweep.

### A Superseded Item and a Tick That No Longer Holds

Two more states need words of their own, because a bare box reads wrongly in both. An item that a
later decision or design replaced stays unticked and says what replaced it, so a reader does not
build it. A ticked item that no longer holds stays ticked and says what changed: the tick records
that the work shipped, and unticking it is a judgment about the plan that the developer makes. The
amendment that later rewrites or removes a superseded item is one of the edits
[Design Document Edits](./document-edits.md#landed-work-ticks-and-syncs-stay-apart) sets.

```markdown
<!-- Correct: each box keeps its state, and a dated sub-item says why it reads differently. -->

- [ ] The importer retries a failed row three times.
  - (<date>) Superseded: the queue retries the whole file, as decision D7 settled.

- [x] The `./csv` subpath exports `createCsvFormat`. (<date>: landed in #<pull request number>)
  - (<date>) No longer holds: the subpath was folded into `./formats`.

<!-- Disallowed: the box is flipped and the reason is lost. -->

- [x] The importer retries a failed row three times.
- [ ] The `./csv` subpath exports `createCsvFormat`.
```

### A Status Line Follows the Same Rule

A status line the pull request made false, such as a phase's status or a Today statement, is
corrected in the same pull request for the same reason.

## Why a Plan's Partly Done Issue Is Split

An issue a plan tracks is held to the same line as an item. An issue left open over work that landed
in part says nothing true about either half: the tracker shows the landed work as still to do, and
the remainder hides inside an issue whose title and body describe more than is left. The issue is
therefore narrowed to what landed and closed, and the remainder moves into one or more new issues,
each written in full with its title, body, template and milestone.

Moving the remainder must not shrink the concept, so every acceptance criterion of the original
lands in the closed issue or in a new one, and the proposal shows that mapping for the developer to
check. The plan's references follow the remainder: the sentence naming the issue a phase lands as,
the phase table, the roadmap and the sequencing diagram are repointed to the new issue, so the plan
never names a closed issue for open work.

Two limits keep the split from racing work already under way:

- **An issue an open pull request is set to close is flagged, never split**, and so is one whose
  remainder that pull request covers, because the pull request will settle it and a split would
  leave it closing the wrong issue
- **Nothing is written to GitHub until the developer approves the reorganization as one batch**,
  because closing and filing issues reaches outside the repository and cannot be taken back by a
  revert; the plan's references are repointed once that batch lands

## Applying the Convention

An existing plan converts to the verification and pull request requirements when a change edits it,
per `docs/wiki/practices/workflow/change-scope.md`, and is never swept on its own. The checklist
requirements bind a plan created from now on and every item an amendment adds to an existing plan,
so an existing plan's nested boxes and compound items stay as they are. Commits and pushes follow
the invariant in the root `CLAUDE.md`, and the pull request body follows
`docs/wiki/practices/workflow/pr-descriptions.md`.
