# What a `pr-reviewing` Review Spends Its Time On

This page describes what takes the minutes a `pr-reviewing` review runs for, what its main session
loads, and how refutation attacks a correctness finding. The skill's arguments and publishing are
[The `pr-reviewing` Skill](./index.md).

## Why It Takes a Few Minutes

A review runs for minutes rather than seconds, and every part of that is a deliberate purchase. The
exchange is explicit: more wall-clock, in return for feedback that has already been through a
check-and-balance cycle before it reaches the developer. `correctness only` is the fast version; it
is the option that removes the largest share of the runtime. These parts take the time:

1. **The Corpus Load**: the whole applicable corpus is loaded before the diff is read
2. **The Verified Selection**: the selection is mechanical, and verified
3. **Lens Tables**: every lens is run as a table
4. **The Built-In Review**: Claude Code's built-in `/code-review` reviews the pull request too
5. **Refutation, When Asked For**: a correctness finding is attacked only when refutation is asked
   for
6. **Comments Already on the Pull Request**: every comment already on the pull request is read
7. **Concurrent Reviews**: every review of a request runs at the same time as the others, under a
   plan and a cap

A finding that survives to the screen has had its mechanism traced to a concrete failing input, has
been tested against the conventions that actually bind, and, where refutation was asked for, has
survived an attempt to disprove it. Findings held to that bar separate a review that has to be
audited from one that can be forwarded.

### The Corpus Load

The whole applicable corpus is loaded before the diff is read. Any TypeScript or JavaScript in the
classification of the changed files selects nearly all of the rule corpus, well over a hundred
thousand tokens read in a few dozen chunks, and `yarn rules:bundle --manifest` prints the current
figure for a given classification. This is exhaustive on purpose: a reviewer who has not loaded a
lens does not notice that the diff calls for it, so the trigger never fires. Loading selectively was
measured and rejected; on a code pull request it saves a few percent and risks dropping a lens.

The corpus is read by the pull request's readers: the main context writes each chunk to a file it
never reads, then reads the review discipline and each rule a finding cites, in full, as the reports
come back.

#### Where the Corpus Is Bundled

The bundler reads the rule library of the checkout it runs in, and the same run writes the plan
files the coverage check reads. The session first runs it in the checkout the review starts in, and
stops the review before any reader launches where that run writes no plan file. The record of loaded
rules that the posting step sends is written in the checkout that bundles the readers' corpus, and
the pull request's head decides which checkout that is:

| The pull request's head                                                                     | Where the readers' corpus is bundled          |
| ------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Is checked out in the starting checkout, with no uncommitted rule, tooling or preset change | The starting checkout                         |
| Is not, and writes plan files whose formats the starting checkout shares                    | A worktree at the head                        |
| Comes from a fork, writes no plan file, or changes a format the starting checkout parses    | The starting checkout, and the review says so |
| Cannot be bundled in a worktree, because creating it, entering it or the run in it fails    | The starting checkout, and the review says so |

A run in a worktree at the head installs and executes the head's code on the reviewer's machine, so
the head of a fork is never bundled there. Where the corpus comes from such a worktree, the session
reads cited rules at the head, while every reader reads the review discipline from the starting
checkout.

#### Preparing a Review in One Command

`pr-reviewing:prepare-review <n>` runs the whole preparation of one pull request. It resolves the
repository from the origin remote and decides the round, which is a first review, a re-review of a
delta, or a stop. It then classifies the changed files, bundles the rule corpus, writes the
selection and prints one summary that carries each reader's prompt.

The command reads the head's rule library and `pr-workflow.config.mts` from git objects into the
scratch directory, so a head needs no worktree of its own. Only a head that changes the bundler's
own source stops the command, and the session then builds a detached worktree at the head and
classifies and bundles there. `pr-managing:prepare-run <numbers> --out <dir>` prepares every pull
request of a run the same way, and writes the run's shared corpus under `run/` in the output
directory, which [One Corpus Read for a Run](#one-corpus-read-for-a-run) describes. The models
behind both commands live in `tooling/monorepo/src/model/github/reviews/preparation/`.

#### Dividing the Changed Files Between Readers

The classification of the changed files divides them between the main readers, the test reviewer and
the correctness check. `files.txt` holds the code files alone, and each check has a test-file list
and a diff of its own: `rules-test-files.txt`, `lenses-test-files.txt` and
`correctness-test-files.txt`, each with a `-test-diff.patch` beside it. A check's list holds a test
file where the check is on and its test scope is `all`, or is `triggered` and a trigger picked the
file. The readers divide the files this way:

- **The main readers** are the lead `pr-reviewer` and each `slice-<n>`, and they read code files
  alone.
- **The test reviewer** is `tests`, and `tests-slice-1` where its rules corpus is split, which takes
  up to `testReviewerReaders` of the review's `maxReaders` readers, both in `ReviewCorpusBudgets`.
  It applies its rule chunks to the rules check's test files and its focus files to the lenses' test
  files.
- **The correctness check** is the correctness source and the `pr-reviewer`'s own correctness
  reading, and it reads `files.txt` and `correctness-test-files.txt`.

A rule or a lens reaches a file where its paths match, its exclusions do not, and the file's kind is
among the kinds its review entry names under `'on'`. Each rule's own definition decides which rules
and lenses reach a test file, and nothing else narrows what the test reviewer is handed. A file
reaches no reader where it is one of these:

- **Unreviewable**: a generated or purely renamed file, a deleted file other than a test, or one the
  review config's globs name, apart from a wholly deleted file matching `files.deleted.reviewed` in
  the review config, which is reviewed as a code file
- **Formatting-only**: a file whose change alters whitespace alone
- **A test file no check reads**: one that no check's scope picks, which `left-out.txt` lists with
  the other files no check reads
- **Cut to fit the size ceiling**: a path the review leaves out to stay within the ceiling, which
  `left-out.txt` also lists

Only a file of a kind whose whitespace the comparison is verified for can be formatting-only: the
JavaScript and TypeScript family, JSON (`.json`, `.json5` and `.jsonc`), stylesheets (`.css`,
`.less` and `.scss`) and Markdown (`.md` and `.mdx`). Every other file is reviewed, since a string
spanning several lines in a shell script, a SQL file or any other language cannot be seen from the
diff. A modified file of a verified kind, or a renamed one with changes, is formatting-only where it
has at least one contiguous run of removed and added lines and, in every run, the removed and added
text are equal under the comparison the run takes. A run takes one of three comparisons:

- **Collapsed**: each run of whitespace outside a quoted span collapses to one space, and the
  removed and added text must both be non-empty. The quoted span is an inline code span in a
  Markdown file, whose table delimiter rows also have their dash runs normalized, and elsewhere one
  that a `'`, `"` or backtick opens on the line, running to the line's end where nothing closes it.
  A Markdown line ending in two or more spaces keeps them as a hard line break, so it never equals
  the same line without one.
- **Trimmed**: a JavaScript or TypeScript run takes it where it adds a line holding JSX text with
  more than whitespace in it. The run keeps its line count, and each line is compared as written
  once the spaces at its two ends are removed.
- **Exact**: each line is compared as written. A JavaScript or TypeScript run takes it where it adds
  a line of a template literal that spans several lines or holds another template literal, or of a
  quoted string that spans several lines, and a Markdown run where it adds a line of a fenced or
  indented code block, or of an inline code span that wraps across lines.

The trimmed and exact comparisons are decided from the file's text at the head, so a JavaScript,
TypeScript or Markdown file whose text at the head cannot be read is always reviewed. For a file
classified from the files GitHub lists for a pull request, that means neither the checkout nor
GitHub's API returns the blob GitHub names for it.

A run whose line breaks moved, a blank line added or removed included, counts only in a file
`MovableLineBreakPaths` matches (the JavaScript and TypeScript family, JSON and stylesheets), only
where none of its removed lines holds a `//` line-comment marker and only where none of its lines
matches `LineBreakSensitivePattern`, such as a line ending on `return`, holding a backtick or
closing a JSX element. A file `review.files.formattingOnly.exclude` in `pr-workflow.config.mts`
matches is always reviewed, because its whitespace carries meaning.

Where the diff deletes a test file, each test file it adds counts as triggered by `weakened-test`,
the trigger a deleted test file matches. A test file whose added lines the classifier cannot read
counts as triggered too.

#### Splitting the Reading Between Readers

One reader holds its chunks and the diff in one context, and a reader handed more than it gets
through stops part way, which leaves rules unapplied or files unread. A corpus that fits one reader
goes whole to the `pr-reviewer`. A rules corpus whose rule bodies, focus chunks and diff pass the
lead's budget is split between a lead `pr-reviewer` and a `pr-rule-reviewer` for each slice.

The bundler splits the rules corpus under the budgets `ReviewCorpusBudgets` declares in
`tooling/monorepo/src/config/rules.mts`. The corpus is written once and each chunk is read by one
reader, and the diff's bytes count toward the lead's budget, so a larger diff can add a reader by
splitting the corpus or by moving rules out of the lead into a slice. The split divides the rules,
and a slice reviews only the changed files its rules govern, which its plan entry lists as `paths`,
where the lead reviews every file. A slice is costed at its rules plus the diff of the files it
reads, so a large pull request needs fewer readers than charging each slice the whole diff would.

The readers of a split rules corpus, and the test reviewer beside them, differ in what they hold and
what they review:

| Reader | Agent              | What it reads                                                                                                                                                                                                               | What it reviews                              |
| ------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Lead   | `pr-reviewer`      | `workflow/code-review`, the rules the diff's lenses are grounded in up to the lead's budget less the focus chunks and the diff, the last slice's rules where they fit in what is left of that budget, and every focus chunk | The whole review, against its own chunks     |
| Slice  | `pr-rule-reviewer` | A part of the remaining rules, beside `workflow/code-review`, which it reads from the library because its chunks do not hold it                                                                                             | The convention findings those rules support  |
| Tests  | `pr-rule-reviewer` | The test reviewer's own corpus: the rules a review of test files loads, split into `tests` and `tests-slice-1` where they pass one reader's budget, and the test focus files                                                | The rules check's and the lenses' test files |

#### Splitting a Reader That Compacted

A reader whose context compacts before it finishes fails the coverage check, and the recovery is the
bundler call that wrote its plan, run again with `--split <reader>`. The flag names a slice reader
or a lead reader, and the two split differently:

| Reader | What the split does                                                                                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slice  | The reader is replaced by two halves of its rules, each a reader of its own                                                                                                                             |
| Lead   | The reader keeps its name, the convention part and the `workflow/code-review` rule, and every other rule it held moves to slice readers, packed as the slices are and named after the plan's last slice |

A reader a split keeps holds the chunk numbers it had, and a split carries the plan time of each
kept reader forward, so a reader that read before the split stays valid and is not launched again.
The numbers of a split plan can therefore have gaps. A lead that holds nothing beyond its fixed
part, one that already shed included, has nothing to move, and the bundler refuses it with a
sentence saying so. In a run of several pull requests a lead (`lead-<n>`, or `tests`) sheds into
slice readers that serve the pull requests the lead served.

After a lead's split, the session relaunches the lead with the `Corpus:` line of the new manifest,
launches each produced slice reader in the same message, and runs the coverage check over every
reader. A refusal for a bare lead, and any reader that fails the check a second time, end the review
through [A Stopped Review](#a-stopped-review).

#### Fitting a Review Under the Ceilings

The bundler holds a ceiling on the readers one review launches, the test reviewer counted, and on
the size of the diff, as `maxReaders` and `maxDiffBytes` in `ReviewCorpusBudgets`: its rules call
refuses a plan past either one, and its `--focus` call refuses a diff past the size ceiling. The
rules call also refuses a diff past the room the lead's budget, `leadBytes`, leaves beside
`workflow/code-review` and the focus chunks, and names that room. The session fits a refused review
itself and asks nothing: past the reader ceiling it first takes the test files out of the rules
check and the lenses, then it cuts the lowest-risk paths, and its report names what it cut.
`classify-review-files --propose-cut` aims the proposal at both the reader ceiling and the lead's
room, `--fit-bytes` lowers that aim to the size a refusal named, and the command prints
`cut proposal: no cut fits the reader ceiling` where none fits.

A review whose cut leaves files unread runs them in further review passes, which `--pass-file`
records in the file it names: each pass lists the paths it `covered` and the paths it `cut`, and a
later pass classifies only the last pass's cut. The record holds at most
`ReviewCorpusBudgets.maxPasses` passes, and a finished or capped record starts no pass and names
each uncovered path on a `not reviewed:` line. A left-out file that an earlier pass covered carries
the reason `reviewed in an earlier pass` and is not a skipped review.

### The Verified Selection

The selection is mechanical, and verified. The rules are chosen by the same matcher the harness
itself uses, and what each reader received of them is checked in turn:

1. **By the reader**: it counts the rule headings it read against the count its prompt states,
   before reading the diff, and stops on a short count rather than proceeding on a partial corpus
2. **By the coverage check**: `yarn rules:coverage` proves from the readers' transcripts what each
   of them read

#### The Coverage Check

A reader's report cannot show that it read its chunks, so the session runs the check over the
transcripts once every reader of the pull request has reported. The check passes only where each of
these holds:

- Every reader a corpus plan lists is named to the check, with an agent that has a transcript
- Each reader read every chunk file its plan assigns it, whole, and every file its plan lists for it
  beyond them, which for a slice reader is the `workflow/code-review` rule's file in the checkout
  the check runs from
- No reader's context was compacted
- Each reader was launched for the pull request under review, after the time its plan counts from:
  its `plannedAt` where a split carried one forward, else the plan file's write time

The report of a failing reader is discarded, and the check runs again after the reader's recovery: a
fresh agent launched in its place, or, for a compacted reader, the split of
[Splitting a Reader That Compacted](#splitting-a-reader-that-compacted). A reader that fails the
check a second time ends the review through [A Stopped Review](#a-stopped-review), which posts a
notice on the pull request and merges nothing. Nothing is merged or posted for the pull request
until the check passes, and the `review-procedure` hook holds a `Stop` that would end the review
without a passing check or a posted stop notice. The script's arguments and exit statuses are under
[`rules:coverage`](../../../scripts/rules.md#rulescoverage).

#### A Stopped Review

A stopped review is a review that ends with at least one reader owed and nothing posted. Left
silent, it leaves the pull request with no review and the author with no word of why, and the
reports of the readers that did finish are lost with the session. The stop therefore tells the pull
request, saves what a fresh session needs, and lets that session finish the review without bundling
the corpus again or running again the readers that reported.

The causes that stop a review are the values of `StoppedReviewCause` in
`tooling/monorepo/src/model/github/reviews/stopped-review/constants.mts`, and the session passes the
one that applies with `--cause`. A reader counts as reported only where it returned a hand-back
message: a reader that narrated and then failed has no report and is owed.

##### What the Stop Writes

`pr-reviewing:stop-review <directory>` takes the review directory and these flags:

- **`--pull <number>`**: the pull request whose review stopped
- **`--head <sha>`**: the full sha the review was pinned to
- **`--cause <cause>`**: one value of `StoppedReviewCause`
- **`--corpus <list>`**: the corpora written as chunk files, as one comma-separated list
- **`--reader <name>=<agentId>`**: each reader with its agent, repeatable
- **`--failed <names>`**: a comma-separated list of the readers whose report was bad though the
  coverage check found one, each owed with no report
- **`--correctness <path>`**: the file the correctness source's returned text was saved to, where it
  was saved

The command asks the coverage check about each reader, and a reader is owed unless it is covered and
has a report. It then writes these files and records the stop:

| File                                           | What it holds                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stopped-review.json`, in the review directory | The record: the pull request, the pinned head, the cause, the corpora, the stopping session, the time, the correctness file or none, and each reader's state, agent and reasons |
| `stopped-review-notice.md`                     | The notice the pull request receives                                                                                                                                            |
| `stopped-review/<reader>-report.md`            | The last report of a reader that reported                                                                                                                                       |
| `stopped-review/<reader>-prompt.md`            | The launch prompt of an owed reader that was launched                                                                                                                           |
| A handoff in the main checkout's store         | What a fresh session reads to finish the review                                                                                                                                 |

The command refuses a review that is not stopped. Where every reader is covered and has a report, it
writes nothing, records nothing and exits 1. It prints the paths it wrote, the handoff's slug, and
the one `pr-feedback comment --pull-request <number> --body-file <notice path>` call that posts the
notice, which the session then runs. In a run of several pull requests the command names one pull
request, and the review of every other member goes on.

##### The Notice

The notice opens with a fixed sentence saying that the review of the pull request stopped and no
review was posted. It names each owed reader in plain words with its reason, the short pinned head,
how many readers reported, and that the review can be finished from a handoff saved on the
reviewer's machine. It holds no path, no agent id and no session id, since a gitignored path is
never written into outbound prose and the ids tell the pull request's readers nothing. The fixed
opening is what the review procedure log recognizes the posted notice by.

##### The Handoff

The handoff is rendered by the `Handoff` model and placed by the `HandoffStore` model in
`tooling/monorepo/src/model/handoffs/`, in the shape [Session Handoffs](../handoff.md) describes, so
`pickup-handoff` picks it up as it picks up any other. The sections carry these facts:

- **Read First**: the stopped-review reference of the skill, and the record of the stop
- **Done**: the pinned head, the review directory, and each reader that reported with its agent and
  its report file
- **Next**: the resume command, then each owed reader with its agent type and prompt file, the
  coverage check, and the correctness source's saved text or the instruction to run the source
- **Open Decisions**: one entry for an owed lead that compacted, since relaunching it as it is can
  compact again and reviewing the diff in passes starts a new round
- **Gotchas**: what was already tried for each owed reader, that the review reads the pinned head
  from git objects so any checkout serves, that a moved head ends the stopped review, and that the
  review directory is a session scratchpad

##### Finishing a Stopped Review

A fresh session picks the handoff up and runs the resume command, which takes the review directory
and `--pull <number>`. The command reads the record, checks that it belongs to that pull request,
reads the pull request's live head, and checks that every plan file the record names is still in the
directory. It refuses, with exit status 1 and nothing recorded, where the head moved or a plan file
is gone, and the review then starts again as a new round. Otherwise it records the resumption in the
session's review procedure log and prints each reported reader as `name=agentId` with its report
file, each owed reader with its agent type and prompt file, whether the correctness source's text
was saved, and the coverage call to run once the owed readers report.

Only the owed readers are launched. The review then carries on from the merge of the reports,
reading each reported reader's report from its file. `rules:coverage`, `pr-reviewing:reader-drafts`
and the compose command read the transcripts of every session the log names for the review, the
session that stopped it included, so no flag tells a resumed session where the earlier readers ran.

##### What the Log Records of a Stop and a Resume

The events of the review procedure log that carry a stopped and a resumed review are members of
`ReviewProcedureEvent` in `tooling/monorepo/src/config/pull-requests/review-procedure-events.mts`,
and the hook and the log's verdict read them. The stop command records its stop with the cause as
the detail, which holds the review until the notice is posted, and a `pr-feedback` comment whose
body opens with the notice's sentence closes the stopped review. The resume command records the
resumption with the stopped session's id as the detail, which opens a review, counts as a step and
settles the claim. It also records one event where the lead reader had reported and one where the
record names the correctness source's saved text, so that neither the reviewer step nor the
correctness step runs again in the resuming session.

A stopped pull request whose notice is not yet posted holds the `Stop`, and the hold names the pull
request and the `pr-feedback` call that posts its notice, in place of the missing steps. The steps a
stopped review would otherwise owe are not asked of it, because the review must not take them. A
`Stop` closes the review once the notice is posted, and a reviewer launch for the pull request after
the stop returns the review to the ordinary verdict.

### Lens Tables

Every lens is run as a table. Each review lens the diff selects, and a sweep of every doc block the
diff adds or changes, builds one row per item it covers (a component, a state variable, a dependency
edge, a declaration) before any finding is written from it. A lens whose table was never built is
reported as not run and never as clean, because a context holding a large rule corpus applies the
rules a diff matches loudly and passes over the quiet ones.

By default the `pr-reviewer` builds each lens table itself, after its own passes, and "no lenses"
runs none. Under `--lenses=agents` each lens is run by a read-only `pr-lens-reviewer` of its own,
holding that lens and the rules it cites, in parallel with the `pr-reviewer`'s read, which merges
what they return, at one further full read of the diff per lens the diff selects.

### The Built-In Review

Claude Code's built-in `/code-review` reviews the pull request too. It runs in a forked context that
holds no rule corpus, so the whole of that context goes to finding bugs, where the `pr-reviewer`
shares its attention with every rule it holds. It reads files at the pinned head through `git show`
and never checks the head out, because the session's working tree is on another branch and may hold
uncommitted edits.

What happens to one of its findings depends on whether the finding claims a failure:

| The finding                                                                  | What happens to it                                                                                                                                                         |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claims a failure                                                             | It joins the others, goes through the same refutation where it is asked for, and is counted by source, so what it adds is measured                                         |
| Claims no failure, such as a duplicated definition or the shape of a fixture | It gives a refuter nothing to attack, so it is not refuted, and it joins the correctness part and is never dropped for lacking a rule; those are counted on their own line |

### Refutation, When Asked For

A correctness finding is attacked only when refutation is asked for. [Refutation](#refutation)
describes the pass, the findings it reaches and what its verdicts do.

### Comments Already on the Pull Request

Every comment already on the pull request is read, and whose comment it is decides what the review
does with it:

- **The reviewing developer's own**: audited for having gone outdated, been addressed, been wrong,
  or been written too thinly to stand on their own
- **Everyone else's**: they gate how this review publishes, so a point another reviewer already made
  is put to the developer before the post and otherwise posts as a reply on their thread, extended
  as a reply on their thread, or refuted, and never duplicated as a new comment

On a re-review round the earlier feedback is also scored against the commits since the developer's
last pass, as applied, partial or open, so a round opens by saying what happened to the last one.

### Concurrent Reviews

Every review of a request runs at the same time as the others, pull requests of one stack included,
because a review pushes nothing. `pr-managing` plans them with `pr-managing:review-plan`, the review
view of the operation plan, which names one shape for all of them:

- **`sessions`**: one background review session per pull request, each holding one full-context
  review rather than one crowded context splitting its attention. The cap counts running review
  sessions.
- **`agents`**: one review agent per pull request inside the dispatching session, which launches
  that review's readers itself. An agent's own subagents count against the session's total, so one
  review costs 1 plus its readers against the subagent cap.
- **`pool`**: the dispatching session launches every reader of every pull request itself, so one
  reader costs 1 against the subagent cap.
- **`single`**: one pull request, reviewed by the calling session.

The subagent cap is the lower of `parallel.maxSubagents` and Claude Code's own
`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`. The reviews the plan lists start at once, in order and each
stack bottom first, and as one finishes the first waiting review starts where its slots fit. The
mode comes from `--parallel` or the review config's `parallel` key, and the rule that picks the
shape is [Reviews Run in Parallel](../pr-managing.md#reviews-run-in-parallel).

#### The Queue and the Passes

The planner in `tooling/monorepo/src/model/github/reviews/parallel/` holds what the subagent cap
cannot hold at once in a queue, and starts nothing ahead of the first waiting item:

- **Reviews and readers wait in the plan's order**: whole reviews wait under `sessions` and
  `agents`, readers wait under `pool`, and each waiting item starts as a running reader reports.
- **A single review runs in passes where its readers outnumber `parallel.maxSubagents`**: the lead
  and as many slice readers as fit run first, the later passes follow, and one merge runs after the
  last pass.
- **Under `auto`, the planner chooses `agents` or `pool` and never `sessions`**: only a mode that
  names `sessions` opens a session per review.

#### One Corpus Read for a Run

Under `agents` and `pool`, the reviews of one run share one read of the rules corpus. Reviews
started together otherwise each wrote near-identical corpus chunks to the cache, and no two readers
shared one. `rules:bundle --run <file>` plans the run's corpus from each pull request's
classification and diff:

- **Leads stay per pull request.** Each pull request keeps a lead reader, `lead-<n>`, which holds
  code review, the convention part and its grounded rules. A lead that compacts sheds its grounded
  rules into slice readers serving the pull requests it served, as
  [Splitting a Reader That Compacted](#splitting-a-reader-that-compacted) describes.
- **Slices are shared.** Every other rule is packed into slices that the pull requests it reaches
  share. Each slice is sized against its reader's budget less the diffs of the files it reads in the
  pull requests it serves, and its record in `rules-plan.json` names them as `pullRequests` and
  lists the files it reads in each as `pathsByPullRequest`.
- **A shared reader reports per pull request.** It reviews each pull request at that pull request's
  own head and base, and ends its report with one `## Drafts: #<n>` block per pull request.
  `pr-reviewing:reader-drafts --pull-request <n>` reads that block alone, and reports a block for a
  pull request the reader does not serve.
- **The planner counts a shared reader once.** `pr-managing:review-plan --run-plan <file>` reads the
  run's plan, counts each shared reader once against the subagent cap, and names the pull requests
  each one serves.

- **A stop names one pull request.** A reader that fails the coverage check twice stops the review
  of the pull request it was launched for, and the other pull requests of the run go on, as
  [A Stopped Review](#a-stopped-review) describes.

A review of one pull request plans and launches its readers as before, and its plan records no
`pullRequests` key.

## What the Main Session Loads

The main session loads `.claude/skills/pr-reviewing/SKILL.md`, which holds the steps every review
runs, and reads a file under `references/` only where the condition the skill names for it holds. A
review therefore carries the text of a conditional part only when it runs that part:

- **Every review**: the skill's steps, `code-review.md`, the part of
  `.rule-library/workflow/code-review/` each posting step applies, and each rule a finding cites
- **A re-review round, or the developer's pending notes or submitted comments to weave in**:
  `re-review-round.md`
- **A review that needs a checkout other than the one it started in**: `checkout-choice.md`
- **A review that reaches a ceiling**: `ceilings.md`
- **A review whose pull request already carries comments**: `earlier-comments.md`
- **Every other file under `references/`**: where the step that names it runs

The conditions and what each file holds are listed under
[Where the Pieces Live](./index.md#where-the-pieces-live).

## A Head or a Base That Moves Under a Running Review

One review reads one pinned head against one pinned base, and either can move before the review
posts. A pull request beneath it in a stack is pushed, rebased or merged, which moves its base. Its
author or another session pushes to it or rebases it, which moves its head. This section reaches a
review that has not posted: once a review has posted, a later head is the next round's.

### When the Check Runs

The session that runs the review runs the check at four points:

1. Each time a reader's notification arrives while another reader is still running
2. Once every reader has reported, before the reports are merged
3. Before the review is presented, a check that serves the hand-off to the mode's skill as well, and
   again before a post that waited on the developer's answer
4. When a message says the pull request's head or base moved

The check is a script, given the pinned shas, the current head, the base, the file list and the
reader counts:

```bash
yarn workspace @tooling/agents pr-reviewing:base-change --pinned-head <sha> --pinned-base <sha> --pinned-base-tip <sha> --head <sha> --base <ref> --files <path> --launched <n> --reported <n> [--json]
```

It prints the verdict, the facts that decided it, the files of the delta, the files whose anchors
move and the git range a delta round reads. Its model is
`tooling/monorepo/src/model/github/reviews/base-change/`, and the session follows the verdict and
never picks a response itself.

### The Verdicts of the Check

A verdict names what the review does next:

| Verdict               | What moved                                         | What the review does                                               |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------------------ |
| `unchanged`           | Nothing                                            | Goes on                                                            |
| `continue-pinned`     | The base alone                                     | Goes on as pinned, and posts as pinned                             |
| `restart`             | The head, before any reader launched               | Pins again and runs the pinning step again from its start          |
| `finish-then-repoint` | The head, with readers launched                    | Finishes as pinned, then moves to the new head and reads the delta |
| `stop-and-repoint`    | The head, with readers launched and little to lose | Stops the unreported readers, moves to the new head, and goes on   |

Under `continue-pinned` the pull request's own diff is untouched, so nothing is repointed. The check
lists the reviewed files the base's change also touches, and the presentation's opening line names
them, since a later restack will change those files under the review's comments.

### The Rule That Chooses a Verdict

The check reads five facts and takes the first row that fits, so the same facts always give the same
verdict:

| Order | The facts                                                                        | Verdict               |
| ----- | -------------------------------------------------------------------------------- | --------------------- |
| 1     | The head, the merge base and the base branch's tip are the pinned ones           | `unchanged`           |
| 2     | The head is the pinned one                                                       | `continue-pinned`     |
| 3     | No reader has launched                                                           | `restart`             |
| 4     | The history was rewritten and no interdiff can be formed                         | `stop-and-repoint`    |
| 5     | The delta is empty                                                               | `finish-then-repoint` |
| 6     | No reader has reported, and at least half of the reviewed files are in the delta | `stop-and-repoint`    |
| 7     | Anything else                                                                    | `finish-then-repoint` |

The facts are these:

- **Whether the history was rewritten**: the pinned head is no longer an ancestor of the head
- **The delta**: the files whose patch the readers have not read in its current form. Where the
  pinned head is still an ancestor, the delta is the files the commits since it change. Where the
  history was rewritten, it is the files the interdiff names, and it is empty after a rebase alone.
- **How far the review has got**: how many readers have launched, and how many have reported
- **The share of the review the delta reaches**: the reviewed files in the delta, over the reviewed
  files
- **The share that stops a review**: `ReviewBaseChangeRestartShare`, 0.5, in
  `tooling/monorepo/src/config/review-base-change.mts`

Stopping discards the reading in flight, so the rule stops a review only where no reader has
reported and at least that share of what the readers hold is already out of date, or where nothing
ties the old head to the new one. Everywhere else the reading in flight is still about code the pull
request holds, so the review finishes it and reads only the delta afterwards.

### Who Runs the Check Under Each Shape

The shape of the review plan decides who runs the check and what a stopped reader's slot does:

| Shape      | Who runs the check                                   | What a stopped reader's slot does                  |
| ---------- | ---------------------------------------------------- | -------------------------------------------------- |
| `sessions` | The review session                                   | Nothing: the session has its own subagent cap      |
| `agents`   | The review agent, which reports each verdict it took | Stays reserved for that review's relaunch          |
| `pool`     | The dispatching session, once per pull request       | Goes to that review's relaunch, ahead of the queue |

## Refutation

Refutation is an independent pass that tries to prove the failure a correctness finding claims is
unreachable. Its verdict sets the finding's verdict and replaces the likelihood in the finding's
rating.

### Refutation Is Off by Default

Refutation is off by default. `--refute` turns it on for every eligible finding before the
presentation, and a `refute` reply after it refutes every finding the closing note named, or only
the ids it lists, and presents those findings again with their verdicts, changing nothing else.
Without `--refute`, an unrefuted correctness finding keeps its rung, `blocking` included, and the
report says it was not refuted. The report numbers every finding (`f1`, `f2` and on) and, where no
refuter ran, notes by id which findings would benefit from refutation, and the note never blocks
submission or posting.

### Findings Eligible for Refutation

Eligibility follows the rung a finding would take:

| The finding                                    | Eligible          |
| ---------------------------------------------- | ----------------- |
| One that would be `blocking`                   | Yes               |
| A correctness or performance finding at `fix`  | In peer mode only |
| A nit, a convention finding or a style finding | Never             |

### Refutation Verdicts

Each verdict marks the finding and decides whether it is proposed for leaving out:

| Verdict   | Given when                                                                                                                                                                                                   | The finding                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Refuted   | An enforcer holds the failure off (a type, the compiler, a failing test, a lint rule or a runtime check), never where the invariant is merely local to the code under review or held inside the pull request | Is put to the developer before the post, and posts unless they confirm leaving it out        |
| Confirmed | The finding survives                                                                                                                                                                                         | Is rated as any finding is                                                                   |
| Latent    | The code works today only because of an unenforced invariant                                                                                                                                                 | Keeps the rung the severity grid gives it and is presented as fragility rather than as a bug |
| Contested | The finding cannot be decided                                                                                                                                                                                | Is rated as any finding is                                                                   |

Refutation decides only whether a finding is proposed for leaving out, never how it is rated: a
refuted finding is proposed, and every other one is rated as any finding is, with no cap from its
verdict. Where the refuter finds a surviving claim partly wrong, or correct with a caveat, the
finding is revised to what the refuter established and rated again. The arithmetic (raised,
confirmed, latent, refuted, contested, unrefuted) is reported so the filter can be calibrated.

### Refuter Model and Effort

Refuters run on Sonnet at medium effort, or Opus at medium when the claim crosses files, rests on a
framework's documented behavior or turns on timing, never above medium effort, and run no check,
test suite, typecheck or linter.
