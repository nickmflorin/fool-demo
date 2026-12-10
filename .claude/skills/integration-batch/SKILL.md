---
name: integration-batch
description:
  Gather several pull requests on the developer's active integration branch so CI runs and is fixed
  once. Its gather step reads each named pull request through the merge gate, hands each stream's
  feedback, CI fixes and rebase to a session of its own in parallel, and squashes whichever member
  is ready first, seeding the branch from the first member where none is active. On the developer's
  word it syncs the branch with main, marks its pull request ready and rebase-merges it. Use when
  the developer says "batch these PRs", "merge these into the integration branch", "sync main into
  the integration branch", "mark the integration branch ready", "land the integration branch", or
  invokes /integration-batch. It runs a local check only under --verify, never merges a pull request
  the developer did not name, never works beside a session that holds a member, and never marks the
  integration pull request ready or merges it into main unasked. Finding, creating, repointing at
  and retiring the branch are integration-branch.
argument-hint:
  '[gather <PRs> [--failing-ci fix|ask|merge] [--verify [fix|merge]] [--approve-fixes]
  [--no-stacked] | sync | ready | land]'
---

# Integration Batch

Merging several pull requests into `main` one at a time rebases, checks and fixes every remaining
one again after each merge. This skill gathers them on the developer's active integration branch
first, so CI runs and is fixed on that branch's pull request alone. The diagram shows the two merges
a batch makes:

```text
member pull requests ── squash ──> integration/<slug> ── rebase and merge ──> main
```

The skill starts a local check only where `--verify` asked for one, and never works beside a live
session that holds a member. It merges only the pull requests the developer named, and never one
with unanswered feedback. It marks the integration pull request ready, and merges it into `main`,
only on the developer's word for that step.

The argument picks the steps, and steps 1 and 9 hold for each:

| Argument       | Steps  |
| -------------- | ------ |
| `gather <PRs>` | 2 to 5 |
| `sync`         | 6      |
| `ready`        | 7      |
| `land`         | 8      |

`gather` takes 4 options, each of which the developer gives or leaves out for one batch:

| Option                         | Default | What it decides                                                        |
| ------------------------------ | ------- | ---------------------------------------------------------------------- |
| `--failing-ci fix\|ask\|merge` | `ask`   | A member whose CI against `main` is red, pending or missing            |
| `--verify [fix\|merge]`        | off     | Where a member session runs `local-verifying`; bare `--verify` is both |
| `--approve-fixes`              | off     | Passed to every member session, as `pr-managing` passes it             |
| `--no-stacked`                 | off     | An unnamed pull request stacked above a member is left, not restacked  |

`--failing-ci` applies only to a member's first inclusion, and nothing judges the member's CI after
that. Each value treats a member with red, pending or missing CI against `main` this way:

| Value   | The member                                                                                                 |
| ------- | ---------------------------------------------------------------------------------------------------------- |
| `fix`   | Stays based on `main`, and its session fixes CI and watches the run to green, then retargets               |
| `ask`   | Is asked about once the clear members are dispatched: fix first (recommended), merge as it is or leave out |
| `merge` | Is retargeted and merged as it is, and nothing judges it until the integration pull request runs           |

`--verify` names where a member session runs `local-verifying`, and without it no member session
runs one:

| Value   | Where `local-verifying` runs                                                             |
| ------- | ---------------------------------------------------------------------------------------- |
| `fix`   | Before each push to a member still based on `main`, for its CI and feedback fixes        |
| `merge` | In the member's worktree, after its rebase onto the integration branch, before its reply |

Without `--approve-fixes`, a member whose feedback needs a fix that is not mechanical, or a decline,
waits on the developer attaching to its session, because `pr-addressing` stops there for approval.
That wait is the one the batch cannot remove on its own, and the report names each member in it.

The two merge methods are fixed, so the integration branch stays linear and never gains a merge
commit:

| Merge                                | Method           |
| ------------------------------------ | ---------------- |
| A member into the integration branch | Squash           |
| The integration branch into `main`   | Rebase and merge |

## 1. The Schedule and the Requirements Every Step Holds

A batch moves many branches that each passed or will pass through CI, and the one run that judges
the result is the integration pull request's. The session that runs `gather` is the coordinator, and
its schedule waits only on what nothing else can do. The diagram shows the work a member goes
through, with each member's lane running beside the others and the squash as the one step they
share:

```text
member A session:  feedback, CI fix, retarget, rebase ──▶ release, reply ─┐
member B session:  retarget, feedback, rebase ──────────▶ release, reply ─┼──▶ coordinator: squash
member C (ready, clean trial): no session ────────────────────────────────┘    the first ready one
```

### The Coordinator's Schedule

The coordinator holds the schedule to 5 requirements:

1. **Each member's work runs in its own session, in parallel.** The coordinator does none of it, and
   a member that needs nothing gets no session, as step 3 sets out.
2. **The squash is the one serialized step.** The coordinator squashes whichever member is ready
   first, and the order of step 4 breaks ties only between members ready at the same moment.
3. **Every squash is followed by a trial of every member left.** The coordinator trial-merges each
   remaining retargeted member against the new tip with `git merge-tree`, which needs no worktree,
   and messages only the sessions whose member now conflicts.
4. **Every clear member is dispatched before any question is asked**, and a question holds its own
   member alone. A sync, its push and the replies to the integration pull request's feedback run as
   soon as each is owed, whatever member is still outstanding.
5. **The coordinator ends a turn only when everything left waits** on a member session's reply, a CI
   run or the developer, and its reply says which member waits on what.

The coordinator runs in a session the agents view lists, never the VS Code chat panel, because each
member session replies to it by message, and a panel session receives no message.

### The Requirements Every Step Holds

Every step of the skill, under every argument, holds 6 requirements:

- **The batch's own commits, pushes and rebases run with the checks off.** Each `git commit`,
  `git push` and `git rebase` the coordinator makes, and each rebase onto the integration branch and
  its push that a member session makes under
  [references/member-instruction.md](references/member-instruction.md), carries the `CHECKS=off`
  assignment and ends with the `# checks-off-ok` marker, the use
  `.rule-library/workflow/verification-commands.md` admits for this skill. A CI fix and a feedback
  fix are `pr-fixing-ci`'s and `pr-addressing`'s own commits, with every check on.
- **A `CHECKS=off` commit formats its files first.** `CHECKS=off` also turns the commit hook's
  formatter off, so the session that commits under it first runs `yarn exec prettier-write <files>`
  over the files it changed.
- **No turn ends in the middle of a rebase**, because the end-of-turn pass lints the files the
  session edited that are still uncommitted.
- **A worktree is entered with `EnterWorktree`** before any git call inside it, and never while a
  subagent is running, per `.rule-library/workflow/worktree-isolation.md`.
- **A member is retargeted before its first push.** CI runs a pull request only where its base is in
  the `pull_request.branches` list of `.github/workflows/ci.yml`. Read that list first: a member
  retargeted to a branch outside it starts no run.
- **The fix track is the one exception to that order.** A member on the fix track of
  `--failing-ci fix` pushes to its pull request based on `main` on purpose, so that its run against
  `main` judges the fix.

```bash
CHECKS=off git push --force-with-lease=<branch>:<expected-sha> --force-if-includes \
  -u origin <branch> # checks-off-ok
```

A local check runs only where `--verify` asked for one, and only in a member session, at the point
the `--verify` table names. The coordinator's own git work runs no local check under any option.

## 2. Open the Batch

Find the active integration branch through step 1 of `.claude/skills/integration-branch/SKILL.md`,
which counts only the developer's own branches and takes another developer's only where the request
names it. Where the request names no branch, two or more active branches of the developer's stop the
batch there, and a stale branch is never taken as the batch's branch. What the batch does next
depends on the request and on the developer's branches:

- **The request names an active branch**: the batch adds to it, whatever the count, and steps 3 to 5
  run for the named members.
- **The request names none, and one branch of the developer's is active**: the batch adds to it, and
  steps 3 to 5 run for the named members.
- **The request names none, and no branch of the developer's is active**: the batch's first member
  seeds a new one, as the first subsection below sets out.

While a branch of the developer's is active, new work bases on it, per
`.rule-library/workflow/integration-branch.md`, and the report says so. Another developer's branch
is never a default base, even while a batch adds to it.

### Seeding the Branch From the First Member

The first member seeds the branch, so the branch carries no empty opening commit. Read every
member's gate as step 3 sets out, then pick the first member:

1. Take a member the gate reads `ready`, setting aside a `base-ci-failing` line, whose trial merge
   onto `origin/main` is clean, preferring the one the other members overlap most by
   `pr-managing:overlap`.
2. Where no member is `ready`, `--failing-ci` decides: `merge` picks by overlap alone, `fix` starts
   every member's CI fix at once and takes the first to go green, and `ask` asks the developer.

With the first member picked, open the branch from it, and retarget no other member before the draft
pull request exists:

1. Push the branch level with `main` through the "A Batch's First Member" seed of step 3 of
   `.claude/skills/integration-branch/SKILL.md`.
2. Retarget the first member with `mcp__github__update_pull_request`, with
   `base: integration/<slug>`, and squash it as step 5 sets out.
3. Open the draft pull request to `main` at once, through the "Open the Draft Pull Request" half of
   that skill's step 3.

Step 3 dispatches every other member's session at once, on the work that needs no retarget (a CI
fix, feedback), and each one retargets once the draft exists. Between the squash and the draft,
another session that looks reads the branch as stale, which is why the draft opens before anything
else. A secondary rate limit can refuse the pull request's creation: wait the time the refusal
names, then retry the call as that skill's step 3 sets out.

### Adding Members to an Active Batch

`gather <PRs>` on an active branch classifies and dispatches the new members alone, through step 3,
and adds them to the queue step 5 squashes from. The session asked to gather owns the integration
pull request's work and runs `pr-attention check` for it, as step 6 does, and the newest asked
session owns it where an earlier coordinator is still live.

## 3. Classify and Dispatch the Members

Every member is read once through the merge gate, which puts it on a track, and then every stream of
members goes to a session of its own. Every clear member is dispatched before any question is asked.

### Reading Each Member's Track

Read each member with one read-only call to the merge gate:

```bash
yarn workspace @tooling/agents pr-merging:gate --pull-request <n>
```

The gate prints `ready`, or `held` with one line per hold. It was built for landing on `main`, so
the batch reads each hold kind it can print this way:

| Hold kind                                                                  | Track                                                                    |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| none (`ready`)                                                             | Retarget, trial-merge, rebase where the trial conflicts, squash          |
| `unanswered-feedback`, `unreplied-own-threads`, `pending-notes`            | Its session answers the feedback, and the member rejoins the queue       |
| `ci-failing`, `ci-pending`, `ci-missing`, `check-failing`, `check-pending` | Decided by `--failing-ci`                                                |
| `draft`                                                                    | Asked once: mark it ready or leave it out                                |
| `conflicting`                                                              | No hold: it conflicts with `main`, and the member rebases onto the batch |
| `base-ci-failing`, `review-required`, `changes-requested`                  | No hold on a squash into the batch, and named in the report              |
| `mergeability-unknown`                                                     | The gate is read again                                                   |
| `not-open`                                                                 | The member is dropped and reported                                       |
| `waiting-on`                                                               | Never printed, because the batch passes the gate no `--after`            |

Three further requirements decide which track holds a member:

- **The CI track applies only to a member whose base is `main` and that is not a draft.** A draft,
  and a member already based on the integration branch, always read `ci-missing`, since CI runs
  neither.
- **A draft is settled before its CI track**, because `pr-fixing-ci` and `pr-watching-ci` both stop
  on a draft.
- **`base-ci-failing` means `main` itself is red**, so every member reads held while it lasts.

Feedback and CI work run in the same member session, and never hold back another member.

### Routing Each Stream to a Session

A stream is one independent pull request or one stack. One call groups the members into streams,
pulls in each stack, and prints each stream's pull requests, worktree and session outcome:

```bash
yarn workspace @tooling/agents pr-managing:streams <PRs> --json --session "$CLAUDE_CODE_SESSION_ID"
```

Each stream takes the route of step 4 of `.claude/skills/pr-managing/SKILL.md`, with the member
instruction in [references/member-instruction.md](references/member-instruction.md) as the prompt:

| Outcome                                                 | Route                                                                       |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| No other session works on the stream                    | Start a background session through `sessions-starting-background`           |
| Several sessions, or one no evidence ties to the stream | Put the stream to the developer, and change nothing of it before the answer |

A new session starts through `.claude/skills/sessions-starting-background/SKILL.md`, one per stream,
in the worktree of the stream's bottom branch, by _Starting a Session in Another Checkout_ in that
skill's step 3, since the session changes that branch. A branch with no worktree gets one in the
same procedure, and the coordinator never hands the developer the launch command.

A member the gate reads `ready` and whose trial merge onto the integration branch is clean gets no
session: the coordinator retargets and squashes it itself, in step 5.

### Replies From Member Sessions

Each member session replies to the coordinator by message, because the member instruction carries
the coordinator's session name. A reply hands back a head, or names the stop the session hit, and a
stop is reported for its member alone while nothing else waits. Every reply that hands back a head
follows the session ending its writing on the branch, which ends its write lease until the session
changes the branch again, so the coordinator need not wait out the lease:

```bash
yarn workspace @tooling/agents sessions:release <PRs> --session "$CLAUDE_CODE_SESSION_ID"
```

Nothing times a reply out. Each time the coordinator wakes, it runs `pr-managing:streams` again for
the members still awaiting a reply, and restarts through the same route any member whose session has
ended. A member still awaiting a reply when the coordinator has no other work left stays unmerged,
and the report names it with the session it waits on.

A message to a member session goes to the name `ListAgents` prints for it. That name can differ from
the name the session was started under, because a session that works on a pull request is listed
with the pull request's number, and a send to the earlier name is refused. The coordinator reads the
listing before its first message to a session, and sends again to the name a refusal shows.

### Stacked Pull Requests

The batch does not ask about a stream whose pull requests the developer named only in part, unlike
`pr-managing`. Each case of a stack is decided this way:

| Case                                                           | What the batch does                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| An unnamed pull request stacked above a named member           | Its stream's session restacks it after the parent merges            |
| The same, under `--no-stacked`                                 | It is left, and the report carries its replay command               |
| A named member stacked above another named member              | Its session rebases it once the parent squashes, and it then merges |
| A named member whose parent is unnamed                         | Put to the developer: merge the parent too, or leave the member out |
| Another author's pull request stacked above a member           | Reported, and never pushed to without a `--takeover` naming it      |
| A pull request outside the list based on `main`, and its stack | Untouched                                                           |

An unnamed stacked pull request is merged into the batch only where the developer names it. A named
member whose parent is unnamed is put to the developer because its squash would carry the parent's
commits. Where the repository deletes a merged head branch, GitHub retargets the child onto the
integration branch, and the child then replays only its own commits:

```bash
git rebase --onto origin/integration/<slug> <old parent head> <branch>
```

## 4. Break Ties Between Members Ready Together

The coordinator squashes whichever member is ready first, so the overlap order decides only between
members ready at the same moment, and the first member where step 2 seeds the branch. Read the files
the members share with the overlap command:

```bash
yarn workspace @tooling/agents pr-managing:overlap <PRs>
```

The first of these that applies places a member among those ready together:

1. An order the developer named
2. The member the others share the most files with goes first, so each smaller one adapts to it once
3. Of two members that share files, the larger goes first
4. A member a session is still working goes as late as its overlaps allow

## 5. Squash Each Member as It Becomes Ready

The developer's request to gather the named pull requests is the word for these merges, and a pull
request the request did not name is never merged. A member is ready once it is retargeted, its
session has released it and replied with its head (or it needs no session), and every piece of
feedback on it has a reply. Squash whichever member is ready first:

1. For a member with no session, retarget it with `mcp__github__update_pull_request`, with
   `base: integration/<slug>`. A member session retargets its own member, as its instruction sets.
2. Fetch, then trial-merge the member's head against the current tip, as the second block below
   shows.
3. On a conflict, message the member's session to rebase again. A member with no session gets one
   through the route of step 3, with the member instruction as its prompt.
4. On a clean trial, re-read the head, then squash with the call in the third block below, pinned to
   that head.
5. After the squash, trial-merge every remaining retargeted member against the new tip, and message
   only the sessions whose member now conflicts. Tell the session of each stream that has a pull
   request stacked above the squashed member that the parent squashed, so it restacks the child.

A member that was rebased onto the integration branch before a sync is never squashed before its
session replies with its replayed head, as step 6 sets out.

A member cut from an earlier integration branch can carry that branch's commits, which `main` now
holds under other hashes, and a trial merge cannot see them. Before its first trial, replay only its
own commits and push the rewrite, in the member's worktree and only where the `git diff` prints
nothing. A member session makes the same replay where its instruction names it:

```bash
git diff <old batch tip> <the last commit on main that the old batch landed>
CHECKS=off git rebase --onto origin/integration/<slug> <old batch tip> <branch> # checks-off-ok
CHECKS=off git push --force-with-lease=<branch>:<expected-sha> --force-if-includes \
  -u origin <branch> # checks-off-ok
```

```bash
git merge-tree --write-tree --name-only --no-messages origin/integration/<slug> <head>
```

```text
mcp__github__merge_pull_request   pullNumber: <n>   merge_method: squash   expectedHeadSha: <head>
```

The commit title is the member's title followed by `(#<n>)`, and the message keeps the member's
`Closes` and `Part of` lines. The `pr-merging` and `pr-landing` skills are not used for a member,
because their gate requires a CI run that a member based on the integration branch may never get.

Four kinds of member need more than the 5 items:

- **A member with unanswered feedback or a pending review**: it does not merge until every item is
  answered, whoever named it. The `merge-feedback-gate` hook refuses the squash while an item has no
  reply, a resolved thread and a dismissed review included, and its refusal names each item. A
  member with no session that meets the refusal gets one through the route of step 3.
- **A draft member**: GitHub refuses to merge a draft, so the developer is asked once, after the
  clear members are dispatched, to mark it ready or leave it out. It is marked ready with
  `mcp__github__update_pull_request`, with `draft: false`, only on their yes, and otherwise it stays
  unmerged. The `draft-ready-gate` hook holds the same line for every session: it puts a call that
  marks a pull request ready to the developer, and a member session's subagent is always asked.
- **A member another author opened**: it is retargeted and squashed where its trial is clean. Where
  it conflicts or needs the replay, its branch is pushed only on the developer's permission for that
  push, per `.rule-library/workflow/agent-behavior.md`, which reaches its session as a `--takeover`
  naming it. Without that permission the member stays unmerged.
- **A member whose head moved between the trial and the squash**: the pinned call refuses it, and
  the member goes back to item 2.

After each squash, write the integration pull request's body with
`mcp__github__update_pull_request`. The body lists the members that merged, beside every entry an
earlier gather wrote, and carries one closing line for every issue those members close. A closing
keyword in a member closes nothing when the member merges outside the default branch, and a line for
an unmerged member would close its issue when the branch lands.

Once the last member of a stream has squashed, and the stream has no pull request still to restack,
stop the session the coordinator started for it:

```bash
claude stop <id>
```

A background session starts in the coordinator's checkout. Where that checkout is the integration
branch's worktree, a member session that returns to it and sits idle is present there, which holds
nothing. A stopped session keeps its conversation.

## 6. Sync the Integration Branch With Main

Sync only where GitHub reports the integration pull request conflicting, or the developer asks.
Where either holds, sync and push at once, whatever member is still outstanding. Feedback on the
integration pull request is likewise answered through `.claude/skills/pr-addressing/SKILL.md`, with
the request not to verify, as soon as it arrives.

Before the rewrite, find the branch through step 1 of `.claude/skills/integration-branch/SKILL.md`
and run `yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"`
for the integration pull request, which records the ownership and prints the steps and obligations.
In a worktree on the branch, record the remote tip, fast-forward the local branch to it, rebase onto
`main` and push the rewrite alone. A fast-forward that fails means the local branch has diverged, so
stop and report it:

```bash
git fetch origin main integration/<slug>
git rev-parse origin/integration/<slug>
git merge --ff-only origin/integration/<slug>
CHECKS=off git rebase origin/main # checks-off-ok
CHECKS=off git push --force-with-lease=integration/<slug>:<recorded tip> --force-if-includes \
  -u origin integration/<slug> # checks-off-ok
```

Never merge `main` into the branch, because a merge commit stops the rebase and merge of step 8.

### Replaying Work Based on the Old Tip

Other branches fork from the integration branch, so every rewrite of it, by a sync or by step 7,
records the tip first. Afterwards, message every member session, and the session of each other pull
request based on the branch, with the command that replays only that pull request's own commits. A
pull request with no session of the batch is named in the report with the same command, and
`.claude/skills/pr-rebasing/SKILL.md` rebases it on the developer's request:

```bash
git rebase --onto origin/integration/<slug> <recorded tip> <branch>
```

A member rebased onto the old tip is never squashed before its session replies with its replayed
head, because the member carries commits the new tip holds under other hashes, and a trial merge
cannot see the duplicate when identical hunks merge clean. A member that was never rebased, and so
still sits on `main`'s line, is unaffected.

## 7. Mark the Integration Pull Request Ready

This step runs only when the developer says so:

1. Find the branch and run the attention check for the integration pull request, as step 6 does.
2. Sync per step 6 where needed. A member still unmerged holds neither the sync nor its push, and
   the report names it.
3. Where the branch carries an empty opening commit, drop it as the block below shows, push the
   rewrite alone, and message the sessions that step 6 names. A branch the batch seeded from its
   first member carries none, and one `integration-branch create` made with no seed still does.
4. Mark the pull request ready with `mcp__github__update_pull_request`, with `draft: false`. The
   `draft-ready-gate` hook puts that call to the developer as an approval prompt, unless their
   latest message names "ready".
5. Where the developer's words named watching CI, which is the footing
   `.claude/skills/pr-watching-ci/SKILL.md` asks for, run that skill on the integration pull request
   alone. Otherwise the `afterPush.ci` policy of `pr-workflow.config.mts` decides, and
   `yarn workspace @tooling/agents pr-watching-ci:policy` prints it:
   - Under `auto`, the committed default, the integration pull request, open and no longer a draft
     after step 4, is watched as "Watch Started by a Push" in that skill sets out, and the report
     carries its announcement line
   - Under `ask`, the report asks once, through `AskUserQuestion`, whether to watch the run, and on
     a yes it is watched as under `auto`
   - Under `never`, the report ends with one line saying the run is unwatched and that "watch CI"
     starts the watch

A sync gives the opening commit a new hash, so find it by its subject on the fetched tip, where a
search that prints nothing means the branch has none, and fast-forward the local branch to that tip
before the rebase, as step 6 does:

```bash
git fetch origin main integration/<slug>
git rev-parse origin/integration/<slug>
git log --format='%H %s' --grep='open the <slug> integration branch' origin/main..origin/integration/<slug>
git merge --ff-only origin/integration/<slug>
CHECKS=off git rebase --onto <opening commit>^ <opening commit> integration/<slug> # checks-off-ok
CHECKS=off git push --force-with-lease=integration/<slug>:<recorded tip> --force-if-includes \
  -u origin integration/<slug> # checks-off-ok
```

Each failure is fixed through `.claude/skills/pr-fixing-ci/SKILL.md`, by the watch or on the
developer's request to fix CI, and three requirements hold for every fix:

- **The fix is committed on the integration branch, never on a member.**
- **Each commit is one coherent fix with a conventional header**, since a rebase and merge lands
  every commit of the branch on `main` as it is.
- **Whether a local check runs for the fix follows `pr-fixing-ci`'s own order**: the developer's
  words, then the `fixing-ci` setting. The batch's schedule neither starts that check nor skips it.

Where the watch ends on a limit of its own with the run still red, report it and ask whether to
start another watch.

## 8. Land the Integration Branch

Land only when the developer names the merge. A member still unmerged does not hold the landing, and
step 7 of `.claude/skills/integration-branch/SKILL.md` repoints it when the branch is retired. Run
the attention check for the integration pull request, read the merge gate, and act on its first two
lines, the verdict and the head:

```bash
yarn workspace @tooling/agents pr-merging:gate --pull-request <n>
```

On `held`, merge nothing and report each hold line as printed. `--admin` is added to the gate only
on the developer's word. On `ready`, with no step between the gate and the call, merge by rebase,
pinned to the head the gate printed:

```text
mcp__github__merge_pull_request   pullNumber: <n>   merge_method: rebase   expectedHeadSha: <head>
```

The `pr-merging` skill squashes only, so its merge step is not used, and its gate is. A merge
refused because the head moved reads the gate once more and never merges unpinned. Confirm that each
issue the body closes is closed, then retire the branch through step 7 of
`.claude/skills/integration-branch/SKILL.md`.

## 9. Report

The report names the following:

- each member with its squash commit, its track and the stop its session hit, where one did
- every conflicted file with how it was resolved
- each member left unmerged, with the feedback it still owes or the reason
- each member awaiting a reply, with the session it waits on
- each hold kind the gate printed that the batch read as no hold, with its member
- each stacked pull request restacked or left, with the replay command for one left
- each pull request GitHub retargeted, and each one based on the branch that a rewrite left to
  rebase
- whether local verification ran, and where: under which `--verify` value, for which members, or
  that none ran
- that the batch's own commits, pushes and rebases ran with the checks off
- that new work bases on the integration branch while it is active
