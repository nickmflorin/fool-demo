<!-- cspell:ignore scopeq regen -->

# Pull Request Stacking and Rebasing

This page describes how the [`pr-rebasing`](../../ai/skills/pr-rebasing.md) skill sees a set of open
pull requests, and how it brings each one up to date with its base. It covers the stack graph the
skill groups pull requests into, the steps a rebase runs through, the path a conflict takes from the
scripts to the `conflict-resolver` agent and on to the developer, and the decision on whether a
rebased branch calls for verification once it is pushed.

## The Stack Graph

A stack is a chain of pull requests, each based on the branch of the one beneath it. The
`PullRequestStacks` model in `tooling/monorepo/src/model/github/pull-requests/stacks.mts` arranges
an author's open pull requests into streams, where a stream is one bottom pull request and every
pull request stacked on it, at any depth. A stream is the unit the skill rebases in the asked
session, because its pull requests have to be rewritten in order, bottom first.

The model builds the streams toward the target branches its caller passes, and the
`PullRequestStreamSurvey` model, which `pr-rebasing:streams` runs, passes `main` and every remote
branch under `origin/integration/`. A pull request based on a target is the bottom of a stream, and
so is one based on a branch that no selected pull request holds. A pull request whose own head is a
target leaves the graph, so an integration branch is never a stream's parent. The diagram shows one
stack on `main` and three pull requests on one integration branch, where each line hangs under the
branch its pull request is based on and names that pull request by its head branch:

```text
main                                target
└── feat/orders-model               stream A, bottom
    ├── feat/orders-api             stream A, level 2
    │   └── feat/orders-ui          stream A, level 3
    └── feat/orders-export          stream A, level 2

integration/checkout                target
├── feat/cart-totals                stream B, bottom
├── feat/cart-coupons               stream C, bottom
└── feat/cart-shipping              stream D, bottom
```

Stream A holds four pull requests, ordered level by level from the bottom and by number within a
level. The three pull requests on the integration branch are three streams, since none is based on
another: ten pull requests on one integration branch are ten streams, each of which a different
session can rebase at the same time. Base links that form a cycle leave their pull requests with no
bottom, and the model fails with a `StackCycleError` naming the pull requests in the cycle.

### A Stream That Is Already Current

A stream is current when every one of its pull requests is 0 commits behind its base. The bulk
router reports a current stream as skipped and rebases none of it. A stream with any pull request
behind is rebased whole, so a pull request that is level with its own base still moves with the rest
of its stream.

### A Merge Moves the Edges

`PullRequestStacks.afterMerge` returns the graph as it stands once one pull request has merged. The
merged pull request leaves the graph, and each pull request based on the merged branch moves to the
new base, queued for a rebase and placed at the bottom of a stream of its own. The diagram shows
stream A before and after `feat/orders-model` merges into `main`:

```text
before                              after afterMerge({ mergedHeadRef: 'feat/orders-model',
                                                       newBase: 'main' })
main                                main
└── feat/orders-model               ├── feat/orders-api            queued, stream bottom
    ├── feat/orders-api             │   └── feat/orders-ui
    │   └── feat/orders-ui          └── feat/orders-export         queued, stream bottom
    └── feat/orders-export
```

The two pull requests become two streams because the parent they shared has left the graph. The
queued flag matters where the new base is another selected pull request's branch: it keeps the moved
pull request at the bottom of its own stream, rather than under that pull request, until it has been
rebased onto its new base.

A parent that merged by squash leaves one squash commit on the base in place of its own commits, so
the rebase of the pull request above it names the parent's last head as the old upstream. That head
is the one step 2 of [The Rebase Flow](#the-rebase-flow) recorded before the parent merged, because
the merge deletes the parent's ref. The rebase replays only the pull request's own commits onto the
base, and `pr-rebasing` still never retargets a pull request: the caller confirms that GitHub moved
the base.

## The Rebase Flow

A rebase of one pull request or one stream runs the steps of `.claude/skills/pr-rebasing/SKILL.md`,
in the session asked, which owns the rebase. Scripts classify and resolve every mechanical conflict,
the `conflict-resolver` agent takes the rest one file at a time, and the session keeps git, the
questions to the developer and the push, so no agent holds git. Steps 3 to 8 run for one branch at a
time, with that branch checked out, bottom first, so a parent is pushed before its child is rebased.

Rebasing a pull request or a stack checks that the checkout is the session's own clean branch,
predicts and resolves the conflicts, pushes each rewrite alone, regenerates the generated files, and
records whether the change underneath touches the pull request before it moves up the stack:

<!-- generated: flow run.rebase -->

```mermaid
---
title: "Rebasing a pull request or a stack"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_run_rebase["pr-rebasing"]
    run_rebase_check{{"Is this session the occupant of the branch's checkout, with a clean tree?<br/><i>script decides</i>"}}
    run_writer[["A pr-writer in its own worktree runs the rebase for the one branch<br/><i>pr-writer</i>"]]
    run_rebase_trial["Trial merge predicts the conflicts; rebase"]
    run_rebase_conflict{{"What conflict is left?<br/><i>script decides</i>"}}
    run_resolver[["conflict-resolver edits one conflicted file, or returns a decision<br/><i>conflict-resolver</i>"]]
    run_ask_conflict("Both hunks are put to the developer")
    run_rebase_scopeq{{"Does the change underneath touch this pull request or its imports?<br/><i>script decides</i>"}}
    run_w_lease[/"Push with lease, alone<br/><i>via git</i>"/]
    run_rebase_next{{"Did the lease hold, and is a pull request stacked above?<br/><i>script decides</i>"}}
    run_leaf_rebased("Rebased: each head, conflict, regeneration and scope verdict reported; nothing verified unasked")
    run_regen["Regenerate the generated files, commit and push; name a lockfile resolution dropped"]
  end
  run_leaf_nothing("Nothing notices: the pull request waits for a rebase request")
  ghost_ci_local["Verifying locally"]
  ghost_ci_watch["Watching the run"]
  run_rebase_check -->|"no"| run_writer
  run_writer --> run_rebase_trial
  run_rebase_check -->|"yes"| run_rebase_trial
  run_rebase_trial --> run_rebase_conflict
  run_rebase_conflict -->|"anything else, one file at a time"| run_resolver
  run_resolver -->|"returned as a decision"| run_ask_conflict
  run_rebase_next -->|"the lease failed: re-queue; or one is stacked above: carry up, lowest first"| run_rebase_trial
  run_rebase_next -->|"held, and nothing above"| run_leaf_rebased
  run_rebase_conflict -->|"none left, or a script resolved them"| run_w_lease
  run_resolver -->|"resolved, with its confidence"| run_w_lease
  run_ask_conflict -->|"answered"| run_w_lease
  run_w_lease --> run_regen
  run_regen --> run_rebase_scopeq
  run_rebase_scopeq -->|"skip or verify: recorded for the report"| run_rebase_next
  run_rebase_scopeq -->|"verify, and the developer asked by name"| ghost_ci_local
  run_rebase_next -->|"held, nothing above, and watching was named"| ghost_ci_watch
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef agent fill:#f5f3ff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ask fill:#ffe4e6,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef write fill:#dcfce7,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class run_leaf_nothing,run_leaf_rebased leaf
  class run_rebase_check,run_rebase_conflict,run_rebase_scopeq,run_rebase_next decision
  class run_writer,run_resolver agent
  class run_rebase_trial,run_regen step
  class run_ask_conflict ask
  class run_w_lease write
  class ghost_ci_local,ghost_ci_watch ghost
  style flow_run_rebase fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Verifying locally](skill-map.md#verifying-locally),
  [Watching the run](landing-and-merging.md#the-ci-watch-loop)
- **Reached from**: [Rebasing many through their sessions](#routing-a-bulk-request),
  [Managing and watching](skill-map.md#several-pull-requests),
  [Landing one pull request](landing-and-merging.md#how-the-skills-delegate),
  [Splitting a branch](skill-map.md#splitting-a-branch)
- **Uses**: [Pull request ownership](../index.md#pull-request-ownership)
- **Outside events**: The base branch moves under a pull request: noticed by
  [Managing and watching](skill-map.md#several-pull-requests) · a run that includes the pull
  request, [Rebasing a pull request or a stack](#the-rebase-flow) · otherwise
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

A second diagram numbers the steps in order, with the branch each one can take:

```text
request
   │
   ▼
1. choose the mode ── several pull requests, or none named ──▶ bulk router (references/bulk.md)
   │ one pull request or one stream                             runs these steps on each stream
   │                                                            from this session
   ▼
   pr-attention check records ownership
   │
   ▼
   occupant of the clean branch worktree? ── no ──▶ a pr-writer runs steps 2 to 8
   │ yes                                            another session writing: checkpoint, then
   │                                                the rewrite grace (replay exits 3)
   ▼
2. name the commits the base already holds (git cherry, empty commits); then
   │ predict: pr-rebasing:conflicts predict [--old-base]; record every branch head, the base tip
   │ and any old base
   │
   ▼
3. git rebase ── stops on conflicts ──▶ pr-rebasing:conflicts resolve
   │                                            │
   │◀───────────────────────────────────────────┘
   ▼
4. residue left? ── yes ──▶ conflict-resolver, one file per dispatch
   │ no                          │ decision ──▶ question to the developer; the rebase waits
   │◀────────────────────────────┘ resolved
   ▼
5. stage, git rebase --continue until the rebase completes
   │
   ▼
6. git push --force-with-lease: the rewrite, alone
   │
   ▼
7. run the regeneration commands, commit the regenerated files, git push
   │
   ▼
8. pr-rebasing:scope on the checked-out branch ──▶ skip or verify, recorded for the report
   │                                                 (local-verifying only when asked for by name)
   │ next branch up the stack: back to 3
   ▼
9. report each branch: commits replayed, new head, conflicts by class, regeneration, verdict
```

The steps do the following:

1. **Choose the mode, and record the ownership**: a request naming one pull request or one stream
   continues, and any other request goes to the bulk router. The session runs `pr-attention check`
   for each pull request before the first rewrite. It runs the steps in the branch's own clean
   worktree where it occupies it, and otherwise a `pr-writer` agent runs steps 2 to 8.
2. **Find what the rebase replays, and predict the conflicts**: `git cherry` and a `git log` over
   the branch name the commits the base already holds, as
   [A Branch Cut From a Landed Integration Branch](#a-branch-cut-from-a-landed-integration-branch)
   describes. A trial merge of the base into the branch then lists the paths that will conflict
   without touching the checkout, as [Trial Merge](../../../practices/workflow/trial-merge.md) sets
   out. The step records every branch head, the base's tip and any old base.
3. **Rebase and resolve the mechanical conflicts**: the bottom pull request rebases onto its base,
   and each one above it replays only its own commits onto its rewritten parent. A pull request
   whose parent merged by squash is the exception: it replays its own commits onto the base, as
   [A Merge Moves the Edges](#a-merge-moves-the-edges) describes. So is a bottom branch whose lowest
   commits the base already holds, which replays only the commits above them.
4. **Send the residue to `conflict-resolver`**: each conflict the script left goes to the agent, one
   file per dispatch, and a `decision` it returns goes to the developer with both hunks quoted. The
   session writes a hunk marked `prose` itself, as
   [The Conflict Resolver Agent](#the-conflict-resolver-agent) describes.
5. **Continue the rebase**: the session stages the resolved files and continues until the rebase
   completes.
6. **Push the rewrite alone**: the rewritten branch is pushed as one `--force-with-lease` before any
   new commit lands on it, and a failed lease puts the branch back in the queue and is never retried
   blindly.
7. **Regenerate the generated files**: the session runs each regeneration command `resolve` printed,
   commits the regenerated files and pushes that commit normally. The branch's head after this step
   is the rewritten parent the next branch up rebases onto, and its remote branch already holds it.
8. **Decide whether to verify**: `pr-rebasing:scope` prints `skip` or `verify` for the rebased
   branch, as [The Verification Decision](#the-verification-decision) describes. For a bottom branch
   whose lowest commits the base already held, its old base is the last of those commits.
9. **Report**: the report names each conflicted file with how it was resolved, the commits left out
   as already on the base with the old base used (or each held commit the plain rebase dropped), the
   regeneration commands run and the verdict with its reason and intersection, and says that nothing
   was verified where `local-verifying` did not run.

Step 2 runs `git merge-tree --write-tree` over the base and the branch, so it lists the paths that
will conflict without writing to the checkout, and it fails only where git cannot merge the two at
all. Step 3 rebases the bottom onto the base and each pull request above it onto its rewritten
parent, using the parent head recorded in step 2 as the old upstream:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/<base> --head <branch>
git rebase origin/<base>
git rebase --onto <rewritten parent> <recorded old parent head> <branch>
git rebase --onto origin/<base> <parent's last head before it merged> <branch>
git rebase --onto origin/<base> <last commit the base already holds> <branch>
```

### A Branch Cut From a Landed Integration Branch

A branch cut from an integration branch that has since landed on `main` carries that branch's
commits under hashes the base does not share, and can carry its empty opening commit, whose subject
is `open the <slug> integration branch`. Step 2 names those commits before it predicts anything:

```bash
git cherry -v origin/<base> <branch>
git log --reverse --format='%H %s' --shortstat origin/<base>..<branch>
```

`git cherry` marks with `-` each commit whose change the base already holds under another hash, and
with `+` every other commit. It cannot match an empty commit, so the `git log` names those: a commit
with no `files changed` line changes nothing. What the rebase does then depends on the branch:

| The branch                                                 | The rebase                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| A bottom branch whose lowest commits are all held or empty | `git rebase --onto origin/<base> <last commit the base already holds>`   |
| Any other bottom branch                                    | The plain rebase, because git drops a commit whose change the base holds |
| A branch above the bottom                                  | The parent-head `--onto` form                                            |

A bottom branch qualifies for the first row only where no commit of its own sits between those
lowest commits. The last commit the base already holds is the branch's old base. The conflict
prediction takes it as `--old-base`, so the trial merge uses that commit as its merge base (git's
`--merge-base`) and predicts only the conflicts of the commits the rebase replays. Without the flag,
`predict` behaves as before, and its list also counts the conflicts of the commits the rebase leaves
out. The `dropped`, `report` and `resolve` subcommands refuse `--old-base`:

```bash
yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/<base> --head <branch> --old-base <old base>
```

### Routing a Bulk Request

The bulk router in `.claude/skills/pr-rebasing/references/bulk.md` rebases nothing itself. It runs
`pr-rebasing:streams`, which selects the pull requests, groups them into streams and prints one
outcome per stream, naming the stream's owner and the sessions working beside it. The outcome routes
nothing: the session asked rebases every stream that is not current, bottom first, through the
replay script or a `pr-writer` agent.

A session is working beside a stream where it is live and `writing` or `present` on the stream's
branch, as [PR Session Claims](../../../practices/workflow/pr-session-claims.md) defines the two. A
session is `writing` where it changed the branch within `SessionWriteLeaseMinutes` in
`tooling/monorepo/src/config/sessions.mts`, and the script ignores the caller named by `--session`.
A rewrite of a branch another session is writing waits a bounded grace: the replay script records a
checkpoint request, exits 3 while the grace runs, and the session runs it again. A session that is
present or idle takes no grace, and its uncommitted or unpushed work is reached with
`yarn workspace @tooling/agents sessions:rescue <branch>`.

Rebasing many pull requests groups them into streams, rebases each stream that is behind in the
session asked, skips a current one, and reports every outcome in one table:

<!-- generated: flow run.router -->

```mermaid
---
title: "Rebasing many through their sessions"
config:
  themeVariables:
    fontSize: 12px
  flowchart:
    nodeSpacing: 30
    rankSpacing: 36
    padding: 8
    diagramPadding: 8
    wrappingWidth: 220
---
flowchart LR
  subgraph flow_run_router["pr-rebasing"]
    run_rebase_scope{{"One pull request or stack in this session, or many?<br/><i>script decides</i>"}}
    run_router["Group into streams; gather each stream's owner, pushes and worktrees"]
    run_session{{"Is any pull request of the stream behind its base?<br/><i>script decides</i>"}}
    run_send["Rebase each pull request of the stream in this session: the replay script, or a pr-writer where a conflict is predicted"]
    run_leaf_current("Skipped as current: no pull request of the stream is behind")
    run_leaf_routed("One table: rebased, skipped or stopped on a decision; each report relayed")
  end
  run_e_rebase(["Rebase this pull request, the stack, or all of mine"])
  ghost_run_rebase["Rebasing a pull request or a stack"]
  run_e_rebase --> run_rebase_scope
  run_rebase_scope -->|"many"| run_router
  run_rebase_scope -->|"one"| ghost_run_rebase
  run_router --> run_session
  run_session -->|"one or more behind"| run_send
  run_send -->|"each pull request, bottom-up"| ghost_run_rebase
  run_session -->|"every pull request current"| run_leaf_current
  run_send -->|"this session reports"| run_leaf_routed
  classDef entry fill:#dbeafe,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef decision fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef step fill:#f8fafc,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef leaf fill:#e2e8f0,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px
  classDef ghost fill:#ffffff,stroke:#475569,stroke-width:1.2px,color:#1e293b,font-size:12px,stroke-dasharray:3 3
  class run_e_rebase entry
  class run_rebase_scope,run_session decision
  class run_router,run_send step
  class run_leaf_current,run_leaf_routed leaf
  class ghost_run_rebase ghost
  style flow_run_router fill:#eef2ff,stroke:#a5b4fc,color:#1e293b
  linkStyle 0,1,2,3,4,5,6,7 stroke:#334155,stroke-width:1.3px
```

- **Continues in**: [Rebasing a pull request or a stack](#the-rebase-flow)
- **Shapes and lines**: [The Legend](../flow-web/index.md#the-legend)

<!-- /generated -->

## The Conflict-Resolution Path

A conflict passes through three hands in a fixed order: the `RebaseConflicts` model in
`tooling/monorepo/src/model/rebase/rebase-conflicts.mts` resolves what is mechanical, the
`conflict-resolver` agent resolves what a reading of both sides settles, and the developer decides
the rest. The diagram shows that path from the moment the rebase stops:

```text
rebase stops on conflicts
   │
   ▼
pr-rebasing:conflicts resolve       classifies every unmerged path
   │
   ├── mechanical ─────────▶ resolved in the working tree, with no agent
   └── residue ────────────▶ written to the conflict-resolver manifest
                                  │
                                  ▼
                       pr-rebasing:conflicts report       one brief per residue file
                                  │
                                  ▼
                       conflict-resolver, one file per dispatch
                                  │
                ┌─────────────────┴─────────────────┐
                ▼                                   ▼
     resolved, each hunk rated           decision, both hunks quoted
     high, medium or low                            │
                │                                   ▼
                ▼                        question to the developer;
     the session stages the file         the rebase waits on the answer
```

The script never stages a file and never continues the rebase. It writes a resolved file's text into
the working tree, and the session stages it in step 5.

### Conflicts That Resolve Without an Agent

A conflict resolves without an agent where its answer follows from the kind of conflict rather than
from what either side meant:

- **A generated file**: takes the base side's text, or is deleted where the base deleted it, so the
  rebase can continue, and is regenerated from its source once the rebase completes; starting from
  the base keeps a change the base made only in the generated file, such as a lockfile pin, which
  the branch's text would revert
- **A difference in trailing whitespace or line endings alone**: takes the base side
- **A conflict git already recorded a resolution for**: keeps the resolution `rerere` applied
- **Two sides that only add import or export lines**: keeps both sides' additions

Every other conflict is residue and goes to the `conflict-resolver` agent. The tests that pin each
kind are in `tooling/monorepo/tests/model/rebase/rebase-conflicts.test.mts`.

### The Conflict Resolver Agent

The `conflict-resolver` agent, defined in `.claude/agents/conflict-resolver.md`, resolves one
conflicted file per run. It holds Read and Edit alone, so it runs no git and no shell, and the
session hands it the path, the commit subject behind each side and each side's text, which
`pr-rebasing:conflicts report` prints for every residue file. It starts without the repository's
`CLAUDE.md` files, so its definition states the root invariants it relies on itself, such as reading
nothing outside the checkout the rebase runs in. It resolves each hunk on the terms of
[Trial Merge](../../../practices/workflow/trial-merge.md): both sides stand where both can, and the
branch's side is dropped only where the base obviously supersedes it.

The agent resolves the whole file or none of it. Where every hunk resolves, it edits the file in
place and returns `resolved` with a confidence of `high`, `medium` or `low` for each hunk. Where any
hunk cannot resolve, it leaves the file untouched and returns `decision` with both sides quoted,
which the session puts to the developer as a question. A generated file that reaches the agent is
returned as a `decision`, because the session regenerates such a file rather than merging it.

A comment or JSDoc hunk that needs wording neither side has is a `decision` marked `prose`, because
the write gate refuses new documentation text from the agent. The session writes such a hunk itself,
and asks the developer only where the two sides' statements contradict each other.

### The Manifest and the `conflict-paths` Hook

The `conflict-paths` hook confines the agent to the files the rebase left to it. Each
`pr-rebasing:conflicts resolve` run writes the manifest `conflict-resolver-paths.json` to the path
`git rev-parse --git-path` gives it, inside the checkout's own git directory, listing every path
whose outcome was residue. The agent's frontmatter registers the hook on `Edit`, `Write`,
`MultiEdit` and `NotebookEdit`, and the hook in
`tooling/agents/src/skills/pr-rebasing/hooks/conflict-paths/hook.mts` admits a write only to a path
the manifest lists that git still reports as unmerged.

The hook fails closed. It denies a payload it cannot read, a write that names no file, a manifest
git cannot locate, a manifest that is missing or fails its schema, any path the manifest does not
list, and a listed path that is no longer unmerged. The agent's frontmatter refuses the call as well
where the hook script is missing or the hook itself fails, so the agent writes only to the paths the
latest `resolve` run listed that are still unmerged.

## The Verification Decision

A rebase changes what a branch sits on without changing what it holds, so the branch needs verifying
only where the base's own change reaches the pull request. The `RebaseScope` model in
`tooling/monorepo/src/model/rebase/rebase-scope.mts` compares the files the base changed, between
its tip before the rebase and its tip after, with the pull request's own files and their import
closure. The intersection holds three kinds of base-changed file:

- **A file inside the closure**: the pull request changed it, or imports it
- **A file whose own imports reach a file the pull request changed**: a new caller of a function the
  pull request renamed, which never conflicts as text
- **A dependency file**: a `package.json`, `yarn.lock` or `.yarnrc.yml` at the root, or in a
  directory that holds a file of the closure

The session runs the script once per branch, after that branch's rebase completes and its rewrite
and regeneration commit are pushed, with the branch checked out. `--head` then names the rebased
tip, the working tree holds no half-resolved file, and `origin/<base>` is current, because a parent
in a stack was pushed before its child was rebased:

```bash
yarn workspace @tooling/agents pr-rebasing:scope --old-base <old base sha> --new-base <new base sha> --head <branch> --pull-request-base origin/<base> [--conflicts-resolved]
```

The first line the script prints is `skip` or `verify`, followed by the reason, the count of files
the base changed and the intersection. A branch calls for verification where any of four things
holds:

- **A resolved conflict**: the rebase resolved a conflict, as `--conflicts-resolved` states
- **A reaching base change**: the intersection holds at least one file, whether the pull request
  reaches the base's change or the base's change reaches the pull request. A dependency manifest, a
  `tsconfig*.json` or an `eslint.config.*` whose directory holds a file the pull request changed
  counts as reaching it, since it changes that file's checks with no import edge
- **A changed root input**: the base changed a file that changes every workspace's checks, such as a
  workflow or the shared ESLint, Prettier or TypeScript configuration under `tooling/`, which no
  import closure sees; `RootInputPatterns` in `tooling/monorepo/src/config/rebase.mts` lists them,
  and the intersection lists the matching files. A base change confined to documentation, rules or
  `.claude/` is not one
- **An unresolved import**: an import in the closure, other than a Node built-in, did not resolve,
  so the intersection cannot be trusted to be complete

Otherwise the verdict is `skip`. The tests that pin each reason are in
`tooling/monorepo/tests/model/rebase/rebase-scope.test.mts`.

The verdict decides nothing on its own. The session records it, with its reason and the
intersection, and the unresolved imports where the reason names them, and the report carries them.
`local-verifying`, scoped to the printed intersection, runs only where the developer asks for it by
name, so a branch pushed without that request is pushed unverified and left to CI.
