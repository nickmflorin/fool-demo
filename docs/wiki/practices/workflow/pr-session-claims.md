<!-- Rule-sync: fee9312d3111 -->

# PR Session Claims

The session the developer asked to work on a pull request owns that pull request's work end to end,
and every other session on the machine is told what changed rather than made to wait or act.

## Content

Several sessions on one machine can reach the same pull request: the session that implemented it, a
session the developer asked to review or land it, and a bulk run over many pull requests. This page
argues why one of them owns the work after the implementation, why that ownership is a recorded fact
rather than a lock, and why nothing a session does waits on another.

### What Belongs Here

This page sets who owns a pull request's work, how the other sessions on its branch are classed by
their activity, what a session that is not the owner is told and sent, how an idle session's work is
reached, how a rewrite meets a session still writing, and what the claim gate refuses.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which checkout a session works in**: [Checkout Selection](./checkout-selection.md)
- **What the state check does after a push, and in what order**: [After a Push](./after-push.md)
- **Which questions reach the developer**:
  [Questions to the Developer](./questions-to-the-developer.md)

## The Owner of a Pull Request

The owner is the session the developer asked to review, address, fix CI on, rebase or land the pull
request, and it does every piece of that pull request's work after the implementation: each review,
reply, edit, thread resolve and duplicate repair, the triage and fix gate of an addressing pass, the
CI watch, the rebase and restack order, the merge gate and the merge, and every question to the
developer. The session that implemented the pull request is asked only to close up and push.

### Why the Asked Session Owns the Work

A scheme that sends a request to whichever session last touched the branch sends it, in practice, to
the session that wrote the code and has moved on to something else. Every review, rebase and CI fix
then crosses between sessions by message: the asked session reads, the other session acts, and each
answer waits on that session's next turn. The asked session already has the developer's request, the
review's findings and the plan in its context, so it is the one able to act on them without passing
information to a session that takes no part in the review.

One owner also means one place that asks the developer. An implementing session that went on
rebasing, watching CI and asking questions beside the owner would put the same decision to the
developer twice, from two sessions that cannot see each other's answers.

### Ownership Is a Recorded Fact

Ownership is recorded as an `owned` or a `released` event in the branch's coordination ledger, a
file of events per branch in the main checkout's store that every session on the machine reads. The
owner is the live session with the latest `owned` event that its own `released` has not followed. A
live session is one open in the agents view. A VS Code chat panel and a headless run such as
`claude -p` never count, since `claude agents --json` lists a headless run as an interactive session
and the check runner's own run would otherwise be read as live.

A stored record has to be released, and a crashed session never releases one. Ownership avoids that
cost by lapsing with liveness: once the owner leaves the agents view, no session owns the pull
request, and the next asked session records `owned` with nothing to clean up. A record that is never
a lock costs nothing when it goes stale, because the only thing it decides is which session the
state check makes act.

Three routes write the ledger's ownership events:

- **The operation plan**: `pr-managing:plan` records `owned` for each pull request where one of its
  units starts and the session is not yet the owner, and `released` once the session has nothing
  queued or running on that pull request
- **The state check**: a single-pull-request skill runs `pr-attention check` at its start, which
  records `owned` where no live session owns the pull request
- **The release**: a session done with a pull request outside the plan runs `pr-attention release`

```bash
yarn workspace @tooling/agents pr-attention check 1234
yarn workspace @tooling/agents pr-attention release 1234
```

## Session Activity on a Branch

The state check classes each live session other than the asking one by what it is doing on the
branch, and the class decides only how that session is reached, never whether the owner may act:

- **`writing`**: the session changed the branch within `SessionWriteLeaseMinutes`, and the CLI
  reports its state as neither blocked nor done; where the CLI reports no state, the lease alone
  decides
- **`present`**: the session works in the branch's worktree and is not writing
- **Neither**: the session has no tie to the branch, and the check names it nowhere

### Why Only Writing Counts

A session writing code issues an edit or a commit every minute or two, subagents included, and the
longest quiet stretch inside real work is a check run or an install. The lease is short because a
lapsed lease costs only a reconcile: the owner proceeds, and the session that was still writing
rebases its next commits onto the new head. A blocked or finished session is no longer writing,
whatever its last edit, because it changes nothing until its developer answers it.

Presence holds nothing. A session parked in a worktree stays in the agents view for as long as it is
open, so counting presence hands work, waits and messages to sessions that have done nothing for
hours. A present session is reached through the ledger and, where it has unsaved work, through the
rescue command.

The main checkout is no branch's worktree. Sessions of every kind run there, whatever branch it
happens to be on, so working there says nothing about who works on that branch. A file written there
still changes its branch, unless its path carries the local marker or sits under
`.claude/worktrees/` where no listed worktree holds it. A path carries the marker where its name, or
a directory's above it, holds `.local.`, ends in `.local` or is `local`.

### A Release Ends Writing Early

A session done with a branch can stay inside the lease after its last push, and a rewrite beside it
would then wait the grace for nothing. The release command discounts the session's changes to the
pull requests' branches made up to the release, so it stops counting as writing at once, and a later
change makes it writing again with no further step:

```bash
yarn workspace @tooling/agents sessions:release 1234 --session "$CLAUDE_CODE_SESSION_ID"
```

### A Push That Did Not Happen Counts for No Session

A push is evidence of a change only where it ran, so the call's outcome decides what counts:

- **A denied call**: counts nothing in its command, and a call is denied only where Claude Code's
  transcript record shows it never ran
- **Any other refusal**: counts as a failed call
- **A failed call whose only statement is the push, naming at most one branch or run with
  `--atomic`**: counts no push
- **A failed lone push of several branches without `--atomic`**: still counts, since git updates
  each branch on its own, and one can land while another is refused and the push exits non-zero
- **A failed compound command**: still counts its push, since the push may have run before the
  failure
- **A push still running, stopped mid-run or with an unknown outcome**: counts

A piped or otherwise multi-statement command is compound, and a redirection alone does not make it
so. A commit and a file edit still count, outside a denied call, since only a push is narrowed. A
refused push that counted would make the refused session a writer, and a rewrite beside it would
wait on a session whose push never landed.

## A Session That Is Not the Owner

While a live owner exists, every other session is a non-owner of that pull request, and it is told
what changed rather than made to act. The state check in a non-owner emits no steps, no obligations,
no Stop hold, no deny-once and no `afterPush` reaction. It delivers notices alone, each naming the
owner and the command that brings the session's work into the pull request.

The alternative is the full check in every session, and it runs the same rebase, the same CI watch
and the same Stop hold in a session that is doing something else. Two sessions then rebase one
branch, and the implementing session's turn is held on work the owner is already doing. A
non-owner's push still records `pushed` in the ledger, so the owner learns of it at its next plan
tick without the non-owner doing anything more.

### The Ledger Carries the News

A session's own hooks deliver the ledger events other sessions recorded on its branch, each once, at
the session's next action. Delivery therefore needs nothing from the sender and nothing from the
receiver beyond acting at all: a busy session sees the events at its next tool call, and a blocked
or message-holding session sees them when it resumes, where a message could sit undelivered or be
held for its developer's approval. The notice reads as lines of events, such as:

```text
Other sessions recorded these events on branch feat/retry-budget:
- 2026-12-07T14:02:11Z: session 7c9e6679 took ownership of pull request 1234 for rebase.
- 2026-12-07T14:03:40Z: session 7c9e6679 pushed the branch from 4f2c1ab to 9d0e3b7 by force.
```

### One Message Remains, the Checkpoint

No session sends another a message, apart from one `checkpoint` to a `writing` session. The
checkpoint asks the receiver to commit by path and push now, without local verification, and wants
no reply. The sender proceeds once the receiver is no longer writing or `RewriteGraceSeconds` after
the request, whichever comes first, so no message ever requires an answer for the sender to
continue.

The checkpoint survives because a session mid-turn sees a ledger event only at its next commit or
push hook, and by then the grace has usually ended in a rescue snapshot rather than a clean commit.
A present or idle session is never messaged: it would not answer within the grace, and the rescue
command reaches its work without it.

The receiver acts at its next step boundary. It never asks its developer whether to comply, never
replies to decline, and does nothing where its developer barred the action, since a message from
another session never lifts an instruction the developer gave.

## An Idle Session's Work Is Rescued From Outside

The owner reaches the uncommitted or unpushed work of a session that is not writing with the rescue
command, at once and with no grace. A message to that session would wait on a turn that may never
come, and a session blocked on a prompt cannot act on one at all. The command needs no cooperation,
takes seconds and cannot hang:

```bash
yarn workspace @tooling/agents sessions:rescue feat/retry-budget --session "$CLAUDE_CODE_SESSION_ID"
yarn workspace @tooling/agents sessions:rescue list feat/retry-budget
```

The command acts on the branch's worktree in two steps, and leaves the worktree's files as they are:

1. **Unpushed commits**: it pushes them as a fast-forward, and leaves the branch alone where origin
   refuses the push as a non-fast-forward, since another writer's commits are then on the remote
2. **Uncommitted work**: it snapshots the work to a rescue ref under `refs/rescue/`, which the
   branch list on GitHub does not show and `sessions:rescue list` does

Where a session is writing on the branch, the command records a checkpoint request in the ledger and
rescues nothing. A writing session saves its own work better than a snapshot does, and the request
gives it the chance to.

## A Rewrite Beside a Writing Session Waits a Bounded Grace

A rebase of a branch another session is writing waits for that session, never longer than
`RewriteGraceSeconds` after the checkpoint request. Rebasing at once makes the writing session's
reconcile harder for no gain, and waiting for it to finish is unbounded, so the grace gives the
writer one bounded chance to commit and push first.

No process sleeps through the grace. The replay script records the checkpoint request on its first
run and exits 3 while the grace runs, with nothing rewritten, and the caller re-runs it. Each run
reads the time of the request from the ledger, so a session that restarts mid-grace resumes the same
countdown rather than starting a new one:

```bash
yarn workspace @tooling/agents pr-rebasing:replay 1234
echo $?   # 3 while the grace runs, so the caller runs the replay again
```

The rewrite proceeds once no other session is writing on the branch, or once the grace has passed. A
rewrite beside a present or idle session takes no grace: the owner rescues that session's work and
proceeds.

## A Second Request for an Owned Pull Request

A second request for a pull request another live session owns is run by the asked session, beside
the owner, and the two are reconciled after. The request is never handed to the owner, never queued
behind it and never put to the developer. Forwarding it would bring back the bouncing between
sessions that ownership exists to end, and running both with no change of ownership would have two
sessions reply on the same threads.

Through `pr-managing:plan`, ownership moves to the newest asked session, whose first started writing
unit records `owned`, so the developer's latest word wins with no forwarding. The earlier owner sees
the move at its next plan tick: its plan drops that pull request's queued units, lets a running
writer finish, and reports the move in one line. Where both sessions had a writer running, the two
writers reconcile through the push itself: a writer that meets a rejected push rebases its own
commits onto the new head and pushes again.

## A Review Runs in the Session Asked for It

The session asked for a review forms the findings and posts them as one review, with the comments
that review carries, whoever owns the pull request. A review asked for in a new session is asked for
there on purpose: the session that wrote the code reading its own work is the author's context, and
handing the review to it costs the review its independence. The session reads the head from git
objects, or from a detached worktree, so it never needs the branch's worktree.

Two writes belong to the review's post rather than standing beside it:

- **The developer's pending notes**: the reviewing session deletes each note it has woven into the
  review and discards the emptied pending review, because GitHub holds one pending review per user
  per pull request and the review cannot post while the notes stand, as
  [Pending Notes on Another Author's Pull Request](./code-review.md#pending-notes-on-another-authors-pull-request)
  sets out
- **The post's own duplicates**: `submit-review` reads the review back once it posts and removes any
  comment or body row the post wrote twice, in the same run, as
  [Duplicate Posts](./duplicate-posts.md) sets out

## The Gate Refuses Only an Unpinned Force Push

The `pr-claim-gate` hook denies a force push to a branch other than `main` that neither pins its
lease to the sha it expects nor carries `--force-if-includes`, whatever sessions are live. It is the
one write that loses another writer's commits. A bare `--force-with-lease` compares the remote
against the local remote-tracking ref, and every state read any session on the machine runs fetches
and refreshes that ref, so the lease passes over commits the pushing session has never seen:

```bash
# Correct: the lease names the head the push replaces, so another writer's newer commit fails it.
git push --force-with-lease=feat/retry-budget:4f2c1ab -u origin feat/retry-budget

# Disallowed: the lease reads a tracking ref another session's fetch refreshed, so it overwrites.
git push --force-with-lease -u origin feat/retry-budget
```

Every other write passes, because ownership is never a lock and a refused write would only strand
work. Where another session is writing on the branch the call writes, the hook advises instead,
naming the owner, the writing sessions and the command that brings their work in. It refuses no
review, approval or review comment, and blocks no merge, since [Agent Behavior](./agent-behavior.md)
has no hook refuse a review the developer asks for directly.

`PR_CLAIM_GATE_MODE` takes `deny`, the default, `warn` or `off`, and under `warn` the denial arrives
as advice. A claim is keyed by branch, so where a call names a pull request by number alone, the
hook reads its head branch from GitHub first. Where the hook cannot read the live sessions, it lets
the call through and advises that the call was not checked, because a missing reading is no evidence
of a writer.

## What It Costs

Work always starts, and the price is an occasional reconcile. Two writers on one branch can meet a
rejected push, which the writer resolves by rebasing its own commits. A session that was writing
when the grace ran out finds the branch rewritten under it and rebases onto the new head. Work a
rescue snapshot holds sits on a ref outside the pull request until a session brings it in, and a
rescue ref is never deleted on its own.

In return, no session waits on another that has moved on, no request bounces between sessions, and
the developer hears from one session per pull request. The one write that silently loses work, the
unpinned force push, is the one write refused.
