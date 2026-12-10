# The `pr-addressing` Skill

`pr-addressing` answers the review on a pull request. It inventories every piece of feedback the
pull request carries, proposes a fix or a reasoned decline for each, makes the mechanical fixes and
implements what the developer approves, verifies through [local-verifying](./local-verifying.md)
where the request or the verification setting has it verify, pushes, and replies where each piece
sits, naming the commit that carries the change. What it leaves behind is a pull request whose
threads each end in one of three states: a change landed and named, a decline the reviewer can argue
with, or an answer posted on the question's own thread. A thread ending in none of them is the
failure the skill exists to prevent.

It commits and pushes on its ordinary path, as [pr-fixing-ci](./pr-fixing-ci.md) does, where
`pr-reviewing` posts comments and changes no code and `local-verifying` neither commits nor pushes.
Because `pr-addressing` does both, its approval gate on the fixes sits before the first edit, not
before the push. On a pull request another author opened, the pass stops right after step 1, before
step 4's rebase and any edit, and proposes dispositions and drafts replies until the developer names
a takeover for that pull request or says to push.

## When to Use It, and When Not To

The two review skills are the two directions of one conversation:

| The developer is                         | Use                         |
| ---------------------------------------- | --------------------------- |
| Giving feedback on a pull request        | `pr-reviewing`              |
| Answering the feedback on one            | `pr-addressing`             |
| Reading a diff not yet on a pull request | The built-in `/code-review` |

The two skills share the mechanics for reading a pull request's threads and nothing else. A reviewer
decides what to raise; an author decides what to do about what was raised.

Verification is part of the skill where the developer asks for it or the check config's
`verification.localVerification` setting has it verify. The skill runs `local-verifying` before the
push where the request names verification ("verify", "make it green" or the like), so asking for
both is asking for one of them twice, and skips it where the request asks not to verify. Invoking
the skill is neither request, and [How It Verifies and Pushes](#how-it-verifies-and-pushes) sets out
what the setting decides otherwise.

## Invoking It

```text
/pr-addressing 1427
/pr-addressing — address the review comments on the capture PR
```

The frontmatter triggers are the phrases an ordinary request already uses: "address the feedback",
"address the PR feedback", "answer the review", "handle the comments on \<PR\>", "respond to the
review", "reply to the reviewer", "fix what they asked for". A `UserPromptSubmit` hook,
`pr-feedback-reminder`, backs them. A prompt about feedback, a review from a named reviewer, or an
answering verb near a review, comment or thread is handed a reminder to invoke this skill first, and
a prompt that opens by asking for a review is not. The prompt must name a pull request, unless an
earlier prompt in the same session already named one, which the hook remembers in a marker per
session. The skill is then loaded by the prompt rather than found by the session.

Every round of feedback is its own invocation: a second reviewer's round, the findings of a
self-review, and a request only to weigh the feedback or to reply to it without changing any code.
None is carried over from an earlier invocation in the session.

The skill is never named `feedback`, because the harness reserves `/feedback` for a command of its
own. A skill of that name is not merely shadowed at the prompt: it is absent from the skill listing
entirely and cannot be invoked at all, by a person or by a session, which is a failure that reports
nothing.

It takes a pull request number. The target resolution `pr-reviewing` carries (an issue number, a
branch name, a description matched against the open list) is not part of this skill. It also takes
the three parallel flags every pull request skill takes, `--parallel`, `--max-subagents` and
`--max-sessions`, which outrank the review config's `parallel` group for that run and reach
`pr-managing:plan`, as [The Parallel Flags](./pr-managing.md#the-parallel-flags) sets out.

## What It Reads Before It Proposes Anything

The baseline comes first. A pull request under review is where the `origin/main` default does the
most damage: a stacked branch measured from `main` shows the commits of the branch underneath it,
and every fix is then proposed against work another pull request already owns. The skill reads the
base branch off the pull request, states it in its first reply, and reads the diff against it:

```bash
git diff origin/feat/transcript-search...HEAD
```

The same read returns `mergeable_state`, and a value of `dirty` means the branch conflicts with its
base, which the skill states in that first reply and resolves before its first edit.

Then every surface feedback arrives on. A pull request carries three, and the `collect-feedback`
script reads all of them into one JSON inventory:

```bash
yarn workspace @tooling/agents collect-feedback --pull-request <n>
```

| Surface                                        | Answered with                |
| ---------------------------------------------- | ---------------------------- |
| Inline threads anchored to a line              | A reply on the thread        |
| Review summary bodies, and each review's state | A PR-level comment naming it |
| PR-level comments belonging to no review       | A PR-level comment           |

A reviewer who wrote only a summary is invisible to an inline read, and a `CHANGES_REQUESTED` review
blocks the merge whether or not it annotated a line, so the inventory carries all three before the
skill proposes anything, and the script pages each surface to the end itself. Each item the
inventory returns becomes one row of a ledger in the session's scratchpad, which carries its
disposition and, later, its reply. Every answer posts through `pr-feedback`: `pr-feedback reply` on
a thread, and `pr-feedback comment` for a PR-level comment.

Every inline thread is read, resolved or not, because the three states mean different things:

| The thread                                    | What it is                                     |
| --------------------------------------------- | ---------------------------------------------- |
| Unresolved                                    | Live feedback, and the subject of the pass     |
| Resolved, with the flagged code changed since | Already answered: read, not reopened           |
| Resolved, with the flagged code untouched     | Resolved without a change; raised, not skipped |

GitHub's `isOutdated` flag says the code moved under the comment, which is not the same as the
comment being answered: a reviewer's point about a function survives that function being
reformatted. The skill reads each thread against the current code rather than trusting the flag.

### The Author's Own Pending Notes

A fourth kind of row is the author's note: a comment the pull request's author wrote by hand in
their own pending review on their own pull request, or on one they named a takeover of. The skill
finds it among the inventory's notes and treats it as feedback to address, with no gate and no
question, and it never replies to, submits or edits it. A pending comment the review ledger cannot
attribute is treated the same way. A pending review that the session's own `--self` review created
is excluded, and the skill identifies it by the review id self mode passes. The requirement is
[The Developer's Pending Notes Are Feedback in Self Mode](../../../practices/workflow/code-review.md#the-developers-pending-notes-are-feedback-in-self-mode).

GitHub holds one pending review per user per pull request and files a thread reply as a review of
its own, so a standing pending review of the author's makes every inline reply fail. The skill
therefore clears the notes before it pushes:

1. It saves every note's path, line and body, and the review body, under `.store/.data.local/`.
2. It fixes each note, confirms it is already addressed, answers it, or declines it with a reason.
3. It carries a note only the author can settle, verbatim with its question, into a review it posts,
   and leaves that thread unresolved.
4. It discards the pending review with the `deletePullRequestReview` mutation, or deletes the notes
   one by one where the review also holds comments the ledger claims.
5. It pushes the fixes only once that review has posted, so the review's anchors hold.

The report lists every note with what was done or its answer. On another author's pull request, the
skill addresses and deletes nothing pending.

## The One Gate

Every thread and summary body gets one of four dispositions, each with its reason in a sentence:

- **Fix**: the point is right. The proposal names the change, and its reach where that is more than
  the flagged line.
- **Decline**: the point is not fixed in this pull request, on one of the three grounds in
  [Code Review](../../../practices/workflow/code-review.md#a-decline-rests-on-one-of-three-grounds).
  On the second ground the reason is a mechanism (the code already closes the hazard, the suggestion
  breaks a caller, the rule cited does not reach here), never a preference. A record that the design
  was chosen, such as the pull request body or the linked issue, is never that mechanism, because it
  shows the design was chosen and never that it is right.
- **Answer**: the comment is a question about intent, scope or design, on any surface. The answer is
  drawn from the code and the pull request and posted on the question's own thread in the same pass,
  without the gate where it commits to no change beyond a mechanical one. Where the answer implies a
  larger change, the row is also a Fix under the gate, and its reply goes out with the commit.
- **Ask**: answering the comment is a big decision, as
  [`workflow/questions-to-the-developer`](../../../practices/workflow/questions-to-the-developer.md)
  defines it, and a decision the author does not own.

Every group is presented and **nothing is changed yet**, apart from two exceptions, each made
without stopping and reported with the rest:

- **A mechanical fix**: a typo, a lint finding, or a coverage gap the reviewer named, made in step 3
- **A design-level fix on the developer's own pull request that is not a big decision**: dispatched
  to a `code-fixer` agent in step 4. It goes ahead where it changes a type, a public API or a
  design, because this exception wins over the gate in the next sentence.

Any other fix that changes behavior, a type, a public API or a design waits, as do every decline and
every ask. This is the skill's only gate on changes, and what puts it here is that a reply publishes
the moment it is made: GitHub holds no pending state for a reply to a thread, so the approval has to
precede that call rather than follow it. A fix pushed before the developer has seen the reading
behind it is a claim made in the developer's name, and a mechanical fix carries no reading to
disagree with.

Saying up front to fix everything is that approval, and the step then reports rather than asks. A
decline is always drafted for the developer to approve, never posted as a decision already taken.

### `--approve-fixes` Lifts the Gate

The `--approve-fixes` flag is the developer's approval of every fix and decline the pass makes. It
comes from the developer's own request, or from `pr-landing` or `pr-managing` passing it on from
that request, and a session never adds it itself. Four things follow from it:

- **Every item is still tested**: step 3 gives each one its disposition as it does without the flag
- **The dispositions are reported**: the closing report carries them in place of the stop
- **An Ask still stops the pass**: a big decision is never approved by the flag
- **Another author's pull request stays stopped**: the flag does not lift the stop after step 1

### A Design-Level Finding Is a Fix, and Only a Big Decision Is an Ask

A design-level finding asks for a change to structure rather than to a line, such as moving a
component to another folder, splitting a context, adding a variant, moving copy into the content
file or giving a helper an options object. On the developer's own pull request, in self mode or in a
pass the developer asked for, such a finding in code the pull request adds or modifies is a Fix the
pass makes through a `code-fixer` agent. It is a defect in the diff, which
[`workflow/defects-in-the-diff`](../../../practices/workflow/defects-in-the-diff.md) fixes in the
pull request rather than parking as a question.

Only a big decision is put to the developer, as an Ask. What makes a decision big is defined once,
in
[`workflow/questions-to-the-developer`](../../../practices/workflow/questions-to-the-developer.md),
and the skill applies that definition.

#### A Fix That Reaches a Shared Library

In a self-review pass on the developer's own pull request, a design-level fix that reaches a shared
library's public surface is not a big decision. The reply states the plan for the record, with its
reach naming the library's importer count, and the fix proceeds: the plan step of
[`workflow/change-scope`](../../../practices/workflow/change-scope.md) is stated there, never waited
on.

#### Feedback on Code Outside the Diff

Feedback on code the pull request does not add or modify is a request for that change, so it is a
Fix on the same terms as any finding: it is declined only on one of the three grounds, and a big
decision in it goes to the developer. On another author's pull request this section does not apply.

## What It Changes

The base branch moves while the dispositions wait for approval, so the skill reads `mergeable_state`
again before the first edit. Where the branch conflicts with its base, it rebases onto
`origin/<base.ref>`, resolves each conflict, and pushes the rewrite by itself with
`--force-with-lease` while the tree holds nothing else. The rebase therefore never meets an
uncommitted fix, and the force push carries no fix commit.

Each conflict is resolved as "Resolving a Conflict" in
[`workflow/trial-merge`](../../../practices/workflow/trial-merge.md) requires. The branch's change
stays on top of the base's, and the base's side wins only where it obviously supersedes the
branch's. A hunk both sides rewrote to different ends is the only one put to the developer as an
ask, and a generated file is regenerated after the rebase rather than merged by hand. The report
names the base and the conflicting files, and every resolution that took one side only.

On the rebased tree, it makes only the approved change, and the mechanical fixes the gate lets
through. A second defect noticed while fixing the first is reported rather than fixed: it belongs to
its own change, and a reviewer reading the push cannot tell the two apart. Where a fix reaches
further than its thread implies, into a shared module or a second call site, the skill says so
before making it, per [`workflow/change-scope`](../../../practices/workflow/change-scope.md). Where
a fix completes a Done When item of a committed plan, the commit that carries the fix ticks the
item, before the push, per
[`documentation/design-documents/plan-content`](../../../practices/documentation/design-documents/plan-content.md).

## How It Verifies and Pushes

The skill reads `mergeable_state` once more before it verifies. Where the branch has gone into
conflict again while the fixes were written, it stops and reports with the fix commits still local,
rather than rebasing them into a force push, and the developer decides whether the rewrite or the
fixes go first.

Whether `local-verifying` runs once the changes are written follows one order, and a run makes the
push wait for its PASSING verdict. A request not to verify ("don't verify", "skip verification" or
the like) skips it whatever the setting, and the skill pushes without a checker run. A request to
verify ("verify", "make it green" or the like) verifies whatever the setting. A request carrying
both is put to the developer once. Otherwise the skill reads the `addressing-feedback` value of the
check config's `verification.localVerification` key, in self mode as in any other, which the
committed `checks.config.mts` sets to `run`:

- **`run`**: verifies with no question and pushes only on a PASSING verdict, or where the
  verification's own process breaks and cannot run fully
- **`ask`**: asks the developer once whether to verify, before any checker runs
- **`off`**: pushes without a checker run

[What Starts a Local Verification](../../workflows/checks/schedule/index.md#what-starts-a-local-verification)
describes the setting and how a machine overrides it, and
`yarn workspace @tooling/agents local-verifying start-policy addressing-feedback` prints the
resolved value. Where the skill verifies, `local-verifying` plans only the checks the branch's own
changes can break and records the tree it passed over. The round trip that saves is a red CI run, a
log read and a second push, each slower than the local check it replaces.
`tooling/agents/src/skills/local-verifying/hooks/local-verifying-gate/hook.mts` reports a push whose
tree no local-verifying run covered.

### The Push and the Run It Starts

A push cancels the run in progress on the pull request. While the session watches that run under
`.claude/skills/pr-watching-ci/SKILL.md`, the push waits for the run to conclude, and the fixes are
committed at once and pushed with that skill's round.

The report names the CI run the push started. Where the developer's words in the session named
watching CI for the pull request or for every push, the session starts `pr-watching-ci` after the
push. Otherwise the `afterPush.ci` policy of `pr-workflow.config.mts` decides:

- **`auto`, the committed default**: an open pull request that is not a draft has its run watched,
  and the report ends with the announcement line of `pr-watching-ci` in place of an unwatched line.
- **`ask`**: the session asks once before it starts the watch.
- **`never`, or a draft**: nothing watches the run, and on an open pull request that is not a draft
  the report ends with one line saying the run is unwatched and that "watch CI" starts the watch.

A failure on a run nothing watches is [pr-fixing-ci](./pr-fixing-ci.md)'s to fix, and that skill
asks before it watches unless the request that invoked it already asked it to watch.

The commit the replies name is read after the push rather than before it, because a rebase or an
amend between the two makes the earlier short SHA name nothing:

```bash
git rev-parse --short HEAD
```

Before the replies go out, the skill reads the pull request body against what the push changed and
corrects every statement the push made false, since a fix is the push most likely to change the
approach a body describes.
[`workflow/pr-descriptions`](../../../practices/workflow/pr-descriptions.md) makes that update part
of every push to an open pull request.

## How It Replies

Immediately before the first reply, the skill runs the three reads again and adds to the ledger
every comment posted since the inventory, a reviewer's reply on an existing thread included, so
feedback that arrived during the fix, the verification or the push is answered in the same pass.

Every item gets its own reply on its own surface, naming the commit, so the reviewer reads the fix
without hunting for it: a review whose summary sits over five inline comments takes one PR-level
comment and five thread replies. A summary body has no thread to reply on, so it is answered with a
PR-level comment naming the review and its author:

```text
Fixed in 4f2c1ab — the cursor is read after the null check now.
```

A decline says what the mechanism is and leaves the thread open for the reviewer to answer:

```text
Leaving this one: `toSummary` is called only from the branch above, where `response` has already
been narrowed, so the null it guards against is unreachable. Happy to add the guard if you have a
caller in mind that I am not seeing.
```

Every item gets a reply, including one an earlier reply already covered, since silence on a point
reads to its reviewer as the point having been missed. Where a reply would repeat one already
written, such as a duplicate review posted on the wrong pull request of a stack, it gives the
one-line answer and links the earlier reply by permalink rather than answering twice in different
words. Only command or ledger automation, such as a bot's ledger post, an errored Copilot run or a
`/reviewing` command, takes no reply; a finding an automated reviewer raised takes one like any
other.

Two disciplines hold on the text itself. A reply is GitHub prose, so it is never hard-wrapped:
[`workflow/pr-descriptions`](../../../practices/workflow/pr-descriptions.md) makes an
author-inserted break a rendering defect, and one line per paragraph is the form however long it
runs. And the skill never resolves a human reviewer's thread, fixed or declined: the reply is the
author's half of the thread, and resolving it is the reviewer's judgment that the reply answers the
point, per [`workflow/code-review`](../../../practices/workflow/code-review.md). A thread an
automated reviewer such as Copilot opened is the exception, since nobody comes back to close it, so
the skill replies to one it addressed and then resolves it.

The pass closes on the ledger: a row that is neither exempt nor answered keeps the pass open until
it is answered or named as still open. The report gives the arithmetic (items read, fixed, declined,
answered and still open, counted per reviewer), naming every question answered, each item left open
with its reason, and each item that took no reply with the reason it took none.

## Self Mode

`pr-self-reviewing` invokes the skill with `--self`, the pull request and the id of the review it
just posted, so the session that formed the findings answers them. The pass takes only that review's
comments, and puts every other reviewer's feedback to the developer as a question before it joins
the pass. The gate holds only an Ask: a fix and a decline go ahead, because the invocation was the
approval. Self mode runs only on the developer's own pull request, or on one whose takeover the
developer named for it, as `--takeover <n>` or in words that name it, as
[pr-reviewing](./pr-reviewing/index.md) describes. On another author's pull request with no takeover
named for it, the pass stops right after step 1, before step 4's rebase and any push.

Where `--no-verify` is given or the developer's words ask not to verify, the pass pushes without a
checker run. Where `--verify` is given or the developer's words ask to verify, the pass runs
`local-verifying` before its push and pushes only on its PASSING verdict, or where the
verification's own process breaks and cannot run fully. Otherwise it reads the same
`addressing-feedback` setting as outside self mode, which the committed `checks.config.mts` sets to
`run`. Under `run` it verifies with no question, under `ask` it asks the developer once before any
checker runs, and under `off` it pushes without a checker run.

The threads are the developer's own, so the developer is their reviewer: the session resolves each
fixed thread after its reply, and leaves each declined thread open beside its reply so a teammate
can still argue it. Under `--no-comment` there are no threads, so the pass fixes or declines each
item on the fix list, pushes and replies to nothing, verifying first only where the verification
order in [How It Verifies and Pushes](#how-it-verifies-and-pushes) has it verify.

## Feedback Noticed After a Push

The skill also runs without being invoked, for feedback a session notices after any push of its own
to a pull request the developer opened, a draft included. The `after-push` hook names that pull
request's unanswered feedback in groups by origin, each with the policy the `afterPush.feedback` key
of `pr-workflow.config.mts` sets for it. [After a Push](../../../practices/workflow/after-push.md)
describes those policies and decides which groups are addressed and when, whatever work made the
push, and the skill holds the procedure that addresses a group.

That procedure runs the skill's inventory, implementation, verification and reply steps for the
group's items alone, without the gate, as a session fixes a failing job a CI watch reports. Every
item is still tested against the code before anything changes. A `code-fixer` agent takes items
whose files the work is not writing, and the session takes the rest at its next step boundary. Each
fix is a commit of its own, and each reply goes out after the push that carries its fix.

## What It Will Never Do

Outside self mode, the skill holds seven limits whatever the review says:

- **Change a line beyond a mechanical fix before the dispositions are approved.** The gate is the
  design, not a formality.
- **Post a decline as settled.** It is drafted, shown, and posted on the developer's yes.
- **Resolve a human reviewer's thread**, fixed, declined or answered, or a bot's thread it declined.
- **Fix the adjacent defect** it noticed while making an approved change.
- **Hard-wrap a reply body**, however long the paragraph runs.
- **Watch the CI run its push started unasked under `never` or on a draft.** It names the run and
  stops, unless the developer's words in the session named watching CI. Under `auto`, the committed
  default, an open pull request that is not a draft has the run watched by default.
- **Push to a branch another author opened** before the developer says to push.

## Where the Pieces Live

The skill's workflow is `.claude/skills/pr-addressing/SKILL.md`, with the reply and resolve calls in
`references/` beside it. Reading a pull request's threads is shared with the giving direction, in
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`. The verification it runs
before it pushes is [local-verifying](./local-verifying.md), and
`tooling/agents/src/skills/local-verifying/hooks/local-verifying-gate/hook.mts` reports a push whose
tree no local-verifying run covered. The notice after a push is
`tooling/agents/src/pr-workflow/hooks/after-push/hook.mts`, the command beside it is
`scripts/noticed-feedback/`, and both ask the `NoticedFeedback` model in
`tooling/monorepo/src/model/github/reviews/feedback/noticed-feedback.mts`.

The discipline sits in the committed rule `workflow/code-review/review-finding-answers` rather than
inside the skill, and [Code Review](../../../practices/workflow/code-review.md) argues it in the
section "The Same Test Runs When a Finding Is Answered". The rule binds an author applying feedback
by hand exactly as it binds this skill, and a convention stated only inside a skill is invisible to
everything that does not invoke it.
