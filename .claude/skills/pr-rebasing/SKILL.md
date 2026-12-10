---
name: pr-rebasing
description:
  Rebase one pull request, a stack of them in order, or every open pull request of an author onto
  its base branch (an integration branch included), in the session asked, through the replay script
  or a pr-writer agent, and never by handing a stack to another session. Use when the developer says
  "rebase my PRs", "rebase this PR", "bring my PRs up to the integration branch", "rebase the
  stack", "update my PRs from their base", or invokes /pr-rebasing. It never merges, retargets,
  marks a pull request ready, replies to review feedback or runs a check on its own.
argument-hint:
  '[PR numbers] [--exclude N,N] [--draft|--no-draft] [--author <login>] [--base <branch>]
  [--parallel <mode>] [--max-subagents <count>] [--max-sessions <count>]'
---

# Rebasing Pull Requests

This skill brings pull requests up to date with their base. A single pull request or a named stack
is rebased in the session that runs the skill, by the steps below. A set of pull requests is rebased
by that same session, stream by stream, per `references/bulk.md`, through the replay script or a
`pr-writer` agent. The session asked owns the rebase, and it runs `pr-attention check` for each pull
request before it rewrites the branch.

The skill never merges, retargets, marks ready or answers review feedback, and it never rewrites a
branch while a session is writing to it within the rewrite grace. Scripts resolve every mechanical
conflict, the `conflict-resolver` agent handles the residue one file at a time, and the skill holds
git, the questions and the push. No agent holds git.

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

## The Automatic Rebase

A pull request that conflicts with its base is rebased by any skill that is about to push to it or
to start work on it, as the `afterPush.conflicts` policy of `pr-workflow.config.mts` allows. The
replay script reads the pull request's state, decides the route and prints it:

```bash
yarn workspace @tooling/agents pr-rebasing:replay <number> --session "$CLAUDE_CODE_SESSION_ID" [--old-base <ref>] [--stacked] [--approved] [--dry-run]
```

The script rebases only where all of these hold, and otherwise prints why it did not:

- GitHub reports that the pull request conflicts with its base, or, under `--stacked`, the branch is
  behind its base
- The signed-in user opened it, drafts included, so another author's pull request is never rebased
- No other session is writing to the branch. Where one is, the script waits out the rewrite grace
  and exits 3, and the session runs it again
- The policy is not `never`: `afterPush.conflicts`, or `afterPush.stacked.rebase` under `--stacked`,
  either of which a machine's `pr-workflow.config.local.mts` can set

The policy decides who says yes:

- **`auto`**, which the committed config sets: the script rebases without asking.
- **`ask`**: the script prints the route it predicts, with the note that the developer is asked
  first, and replays nothing. Put the rebase and its route to the developer, and on a yes run the
  script again with `--approved`.

The trial merge then picks the route:

- **`replay`**: no conflict is predicted. The script replays the branch's own commits with
  `git replay`, which needs no session and touches no worktree, and pushes once with a lease on the
  old head. Where a local worktree holds the branch, the script prints the
  `pr-managing:sync-worktree` command that brings it level, and the session runs it.
- **`writer`**: a conflict is predicted. The same route is taken where the replay itself fails, as
  on a branch that carries a merge commit. A `pr-writer` agent, isolated in its own worktree, runs
  steps 2 to 8 below for the one branch.

`--dry-run` prints the route and changes nothing.

### A Stack Under the Automatic Rebase

A stack is rebased bottom-up, each pull request once the one below it is final, with `--old-base`
set to the lower branch's head from before its rewrite.

After the session's own push to a branch, the `after-push` hook names the open pull requests stacked
on it, transitively and bottom-up, as the `stacked` trigger of
`.claude/rules/workflow/after-push.md`. Rebase each one with `--stacked`, bottom-up, after the
pushed branch's own conflict rebase:

- **The lowest takes the `--old-base` the notice names**: the pushed branch's head before the push.
  Each one above it takes the head of the branch below it from before that branch's rebase.
- **`--stacked` reads no conflict state.** The script rebases where the branch is behind its base,
  because GitHub often reports the mergeable state as `UNKNOWN` right after a base is force-pushed.
- **The rest of the conditions above still hold**: the developer's own pull request, no other
  session writing to it, and `afterPush.stacked.rebase` not `never`. Under `ask` the script prints
  the route and replays only with `--approved`.
- **A predicted conflict, or a replay that fails, goes to a `pr-writer` agent**, as for any other
  automatic rebase.
- **The rebase pushes start no CI watch, no CI fix and no feedback pass on the stacked pull
  requests**, whatever `afterPush.ci` and `afterPush.feedback` say. Where
  `afterPush.stacked.feedback` opts in, the base push's notice already carries their feedback.

```bash
yarn workspace @tooling/agents pr-rebasing:replay <number> --session "$CLAUDE_CODE_SESSION_ID" --old-base <previous head> --stacked
```

## A Rebase Put Off Until Another Branch Merges Is Done Now

A pull request told to wait for its base to merge, so that it can be repointed at the branch below,
is rebased onto the base as it stands before the wait begins, and the wait starts after the push:

- **The conflicts the base already causes are resolved now.** They stay the same size whether the
  rebase runs now or later, so waiting only delays them.
- **The later rebase is then small.** Once the base lands on the branch below, the pull request is
  rebased onto that branch, and only what the base's merge changed is left to resolve.
- **A wait is armed only after that push**, and it never replaces the rebase.

```text
Disallowed: the pull request conflicts with its base, and the session arms a wait on the base's
merge with the conflicts unresolved.
  "Waiting for the parent pull request to merge, then I will rebase onto its target."

Correct: the conflicts are resolved and pushed first, then the wait starts.
  "Rebased onto the parent branch and pushed; waiting for it to merge, then repointing."
```

## 1. Choose the Mode, and Record the Ownership

A request that names one pull request or one stack, or that is run from a branch's own session, goes
on to the rest of this step. A request with several pull requests, or none named, is bulk: read
`references/bulk.md`, which selects the streams and runs this skill's steps on each of them from
this session.

The session asked owns the rebase. Record that for each pull request of the stream before the first
rewrite, and act on the steps it prints:

```bash
yarn workspace @tooling/agents pr-attention check <pull request number> --session "$CLAUDE_CODE_SESSION_ID"
```

The steps below run in the branch's own checkout where this session is the occupant of the branch's
worktree and its tree has no uncommitted changes. Where it is not, a `pr-writer` agent launched by
this session runs steps 2 to 8 for the one branch, as the `writer` route above does. Where another
session is writing to the branch, send it the `checkpoint` message of
`.claude/skills/pr-managing/references/messages.md`, and rewrite the branch once that session pushes
or the rewrite grace ends. The replay script waits out the grace itself and exits 3 while it does,
so run it again. When the stream's report is done, release each pull request with
`yarn workspace @tooling/agents pr-attention release <pull request number>`.

## 2. Find What the Rebase Replays, and Predict the Conflicts

Fetch the base, then name the commits of the branch that the base already holds. A branch cut from
an integration branch that has since landed carries that branch's commits under hashes the base does
not share, and can carry its empty opening commit (subject `open the <slug> integration branch`):

```bash
git fetch origin
git cherry -v origin/<base> <branch>
git log --reverse --format='%H %s' --shortstat origin/<base>..<branch>
```

`git cherry` marks with `-` each commit whose change the base already holds under another hash, and
with `+` every other commit. It cannot match an empty commit and marks one `+`, so the `git log`
names the empty commits: a commit with no `files changed` line under it changes nothing. Read both
lists from the bottom of the branch up. For the bottom branch of a stream, the held and empty
commits decide the rebase:

- **The branch's lowest commits are all held or empty, with no commit of its own between them**: the
  branch was cut from a base that has since landed. The rebase replays only the commits above them,
  with the fourth command of step 3, and the last of those lowest commits is the branch's old base,
  which the prediction below and step 8 each take as `--old-base`.
- **Otherwise**: the plain rebase of step 3 stands, because git drops a commit whose change the base
  already holds, and the report names each held commit that sits above a commit of the branch's own.

```text
Correct: the branch's lowest commits are the integration opener and five commits the base holds
under new hashes, so only the branch's three own commits are replayed.
  git rebase --onto origin/<base> <last commit the base already holds> <branch>

Disallowed: the same branch rebased plainly, so the opener and the five held commits are replayed
onto a base that already carries their changes, and the rebase stops on their conflicts.
  git rebase origin/<base>
```

Then trial-merge the base into the branch without touching the checkout, as the `trial-merge` rule
sets out:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/<base> --head <branch> [--old-base <old base>]
```

Pass `--old-base` for a branch whose lowest commits the base already holds. The trial merge then
starts from that commit, so the list holds only the conflicts of the commits the rebase replays.
Without it the list also counts the conflicts of the commits the rebase leaves out.

Record every branch's head, the base's tip and any old base this step found before any rewrite,
because step 8 and the lower branches of a stack need them.

## 3. Rebase, and Resolve the Mechanical Conflicts

Rebase the bottom pull request of the stream onto its base, then each pull request above it onto its
rewritten parent. A pull request above the bottom replays only its own commits. Steps 3 to 8 run for
one branch, with that branch checked out, before the next branch up the stack starts:

```bash
git fetch origin <base>
git rebase origin/<base>
git rebase --onto <rewritten parent> <recorded old parent head> <branch>
git rebase --onto origin/<base> <parent's last head before it merged> <branch>
git rebase --onto origin/<base> <last commit the base already holds> <branch>
```

Each rebase onto `origin/<base>` runs against a base fetched for it: fetch the base in a call of its
own immediately before that branch's rebase, because the fetch of step 2 can be long stale by the
time a branch higher in the stack is rebased. The new base that step 8 names for that branch is the
tip this fetch left, never the tip step 2 recorded. A rebase onto the rewritten parent needs no
fetch, since that parent's head is the local one step 7 left.

Two of the commands replay only part of a branch:

- **The third command**: rebases a pull request whose parent merged by squash. The parent's last
  head is the one step 2 recorded before the parent merged, since the merge deletes the parent's
  ref. The rebase replays only the pull request's own commits onto the base, so the parent's
  commits, now one squash commit on the base, are not replayed.
- **The fourth command**: rebases a bottom branch whose lowest commits step 2 found the base already
  holds, and replays only the commits above them. A branch above the bottom keeps the second
  command, since its parent's old head already marks where its own commits start.

The skill still never retargets a pull request, so the caller of the third command confirms that
GitHub moved the base.

When the rebase stops on conflicts, the script classifies each one and resolves every mechanical
class in the working tree:

- **A generated file**: takes the base side's text, or is deleted where the base deleted it, so the
  rebase can continue, and step 7 regenerates it, adding the branch's changes on top
- **A conflict in trailing whitespace or line endings alone**: takes the base side
- **A conflict `rerere` already knows**: keeps its recorded resolution
- **Two sides that only add import or export lines to a script module**: keeps both

The script never stages and never continues the rebase:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts resolve
```

It also writes the paths it could not resolve to the manifest that holds the `conflict-resolver`
agent to those files, and prints the regeneration command each generated file needs. The
`conflict-paths` hook admits a listed path only while git still reports it unmerged, so a manifest
left from an earlier stop admits nothing.

## 4. Send the Residue to `conflict-resolver`, One File at a Time

Every conflict the script left goes to the `conflict-resolver` agent, one file per dispatch. Read
the brief for each from the script:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts report
```

The report prints each conflicting hunk with its context, and writes each whole side to a file in
the worktree's git directory, which the brief names. Put the printed brief in the agent's prompt as
it stands, because the agent holds Read and Edit alone and needs no Bash. The agent resolves the
file in place and states its confidence, or returns `decision` with both hunks. A generated file
never goes to the agent, because step 3 resolved it and step 7 regenerates it from its source.

The agent marks a hunk `prose` where it needs only new comment or JSDoc wording, which the agent may
not write. What happens to a `decision` depends on those marks, and a rebase in flight is never
killed:

- **No hunk is marked**: the `decision` goes to the developer as a question with both hunks quoted,
  and the rebase waits on the answer.
- **Every hunk is marked**: the session running the skill resolves the file itself, with no second
  dispatch. It asks the developer only where the two sides' statements contradict each other.
- **Some hunks are marked**: the question covers the unmarked hunks. After the answer, the session
  resolves the whole file, the marked hunks included.

## 5. Continue the Rebase Until It Completes

Stage the resolved files and run `git rebase --continue`, repeating steps 3 and 4 at each further
stop, until the rebase completes.

## 6. Push the Rewrite Alone

Re-read the remote tip, then push the rewritten branch as one pinned lease, before any new commit
lands on it, and record the parent SHA it was rebased onto. The lease names the remote head the
rebase started from, `<expected-sha>`, and `--force-if-includes` refuses the push where the local
branch never included that head. A failed lease puts the branch back in the queue and is never
retried blindly:

```bash
git push --force-with-lease=<branch>:<expected-sha> --force-if-includes -u origin <branch>
```

## 7. Regenerate the Generated Files

Run, once and in the order printed, each regeneration command `resolve` printed for the branch
(`yarn install` for `yarn.lock`, `yarn rules:build` for the Copilot mirrors and the rule cards,
`yarn docs:index` for the codebase index, and the `schema:emit`, `graphql:emit` and
`operations:emit` workspace scripts for the committed GraphQL files, where a schema conflict prints
all three), commit the regenerated files on the branch, and push that commit with a plain
`git push -u origin <branch>`. A branch whose rebase left no generated file skips this step.

Where `yarn.lock` was regenerated, check that the branch kept its own lockfile changes, since the
regeneration starts from the base side and keeps only what the manifests ask for:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts dropped --old-head <old head sha> --new-base <new base sha>
```

It prints each resolution the branch's lockfile added since the fork point that the regenerated
lockfile no longer holds, such as a lockfile-only bump the branch made, and nothing when none was
dropped. Name every one in the report, so the developer can apply it again.

In a stack, the branch's head after this step is the rewritten parent the next branch up rebases
onto, and its remote branch already holds that head.

## 8. Decide Whether to Verify

With the rebased branch still checked out, intersect the base's own change with the pull request's
files and their import closure. `origin/<base>` is current here, because a parent in a stack was
pushed in its own steps 6 and 7 before this branch was rebased. In a stack, the old and new base of
a branch above the bottom are its parent's recorded old head and its rewritten head. The old base of
a bottom branch whose lowest commits the base already held is the last of those commits, as step 2
recorded it, so the base's change is not overstated by the commits the rebase left out:

```bash
yarn workspace @tooling/agents pr-rebasing:scope --old-base <old base sha> --new-base <new base sha> --head <branch> --pull-request-base origin/<base> [--conflicts-resolved]
```

The first line printed is `skip` or `verify`, followed by the reason and the intersection. Record
the verdict, the reason and the intersection for the report, and, where the reason is
`unresolved-import`, the imports that did not resolve. Where the reason is `root-input`, the
intersection lists the root configuration files the base changed. A `verify` verdict runs nothing:
the skill runs `local-verifying`, scoped to the printed intersection, only where the developer asks
for it by name.

## 9. Report

Once every branch of the stream has been through steps 3 to 8, report each branch with these items:

- **Commits**: the commits replayed, and its new head
- **Commits the base already held**: each commit left out as already on the base and the old base
  used, or each held commit the plain rebase dropped, as step 2 found them
- **Conflicts**: the conflicts by class and every conflicted file with how it was resolved
- **Generated files**: the regeneration commands run and any lockfile resolution step 7 found
  dropped
- **Verification**: the verdict of step 8 with its reason and intersection, and the unresolved
  imports where the reason names them

Say that nothing was verified where `local-verifying` did not run.

For each rebased pull request that is open and not a draft, the `afterPush.ci` policy of
`pr-workflow.config.mts` decides what follows its force-with-lease push, and
`yarn workspace @tooling/agents pr-watching-ci:policy` prints it:

- **`auto`, the committed default**: the run is watched as "Watch Started by a Push" in
  `.claude/skills/pr-watching-ci/SKILL.md` sets out, and the report carries that section's
  announcement line.
- **`ask`**: the report asks once, through `AskUserQuestion`, whether to watch the run, and on a yes
  the run is watched as under `auto`.
- **`never`**: end the report with one line saying that its CI run is unwatched and that "watch CI"
  starts the watch.

Where the developer's words in the session named watching CI for the pull request or for every push,
start `.claude/skills/pr-watching-ci/SKILL.md` after the push under either value, instead of writing
the line.
