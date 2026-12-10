# The `pr-rebasing` Skill

`pr-rebasing` brings pull requests up to date with their base: one pull request, one stack in order,
or every open pull request of an author, an integration branch included as a base. It never merges,
retargets, marks a pull request ready, answers review feedback or runs a check on its own. How it
groups pull requests into streams, the steps a rebase runs and the path a conflict takes are
[Pull Request Stacking and Rebasing](../../workflows/pull-requests/stacking-and-rebasing.md).

## When to Use It

A request to rebase pull requests onto their base takes this skill, and the request's breadth
decides the mode:

| The request                                                         | Mode                                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| One pull request or one stack, or a run from a branch's own session | Rebases it in the running session, by the skill's steps                                                      |
| Several pull requests, or none named ("rebase my PRs")              | Rebases each stream in the asked session, stream by stream, through the replay script or a `pr-writer` agent |

The skill is invoked as `/pr-rebasing`, or by a request such as "rebase the stack" or "bring my PRs
up to the integration branch". A routed stream is rebased by the session that receives it, which
runs the same steps. The skill also takes the three parallel flags every pull request skill takes,
`--parallel`, `--max-subagents` and `--max-sessions`, which outrank the review config's `parallel`
group for that run and reach `pr-managing:plan`, as
[The Parallel Flags](./pr-managing.md#the-parallel-flags) sets out.

## The Pieces of the Skill

The skill's procedure, its agent, its hook and its commands each sit in a place of their own:

| Piece                                                     | Path                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------- |
| The procedure a session follows                           | `.claude/skills/pr-rebasing/SKILL.md`                                 |
| The bulk router                                           | `.claude/skills/pr-rebasing/references/bulk.md`                       |
| The agent that resolves one conflicted file               | `.claude/agents/conflict-resolver.md`                                 |
| The hook that confines that agent to the conflicted files | `tooling/agents/src/skills/pr-rebasing/hooks/conflict-paths/hook.mts` |
| The commands' entry points                                | `tooling/agents/src/skills/pr-rebasing/scripts/`                      |
| The stack graph                                           | `tooling/monorepo/src/model/github/pull-requests/stacks.mts`          |
| The conflict classes and their resolutions                | `tooling/monorepo/src/model/rebase/rebase-conflicts.mts`              |
| The verification decision                                 | `tooling/monorepo/src/model/rebase/rebase-scope.mts`                  |

## The Automatic Rebase

`pr-addressing`, `pr-fixing-ci` and `pr-watching-ci` rebase a pull request that conflicts with its
base before they start on it. `pr-rebasing:replay` reads the pull request's state and rebases only
where all of these hold:

- **A conflict**: GitHub reports one
- **Authorship**: the signed-in user opened the pull request
- **No other writer**: no other session is writing to the branch
- **Policy**: the [`afterPush.conflicts`](../../../practices/workflow/after-push.md) policy of
  `pr-workflow.config.mts` is not `never`

Where another session is writing to the branch, the script records a checkpoint request, exits 3
while the rewrite grace runs and rewrites nothing, and the caller runs it again. Under `ask` it
prints the route and replays nothing until the developer says yes and the script runs again with
`--approved`. A rebase the trial merge predicts clean runs through `git replay` and one leased push,
with no worktree and no session. One with a predicted conflict, or a replay that fails, goes to a
`pr-writer` agent.

```bash
yarn workspace @tooling/agents pr-rebasing:replay <number> --session <id> [--old-base <ref>] [--stacked] [--json] [--dry-run]
```

The route decision is the `PullRequestRebase` model in
`tooling/monorepo/src/model/rebase/pull-request-rebase.mts`.

### A Stack Under the Automatic Rebase

After the session's own push to a branch, the `after-push` hook names the open pull requests stacked
on it, transitively, as the [`stacked`](../../../practices/workflow/after-push.md) trigger, the
lowest with the branch's previous head as `--old-base`. The session rebases them bottom-up with
`--stacked`, which rebases where the branch is behind its base rather than where GitHub reports a
conflict, since the mergeable state often reads `UNKNOWN` right after a base is force-pushed. The
`afterPush.stacked.rebase` policy decides in place of `afterPush.conflicts`, and the own-author and
no-other-writing-session conditions still hold. The rebase pushes start no CI watch, CI fix or
feedback pass on the stacked pull requests.

## A Rebase Put Off Until Another Branch Merges

A pull request told to wait for its base to merge before it is repointed at the branch below is
rebased onto the base as it stands before the wait begins. The conflicts the base already causes are
the same size now as later, so resolving them first leaves a small rebase for when the base lands,
and the wait is armed only after the push.

## Ownership of the Rebase

The session asked owns the rebase, as `.claude/rules/workflow/pr-session-claims.md` sets out. The
skill's first step runs `pr-attention check` for each pull request of the stream, which records the
session as owner in the branch's coordination ledger, and each pull request is released with
`pr-attention release` once the report is done. No session waits on another and none is handed the
stream: the streams command prints one outcome per stream, naming the stream's owner and the
sessions working beside it, and the outcome routes nothing.

A session writing to a branch is sent the `checkpoint` message of
`.claude/skills/pr-managing/references/messages.md`, and the replay script waits out the rewrite
grace and exits 3 while it does. A session that is not writing takes no grace, and its uncommitted
or unpushed work is reached with `yarn workspace @tooling/agents sessions:rescue <branch>`.

The `pr-claim-gate` hook (PreToolUse, switched by `PR_CLAIM_GATE_MODE`) refuses only a force push to
a branch other than `main` that neither pins its lease to the sha it expects nor carries
`--force-if-includes`, whatever sessions are live. It advises on every other write and refuses no
review, approval or merge, as
[The Gate Refuses Only an Unpinned Force Push](../../../practices/workflow/pr-session-claims.md#the-gate-refuses-only-an-unpinned-force-push)
sets out.

## The Commands

The commands are scripts of `@tooling/agents`. The skill calls one for each question a rebase asks,
each of which takes `--json` for a machine-readable report, and a session that holds a claim runs
the release:

1. **`pr-rebasing:streams`**: which streams need a rebase, and which session owns each
2. **`pr-rebasing:conflicts`**: which paths conflict, and what a script can resolve of them
3. **`pr-rebasing:scope`**: whether the base's change calls for verifying a rebased branch
4. **`sessions:release`**: the end of the calling session's writing on the pull requests it names

### The Streams Command

`pr-rebasing:streams` fetches `origin`, reads the author's open pull requests, groups them into
streams and prints, for each pull request, the commits it is behind and its stream's outcome. A
single rebase and the bulk router both run it with `--session "$CLAUDE_CODE_SESSION_ID"`, so the
calling session is never counted as another session working beside a stream:

```bash
yarn workspace @tooling/agents pr-rebasing:streams [numbers] [--exclude N,N] [--draft|--no-draft] [--author <login>] [--base <branch>] --session <id> [--live <id,id>]
```

The arguments narrow the selection:

| Argument              | Effect                                                                      |
| --------------------- | --------------------------------------------------------------------------- |
| Pull request numbers  | Names the set explicitly                                                    |
| `--exclude <numbers>` | Removes numbers from any set                                                |
| `--draft`             | Keeps drafts only                                                           |
| `--no-draft`          | Keeps open pull requests that are not drafts                                |
| `--author <login>`    | Selects the open pull requests of one author, the signed-in user by default |
| `--base <branch>`     | Keeps the pull requests whose base is that branch                           |
| `--session <id>`      | Required. Skips the calling session, so it is never counted as another      |
| `--live <ids>`        | Replaces the `claude agents --json` listing with session ids                |
| `--projects <path>`   | Reads session transcripts from another directory than `~/.claude/projects`  |

### The Conflicts Command

`pr-rebasing:conflicts` takes a subcommand, and each subcommand serves one step of the rebase:

| Subcommand | Step | What it does                                                                                                                          |
| ---------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `predict`  | 2    | Trial-merges `--base` into `--head` without touching the checkout, and lists the conflicting paths; `--old-base` sets the merge base  |
| `resolve`  | 3    | Classifies every unmerged path, writes each mechanical resolution, rewrites the agent's manifest and prints each regeneration command |
| `report`   | 4    | Prints the brief for every residue path: its hunks, each side's commit subject and each side's file                                   |
| `dropped`  | 7    | Lists each `yarn.lock` resolution the branch added since the fork point that the regenerated lockfile no longer holds                 |

`predict` requires `--base` and `--head`, `dropped` requires `--old-head` and `--new-base`, and
`resolve` and `report` take neither, because they read the rebase in progress. `predict` also takes
an optional `--old-base`, for a bottom branch whose lowest commits the base already holds (a branch
cut from an integration branch that has since landed). With the flag, the trial merge uses that
commit as its merge base, through git's `--merge-base`, so it predicts only the conflicts of the
commits the rebase replays. Without it, `predict` behaves as before, and the other subcommands
refuse `--old-base`:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/<base> --head <branch>
yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/<base> --head <branch> --old-base <old base>
yarn workspace @tooling/agents pr-rebasing:conflicts resolve
yarn workspace @tooling/agents pr-rebasing:conflicts report
yarn workspace @tooling/agents pr-rebasing:conflicts dropped --old-head <old head sha> --new-base <new base sha>
```

### The Scope Command

`pr-rebasing:scope` prints `skip` or `verify` on its first line, then the reason, the count of files
the base changed and the intersection. It takes the old base, which is the base's tip before the
rebase or, for a branch whose lowest commits the base already held, the last of those commits, then
the base's tip after the rebase, the rebased branch, the remote ref of the pull request's base
branch, and `--conflicts-resolved` where the rebase resolved a conflict, which always yields
`verify`:

```bash
yarn workspace @tooling/agents pr-rebasing:scope --old-base <old base sha> --new-base <new base sha> --head <branch> --pull-request-base origin/<base> [--conflicts-resolved]
```

The verdict runs nothing. The skill reports it with its reason and intersection, and runs
`local-verifying`, scoped to the intersection, only where the developer asks for it by name.

### The Release Command

`sessions:release` discounts the calling session's changes to the branch of each pull request it
names, so the session no longer counts as writing to it and another session's rewrite takes no
grace. A session runs it with its own session id, after its last push:

```bash
yarn workspace @tooling/agents sessions:release <numbers> --session "$CLAUDE_CODE_SESSION_ID"
```

The command records the release for each pull request's head branch in the main checkout's store,
which every worktree reads. A change the session makes to the branch afterwards counts again, and
[PR Session Claims](../../../practices/workflow/pr-session-claims.md) sets out what a release
covers. The command exits with status 1, and records nothing, where it cannot find a head branch.
