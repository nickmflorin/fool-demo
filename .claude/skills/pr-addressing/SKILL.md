---
name: pr-addressing
description: >-
  Answer the review feedback on a pull request in the larder repo: enumerate every unresolved inline
  thread, review summary body and PR-level comment, propose a fix or a reasoned decline for each,
  make the mechanical fixes and implement what is approved, verify, push and reply where each one
  sits, naming the commit that carries it. Use for any request to deal with what a review left on a
  PR, a self-review's or a second reviewer's included, even only to weigh it or reply to it:
  "address the feedback", "address the PR feedback", "address the comments", "answer the review",
  "respond to the review", "fix what they asked for", or invokes /pr-addressing. It runs
  local-verifying before the push where the request or the check config calls for it, and reports
  the CI run it starts, watching it where afterPush.ci in pr-workflow.config.mts is auto. Under
  --self it answers the review pr-self-reviewing just posted, and under --approve-fixes any review,
  without a gate. This answers a review; pr-reviewing gives one.
---

<!-- cspell:ignore PRRT -->

# Answer the Feedback on a Pull Request

A review is a conversation, and this skill holds the author's half of it. What it produces is a set
of threads that each end in one of three states: a change landed and named, a reasoned decline the
reviewer can argue with, or an answer posted on the question's own thread. A thread that ends in
none of them is the failure this exists to prevent.

Every piece of work on review feedback goes through this skill, each round as its own invocation.
That covers a second reviewer's round, the findings of a self-review, and a request only to weigh
the feedback or to reply to it without changing a line. None is carried over from memory of an
earlier invocation in the session, because each round has threads the earlier inventory never saw.

The giving direction is `.claude/skills/pr-reviewing/SKILL.md`. The two skills share
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md` for what a pull request's
threads and pending comments carry, and they share nothing else: a reviewer decides what to raise,
and an author decides what to do about what was raised. The one place they meet is self mode, where
`.claude/skills/pr-self-reviewing/SKILL.md` posts a review and hands it straight here.

## 1. Fix the Baseline Before Reading Anything

`docs/wiki/practices/workflow/change-scope.md` requires the baseline before the diff, and a pull
request under review is where the default is worst: a stacked branch measured from `main` shows the
commits of the branch underneath it, and every fix is then proposed against work another pull
request already owns.

```text
mcp__github__pull_request_read  method: get  pullNumber: <n>
```

The base branch is `base.ref`, the head branch `head.ref`, the head SHA `head.sha`, `draft` says
whether CI has run at all, and `mergeable_state` says whether the branch conflicts with its base: a
value of `dirty` is a conflict, and step 4 rebases it away before the first edit. State the base
branch, and the conflict where there is one, in the first reply of the task. Everything below reads
the diff as `origin/<baseRefName>...HEAD`, never `origin/main...HEAD`.

The same call gives the author, `user.login`. Where the author is not the developer, the pass pushes
only on a takeover the developer named for this pull request or their own words to push to it, per
Outward Actions in `docs/wiki/practices/workflow/agent-behavior.md`. Without either, it proposes
dispositions and drafts replies, and stops right after this step, before step 4's rebase and any
edit.

## 2. Inventory Every Surface Feedback Arrives On

A pull request carries feedback on three surfaces: inline threads anchored to a line, review summary
bodies, and PR-level comments belonging to no review. On the developer's own pull request, or one
they named a takeover of, it carries a fourth: the developer's pending notes. One script reads all
of them, following every page of each, and prints them as one JSON document. Run it before proposing
a disposition for any item, and never enumerate the surfaces through the GitHub tools instead,
because a reviewer who writes a summary rather than annotating a line is otherwise answered by
nobody:

```bash
yarn workspace @tooling/agents collect-feedback --pull-request <n>
```

The script posts nothing. It exits 0 whether or not items are unanswered, 1 where the origin remote
or a GitHub read cannot be resolved, and 2 on bad arguments. The document carries these keys:

| Key                | What it holds                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `author`           | The pull request's author                                                                                                                  |
| `viewer`           | The user the GitHub CLI is signed in as, which is who every post through `pr-feedback` is made as                                          |
| `items`            | Every feedback item, oldest first, with its `id`, `kind`, `anchor`, `body`, `isResolved`, `isOutdated`, `hasNumericIds` and its `messages` |
| `unansweredIds`    | The ids of unresolved items addressed to the viewer that end on another's message, and of unanswered self-review threads                   |
| `awaitingReplyIds` | The ids of every item still owed a reply, which the merge gate's `unanswered-feedback` hold counts                                         |
| `skipped`          | The items left out of `items`, each with its reason: `noise`, `acknowledgment` or `dismissed`                                              |
| `notes`            | The author's own pending notes, read in the next subsection                                                                                |
| `unattributed`     | The viewer's pending comments that cannot be shown to be notes, each with its reason                                                       |
| `ledger`           | The review ledger's `availability` and `quarantinedAt`, which decide whether a pending comment can be attributed at all                    |

Each item's `kind` names its surface, and the surface decides where it is answered:

| `kind`                 | What it is                                 | Id form                | Reply with                             |
| ---------------------- | ------------------------------------------ | ---------------------- | -------------------------------------- |
| `thread`               | An inline thread anchored to a line        | `PRRT_kwDO…`           | A reply on the thread                  |
| `review-body`          | A review summary body                      | `review:<id>`          | A PR-level comment naming it           |
| `review-row`           | One row of a review's Other feedback table | `review:<id>:<row id>` | A PR-level comment naming the row's id |
| `conversation-comment` | A PR-level comment belonging to no review  | `comment:<id>`         | A PR-level comment                     |

An item's `messages` run oldest first, each with its `author` and whether it `isOurs`, the viewer's.
The viewer's own review bodies and PR-level comments are never items of their own: each is read as a
reply inside the earlier `review-body` and `conversation-comment` items whose authors it mentions
with `@`, or, where it mentions nobody, inside every earlier such item by the author of the nearest
earlier PR-level message, and never inside a `thread` item or a `noise` message's item. An item
counts as answered once the viewer has the last word, even where that word asks a question. A
self-review thread, one the viewer opened on their own pull request, is the exception: its opening
message answers nothing, so it takes a later message of the viewer or a resolution. `unansweredIds`
lists the unresolved items addressed to the viewer that are not answered.

A review whose `state` is `CHANGES_REQUESTED` blocks the merge whether or not it annotated a line,
so a summary body with no inline thread is never the lower-priority half of a pass. The collector
lists every non-empty review body as a `review-body` item of its own, so a reviewer who wrote only a
summary appears there with no `thread` item beside it, which is the case this ordering exists to
catch. A body whose Other feedback table holds rows is listed as one `review-row` item per row
instead, since each row is answered and counted alone. The table holds only findings on files the
pull request does not change: a finding on a changed file posts as an inline or file-level thread.

Read the summary bodies against the pull request they name rather than the one they sit on. A
reviewer working a stack posts the same review twice within a minute, and the copy that lands on the
wrong pull request still blocks it: answer it where it sits, say which pull request its contents
belong to, and do not fix anything on the strength of it.

`.claude/skills/pr-feedback/references/gh-review-replies.md` has the calls that answer and resolve,
with the ids each takes, and section 0 of
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md` has what the thread metadata
means.

Inline threads have three states, and the difference decides what happens next. `unansweredIds`
never lists a resolved thread, so the two resolved states are read from the `thread` items whose
`isResolved` is `true`:

| The thread                                    | What it is                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| Unresolved                                    | Live feedback, and the subject of this pass                             |
| Resolved, with the flagged code changed since | Settled: leave it resolved, and reply where `awaitingReplyIds` lists it |
| Resolved, with the flagged code untouched     | Resolved without a change; raise it, do not skip                        |

`isOutdated` says the code moved under the comment, which is not the same as the comment being
answered: a reviewer's point about a function survives that function being reformatted. Read the
thread against the current code rather than trusting the flag.

### The Merge Hold Counts More Than the Unanswered Set

The merge gate's `unanswered-feedback` hold counts more than `unansweredIds` lists: a resolved
thread that its own reviewer did not resolve, and an item addressed to another user.
`awaitingReplyIds` lists every item the hold names, and each takes a reply before the pull request
merges. A thread its reviewer resolved is settled and never listed, and neither is a dismissed
review body, which the collector lists under `skipped`.

### A Comment That Only Acknowledges Takes No Reply

A comment whose whole body is thanks or assent (`lgtm`, `+1`, `makes sense` and the like) has
nothing to answer, and the collector drops it from its item's messages. Where nothing else is left,
the item moves to `skipped` with the reason `acknowledgment`, beside the `dismissed` review bodies
and the `noise` items: those of automation logins, and a review body by which Copilot only reports
that it could not review. Where the viewer answered a review body or a PR-level comment that was
only an acknowledgment, the item stays in `items` with the viewer's reply as its only message, and
since the viewer has the last word it is not in `unansweredIds`. Such an item is already answered:
it takes no further reply, and its ledger row is `exempt`.

### The Author's Own Pending Notes Are a Row Kind

A fourth kind of row is the **author's note**: a comment the pull request's author wrote by hand in
their own pending review on their own pull request. It is visible only to its author, so the
collector reads it only where the `viewer` is the `author`, and lists it under `notes`, with its
`anchor`, `body`, numeric `id` and `nodeId`. It is feedback to address, with no gate and no
question, by the steps of _The Developer's Pending Notes Are Feedback in Self Mode_ in
`.rule-library/workflow/code-review/re-review-rounds.md`: saved first, then fixed, confirmed,
answered or declined, or carried into a review the session posts, and the pending review cleared
before the push, as _A Standing Pending Review of the Author's Is Settled First_ in step 6 sets out.
It is never replied to, submitted or edited in place.

A pending comment the pipeline wrote, the session's own `--self` review included, is not an author's
note, and the collector tells the two apart from the review ledger. A pending comment the ledger
claims is left out of both lists. One it cannot vouch for goes to `unattributed` with its reason:

| Reason               | Why the comment is not a note                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `ledger-unavailable` | The review ledger is absent, quarantined, newer or unreadable, so a missing claim proves nothing |
| `badge-shaped`       | The comment opens with a severity badge, the shape of a review finding                           |
| `tool-review`        | The comment sits in a pending review that holds a claimed or badge-shaped comment                |

An unattributed comment is handled as a note, per the same section of `re-review-rounds.md`, since
its saved text keeps the deletion recoverable. The report names each one with its reason. On another
author's pull request nothing pending is addressed or deleted.

### Every Item Goes in a Ledger

Write every item the collector returns to a ledger in the session's scratchpad,
`<scratchpad>/pr-<n>-feedback.md`, one row per item of `items` and per entry of `skipped`, keyed by
the collector's `id`. A reviewer's reply on a thread already in the ledger is a later message of
that thread's item, and it puts the item back in `awaitingReplyIds`, and in `unansweredIds` where
the thread is unresolved and addressed to the viewer. This scratchpad ledger is the pass's own and
is not the review ledger the collector and the posting route read.

```markdown
| Id                 | Kind                 | Author     | Created              | Disposition | Reply                    |
| ------------------ | -------------------- | ---------- | -------------------- | ----------- | ------------------------ |
| PRRT_kwDOexample1  | thread               | sam-devlin | 2026-10-20T14:02:11Z | fix         | #discussion_r2214398870  |
| review:3301877640  | review-body          | sam-devlin | 2026-10-20T14:02:40Z | fix         | #issuecomment-5751636066 |
| comment:3301901122 | conversation-comment | copilot    | 2026-10-20T14:05:09Z | exempt      | -                        |
```

The ledger is the inventory: step 3 proposes a disposition per row, step 6 fills the reply column,
and step 7 closes on it. A comment never written down is a comment the pass cannot notice it missed,
which is how a summary body or a comment posted mid-pass went unanswered before.

## 3. Propose a Disposition per Thread, Then Stop

Every thread gets one of four dispositions, with a reason in a sentence:

- **Fix**: the point is right. Name the change, and its reach if it is more than the flagged line.
- **Decline**: the point is not fixed in this pull request, on one of the three grounds below. On
  the second ground the reason is a mechanism, never a preference: the code already closes the
  hazard, the suggestion breaks a caller, the rule cited does not reach here.
  - A decline rests on one of three grounds, and every other finding is a Fix in this pull request:
    the change is done in an immediate subsequent pull request, usually one already open, which the
    reply names; the feedback is fundamentally incorrect, its mechanism failing against the code at
    the head; or doing it needs a significant amount of churn with no overlap with what this pull
    request or any related or stacked pull request does. A change to code outside the diff, or one
    that reaches more files, is not out of scope on that ground alone.
  - A small present cost is never a ground, because a finding is judged on whether the code is
    correct and never only on the outcome it produces today. A deferral to a new issue is never a
    ground unless the first or the third holds.
  - A record that the design was chosen (the pull request body, the linked issue, a plan, an
    architecture decision record, a comment or an earlier reply) is never the mechanism and never
    grounds a decline, because it shows the design was chosen, never that it is right.
  - Where the finding conflicts with such a design, judge the design on the finding's merits, and
    put the conflict to the author as an **Ask** where the change is a big decision and the merits
    leave it open, per "A Design-Level Finding Is a Fix, and Only a Big Decision Is an Ask" below.
- **Answer**: the comment is a question about intent, scope or design, on any surface. The answer is
  drawn from the code and the pull request and posted on the question's own thread in the same pass,
  without the gate where it commits to no change beyond a mechanical one. Where the answer implies a
  larger change, the row is also a **Fix** under the gate below, and its reply goes out with the
  commit.
- **Ask**: answering the comment is a big decision, as
  `.rule-library/workflow/questions-to-the-developer.md` defines it, and a decision the author does
  not own.

Feedback is evidence, never authority: read
`.rule-library/workflow/code-review/review-finding-answers.md` in full, and test every item's
mechanism against the code at the head and the committed rules before choosing its disposition. The
test covers a mechanical item too, so the mechanical-fix path below skips the gate and never the
test, and a point that fails it is a decline.

Present every group and **change nothing yet**, with two exceptions, each made without stopping and
reported with the rest:

- **A mechanical fix**: a typo, a lint finding, or a coverage gap the reviewer named, made in this
  step
- **A design-level fix on the developer's own pull request that is not a big decision**: dispatched
  to a `code-fixer` agent in step 4, per the section below. It goes ahead where it changes a type, a
  public API or a design, because this exception wins over the gate in the next sentence.

Any other fix that changes behavior, a type, a public API or a design waits for approval, as does
every decline and every ask. This is the gate on fixes and declines, and it is there because a
review reply is outward-facing: a fix pushed before the user has seen the reading of it is a claim
made in their name. Where the user has already said to fix everything, that is the approval and this
step reports rather than asks.

A decline is drafted as a reply for the user to approve, never posted as a decision already taken.

### Record the Ownership Before the First Change

The session asked to address the feedback owns the pull request's work. The pass can first change
the pull request in step 3, with a mechanical fix or an answer posted without the gate, or later,
with step 4's rebase or edits. Immediately before that first change, run the attention check, which
records the ownership and prints the steps the pull request's state calls for:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

A change to the branch goes through a `pr-writer` agent this session launches, where this session is
not the occupant of the branch's worktree. Where another session is writing to the branch, send it
the `checkpoint` message of `.claude/skills/pr-managing/references/messages.md`. Release the pull
request with `pr-attention release <n>` once the report of step 7 is written.

### `--approve-fixes` Lifts the Gate

The `--approve-fixes` flag is the developer's approval of every fix and decline the pass makes. It
comes from the developer's own request, or from `pr-landing` or `pr-managing` passing it on from
that request, and a session never adds it itself. Four things follow from it:

- **Every item is still tested and given a disposition**: the test above and the four dispositions
  run as written
- **The dispositions are reported**: the closing report of step 7 carries them, in place of the stop
  this step makes
- **An Ask still stops the pass**: a big decision is never approved by the flag
- **Another author's pull request stays stopped**: the flag does not lift the stop that step 1 sets
  there

### A Design-Level Finding Is a Fix, and Only a Big Decision Is an Ask

A design-level finding asks for a change to structure rather than to a line: moving a component to
another folder, splitting a context, adding a variant, moving copy into the content file, or giving
a helper an options object. On the developer's own pull request, in self mode or in a pass the
developer asked for, such a finding in code the pull request adds or modifies is a **Fix** the pass
makes, dispatched to a `code-fixer` agent as step 4 sets out. It is not an Ask and it does not wait
for approval, because the code is the pull request's own and a finding there is a defect in the
diff, per `.rule-library/workflow/defects-in-the-diff.md`.

Only a big decision is put to the developer, as an Ask. What makes a decision big is defined once,
in `.rule-library/workflow/questions-to-the-developer.md`, and this section applies that definition.

#### A Fix That Reaches a Shared Library

In a self-review pass on the developer's own pull request, a design-level fix that reaches a shared
library's public surface is not a big decision. The reply states the plan for the record, with its
reach naming the library's importer count, and the fix proceeds: the plan step of
`.rule-library/workflow/change-scope.md` is stated there, never waited on.

#### Feedback on Code Outside the Diff

Feedback on code the pull request does not add or modify is a request for that change, so it is a
Fix on the same terms as any finding: it is declined only on one of the three grounds of step 3, and
a big decision in it goes to the developer. On another author's pull request nothing in this section
applies.

## 4. Implement Only What Was Approved

A branch that conflicts with its base is rebased before anything is written, so that the rewrite and
the fixes land as separate pushes. The approved changes follow on the rebased tree.

### Rebase a Conflicting Branch Before the First Edit

Before the first fix is written, run "The Automatic Rebase" of
`.claude/skills/pr-rebasing/SKILL.md`, since the base moves while the dispositions wait for
approval. Where it replayed the branch, nothing else in this section applies. Where its route is
`writer`, the branch is rebased by that route.

Where the script will not rebase (another author's pull request, or `afterPush.conflicts` set to
`never`), read `mergeable_state` with `pull_request_read` at `method: get`. Where it is `dirty`, the
branch conflicts with its base, and it is rebased and the rewrite pushed while the tree holds
nothing else, so the rebase never meets an uncommitted fix and the force push carries no fix commit:

```bash
git fetch origin <base.ref>
git rebase origin/<base.ref>
git push --force-with-lease=<head.ref>:<expected-sha> --force-if-includes -u origin <head.ref>
```

- **Resolve each conflict** as "Resolving a Conflict" in `.rule-library/workflow/trial-merge.md`
  requires: the branch's change is never dropped for the base's side unless the base obviously
  supersedes it, a hunk both sides rewrote to different ends is an **Ask** put to the developer
  before the rebase continues, and a generated file is regenerated after the rebase rather than
  merged by hand.
- **Push the rewrite by itself**, as the root `CLAUDE.md` requires, with the pinned lease above,
  where `<expected-sha>` is the remote head the rebase started from, and never with plain `--force`.
- **The report says the branch was rebased**, naming the base and the conflicting files, and the
  replies name the commits made after the rebase.

### Make the Approved Changes

`docs/wiki/practices/workflow/agent-behavior.md` governs the edits: the approved change, or a
mechanical fix step 3 makes without stopping, and nothing adjacent to it. A second defect noticed
while fixing the first is reported, not fixed: it belongs to its own change, and a reviewer reading
the push cannot tell the two apart.

Where a fix reaches further than the thread implies (a shared module, a second call site), say so
before making it, per `docs/wiki/practices/workflow/change-scope.md`. Where a fix completes a Done
When item of a committed plan, tick the item in the commit that carries the fix, before the push,
per `docs/wiki/practices/documentation/design-documents/plan-content.md`.

A pass that dispatches agents is ordered and sized by what each agent costs, per
`docs/wiki/practices/workflow/subagent-dispatch.md`:

- A structural change the pass makes (a rename, an enum conversion, a move) is dispatched first, and
  the fixes and specs that sit on it are briefed against the layout it left.
- One `code-fixer` agent per workspace fixes that workspace's findings and writes the specs that pin
  them, while the workspace's files stay within the limit that page sets.
- Work added to the pass after it starts is priced before it is dispatched, in agents, tokens and
  wall time, as the Economy section of `docs/wiki/practices/workflow/agent-behavior.md` asks.

## 5. Verify, Then Push

Before verifying, read `mergeable_state` once more, since the base can move again while the fixes
are written. Where it has gone `dirty` since step 4, stop and report the conflict with the fix
commits still local, rather than rebasing them into a force push: the developer decides whether the
rewrite or the fixes go first.

Invoking this skill never grants the request `.rule-library/workflow/verification-commands.md`
requires before a checker runs. Whether this step verifies follows one order, and verifying means
running the local-verifying skill (`.claude/skills/local-verifying/SKILL.md`) once the changes are
written and pushing only on its PASSING verdict:

1. A request not to verify skips it, whatever the setting. That request is the developer's own words
   ("don't verify", "skip verification", "I'll verify it myself" or the like). The step pushes
   without a checker run.
2. A request to verify verifies, whatever the setting. That request is the developer's own words
   ("verify", "make it green", "run local-verifying" or the like). A request that carries both is
   put to the developer once.
3. Otherwise the step reads the `addressing-feedback` setting, which the check config's
   `verification.localVerification` holds and the developer overrides for their own machine in the
   gitignored `checks.config.local.mts`. The committed value is `run`, and one command prints the
   resolved value as one word, `off`, `ask` or `run`:

   ```bash
   yarn workspace @tooling/agents local-verifying start-policy addressing-feedback
   ```

4. `run` verifies and pushes only on a PASSING verdict, with no question, because a verification the
   check config's setting starts is the repository's schedule, per
   `.rule-library/workflow/verification-commands.md`.
5. `ask` asks the developer once whether to verify, before any checker runs.
6. `off` pushes without a checker run, and a verification run is the developer's to ask for.

### What a Verification Covers

Where the step verifies, the local-verifying skill plans only the checks the branch's own changes
can break and records the tree it passed over. On a re-review round, pass `since=<sha>` with the
head the review being answered was posted against, so the plan covers the commits this round added
rather than the whole branch; the pass then records that it covered those commits only, and the push
gate says so. Read its verdict before anything is pushed: the round trip this saves is a red CI run,
a log read and a second push, each slower than the local check it replaces. A failure it leaves
unfixed, and every point where its loop stops to ask, is carried into the report rather than pushed.
Where the verification's own process breaks and cannot run fully, push anyway and name in the report
what did not run, per _A Local Verification That Breaks Does Not Hold the Push_ in
`.rule-library/workflow/verification-commands.md`.

`tooling/agents/src/skills/local-verifying/hooks/local-verifying-gate/hook.mts` reports a push whose
tree no local-verifying run covered, which is the repository asking rather than an initiative run:
`docs/wiki/practices/workflow/verification-commands.md` draws that line.

### The Push and the Run It Starts

A push cancels the run in progress on the pull request. While the session watches that run under
`.claude/skills/pr-watching-ci/SKILL.md`, the push waits for the run to conclude, and the fixes are
committed at once and pushed with that skill's round.

After the push, read the pull request body against what the push changed and correct every statement
it made false, before replying on any thread. A fix that changes the approach the body describes is
the common case, and `docs/wiki/practices/workflow/pr-descriptions.md` makes the update part of the
push rather than a separate ask. The closing report says whether the body changed.

The report names the CI run the push started. Where the developer's words in the session named
watching CI for the pull request or for every push, the session starts
`.claude/skills/pr-watching-ci/SKILL.md` after the push. Otherwise the `afterPush.ci` policy of
`pr-workflow.config.mts` decides, and `yarn workspace @tooling/agents pr-watching-ci:policy` prints
it:

- **`auto`, the committed default**: on an open pull request that is not a draft, the run is watched
  as "Watch Started by a Push" in `.claude/skills/pr-watching-ci/SKILL.md` sets out, and the report
  ends with that section's announcement line in place of an unwatched line.
- **`ask`**: on an open pull request that is not a draft, the session asks once, through
  `AskUserQuestion`, whether to watch the run, and on a yes the run is watched as under `auto`.
- **`never`, or a draft**: nothing watches the run, with no `gh pr checks --watch`, no polling loop
  and no scheduled wake-up. On an open pull request that is not a draft, the report ends with one
  line saying the run is unwatched and that "watch CI" starts the watch.

A failure on a run nothing watches is `.claude/skills/pr-fixing-ci/SKILL.md`'s to fix, and that
skill asks before watching unless its request already named watching or its `afterPush.ci` policy is
`auto`.

#### A Push That Waits for the Author's Pending Notes

Where step 2 found the author's pending notes, the push waits until they are cleared and the review
carrying any note the pass carried has posted, as _A Standing Pending Review of the Author's Is
Settled First_ in step 6 sets out, so that review's anchors hold at the head it was posted against.

## 6. Reply Naming the Commit, and Leave the Resolving to the Reviewer

### Re-Read Every Surface Before the First Reply

Feedback keeps arriving while the fixes are written, verified and pushed, so the inventory from step
2 is minutes old by the time the replies start. Immediately before the first reply, run
`collect-feedback` again and add every item the ledger lacks: a new inline thread, a new review
body, a new PR-level comment, and an item already in the ledger that a reviewer's later message put
back in `awaitingReplyIds`, a resolved thread's included. Each new row takes a disposition before
any reply goes out, through step 3's gate where the pass is gated, and a new fix lands as a further
commit before the replies name it.

### A Standing Pending Review of the Author's Is Settled First

GitHub files a thread reply as a review of its own and holds one pending review per user per pull
request, so while the author's own pending review stands, every inline reply fails with "user_id can
only have one pending review per pull request". In the same re-read, take the `notes` and the
`unattributed` comments the collector lists, and read whether a pending review of the author's
stands through the GraphQL query in section 4 of
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`, since a pending comment the
review ledger claims appears in neither list.

The notes step 2 found are cleared before the push, by the steps of _The Developer's Pending Notes
Are Feedback in Self Mode_ in `.rule-library/workflow/code-review/re-review-rounds.md`: saved under
`.store/.data.local/`, addressed, a note only the author can settle carried into a review the
session posts, the pending review discarded with the `deletePullRequestReview` mutation in section 5
of `.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`, and the fixes pushed only
once that review has posted. A note this re-read finds, one the author added during the pass, goes
through the same steps now, with its fix as a further commit, and the session never stops to ask
about it. The replies go out once no pending review of the author's stands.

Every summary-body and PR-level reply goes through `pr-feedback comment`, which a pending review
does not block, so those may go out before the answer arrives.

### One Reply per Item, on Its Own Surface

Every row in the ledger gets a reply of its own, on the surface it sits on, naming the commit that
carries the change, so the reviewer can read the fix without hunting for it. A review whose summary
body sits over five inline comments takes one PR-level comment answering the summary and five thread
replies, one on each. A review whose Other feedback table holds three rows takes three replies, one
per row, each naming that row's id in its text or in the agent reply marker: a reply that names one
row answers that row alone, and the rest stay in `awaitingReplyIds`.

Every reply, conversation comment and edit goes through the `pr-feedback` route, never through a
GitHub tool that posts:

- **Every `thread` item of the pass is answered in one `pr-feedback reply-batch` call.** Its batch
  file holds one `commentId` and `body` per thread, each `commentId` the `reply-to=` number
  `collect-feedback` prints beside the thread's id.
- **The batch stops at the first refusal and names what landed.** Only the entries from the one that
  stopped it are sent again, once the refusal is read.
- **A `review-body`, `review-row` or `conversation-comment` item is answered with
  `pr-feedback comment`.**
- **The ids each command takes are `.claude/skills/pr-feedback/references/gh-review-replies.md`.**
- **The route prints each posted comment's id and URL**, which go in the row's reply column, and a
  refusal is read against section 2 of `.claude/skills/pr-feedback/SKILL.md`, where an
  already-posted write is never posted again.

A reply naming a fix reads like this one:

```text
Fixed in 4f2c1ab — the cursor is read after the null check now, so a first-page request no longer
throws.
```

A decline says what the mechanism is, and leaves the thread open for the reviewer to answer:

```text
Leaving this one: `toSummary` is called only from the branch above, where `response` has already
been narrowed, so the null it guards against is unreachable. Happy to add the guard if you have a
caller in mind that I am not seeing.
```

No row goes without its own reply because another reply already covers it. A reviewer cannot see
which of their points an earlier reply reached, so silence on one reads as it having been missed
rather than answered, which is the state this skill exists to prevent, and it does not stop being
that state because the answer exists somewhere else.

**Where a reply would repeat one already written, the reply links that one rather than restating
it**, and is still posted on its own item. Give the one-line version, then the permalink, and say
why the full answer lives where it does:

```text
Answered in full on the stacked PR, where the copy of this review was blocking a merge:
https://github.com/<owner>/<repo>/pull/2395#issuecomment-5751636066 — the short version is that
shadcn's Drawer is vaul, so no configuration removes it. The contents belong here, so this is the
link back.
```

The same holds for a duplicate review, a review the author already answered before this pass, and a
point raised twice on one PR: the second occurrence gets its own reply naming the earlier one by
permalink, never silence, and never the same answer twice in different words, which leaves a
reviewer comparing two answers to see whether they agree.

Three kinds of row take no reply, and the ledger marks each `exempt`:

- **Command or ledger automation**: a `/reviewing` command, a bot's ledger post, an errored Copilot
  run
- **A `skipped` entry**: a `noise` entry, an `acknowledgment`, or a `dismissed` review body whose id
  `awaitingReplyIds` does not list
- **An acknowledgment the viewer already answered**: the item whose only message is the viewer's
  reply

An automated reviewer's finding is not automation in that sense: a Copilot or other bot comment that
raises a point gets a reply like any human's.

Three disciplines on the text itself:

- **Never hard-wrap it.** A reply is GitHub prose, and
  `docs/wiki/practices/workflow/pr-descriptions.md` makes author-inserted breaks a rendering defect.
  One line per paragraph, however long.
- **Never resolve a human reviewer's thread**, fixed or declined. The reply naming the commit is the
  author's half; resolving is the reviewer's judgment that the commit answers the point, per _The
  Reviewer Resolves the Thread_ in `docs/wiki/practices/workflow/code-review.md`. A thread an
  automated reviewer opened (Copilot, or another bot or agent) is the exception, since nobody comes
  back to close it: reply first, so a reader sees why it closed, then resolve it once this pass has
  addressed it, and leave a declined one open.
- **Answer a summary body where it sits.** It has no thread to reply on, so it takes a PR-level
  comment that names the review and its author; a reviewer who wrote only a summary otherwise reads
  a pass that answered everyone but them. A body with an Other feedback table takes one proposed
  answer and one posted reply per row, each naming the row's id.

## 7. Close on the Ledger

Read the ledger before reporting. Every row that is not `exempt` carries a reply link, or the pass
is not done: reply to it, or name it as still open with the reason. Never report the pass complete
while a row lacks both. Run `collect-feedback` once more after the last reply, and name every id its
`awaitingReplyIds` still lists, since the merge stays held while one is listed.

Then close on the arithmetic (inline comments, summary bodies and PR-level comments read, fixed,
declined, answered, still open, counted per reviewer so a reviewer answered nowhere is visible), and
name every question answered and each item left open with the reason. List every pending note of the
author's with what was done or its answer, and the path its saved text sits at. A pass that reports
only what it changed reads as though nothing was left, which is the one thing the reviewer cannot
check from the diff.

Name each `exempt` row and say why it took no reply. An item passed over silently is
indistinguishable in the report from one missed.

## Feedback Noticed After a Push

`.rule-library/workflow/after-push.md` decides when the feedback the `after-push` hook names after
any push to a pull request the developer opened is addressed, whatever work made the push, and what
each origin's `afterPush.feedback` policy does. The procedure below is how this skill addresses a
group that rule sends to it.

### Addressing a Group Beside the Work

- **The steps**: run this skill's steps 2, 4, 5 and 6 for the group's items, under `--approve-fixes`
  for those items alone.
- **The test still runs**: every item is tested against the code before anything changes, per
  `.rule-library/workflow/code-review/review-finding-answers.md`, and declined with a reason where
  its claim fails.
- **Who fixes it**: a `code-fixer` agent, in parallel, where the items' files are disjoint from the
  files the work in progress is writing, and otherwise the session, at the next step boundary of its
  current work.
- **Commits and replies**: each fix is a commit of its own, never folded into an unrelated commit,
  and each reply is posted after the push that carries its fix.

## Self Mode

`pr-self-reviewing` invokes this skill with `--self`, the pull request and the id of the review it
just posted, so the same session answers the findings it formed. Steps 1, 2, 4 and 7 run as written,
and five things change.

Self mode runs only on a pull request the developer authored, or one whose takeover the developer
named for it: `--takeover <n>` in this skill's own arguments naming this pull request, or the
developer's words that name it ("I took 1427 over"). Compare the collector's `author` with its
`viewer`, the user every reply through `pr-feedback` is posted as. Where they differ and no takeover
was named, stop right after step 2's collection, before step 4's rebase and any push, whatever
invoked this skill: say whose pull request it is, and leave the review's findings standing as
feedback for its author.

### Which Items the Pass Takes

The pass takes the rows that review posted, every comment of the given review id. It takes every
unresolved `thread` item whose first message `isOurs` and whose `anchor` matches a comment of the
review this session just posted, with the finding's text at the start of its `body` breaking a tie
between two comments on one anchor. The collector does not say which review opened a thread, so the
match against the comments this session drafted is what draws the line, and an unresolved thread of
the viewer's that matches none belongs to an earlier round and is named in the report.

The viewer opened each of the posted threads, but self mode does not read its rows from
`unansweredIds`. On the viewer's own pull request, that list also holds the unreplied threads of
earlier rounds. On a taken-over pull request, it holds no unreplied thread of the viewer's.

Every other row the inventory finds stays in the ledger and out of the pass: another reviewer's
thread, a summary, a PR-level comment. Where any exists, put it to the developer in one
AskUserQuestion call, one question per reviewer, offering to address that feedback in the same pass.
A row the developer adds goes through step 3's gate as usual, since a reply to a person is a claim
made in the developer's name.

#### The Saved Pending Notes the Pass Also Takes

The pass also takes the developer's pending notes that `pr-self-reviewing` saved and did not carry
into its review: their fixes land with the findings', and each is reported rather than replied to,
since no thread holds it.

### No Gate for a Fix or a Decline

Step 3 still assigns every self-review row a disposition with its reason, and still presents them,
but stops for nothing except an **Ask**: a fix and a decline go ahead. The session that formed the
finding is the author answering it, and the invocation was the approval. A design-level finding in
code the pull request adds or modifies is such a fix, and the fixer agents return it fixed rather
than as an Ask: a `code-fixer` given a self-review's design-level finding chooses the design the
finding implies and states it in its report. Only a big decision, as
`.rule-library/workflow/questions-to-the-developer.md` defines it, still stops on a question.

The fixer is a `code-fixer` agent, never a fork of this session, since a fork starts with the whole
session's context and a `code-fixer` starts with its brief alone:

- **Where the fixes reach more than five files or more than one concern, one `code-fixer` takes each
  disjoint file set, all in one message.** A smaller set is written here, in turn.
- **The session tests each claim against the code at the head before it dispatches**, per
  `.rule-library/workflow/code-review/review-finding-answers.md`.
- **Each brief is drawn from the composed items file that `compose-review` wrote**, which holds each
  finding with its path and line. The brief carries the findings the agent fixes, verbatim from that
  file, and the files it owns, and names no rule.
- **No `code-fixer` runs a checker.**
- **Findings `pr-self-reviewing` already handed to the pull request's writer while the readers
  reported are fixed in that writer**, and this pass dispatches only what is left.

### Verification Runs Through the Agent

Under `--self`, step 5 follows the same order and the same `addressing-feedback` setting, and
`--verify` counts as a request to verify and `--no-verify` as a request not to. Where it verifies,
the session runs the skill's `loop` command, and starts the `local-verifier` agent only for the
failures `loop` leaves for it. Where the setting is `off`, the pass pushes without a checker run,
and a verification run is the developer's to ask for.

A warranted fan-out past three workspaces still stops and asks first where the check config's
`verification.fanOut` is `ask`, and where it is `narrow` the narrow set runs and the rest is left to
CI and named with the edit that put it on the plan. A workspace on the plan only through the
dependency graph runs its related specs unasked, and is left to CI and named with its reason only
where that run would fall back to the whole suite, as
`docs/wiki/practices/workflow/verification-commands.md` requires. A failure it hands back is fixed
and the run repeated within its own loop before anything is pushed.

### Replies and Resolving

Every self-review row gets its reply, per step 6, naming the commit or the reason. Then each fixed
thread is resolved, and each declined thread stays open beside its reply so a teammate can argue it.
These threads are the developer's own, so resolving them is the reviewer's judgment
`re-review-rounds.md`'s _The Reviewer Resolves the Thread_ assigns, made by the reviewer.

### Without Threads

Under `--no-comment` there are no threads to take: the pass is handed the fix list instead, fixes or
declines each item, verifies where step 5 says to, pushes as above, and replies to nothing. The
report names each item with its commit or its reason.

## The Parallel Flags

The skill takes three flags that set how the units of its run are scheduled. Each outranks the
`review.parallel` group of `pr-workflow.config.mts` for that run alone, and the skill passes each
flag the request named to `pr-managing:plan`, which schedules the run's units as
`.claude/skills/pr-managing/references/operation-plan.md` sets out:

| Flag                      | What it sets                                     |
| ------------------------- | ------------------------------------------------ |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool` |
| `--max-subagents <count>` | The subagent cap the run's units count against   |
| `--max-sessions <count>`  | The session cap under the `sessions` mode        |

A unit of the run starts a background session only under `--parallel sessions`, or where the review
config's `parallel.mode` is `sessions`.

**In a stack, an upper pull request's address starts when the plan releases it.** Each stacked pair
goes to the plan as `--stack <lower>:<upper>`, and file overlap alone decides the order: the upper's
address waits only where the lower one's open findings touch files the upper changes, and starts at
once where none do.
