---
description:
  "The session the developer asked to work on a pull request owns its post-implementation work,
  recorded as owned and released events in the branch's coordination ledger and never a lock; other
  sessions are writing or present by their activity, a non-owner gets notices and never a message
  but one checkpoint to a writing session, an idle session's work is rescued from outside, a second
  request runs beside the owner and is reconciled after, a rewrite waits a bounded grace beside a
  writer, and the claim gate refuses only an unpinned force push"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/pr-session-claims.md -->

# PR Session Claims

The session the developer asked to review, address, fix CI on, rebase or land a pull request owns
that pull request's work end to end. Ownership is a recorded fact and never a lock: no session waits
on another, and the one write any session is refused is a force push that pins no lease.

## The Owner of a Pull Request

The owner is one live session per pull request, recorded in the branch's coordination ledger:

- **The owner does every piece of the pull request's work after the implementation**: each review,
  reply, edit, thread resolve and duplicate repair, the triage and fix gate of an addressing pass,
  the CI watch, the rebase and restack order, the merge gate and the merge, and every question to
  the developer.
- **An implementing session is asked only to close up and push.**
- **Ownership is recorded as an `owned` or a `released` event in the branch's coordination ledger**,
  which sits in the main checkout's store, one ledger per branch.
- **The owner is the session with the latest `owned` event not followed by its own `released`, among
  the live sessions.** A live session is one open in the agents view, and a VS Code chat panel or a
  headless run such as `claude -p` is never one.
- **Ownership lapses when the owner is no longer live**, so a crashed owner blocks nothing and needs
  no cleanup.
- **`pr-managing:plan` records `owned` for each pull request where a writing unit starts and the
  session is not yet the owner, and none for a review, which runs beside the owner, and `released`
  once the session has nothing queued or running on it.**
- **A single-pull-request skill runs the state check at its start**, which records `owned` where no
  live session owns the pull request:

  ```bash
  yarn workspace @tooling/agents pr-attention check <pull request>
  ```

- **A session done with a pull request outside the plan releases it**:

  ```bash
  yarn workspace @tooling/agents pr-attention release <pull request>
  ```

## Session Activity on a Branch

Each live session other than the asking one is `writing`, `present` or neither on a branch:

- **`writing`**: the session changed the branch within `SessionWriteLeaseMinutes`, and the CLI
  reports its state as neither blocked nor done. Where the CLI reports no state, the lease alone
  decides.
- **`present`**: the session works in the branch's worktree and is not writing.
- **Presence holds nothing.** It never makes a session the owner, never delays a step and never
  draws a message.
- **The main checkout is no branch's worktree.** Working there makes no session present, and a file
  written there changes its branch unless its path carries the local marker or sits under
  `.claude/worktrees/` where no listed worktree holds it. A path carries the marker where its name,
  or a directory's above it, holds `.local.`, ends in `.local` or is `local`.
- **A session ends its writing early with the release command**, which discounts its changes to the
  pull requests' branches made up to the release:

  ```bash
  yarn workspace @tooling/agents sessions:release <PRs> --session "$CLAUDE_CODE_SESSION_ID"
  ```

- **The lease and the grace are the `SessionWriteLeaseMinutes` and `RewriteGraceSeconds` config of
  the sessions model**, which the models read and no rule or skill restates.

### A Push That Did Not Happen Counts for No Session

A call's outcome decides whether its push counts as a change to the branch:

- **A denied call, one that never ran, counts nothing in its command.** Any other refusal counts as
  a failed call.
- **A failed call counts no push where the push is its command's only statement and names at most
  one branch, or runs with `--atomic`.** A failed lone push of several branches without `--atomic`
  still counts.
- **A failed compound command still counts its push**, since the push may have run first. A piped or
  otherwise multi-statement command is compound, and a redirection alone does not make it so.
- **A push still running counts, and so does one stopped mid-run or whose outcome is unknown.**
- **A commit and a file edit still count**, outside a denied call, since only a push is narrowed.

## A Session That Is Not the Owner

While a live owner exists, every other session is a non-owner of that pull request, and it is told
rather than made to act:

- **The state check in a non-owner emits no steps, no obligations, no Stop hold, no deny-once and no
  `afterPush` reaction.** It delivers notices alone, each naming the owner and the command that
  brings the session's work into the pull request.
- **A non-owner's push still records `pushed` in the ledger**, which reaches the owner at its next
  plan tick.
- **A session's hooks deliver the ledger events other sessions recorded on its branch**, each once,
  at the session's next action.
- **No session sends another a message, apart from one `checkpoint` to a `writing` session.** A
  present or idle session is never messaged.
- **`checkpoint` asks the receiver to commit by path and push now, without local verification**, and
  wants no reply. The sender proceeds once the receiver is no longer writing or
  `RewriteGraceSeconds` after the request, whichever comes first.
- **The receiver acts at its next step boundary.** It never asks its developer whether to comply,
  never replies to decline, and does nothing where its developer barred the action.

## An Idle Session's Work Is Rescued From Outside

The owner reaches the uncommitted or unpushed work of a session that is not writing with the rescue
command, at once and with no grace:

```bash
yarn workspace @tooling/agents sessions:rescue <branch> --session "$CLAUDE_CODE_SESSION_ID"
```

The command acts on the branch's worktree, and on nothing else:

- **It pushes the worktree's unpushed commits as a fast-forward**, and leaves the branch alone where
  origin refuses the push as a non-fast-forward.
- **It snapshots the worktree's uncommitted work to a rescue ref under `refs/rescue/`**, and changes
  nothing in the worktree.
- **Where a session is writing on the branch, it records a checkpoint request in the ledger and
  rescues nothing.**
- **`sessions:rescue list [<branch>]` lists the rescue refs.**

## A Rewrite Beside a Writing Session Waits a Bounded Grace

A rebase of a branch another session is writing waits for that session, never longer than
`RewriteGraceSeconds` after the checkpoint request:

- **The replay script records the checkpoint request on its first run, and exits 3 while the grace
  runs**, with nothing rewritten.
- **The caller re-runs the script.** The grace is timed from the request in the ledger, so no
  process sleeps through it.
- **The rewrite proceeds once no other session is writing on the branch, or once the grace has
  passed.**
- **A rewrite beside a present or idle session takes no grace.** The owner rescues that session's
  work and proceeds.

## A Second Request for an Owned Pull Request

A second request for a pull request another live session owns is run by the asked session, beside
the owner, and the two are reconciled after:

- **The request is never handed to the owner, never queued behind it and never put to the
  developer.**
- **Through `pr-managing:plan`, ownership moves to the newest asked session**, whose first started
  unit records `owned`.
- **The earlier owner sees the move at its next plan tick**: its plan drops that pull request's
  queued units, lets a running writer finish, and reports the move in one line.
- **A writer that meets a rejected push rebases its own commits onto the new head and pushes
  again**, which is how two writers on one branch reconcile.

## A Review Runs in the Session Asked for It

The session asked for a review runs it and posts it, whoever owns the pull request:

- **It forms the findings and posts them as one review, with the comments that review carries.**
- **Deleting the developer's own pending notes woven into the review, and repairing the duplicates
  the review's own post made, are part of the post**, per _Pending Notes on Another Author's Pull
  Request_ in `.rule-library/workflow/code-review/re-review-rounds.md` and
  `.rule-library/workflow/duplicate-posts.md`.
- **A reviewing session reads the head from git objects or from a detached worktree.**

## The Gate Refuses Only an Unpinned Force Push

The `pr-claim-gate` hook denies a force push to a branch other than `main` that neither pins its
lease to the sha it expects nor carries `--force-if-includes`, whatever sessions are live:

```bash
# Correct: the lease names the head the push replaces.
git push --force-with-lease=feat/retry-budget:4f2c1ab -u origin feat/retry-budget

# Disallowed: a bare lease compares against a tracking ref another session's fetch refreshed.
git push --force-with-lease -u origin feat/retry-budget
```

The rest of what the hook does is advice:

- **Every other write passes.** Where another session is writing on the branch the call writes, the
  hook advises, naming the owner, the writing sessions and the command that brings their work in.
- **The hook refuses no review, approval or review comment, and blocks no merge.**
- **`PR_CLAIM_GATE_MODE` takes `deny`, the default, `warn` or `off`**, and under `warn` the denial
  arrives as advice.
- **Where the hook cannot read the live sessions, it lets the call through and advises that the call
  was not checked.**
