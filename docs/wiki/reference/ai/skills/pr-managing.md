# The `pr-managing` Skill

`pr-managing` runs actions over several pull requests at once. It selects the pull requests, groups
them into streams, reads where each one stands, and runs every operation from one operation plan:
the reviews under a cap and a queue, and each step that pushes in a `pr-writer` agent isolated in a
worktree of its own. It approves, requests changes and opens nothing, and it merges only under the
`land` action, through the merge gate of `pr-merging`. A background session runs a unit only under
the `sessions` mode.

## When to Use It

A request that names several pull requests, an author's pull requests or every open pull request,
with one or more actions, takes this skill. A request for one pull request and one action takes the
single-pull-request skill directly, and `pr-reviewing` hands any request that resolves to several
pull requests here.

| The request                                   | What runs                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Address the feedback on several pull requests | One `address` unit per pull request, each in a writer                                        |
| Self-review several pull requests             | One `review` unit per pull request, each in self mode, then an `address` unit in a writer    |
| Review, address and fix CI on several of them | The `review` units under the cap, then each pull request's writing units, one at a time      |
| Land several pull requests                    | One `land` unit per pull request, after its `address` and `fix-ci`, lower pull request first |
| Re-review the pull requests I reviewed        | One `re-review` unit per pull request under the cap, and no writer where nothing pushes      |

## The Operation Plan

Every operation of a request runs from one operation plan, which the orchestrating session follows
and recomputes at each event. A unit is one pull request and one operation (`review`, `re-review`,
`address`, `fix-ci`, `rebase`, `restack`, `verify` or `land`), and the plan lists each unit as
starting now or as queued in order with the reason it waits. It holds no unit back for another
session: a writing unit on a pull request another session is writing still starts, marked `beside`
with those sessions' names, and a running writing unit silent past its stall limit is marked
`stalled`. A `restack` rebases a stacked pull request onto the head of the pull request below it.
The plan is computed by the model in `tooling/monorepo/src/model/github/pull-requests/operations/`,
and the procedure the session follows is `.claude/skills/pr-managing/references/operation-plan.md`.

The diagram shows what the orchestrating session runs at each event, and each arrow points from a
step to the step that runs after it:

```text
pr-managing:state ──▶ pr-managing:plan ──▶ start the units listed as starting now
                                              ├── reading unit: the review, under the mode
                                              └── writing unit: a pr-writer, or a session under `sessions`
unit finishes ──▶ writer: release-writer ──▶ sync-worktree      session: close-session
              ──▶ pr-managing:status record ──▶ one status line ──▶ pr-managing:plan again
```

### Where a Pull Request Stands

`pr-managing:state <numbers>` is the read every decision about a pull request starts from. It prints
the pull request's head, base, draft flag, conflict with its base, checks, unresolved threads and
author, the local worktree that holds its branch with that worktree's uncommitted, unpushed and
behind-remote state, and its owner with the sessions writing beside it. The plan runs the same read
for every pull request it plans.

```bash
yarn workspace @tooling/agents pr-managing:state 101 102 --session "$CLAUDE_CODE_SESSION_ID"
```

### Slots, the Cap and the Queue

A unit takes slots against one cap, and the kind of the unit decides what it takes:

| Unit kind | Operations                                      | What it takes                                                     |
| --------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| Reading   | `review`, `re-review`                           | Its reader slots, read from its corpus plans, or one without them |
| Writing   | `address`, `fix-ci`, `rebase`, `verify`, `land` | Its pull request's one writer, and one slot                       |

Under `auto`, `agents` and `pool`, the cap is the subagent cap, the lower of `parallel.maxSubagents`
and the harness's own subagent cap. Under `sessions`, the cap is `parallel.maxSessions`, and every
unit takes one session. The queue keeps the order the units were given, so once a unit waits for the
cap, nothing behind it starts, even a unit that would fit. A second writing unit of one pull request
waits for the writer the first holds, which keeps one writer to a pull request at a time.

### The Order Between Units

A unit waits on the units it depends on, and the plan lists it as queued until they are done:

- **A rebase before an address**: an `address` on a pull request that conflicts with its base waits
  on a `rebase`, which the plan adds where the request named none.
- **A review before its address**: an `address` waits on the `review`, `re-review` and `rebase` of
  its pull request.
- **The fixes before a land**: a `land` waits on the `address` and `fix-ci` of its pull request.
- **A lower pull request before an upper one**: under `--stack <lower>:<upper>`, the upper's
  `rebase`, `fix-ci`, `verify` and `land` wait on every writing unit of the lower one.
- **An upper address only where the files overlap**: it waits on the address of a lower pull request
  whose open findings touch files the upper changes, and starts at once where none do.

```text
rebase 101 ──▶ address 101 ──▶ land 101
review 101 ──┘
                    │ --stack 101:102, where 101's findings touch files 102 changes
                    ▼
                  rebase 102 ──▶ address 102
```

### A Writer for Every Step That Pushes

Every unit that pushes runs in a `pr-writer` agent, defined in `.claude/agents/pr-writer.md` and
launched with worktree isolation, one unit to a launch. The writer fetches the pull request's
branch, checks its head out detached, does the one unit, commits with the repository's hooks running
and pushes `HEAD` to the branch, leased on the head it started from wherever it rewrote history. It
never enters another checkout, the pull request's own worktree included, and it ends with one JSON
report:

```json
{ "pullRequest": 101, "head": "4f2c1ab9", "pushed": true, "left": [] }
```

The orchestrating session reads that report, then runs two commands:

1. **`pr-managing:release-writer`** removes the writer's worktree and scratch branch only once the
   remote branch holds the writer's head, and otherwise keeps both and exits 3, so they are named in
   the report.
2. **`pr-managing:sync-worktree <branch>`** resets the local worktree that holds the branch to its
   remote only where the tree is clean, holds no unpushed commit and has no live session in it, and
   otherwise exits 3 with the reason it is left behind.

### Sessions Under the `sessions` Mode

A unit runs in a background session only where the mode is `sessions`, named by
`--parallel sessions` or by `parallel.mode` in the review config, so no other mode and no fallback
starts one. The session is named `pr-<number>-<operation>`, a review session `pr-<number>-review`,
started through `sessions-starting-background`, and closed once its unit finishes:

```bash
yarn workspace @tooling/agents pr-managing:close-session --name pr-101-fix-ci
```

The close resolves the session's short id from `claude agents --json --all`, runs `claude stop` only
where the session is still live, and then runs `claude rm`. A removal Claude Code refuses over
unpushed commits is reported, and the session is left stopped.

### The Status File and the Status Line

At each event the orchestrating session runs `pr-managing:status record`, which writes the pull
request's operation, step, queue position, writer and last event to the session's status file, one
file per orchestrating session under `statusline/pull-requests/` in the main checkout's gitignored
store, beside the pending-decision count. The command prints the pull request's status line, and the
reply carries one such line per event. Writing a status line never pauses the work.

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request 101 --operation fix-ci --step fixing --writer pr-writer-101 --event 'fix started'
```

### The Parallel Flags

`--parallel <mode>`, `--max-subagents <count>` and `--max-sessions <count>` set the mode and the two
caps for one run, and each outranks the `review.parallel` group of `pr-workflow.config.mts` for that
run alone. Every pull request skill takes them (`pr-managing`, `pr-reviewing`, `pr-self-reviewing`,
`pr-addressing`, `pr-fixing-ci`, `pr-rebasing`, `pr-watching-ci` and `pr-landing`) and passes the
ones the request named to `pr-managing:plan`.

## Streams

A stream is one independent pull request or one stack of pull requests, each based on the one
beneath it. `pr-managing:streams` groups the selected pull requests into streams, which decide the
selection and which pull requests sit above which. A stacked pair whose writing units must run in
order reaches the plan as a `--stack <lower>:<upper>` pair, and the plan orders the pair's writing
units by the rules under the operation plan.

## Reviews Run in Parallel

Every review of a request runs at the same time as the others, pull requests of one stack included,
because a review pushes nothing and reads a pinned head. The dispatching session plans the reviews
with one command and follows the plan it prints, choosing no shape itself:

```bash
yarn workspace @tooling/agents pr-managing:review-plan --session <id> --unit <n>:review [--unit ...] --plan <n>:<file>,... [--parallel <auto|sessions|agents|pool>] [--max-subagents <count>] [--max-sessions <count>] [--json]
```

The units are every selected pull request's review, each stream bottom first and the streams in the
order the report lists them. Each `--plan` entry names one plan file the rule bundler wrote for that
pull request's corpus, and the plan reads the review's readers from those files, so each pull
request is prepared before the plan is made. `--run-plan <file>` names the one plan file a shared
corpus read wrote for the whole run instead.

`pr-managing:review-plan` is `pr-managing:plan --reviews`: the review view of the operation plan, so
one scheduler decides what starts under the caps, and a review queues behind the units already
running. The view names one shape for all the reviews of the request, the cap that shape runs under,
the sentence that says what decided the shape, and each review's readers in the passes they launch
in. Its queue follows: the pull requests that start at once and the ones that wait, in order, and
the readers that start now and the ones that wait, in order. The shape and each review's slots come
from the model in `tooling/monorepo/src/model/github/reviews/parallel/`, and the queue from the
operation plan's review entries, through `ReviewSchedule` in
`tooling/monorepo/src/model/github/pull-requests/operations/`.

### The Shapes of a Review Plan

A review plan takes one of four shapes:

1. **`single`**: one pull request, reviewed by the calling session
2. **`sessions`**: one background review session per pull request
3. **`agents`**: one review agent per pull request, inside the dispatching session
4. **`pool`**: every reader of every pull request, launched by the dispatching session

The shapes differ in what runs a review and in what the cap counts:

| Shape      | One review runs as                                                 | The cap counts                                                | One review costs      |
| ---------- | ------------------------------------------------------------------ | ------------------------------------------------------------- | --------------------- |
| `single`   | The calling session, with its own readers                          | Nothing                                                       | Nothing against a cap |
| `sessions` | A background review session                                        | Running review sessions (`parallel.maxSessions`)              | 1 session             |
| `agents`   | A review agent that launches that review's readers itself          | The dispatching session's subagents (`parallel.maxSubagents`) | 1 + its readers       |
| `pool`     | Its readers, launched by the dispatching session among the others' | The dispatching session's subagents                           | 1 per reader          |

An agent's own subagents count against the same session total, so a review under `agents` costs the
agent and each of its readers. The subagent cap is the lower of `parallel.maxSubagents` and Claude
Code's own `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, which `.claude/settings.json` sets. The committed
`parallel.maxSubagents` of 6 sits under the committed 8 so that two slots stay free for the agents a
review launches that are not readers.

### Where the Mode Comes From

The mode is the policy the plan chooses under, and it comes from the first of these that names one:

1. **`--parallel` on the request**: `auto`, `sessions`, `agents` or `pool`
2. **`review.parallel.mode` in the pull request workflow config**: committed as `auto` in
   `pr-workflow.config.mts`, and set per machine in `pr-workflow.config.local.mts`

A machine overrides any of the three `parallel` keys, `maxSessions`, `maxSubagents` and `mode`,
under `review` in its `pr-workflow.config.local.mts`.

### The Rule That Chooses the Shape

The plan takes the first row of the table that fits, so the same request always gets the same shape:

| Order | The request and what fits                                                      | Shape                            |
| ----- | ------------------------------------------------------------------------------ | -------------------------------- |
| 1     | One pull request                                                               | `single`                         |
| 2     | Mode `sessions`                                                                | `sessions`                       |
| 3     | Mode `agents`, and the largest review's 1 + readers fits the subagent cap      | `agents`                         |
| 4     | Mode `agents`, otherwise                                                       | `pool`, with the reason reported |
| 5     | Mode `pool`                                                                    | `pool`                           |
| 6     | Mode `auto`, and the sum of 1 + readers over all reviews fits the subagent cap | `agents`                         |
| 7     | Mode `auto`, otherwise                                                         | `pool`                           |

Row 6 picks `agents` because every review then runs at once and none starves another. Row 7 picks
`pool` because no agent then holds a slot only to wait on its own readers, and the readers the cap
cannot hold at once wait in the plan's queue. `auto` never picks `sessions`: a session starts with
more context than a reader does, so a plan opens one only where the mode names it.

A review's readers are the ones its plan files list, so no reader count is assumed for a review
whose corpus is not yet planned.

### The Review Queue

The dispatching session keeps the cap with the queue the plan prints, and what waits in it follows
the shape:

- **Under `sessions` and `agents`, whole reviews wait.** The reviews the plan lists under
  `start now` start in the plan's order, each stack bottom first. When a review finishes, the first
  review of `waiting, in order` starts where its slots fit under the cap.
- **Under `pool`, readers wait.** The readers the plan lists under `readers now` start, and as each
  reports, the first reader of `readers waiting, in order` starts. A review whose readers outnumber
  the cap therefore runs in the passes the plan lists for it, and is merged once, after its last
  reader reports.
- **Nothing starts out of order.** No later review or reader starts ahead of the first waiting one.

A rebase the request names runs first, as a writing unit of each pull request of its stream, and
that stream's reviews join the end of the queue once its new heads are pushed. The operation plan
orders no review behind a rebase it adds itself, so such a rebase that rewrites a head under a
running review is met as the next section sets out.

### A Head or a Base That Moves Under a Review

A pull request beneath a review is pushed, rebased or merged while the review runs, which moves its
base, and an author's push moves its head. Each review that has not posted decides what that does to
it, through `pr-reviewing:base-change`, whose verdicts and ordered rule are set out in
[A Head or a Base That Moves Under a Running Review](./pr-reviewing/runtime.md#a-head-or-a-base-that-moves-under-a-running-review).

## The `land` Action

The `land` action lands each pull request of a stream, bottom first, as
`.claude/skills/pr-managing/references/landing.md` sets out. The orchestrating session runs
`pr-landing` itself: it runs the merge gate and the merge, and every change `pr-landing` makes to a
branch (a rebase, a CI fix, an addressing pass) goes to a `pr-writer` as a writing unit. The action
applies to the signed-in user's own pull requests, and another author's is landed only where
`--takeover` names it. A draft is skipped and reported. Naming `address`, `rebase` or `fix-ci`
beside `land` adds nothing, since `pr-landing` runs all three, and `--approve-fixes` and `--admin`
reach a unit only where the developer gave them.

### The Order of a Landing Run

Under `land`, the orchestrating session runs `pr-managing:overlap` over the selected pull requests,
and of two streams that share files the one with more changed files merges first, unless a "Depends
on" line or a stack above one of them decides. After each merge the orchestrating session runs
`pr-managing:base-ci` in the background for the squash commit, and a failing run stops the stream
before its next rebase or merge. The report of a `land` run adds the worktree of each stream that
merged and each commit it holds that its merged pull request lacked.

## The Selection of Pull Requests

A request selects the pull requests the skill runs on, and the selected pull requests reach the
dispatching session grouped into streams. A request selects them in one of these ways:

1. **A Named Pull Request and Its Stack**: the request names pull request numbers
2. **Selection by Author**: the request names no number and no `--reviewed` target
3. **The `--reviewed` Target**: the request asks for the pull requests that are ready for a
   re-review

### A Named Pull Request and Its Stack

Naming a pull request pulls in its whole stack, the pull requests beneath and above it included. The
`--draft`, `--no-draft` and `--base` filters judge the named pull requests alone and never cut their
stacks. A named pull request that a filter rejects fails the `pr-managing:streams` run, and
`--exclude` removes a pull request from the report after the stacking.

```text
stack: 101 (ready, onto main) ◀── 102 (draft)

pr-managing:streams 101 --no-draft --session <id>    reports 101 and 102
pr-managing:streams --no-draft --session <id>        reports 101
```

#### Naming Part of a Stack

A request that names two or more pull requests of one stream, and not the rest, asks one question
about that stream once the other streams are dispatched. The question's answers depend on where the
named pull requests sit:

| Answer                          | When it is offered                                    |
| ------------------------------- | ----------------------------------------------------- |
| The whole stack, as recommended | Always                                                |
| The named pull requests alone   | Where no named pull request sits above an unnamed one |
| Skipping the stream             | Where the named pull requests alone are not offered   |

A named pull request above an unnamed one would give the stream a wrong base, which is why the
answer that takes the named pull requests alone is not offered in that case.

### Selection by Author

A request that names no number and no `--reviewed` target selects open pull requests by their
author, and the `--draft`, `--no-draft` and `--base` filters then apply before the stacking. The
author flag decides which pull requests are selected:

| Flag               | Open pull requests selected |
| ------------------ | --------------------------- |
| None               | The signed-in user's        |
| `--author <login>` | That author's               |
| `--any-author`     | Every author's              |

### The `--reviewed` Target

The `--reviewed` target is the open pull requests of other authors that the signed-in user reviewed
and that are ready for a re-review. The skill resolves it by running `pr-surveying:rereviews --json`
and taking the numbers the document lists as ready, which then go to `pr-managing:streams` as named
numbers. Every other surveyed pull request is reported with its verdict and skipped. The target
takes the `review` action alone, and an event the developer named is decided per pull request by
`pr-reviewing`.

## The Pieces of the Skill

The skill's procedure, its instruction, its landing reference, the `pr-reviewing` pages its reviews
follow and its commands each sit in a place of their own:

| Piece                                                       | Path                                                            |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| The procedure the dispatching session follows               | `.claude/skills/pr-managing/SKILL.md`                           |
| The instructions a unit session and a review session get    | `.claude/skills/pr-managing/references/stream-instruction.md`   |
| The checkpoint message sent to a writing session            | `.claude/skills/pr-managing/references/messages.md`             |
| What landing several pull requests adds to landing one      | `.claude/skills/pr-managing/references/landing.md`              |
| What the dispatching session does under `agents` and `pool` | `.claude/skills/pr-reviewing/references/parallel-reviews.md`    |
| What a review does when its head or base moves              | `.claude/skills/pr-reviewing/references/base-change.md`         |
| How the session follows the operation plan                  | `.claude/skills/pr-managing/references/operation-plan.md`       |
| The agent that runs a unit that pushes                      | `.claude/agents/pr-writer.md`                                   |
| The command that selects, groups and finds sessions         | `tooling/agents/src/skills/pr-managing/scripts/streams/`        |
| The command that reads where each pull request stands       | `tooling/agents/src/skills/pr-managing/scripts/state/`          |
| The command that prints the operation plan                  | `tooling/agents/src/skills/pr-managing/scripts/plan/`           |
| The command that releases a writer's worktree               | `tooling/agents/src/skills/pr-managing/scripts/release-writer/` |
| The command that brings a local worktree level              | `tooling/agents/src/skills/pr-managing/scripts/sync-worktree/`  |
| The command that closes a unit's background session         | `tooling/agents/src/skills/pr-managing/scripts/close-session/`  |
| The command that records the status board                   | `tooling/agents/src/skills/pr-managing/scripts/status/`         |
| The operation plan's model                                  | `tooling/monorepo/src/model/github/pull-requests/operations/`   |
| The command that finds the files streams share              | `tooling/agents/src/skills/pr-managing/scripts/overlap/`        |
| The command that reads the base's CI on a commit            | `tooling/agents/src/skills/pr-managing/scripts/base-ci/`        |
| The command that surveys the re-review queue                | `tooling/agents/src/skills/pr-surveying/scripts/rereviews/`     |
| The stack graph                                             | `tooling/monorepo/src/model/github/pull-requests/stacks.mts`    |

## Ownership of the Plan's Pull Requests

The session the developer asked owns every unit of the plan, as
`.claude/rules/workflow/pr-session-claims.md` sets out. Ownership is an `owned` or a `released`
event in the branch's coordination ledger, recorded through `pr-attention check` and
`pr-attention release`, and it is never a lock: the plan schedules the units of every pull request
whatever other sessions are live, and sends no session a message but one `checkpoint` to a session
writing beside a unit.

A second request for a pull request another live session owns runs in the session asked, beside the
earlier owner. Ownership moves to the newest asked session, and the earlier owner drops the pull
request's queued units at its next plan tick and lets a running writer finish. A session that is
present on the branch or idle is never messaged, and an idle session's uncommitted or unpushed work
is reached with `yarn workspace @tooling/agents sessions:rescue <branch>`.

### A Review Beside Another Session

A review is run by the session asked for it, whoever owns the pull request, so the session that
wrote the code never reviews it by being handed the review. A review runs under the review plan as a
background review session named `pr-<number>-review` under `sessions`, or in the orchestrating
session under the other shapes. A review makes no change but the review it posts, and its addressing
pass runs as the pull request's `address` unit, in a writer. A review session sends a message only
where the review flow owes the owner one, and it leaves out a step that pushes to or merges another
author's pull request unless a `--takeover` flag names that pull request.

#### Where a Review Session Starts

A review session starts in a detached worktree at the pull request's pushed head, which the
orchestrating session creates or reuses through the `sessions-starting-background` skill. No review
session creates a worktree itself, and none enters the worktree of the pull request's branch, so a
review session never counts as present on the branch.
