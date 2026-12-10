# The `integration-batch` Skill

`integration-batch` gathers several pull requests on the developer's active integration branch, so
that CI runs and is fixed once, on that branch's pull request to `main`, where merging them into
`main` one at a time would rebase and check each remaining one again after every merge. It starts a
local check only where `--verify` asks for one, never merges a pull request the developer did not
name, and never marks the integration pull request ready or merges it into `main` without the
developer's word for that step. Finding, creating, repointing at and retiring the branch belong to
[integration-branch](./integration-branch.md).

## When to Use the Skill

The skill is invoked as `/integration-batch`, or by a request such as "batch these PRs" or "land the
integration branch". Each argument is a separate request, and none follows from another:

| Argument       | What the skill does                                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `gather <PRs>` | Hands each named member's work to a session of its own, seeds the branch where none is active, and squashes each member as it becomes ready |
| `sync`         | Rebases the integration branch onto `main` and pushes the rewrite                                                                           |
| `ready`        | Drops the opening commit where the branch carries one, and marks the integration pull request ready, which starts its CI run                |
| `land`         | Reads the merge gate and merges the integration pull request into `main` by rebase                                                          |

`gather` takes options that hold for one batch, and the developer gives or leaves out each:

| Option                         | Default | What it decides                                                                                                                                             |
| ------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--failing-ci fix\|ask\|merge` | `ask`   | Whether a member with red, pending or missing CI against `main` at its first inclusion is fixed and watched to green first, asked about, or merged as it is |
| `--verify [fix\|merge]`        | off     | Whether a member session runs `local-verifying` before each push to a member based on `main`, after its rebase onto the integration branch, or both         |
| `--approve-fixes`              | off     | Passed to every member session, so that `pr-addressing` makes a fix that is not mechanical, or a decline, without waiting on the developer                  |
| `--no-stacked`                 | off     | Leaves an unnamed pull request stacked above a member as it is, with its replay command in the report                                                       |

## The Two Merges of a Batch

A member is a pull request the developer named for the batch. The diagram shows the two merges a
batch makes, and the table the method and the gate of each:

```text
member pull requests ── squash ──> integration/<slug> ── rebase and merge ──> main
```

| Merge                                | Method           | What it waits on                                                                                                                         |
| ------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| A member into the integration branch | Squash           | Its retarget, its session's release and reply with its head, a reply on all its feedback and a clean trial merge against the current tip |
| The integration branch into `main`   | Rebase and merge | The developer's word and a `ready` verdict from the gate                                                                                 |

Every piece of feedback on a member, from anyone, is fixed, deferred or declined with a reason in a
reply before the member merges. The `merge-feedback-gate` hook holds that requirement in an agent
session, and the [hook listing](../settings/hooks/index.md) sets out what it refuses. A draft member
also waits on the developer's yes to mark it ready, because GitHub refuses to merge a draft. A
member the gate reads `ready` and whose trial merge is clean waits on nothing more: the session
running `gather` retargets and squashes it itself.

The methods are fixed so that the integration branch stays linear: each member is one commit on it,
and a rebase and merge lands those commits on `main` as they are. A sync therefore rebases the
branch onto `main` and never merges `main` into it.

## The Parallel Schedule of a Gather

The session that runs `gather` is the coordinator, and it waits only on what nothing else can do.
Each member's work runs in a session of its own, in parallel with the others, and the squash into
the integration branch is the one step they share. The diagram shows the lanes a gather runs:

```text
member A session:  feedback, CI fix, retarget, rebase ──▶ release, reply ─┐
member B session:  retarget, feedback, rebase ──────────▶ release, reply ─┼──▶ coordinator: squash
member C (ready, clean trial): no session ────────────────────────────────┘    the first ready one
```

### Sorting Members Into Tracks

The coordinator reads each member once through the merge gate that `pr-merging` reads, and puts it
on a track by the hold kinds the gate prints. The gate was built for landing on `main`, so some of
its holds do not hold a squash into the batch: a conflict with `main` is resolved by the rebase onto
the integration branch, and a red base, a missing review or a request for changes is named in the
report. The tracks a member can take are these:

- **No session**: a member the gate reads `ready` and whose trial merge is clean, which the
  coordinator squashes itself
- **Fix**: under `--failing-ci fix`, a member based on `main` with failing CI, whose session fixes
  CI and watches the run against `main` to green before it retargets
- **Retarget first**: every other member with work, whose session retargets before its first push so
  that no push starts a CI run, then answers feedback and rebases

A draft is asked about once, to mark it ready or leave it out, before any CI track applies to it,
because the CI skills stop on a draft. The
[skill](../../../../../.claude/skills/integration-batch/SKILL.md) lists every hold kind the gate
prints with the track it gives.

### What a Member Session Does

Each stream of members, one independent pull request or one stack, goes to a session of its own,
chosen from the outcome `pr-managing:streams` prints for it, which names the stream's owner and the
sessions working beside it. The session receives the member instruction, which carries the
coordinator's session name, the member's track, whether to verify and the flags the developer gave.
It rebases the member onto the integration branch, ends its writing with `sessions:release`, and
replies to the coordinator by message with the head it pushed.

A release is final for the session's own work, because the coordinator squashes the member at once
after the reply. Only a message from the coordinator reopens the member: a rebase after a later
squash made it conflict, a replay after a sync, or a restack of a pull request stacked above it.
Every stop the session hits, such as a watch that ends red or a conflict neither side supersedes, is
sent to the coordinator as a reply naming it, so that member is reported and nothing else waits.

### How the Coordinator Squashes

The coordinator squashes whichever member is ready first, and the overlap order of
`pr-managing:overlap` breaks ties only between members ready at the same moment. After every squash
it trial-merges each remaining retargeted member against the new tip with `git merge-tree`, and
messages only the sessions whose member now conflicts. It ends a turn only when everything left
waits on a member session's reply, a CI run or the developer. Nothing times a reply out: each time
it wakes, it reads the sessions again and restarts a member whose session has ended.

### Opening a Branch From the First Member

Where no integration branch of the developer's is active and the request names none, the batch's
first member seeds one, so the branch carries no empty opening commit. The coordinator pushes the
branch level with `main`, retargets and squashes the first member, and opens the draft pull request
to `main` at once, before it retargets any other member. The other members' sessions start at once
on the work that needs no retarget, and retarget once the draft exists. A later `gather` on an
active branch adds its members to the same queue.

## The Batch's Check Schedule

The one run that judges a batch is the CI run of the integration pull request, which starts when the
pull request is marked ready. The skill's schedule follows from that:

| Work                                                                | What checks it                                                                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| The coordinator's own commits, pushes and rebases                   | Nothing locally: each runs under `CHECKS=off` with the `# checks-off-ok` marker                      |
| A member session's rebase onto the integration branch, and its push | `CHECKS=off` with the marker, and `local-verifying` after the rebase under `--verify merge`          |
| A member session's CI fix or feedback fix                           | Every check on, and `local-verifying` before a push to a member based on `main` under `--verify fix` |
| A member on the fix track                                           | Its CI run against `main`, watched to green before it retargets                                      |
| Any other member's merge into the integration branch                | Nothing: no wait on a member's CI                                                                    |
| A fix to the integration pull request's CI                          | Whatever the `pr-fixing-ci` skill's own order decides                                                |
| The merge into `main`                                               | The merge gate that `pr-merging` reads                                                               |

[Verification Commands](../../../practices/workflow/verification-commands.md) admits the skill's
`CHECKS=off` use and sets the order `pr-fixing-ci` follows. A commit made under `CHECKS=off` also
runs without the commit hook's formatter, so the session that makes one formats the files it changed
first. Every member session is told outright whether to verify, because saying nothing would leave
`pr-fixing-ci` and `pr-addressing` to the committed check-config setting. CI runs a pull request
only where its base is in the `pull_request.branches` list of `.github/workflows/ci.yml`, so a
member retargeted onto a branch outside that list starts no run at all.

## Ownership of a Member

A member is changed by the session that owns it, as
[PR Session Claims](../../../practices/workflow/pr-session-claims.md) sets out: ownership is an
`owned` or a `released` event in the member's branch ledger, never a lock, and a session writing
beside the owner is sent a checkpoint rather than waited on. The skill reads every member's stream
with the `pr-managing:streams` command at once. The coordinator squashes a member once its session
has ended its writing with the `sessions:release` command and replied with its head.

A member that is not ready holds back nothing else. The sync with `main`, its push, the replies to
the integration pull request's feedback and the other merges go ahead, and the late member is
squashed onto the newer tip afterwards. A member still awaiting a reply when the batch has no other
work left stays unmerged, and the report names it with the session it waits on.

## The Skills and Commands a Batch Runs Through

The skill restates no other skill's procedure, and each step that another skill owns runs through
it:

| Step                                                | Runs through                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Finding, creating or seeding the branch             | [integration-branch](./integration-branch.md)                                   |
| Sorting a member onto its track                     | `pr-merging:gate`, the gate the `pr-merging` skill reads                        |
| Grouping members into streams, and each one's owner | `pr-managing:streams`, documented in [pr-managing](./pr-managing.md)            |
| Starting a member session                           | `sessions-starting-background`, or a message to the stream's session            |
| A session ending its writing on a branch            | `sessions:release`, documented in [pr-rebasing](./pr-rebasing.md)               |
| Breaking a tie between ready members                | `pr-managing:overlap`, documented in [pr-managing](./pr-managing.md)            |
| A member's rebase onto the branch                   | The rebase steps of [pr-rebasing](./pr-rebasing.md), in the member's session    |
| Answering feedback before a merge                   | [pr-addressing](./pr-addressing.md), in the member's session                    |
| Fixing a member's CI on the fix track               | [pr-fixing-ci](./pr-fixing-ci.md) and `pr-watching-ci`, in the member's session |
| Verifying a member under `--verify`                 | [local-verifying](./local-verifying.md), in the member's session                |
| Watching the integration pull request               | `pr-watching-ci`, by the `afterPush.ci` policy or the developer's words         |
| Fixing a failing job                                | [pr-fixing-ci](./pr-fixing-ci.md), committed on the integration branch          |
| The gate before the merge into `main`               | `pr-merging:gate`, the gate the `pr-merging` skill reads                        |
| Retiring the branch after it lands                  | [integration-branch](./integration-branch.md)                                   |

`pr-merging` and `pr-landing` merge by squash through a gate that requires a CI run, so neither
merges a member, and neither makes the rebase merge into `main`.

## What Rewriting the Integration Branch Does to Work Based on It

A sync and the `ready` step both rewrite the integration branch, and every branch cut from it then
carries commits the rewritten branch holds under other hashes. The skill records the branch's tip
before each rewrite, and afterwards gives every member session, and the session of each other pull
request based on the branch, the command that replays only that pull request's own commits onto the
rewritten branch. A member rebased onto the old tip is never squashed before its session replies
with its replayed head, because identical hunks merge clean, so a trial merge cannot see that the
member carries commits the new tip already holds.
