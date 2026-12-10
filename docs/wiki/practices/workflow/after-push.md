<!-- Rule-sync: d0206771adc1 -->

# After a Push

A state check reads a pull request the developer opened, a draft included, after each event that can
change what it needs: a push, a commit, a post, an agent returning and a session starting. The
session that owns the pull request acts on what the check found: a failing CI run, unanswered review
feedback, a conflict with the base or a fall behind it, and the open pull requests stacked on a
pushed branch. One rule covers all four, each configured by a policy in `pr-workflow.config.mts`,
each held to the same limits on pushes, and all of them run in the one order the check computes.

## Content

A push is the moment a session's work reaches the pull request, and the moment the pull request
answers back: CI starts a run that can fail, feedback that collected while the work went on becomes
visible, the base may have moved under the branch, and the branches stacked on the pushed one have
fallen behind it. A push is not the only such moment, though, because a review posted or a base
moved while a long addressing pass runs changes the pull request with no push from the session. This
page argues why the four triggers are one rule, why the check runs on more events than the push, why
only the owner acts, why the push is the constraint every limit protects, and why the order is
computed and binding.

### What Belongs Here

This page decides which events run the state check, which session acts on it, when each trigger is
acted on, how each is configured, the limits that bind all four, the order the check computes and
the obligations that hold the owner to it.

### What Does Not

Five neighboring subjects have pages of their own:

- **How a failing run is watched and fixed**: the "Watch Started by a Push" procedure of the
  [pr-watching-ci skill](../../../../.claude/skills/pr-watching-ci/SKILL.md)
- **How a feedback group is addressed, item by item**: the "Addressing a Group Beside the Work"
  procedure of the [pr-addressing skill](../../reference/ai/skills/pr-addressing.md)
- **How a conflict is rebased away**: the
  [automatic rebase](../../reference/ai/skills/pr-rebasing.md#the-automatic-rebase) of the
  pr-rebasing skill
- **How a stack is rebased onto a pushed base**: the
  [stack under the automatic rebase](../../reference/ai/skills/pr-rebasing.md#a-stack-under-the-automatic-rebase)
  of the pr-rebasing skill
- **Which session may change a pull request**: [PR Session Claims](./pr-session-claims.md)

## One Rule for Four Triggers

The four triggers fire after the same event and compete for the same resource, the next push. A rule
per trigger can say what to do when its trigger fires alone, and none of the four texts can say what
happens when two fire together, because neither knows the other exists. A CI fix written under one
text and a feedback fix written under another each push when their own text allows, so the run that
should judge both judges one, and a reply goes out naming a commit the next push supersedes.

One rule names all four, so the question "what if feedback and a failing job arrive in the same
push" has one place to be answered. Each trigger's procedure stays in its skill, since how to fix a
job or rebase a branch does not change with what else is open; the rule keeps only when and in what
order.

### Every Event Is Covered

The rule binds every event that runs the check, whatever work made it: a feature step, a CI fix, a
rebase or an addressing pass. The situation it answers does not depend on why the event happened. A
rule that lived inside one skill would leave the other events with a hook notice and no instruction
behind it, so a session fixing CI would meet feedback the addressing skill says how to handle and
have no reason to read that skill.

## The Events That Run the State Check

A check that ran only after a push would stay blind to everything that reaches the pull request from
outside the session's own pushes. A self-review posted from another session, a base that moved
during a long addressing pass, and a writer agent's push all change what the pull request needs, and
none of them is a push this session made. The check therefore runs on each event of a session that
can bring news of the pull request:

| Event                                                                | What runs the check                             |
| -------------------------------------------------------------------- | ----------------------------------------------- |
| The session's push to the pull request's branch                      | The `after-push` hook                           |
| The session's commit, at most once per recheck window                | The `pr-attention` hook                         |
| A post through `pr-feedback`, `repair-duplicates` or `submit-review` | The `pr-attention` hook                         |
| An agent returning, as the `Agent` tool's result                     | The `pr-attention` hook                         |
| The session starting                                                 | The `pr-attention` hook                         |
| `yarn workspace @tooling/agents pr-attention check <number>`         | The command, which prints the steps it computed |

The commit is throttled to one check per recheck window, `AttentionRecheckMinutes` in
`tooling/monorepo/src/config/pull-requests/attention.mts`, because a session commits far more often
than the pull request changes, and each check reads GitHub and runs a trial merge. A prompt, and a
commit or a push about to run, deliver only the ledger notice of what other sessions recorded on the
branch, since a check there would cost a read at every turn and change no decision. A subagent's own
tool calls run no check, because a notice injected into a writer agent reaches no one who acts on
it; the agent's return runs the check in the session that launched it instead. The replay script
pushes from a node process that no hook sees, so the session that ran it runs `pr-attention check`
itself.

### Why the Names Stay

The rule, the `after-push` hook and the `afterPush` config key keep their names, although a push is
now one event of several. A rename would break every machine's `pr-workflow.config.local.mts`
override and hook mode setting, which live outside the repository where no change can repoint them,
and the names are narrower than the behavior rather than wrong about it.

## Which Session Reacts

Several sessions can work on one pull request's branch: the one that implemented it, the one the
developer asked to review or address it, and the writer agents that one launches. If each of them
acted on what the check found, two would rebase the same branch, two would watch the same CI run,
and the implementing session would stop at the end of its turn to ask about feedback it was never
asked to handle. One session therefore owns the pull request's work after the implementation, and it
alone acts:

- **The owner**: the session the developer asked for the pull request's work, recorded as `owned` on
  the branch's coordination ledger, where the newest live record wins
- **Ownership ends**: when the owner is no longer a live session, or when it runs
  `yarn workspace @tooling/agents pr-attention release <number>` once its work is reported
- **Ownership starts**: at a session's first check where no live session owns the pull request, and
  when a `pr-managing` plan starts work on the pull request in its session

The newest record winning is what makes the developer's latest word decide. A second session asked
for the same pull request takes the work over, and the earlier owner sees that at its next check,
rather than the request being forwarded to it by a message that a busy or blocked session may never
read. Ownership is a recorded fact, never a lock: a session that crashed blocks nothing, because a
record of a session that is not live is ignored.

A session that is not the owner gets a notice and nothing else. The notice names the owner and the
command that brings this session's work into the pull request, and the session takes no step, owes
no obligation, meets no stop hold or denial, and acts on no `afterPush` reaction. Its push is still
recorded as `pushed` on the ledger, which is how the owner learns of it at its next check. A session
that cannot read the live sessions counts as not the owner, since acting beside an owner it cannot
see is the duplication ownership exists to prevent.

```text
Disallowed: an implementing session that does not own the pull request rebases it after its push.
  "Pushed 3f2a1c9. The branch is behind main, so I rebased it and pushed by force."

Correct: the implementing session reads the notice, and the owner keeps the work.
  "Pushed 3f2a1c9. Session review-export owns the pull request and acts on its rebase, CI and
   feedback, so this session acts on none of them."
```

## The Triggers and Their Configuration

Every trigger is configured the same way, by one policy under `afterPush` in
`pr-workflow.config.mts`, and a machine overrides any of them in `pr-workflow.config.local.mts`:

```typescript
// pr-workflow.config.mts
export default {
  afterPush: {
    ci: 'auto',
    conflicts: 'auto',
    feedback: { 'own-notes': 'ask', 'peer-review': 'never', 'self-review': 'ask' },
    stacked: { feedback: 'never', rebase: 'auto' },
  },
} satisfies PrWorkflowConfig;
```

The triggers differ in what they cover and where they can fire, and the state check names, after
each event, the ones that apply:

| Trigger     | What it covers                                               | Where it applies                                                    |
| ----------- | ------------------------------------------------------------ | ------------------------------------------------------------------- |
| `ci`        | A job of the pull request's CI run that fails                | An open pull request that is not a draft                            |
| `conflicts` | A conflict with the base, or a branch behind it              | An open pull request, a draft included                              |
| `feedback`  | Unanswered review feedback, grouped by origin                | An open pull request, a draft included                              |
| `stacked`   | The pull requests stacked on the pushed branch, transitively | An open pull request stacked on the pushed branch, a draft included |

CI runs no job on a draft, so `ci` has nothing to report there, while a draft still collects
feedback and still falls behind its base. The committed `auto` for `ci` and `conflicts` reflects
that a failing job and a conflict are facts about the session's own work, which nobody else will
fix.

### The Feedback Origins

Feedback differs in whose word it carries, so `afterPush.feedback` takes one policy per origin, and
the check groups the feedback the same way:

| Origin        | The feedback it covers                                                        | Committed policy |
| ------------- | ----------------------------------------------------------------------------- | ---------------- |
| `self-review` | A submitted review the developer's own account left on their own pull request | `ask`            |
| `own-notes`   | The developer's own pending review comments on their own pull request         | `ask`            |
| `peer-review` | Any other account's review, thread or comment, a bot's included               | `never`          |

The committed values keep a developer who has never heard of the setting from seeing their pushes
start addressing feedback unannounced: their own feedback is asked about first, and another person's
is never acted on. `yarn workspace @tooling/agents pr-addressing:noticed-feedback <number>` prints
every group with its policy, `never` groups included, so the setting can be checked against a real
pull request. The `own-notes` policy governs notes the check finds beside other work: inside a
self-review or an addressing pass the developer already asked for feedback to be addressed, so the
notes are addressed without the ask, as [Code Review](./code-review.md) sets.

### The Stacked Pull Requests

A push to a branch moves the base of every pull request stacked on it, so each of them falls behind
the moment the push lands. `afterPush.stacked` takes two policies: `rebase` decides whether those
pull requests are rebased onto the pushed branch, and `feedback` whether the base push's notice also
carries their unanswered feedback. The committed config sets `rebase` to `auto`, since a stack left
behind its base is a fact about the session's own work, and `feedback` to `never`; a policy no
config file sets is `never`. Each feedback origin is capped by the stricter of its own
`afterPush.feedback` policy and `stacked.feedback`, so opting in never widens what an origin already
allows.

The trigger takes no `ci` policy, because CI runs only on a pull request whose base
`.github/workflows/ci.yml` lists, and that list holds `main` alone. A stacked pull request never has
a run to watch.

After the main session's own push, the hook lists the open pull requests once, takes those stacked
on the pushed branch, transitively, and names them in its notice, bottom-up. It reads the branch's
previous head from the push's own output and gives it to the lowest as `--old-base`, so the rebase
replays only that pull request's own commits rather than the ones the push rewrote.

#### A Base Moved Where the Hook Cannot See It

The hook reacts only to the main session's own pushes: the replay script pushes from a node process,
and a subagent's push is skipped. A base that the replay script or a `pr-writer` moves inside an
orchestrated run is therefore invisible to it, and the pull requests stacked on that base would stay
behind unnoticed. A `pr-writer`'s report names the open pull requests stacked on any branch it
pushed, so the session rebases them as the trigger would.

## What Each Policy Does

Each policy is one answer to how much the owner may do without asking:

1. **`auto`**: the owner acts beside its work, by the trigger's procedure, without asking.
2. **`ask`**: the owner asks once, through `AskUserQuestion`, and carries on meanwhile. A yes acts
   as `auto` does, and a no keeps the check from naming the same items again in the session.
3. **`never`**: the check never names the trigger or the group, and the session never reads or
   mentions it.

Feedback is asked about once per origin group rather than once per item, which keeps the question
proportionate: a self-review's ten findings are one decision about whether to answer that review
now.

## The Limits That Bind Every Trigger

A policy decides whether a trigger is acted on, never what may happen to the branch while it is. The
limits are the fixed part of the rule, and most of them protect the push, because a push is the one
act all four triggers share and the one that cannot be taken back quietly: it starts a CI run,
cancels the one before it, and becomes the commit every reply names.

The limits fall into four concerns:

1. **The work in progress**: the work the session was asked to do never stops, so a trigger's work
   lands at a step boundary or runs in parallel on disjoint files
2. **The push**: fixes one CI run should judge go up together, a fix alone never pushes while a job
   is running, and a push the work was making anyway is never held
3. **Who acts and on what**: the owner alone acts on all four triggers, and feedback the owner
   already holds is not taken up twice
4. **The stack**: the `stacked` trigger only rebases, so its rebase pushes start no CI watch, no CI
   fix and no feedback pass on the stacked pull requests unless `stacked.feedback` opts in

### Why Fixes Share a Push

Every push cancels the run in flight and starts another. A push between two fixes that one run
should judge spends a run on half the change, and its result says nothing about the pull request as
it will stand. CI fixes and feedback fixes are each a commit of their own, so each reply can name
the commit that carries its fix, and they go up in one push, so one run judges them all. A reply
goes out only after that push, since a reply naming an unpushed commit points the reader at nothing.

A fix that would push while a job is still running hides what that job was about to report, so a fix
alone waits for the next push the work makes or for the run to conclude. A push the work was making
anyway is never held for this, because holding it would stop the work, which the first limit rules
out.

### Why a Rebase Goes Alone

A rebase rewrites every commit on the branch and is pushed with force. Mixed with new commits, the
push would carry two kinds of change at once: a rewrite the reviewer has already read, and new work
they have not. A rebase pushed by itself, from a clean tree, keeps the rewrite reviewable as a
rewrite, and gives the CI run that follows it a branch whose only change is the new base. A dirty
tree is ruled out for the same reason: uncommitted work carried through a rebase lands in a commit
nobody planned.

### Why a Stack Only Rebases

A rebase push to a stacked pull request is a push like any other, so without a limit each one would
start that pull request's own reactions: a CI watch, a CI fix and a feedback pass, by `afterPush.ci`
and `afterPush.feedback`. Over a stack of nine, one push to the base would then start nine passes at
once, each reading and changing its own pull request, which is a fan-out nobody asked for. The
trigger therefore only rebases, whatever those two policies say for the developer's own pushes, and
`stacked.feedback` is the one opt-in: it puts each stacked pull request's feedback in the base
push's notice, where the session plans it with everything else rather than in a pass per member.

The limit holds mechanically as well as by rule. A stacked rebase is pushed only by the replay
script or by a `pr-writer` agent, and the hook sees neither push, so no reaction can fire for it.

### Why Feedback Is Never Taken Up Twice

Ownership settles which session acts, per [Which Session Reacts](#which-session-reacts), and it
settles it once for all four triggers, so no session acts on one trigger while another session acts
on the rest. Inside the owner, an item an addressing pass already holds in its ledger, or one a
running `code-fixer` agent holds, already has someone working on it. A check that names that item
again changes nothing, because a second fix of the same item would race the first and post a second
reply.

## The Order the Check Computes

The check emits the owner's steps in one order, so the order is the same whichever session and
whichever event asks, and the owner does not rebuild it from a list of open items each time. Left to
plan freely, a session can write fixes against a base it has not rebased onto, then rebase and
resolve the conflicts its own fixes made. The computed order puts that rebase first:

| Order | Step      | What it is                                                        | Runs                                    |
| ----- | --------- | ----------------------------------------------------------------- | --------------------------------------- |
| 1     | `rebase`  | The branch rebased onto its base, where it conflicts or is behind | Alone, before any fix is written        |
| 2     | `triage`  | The feedback read and sorted, which changes nothing               | Beside the others, the rebase too       |
| 3     | `restack` | Each stacked pull request rebased onto the pushed branch          | Alone, once the base's rebase is pushed |
| 4     | `address` | The feedback fixes                                                | Beside the CI fixes                     |
| 5     | `ci-fix`  | The CI fixes                                                      | Beside the feedback fixes               |

`yarn workspace @tooling/agents pr-attention check <number>` prints the steps, each with whether it
runs alone and its policy. Triage runs beside the rebase because it only reads, so nothing waits on
the rebase that need not. The stacked pull requests restack bottom-up, since each one rebases onto
the head the branch below it reaches, and they are derived again after the base's next fix push. A
conflict the check cannot read is never taken as clean, since a read that GitHub has not computed
yet says nothing about the branch: it calls for no rebase, and the notice says to read it again
after the recheck window.

### Where the Owner Departs From the Order

A computed order is wrong where one step changes the subject of another, and the rule names that
case rather than leaving the order open. A comment that removes the code a failing job tests goes
before that job's fix, and the fix is written for the code that replaces it. The owner departs from
the order only for such a dependency, and its reply names it, so a departure is visible rather than
silent.

Dependency also runs the other way. A CI fix that settles a comment makes that comment's reply
"fixed in" the CI fix's commit, so the comment needs no commit of its own. Work on files disjoint
from the work in flight goes to a `code-fixer` agent at once, and work on overlapping files joins
the owner's queue at its next step boundary. An `ask` is put to the developer first, so the answer
arrives while the rest proceeds.

```text
Disallowed: the CI fix is written for code a comment then deletes, and a push sits between the two.
  Fixed the failing totals spec in rounding.mts; pushed 3f2a1c9.
  Addressed the self-review comment: removed rounding.mts as asked; pushed 7b4e0d2.

Correct: the reply names the dependency, so the comment goes first and one push carries both.
  "Order: the self-review comment removes rounding.mts, which the failing totals spec tests, so the
   comment goes before the CI fix and the spec is updated to the code that replaces it. No
   conflict with the base, so no rebase. One push carries both commits, then the replies."
```

## Obligations Bind the Owner

A notice alone is advice a session can read and pass over, and a rebase passed over is the one step
whose cost grows: every fix written meanwhile is a fix the rebase may conflict with. An `auto`
rebase or restack step therefore records an obligation on the owner, `rebase-<n>` or `restack-<n>`
with the pull request's number, stored per session and branch in the primary checkout's store. An
`ask` step records none, since the developer has not yet said yes, and neither do triage, address
and CI fixes, which the owner reaches by working through the order.

The `pr-attention` hook makes the obligation binding without ever holding a push:

- **The stop**: the hook holds the owner's stop while an obligation is open and not deferred, at
  most `StopHoldLimit` times per obligation, so a session that will not act is not held forever
- **The branch**: while a rebase is owed, the hook denies the owner's commit and its write to a file
  in its checkout once per obligation, and repeating the call goes ahead
- **The way out**:
  `yarn workspace @tooling/agents pr-attention defer <number> <obligation> --reason <text>` closes
  an obligation without acting on it, and the reason is required

A push is never denied, because a held push risks the one thing the coordination exists to protect,
work that reaches no remote. An owed rebase is discharged once a later check no longer calls for it,
and a check that cannot read the conflict discharges nothing. A session that is not the owner
records no obligation, so none of this reaches it. `PR_ATTENTION_MODE` takes `hold`, the default,
`warn`, which turns the hold and the denial into advice, and `off`; every hook's switch is
[Hook Overrides](../../reference/ai/settings/hooks/overrides.md).

```text
Disallowed: the owner stops with the rebase it owes still open and gives no reason.
  "Addressed the three threads and pushed 4c1d2e0." (rebase-4801 still open)

Correct: the owner rebases first, or closes the obligation with its reason.
  yarn workspace @tooling/agents pr-attention defer 4801 rebase-4801 --reason "the base's only new
  commit is a docs change the reviewer asked to land after this pull request"
```
