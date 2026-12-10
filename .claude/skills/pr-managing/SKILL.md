---
name: pr-managing
description: >-
  Run actions over several pull requests at once. Name the pull requests (or an author, every open
  one, or the ones you reviewed that are ready for a re-review) and the actions (review, address,
  fix CI, rebase, land). One operation plan schedules every action as a unit of one pull request,
  under a cap and a queue: every review runs at once, a stack's included, and every step that pushes
  runs in an isolated pr-writer agent, a stack's lower pull request first. This session owns the
  work of each pull request it is asked for, and a background session runs a unit only under the
  sessions mode. Use when the developer says "address these PRs", "self review PRs 4801, 4802 and
  4803", "fix CI on these PRs in parallel", "merge my PRs", "land my PRs", "re-review the PRs I
  reviewed", "manage my PRs", or invokes /pr-managing. It approves, requests changes and opens
  nothing, merges only under the land action, through pr-merging's gate, and for one pull request
  the single-pull-request skill is the right call.
argument-hint:
  '[numbers] [--author <login> | --any-author | --reviewed] [--exclude <numbers>] [--draft |
  --no-draft] [--base <branch>] [<actions>] [--parallel <auto|sessions|agents|pool>]
  [--max-subagents <count>] [--max-sessions <count>] [--approve-fixes] [--admin]'
---

# Manage Several Pull Requests

This skill is the orchestrating session for any set of pull requests. It selects the pull requests,
groups them into streams, reads where each one stands, and runs every operation from one operation
plan, which [references/operation-plan.md](references/operation-plan.md) sets out in full. A unit of
the plan is one pull request and one operation. A review runs under the review plan, every unit that
pushes runs in a `pr-writer` agent, and this session owns the work of each pull request it was asked
for, recorded by `pr-attention check`. The session itself commits nothing to a branch.

The diagram shows the skill's steps, then the loop it runs at each event. Each arrow points from a
step to the step that runs after it:

```text
/pr-managing <targets> <actions>
  Step 1   resolve targets and actions; ask once for what the request left out
  Step 2   pr-managing:streams selects and groups into streams;
           under land, pr-managing:overlap orders the streams;
           under review, pr-managing:review-plan picks the shape, the cap and the queue
  Step 3   hold the partly named streams; plan every other stream
  Step 4   pr-attention check ──▶ pr-managing:state ──▶ pr-managing:plan ──▶ start each unit
           listed as starting now
             reading unit ──▶ the review, under the review plan
             writing unit ──▶ a pr-writer, or a session under `sessions`
  Step 5   report

at each event (a unit starting, reaching a step or finishing):
  writer finishes ──▶ read its report ──▶ release-writer ──▶ sync-worktree
  session finishes ──▶ close-session
  ──▶ pr-managing:status record ──▶ one status line ──▶ pr-managing:plan again
```

A review changes no branch, so reviews never wait on each other: every review of the request runs at
once, up to the review plan's cap. In a stack, file overlap decides how the addresses are ordered:
an upper pull request's address waits only where the lower one's open findings touch files the upper
changes, as `references/operation-plan.md` sets out. Streams never wait on each other.

## 1. Resolve the Request

Targets and actions are the two axes this skill takes. Ask once, in one question, for an axis the
request left out, offering its default.

| Axis    | Values                                                                                                   | Default                                 |
| ------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Targets | pull request numbers, `--author <login>`, `--any-author`, `--reviewed`, `--exclude`, `--draft`, `--base` | the signed-in user's open pull requests |
| Actions | `review`, `address`, `fix-ci`, `rebase`, `land`                                                          | asked, never assumed                    |

- **`review`** runs `pr-reviewing` on each selected pull request, all at the same time, as _Reviews
  Run in Parallel_ in step 4 sets out. On the signed-in user's own pull request that is a
  self-review, whose findings are addressed unless `--no-address` is given, as _A Self-Review's
  Addressing Pass_ in step 4 sets out, so naming `address` beside `review` for an own pull request
  adds nothing.
- **`--parallel`, `--max-subagents` and `--max-sessions`** set how the units run, as _The Parallel
  Flags_ below sets out.
- **`address`** runs `pr-addressing`, and applies to the signed-in user's own pull requests only.
  Where a named pull request is another author's, the skill says so and runs the rest of its units.
- **`fix-ci`** runs `pr-fixing-ci`, and **`rebase`** runs `pr-rebasing`.
- **`land`** runs `pr-landing` on each pull request of a stream, bottom first, from this session, as
  [references/landing.md](references/landing.md) sets out. It applies to the signed-in user's own
  pull requests, with these cases:
  - Another author's pull request is landed only where `--takeover` names it
  - A draft is skipped and reported
  - Naming `address`, `rebase` or `fix-ci` beside `land` adds nothing, since `pr-landing` runs all
    three
  - `--approve-fixes` and `--admin` reach a unit only where the developer gave them
- **`--reviewed`** targets the open pull requests of other authors that the signed-in user reviewed
  and that are ready for a re-review. The skill resolves it in three parts:
  - It runs `yarn workspace @tooling/agents pr-surveying:rereviews --json` and takes the numbers the
    document lists as ready, which then go to `pr-managing:streams` as named numbers
  - Every other surveyed pull request is reported with its verdict and skipped
  - The target takes the `review` action alone, and an event the developer named is decided per pull
    request by `pr-reviewing`
- **Opening a pull request is not an action of this skill, and a merge happens only under `land`,
  through the merge gate of `pr-merging`.** A review's own event, approval and request for changes
  included, follows `pr-reviewing`, which submits the event its findings derive on an open pull
  request, and posts a review that formed no finding as it posts any other.
- **The flags of the single-pull-request skills pass through to each unit unchanged**:
  `--no-comment`, `--no-address`, `--verify`, `--no-verify`, `--refute`, `--self`, `--peer`, the
  checks, the test scopes, the lenses mode and the severity floor, `--code-review`,
  `--approve-fixes`, `--admin` and a review event the developer named. Each review resolves its own
  pull request's mode from authorship, as `pr-reviewing` does.
- **`--takeover <n>` goes only into the units of pull request n.** A writer may push to n's branch
  only where its brief names n, and no unit pushes to another pull request another author opened. A
  bare `--takeover` is put to the developer first, per `pr-reviewing`, so it names one pull request
  before any unit receives it.
- **Pass each taken-over pull request to every `pr-managing:plan` call as `--takeover <n>`**, or the
  plan refuses its writing units.
- **Naming a pull request pulls in its whole stack.** The script reports every stream that holds a
  named pull request, so a named pull request in the middle of a stack brings the ones beneath and
  above it. `--draft`, `--no-draft` and `--base` judge the named pull requests alone and never cut
  their stacks, while `--exclude` removes a pull request from the report after the stacking.
- **Naming part of a stack asks.** Where the developer names two or more pull requests of one stream
  and step 2's report lists others in it that the developer did not name, step 3 holds that stream
  for a question.

A request that names one pull request and one action is the single-pull-request skill's, and runs
there directly.

### The Parallel Flags

The request takes three flags that set how its units run, and each outranks the `review.parallel`
group of `pr-workflow.config.mts` for that run alone:

| Flag                      | What it sets                                     |
| ------------------------- | ------------------------------------------------ |
| `--parallel <mode>`       | The mode: `auto`, `sessions`, `agents` or `pool` |
| `--max-subagents <count>` | The subagent cap the units count against         |
| `--max-sessions <count>`  | The session cap under the `sessions` mode        |

The session passes each flag the request named to every `pr-managing:plan` call, and to the review
plan where it runs one. `--parallel sessions`, or `sessions` as the review config's `parallel.mode`,
is the only way a unit runs in a background session.

## 2. Select and Group

Run the script, which reads the live sessions itself and prints one block per stream:

```bash
yarn workspace @tooling/agents pr-managing:streams [numbers] [--exclude N,N] [--draft|--no-draft] [--author <login>|--any-author] [--base <branch>] --session "$CLAUDE_CODE_SESSION_ID"
```

Named numbers are read whoever authored them, and `--author` applies only where no number is named.
Every selected stream is reported, including one that is not behind its base. The script's `--json`
form prints the facts the plan and the instructions need: each pull request's number, branch, head,
author, draft flag, worktree and owner, bottom first, and the stream's outcome: the owner and the
sessions working beside it, or the owner and that no session is writing. The outcome is reported and
routes nothing, so a stream another session works beside runs as any other. Each pull request of a
stack reaches the operation plan as a `--stack <lower>:<upper>` pair with the one beneath it.

Under `land`, the dispatching session also runs `pr-managing:overlap` over the selected pull
requests and orders the streams as the second section of
[references/landing.md](references/landing.md) sets out.

Under `review`, the dispatching session also plans the reviews. The plan reads each review's readers
from the plan files the rule bundler wrote for that pull request's corpus, and assumes a reader
count for none. The session therefore first runs Steps 0 to 1d and Step 1a of
`.claude/skills/pr-reviewing/SKILL.md` for each selected pull request, which end with its head
pinned, its files classified and its corpus written. It then passes every selected pull request as a
review unit, each stream bottom first and the streams in the order the report lists them, each pull
request's plan files, and the run's `--parallel`, `--max-subagents` and `--max-sessions`:

```bash
yarn workspace @tooling/agents pr-managing:review-plan --session "$CLAUDE_CODE_SESSION_ID" \
  --unit <n>:review [--unit ...] --plan <n>:<file>,... [--parallel <mode>] \
  [--max-subagents <count>] [--max-sessions <count>]
```

`pr-managing:review-plan` is `pr-managing:plan --reviews`, the review view of the operation plan, so
the reviews queue behind the units already running, under the same caps. Where the request names
`--parallel sessions`, each review session prepares its own pull request, so the dispatching session
prepares none and passes no plan file.

### One Rules Corpus for the Run

Where two or more pull requests are reviewed in one session (the `agents` and `pool` shapes), their
rules corpus is planned once for the run, so a slice or test reader whose rules reach several pull
requests is launched once and reviews each of them. One command prepares every pull request of the
run in place of Step 1a run per pull request. It takes the check options
`pr-reviewing:prepare-review` takes, writes each pull request's files under `review-<n>/` and the
run's rules corpus under `run/`, and prints each pull request's decisions, then every reader of the
run with its prompt ready to launch:

```bash
yarn workspace @tooling/agents pr-managing:prepare-run <numbers> --out <scratchpad>
yarn workspace @tooling/agents pr-managing:plan --reviews --session "$CLAUDE_CODE_SESSION_ID" \
  --unit <n>:review [--unit ...] --run-plan <scratchpad>/run/rules-plan.json [--parallel <mode>] \
  [--max-subagents <count>] [--max-sessions <count>]
```

A pull request whose preparation stops, such as one with nothing to review, is reported and left out
of the run, and a run left with one pull request is prepared as that pull request's own review.

The plan's readers follow from it:

- **Each pull request keeps its own lead**, named `lead-<n>` in the plan, launched as its
  `pr-reviewer` over that pull request's lead chunks, with its focus corpus bundled per pull request
  as before.
- **A shared reader is launched once.** Each `slice-<s>`, `tests` and `tests-slice-<s>` reader names
  the pull requests it serves, and its prompt carries each of them in a section of its own, as
  "Serving Several Pull Requests" in `.claude/agents/pr-rule-reviewer.md` sets out.
- **Its drafts are read per pull request.** `pr-reviewing:reader-drafts --pull-request <n>` reads
  that pull request's `## Drafts: #<n>` block from each shared reader, so every review composes from
  its own drafts.
- **A run of one pull request is planned as before**, with no run file.
- **Every launch follows _Stale Agent Definitions_ in `.claude/skills/pr-reviewing/SKILL.md`**,
  which can add a line to the end of a printed prompt.

The plan prints the shape the reviews run in, the cap and the sentence that says what decided the
shape, each review's readers in the passes they launch in, and then its queue: the pull requests
that start at once and the ones that wait, in order, and the readers that start now and the ones
that wait, in order. The dispatching session follows the plan and chooses no shape itself. Where the
plan reports a fallback, because the mode the request or the config named cannot hold the reviews,
step 5's report carries its reason.

## 3. Hold the Partly Named Streams

A held stream waits on a question of its own, and every other stream is planned first. A stream is
held only where the developer named two or more of its pull requests and not the rest. One question
per such stream lists the pull requests the developer named and the others the stream holds. The
answers it offers depend on where the named pull requests sit:

- **The whole stack**: always offered, and leads as recommended
- **The named pull requests alone**: offered only where no named pull request sits above an unnamed
  one, since the other case gives a wrong stream base
- **Skipping the stream**: offered where the named pull requests alone are not

The report lists a stream level by level from the bottom and carries no parent links, so offer the
named pull requests alone only where it lists every unnamed pull request after every named one. For
that answer, the script runs again with that stream's named numbers, and with `--exclude` listing
its other pull requests.

## 4. Run Every Unit From the Operation Plan

A unit is one pull request and one operation, and its kind decides where it runs. This session owns
every unit it was asked for, so no unit goes to another session:

| Unit                    | Where it runs                                                                   |
| ----------------------- | ------------------------------------------------------------------------------- |
| A review or a re-review | Under the review plan, at the same time as every other review                   |
| A writing unit          | A `pr-writer` with worktree isolation, or a background session under `sessions` |

### Reading the State and Following the Plan

The session runs each request in this order, and runs the steps after the first again at each event,
a unit starting, reaching a step or finishing:

1. **Record the ownership** of each pull request the request names with
   `yarn workspace @tooling/agents pr-attention check <number> --session "$CLAUDE_CODE_SESSION_ID"`,
   and act on the steps it prints. At the report, release each pull request with
   `pr-attention release <number>`.
2. **Read where each pull request stands** with `pr-managing:state <numbers>`, the read every
   decision about a pull request starts from.
3. **Plan the units** with `pr-managing:plan`, one unit per pull request and operation, and
   recompute the plan at each event with `--running` and `--done`. Reading units take reader slots,
   and writing units take one writer per pull request.
4. **Start each unit the plan lists as starting now**, on the route the table above gives it.
5. **Record the event** with `pr-managing:status record`, give the line it prints as one status line
   in the reply, one line per event, and never wait for the developer to read it.

Follow the plan, and choose no order, slot or cap yourself.

### A Writing Unit Goes to a Writer

Every unit that pushes runs in a `pr-writer` launched with worktree isolation, one unit to a launch
and one writer to a pull request at a time, from the brief the operation plan reference sets out.
Read the writer's report, then run `pr-managing:release-writer`, which removes the writer's worktree
and scratch branch only once the remote branch holds the writer's head, and then
`pr-managing:sync-worktree`, which brings the local worktree that holds the branch level or names
why it stays behind. A decision a writer reports in its `left` list goes to the developer in the
report, and the plan goes on with every unit that does not wait on it.

The signed-in user's own pull request that conflicts with its base is rebased by _The Automatic
Rebase_ of `.claude/skills/pr-rebasing/SKILL.md`, through `pr-rebasing:replay`. Where the script
predicts no conflict it replays the branch and pushes it with no writer, and the session runs the
`pr-managing:sync-worktree` command it prints. Where it predicts a conflict, the rebase goes to a
`pr-writer`.

### A Writing Session Beside a Unit

The plan starts every unit from the pull request's state, and no unit waits on another session.
Where the state read or the plan reports a session writing to the pull request's branch, this
session sends that session the `checkpoint` message of
[references/messages.md](references/messages.md), which asks it to commit and push, and the unit
proceeds once that session pushes or the rewrite grace of the rebase ends. The checkpoint is the one
message this skill sends to another session, and it goes to a writing session alone, never to a
parked one.

### A Background Session Under the `sessions` Mode

A unit runs in a background session only under the `sessions` mode. Start it through
`.claude/skills/sessions-starting-background/SKILL.md`, from the checkout root, named
`pr-<number>-<operation>`, with the unit instruction of
[references/stream-instruction.md](references/stream-instruction.md) as its prompt. When its unit
finishes, close it with `pr-managing:close-session` by that name. A removal Claude Code refuses over
unpushed commits is reported, and the session is left stopped.

### Reviews Run in Parallel

A review pushes nothing, so no review waits for another, in one stack or across stacks, and the
session that wrote the code never reviews it. The plan of step 2 names the shape every review of the
request runs in:

| Shape      | One review runs as                                      | The cap counts                                      | The review posts from |
| ---------- | ------------------------------------------------------- | --------------------------------------------------- | --------------------- |
| `sessions` | A background review session                             | Running review sessions                             | The review session    |
| `agents`   | One review agent in this session, launching its readers | This session's subagents: the agent and its readers | This session          |
| `pool`     | Its readers, launched by this session among the others' | This session's subagents: one per reader            | This session          |

The caps and the default mode are the `parallel` keys of the `review` key of
`pr-workflow.config.mts`, which a machine overrides in its `pr-workflow.config.local.mts`. The rule
that picks a shape is on the model the plan script prints from, and
[the `pr-managing` reference page](../../../docs/wiki/reference/ai/skills/pr-managing.md) sets it
out.

#### The Review Queue Holds the Cap

The plan names the cap and what it counts, and this session keeps the queue the plan prints. What
waits in the queue follows the shape:

- **Under `sessions` and `agents`, whole reviews wait.** Start the reviews the plan lists under
  `start now`, in the plan's order, each stack bottom first. When a review finishes, start the first
  review of `waiting, in order` where its slots fit under the cap.
- **Under `pool`, readers wait.** Launch the readers the plan lists under `readers now`, and on each
  reader's notification launch the first reader of `readers waiting, in order`. A review whose
  readers outnumber the cap therefore runs in the passes the plan lists for it, and it is merged
  once, after its last reader reports.
- **Nothing starts out of order or past the cap.** Never start a later review or reader ahead of the
  first waiting one.

A review session finishes when its idle notice arrives, whether it reported or stopped on a question
for the developer, since an idle session runs nothing. Subscribe to each review session as it starts
with `SendMessage` and `notify_when_idle: true`. A review agent or a reader finishes when its
notification arrives.

Where `rebase` is listed for a stream, its rebase runs first, as a writing unit of each pull
request, bottom first. The reviews of that stream join the end of the queue once its new heads are
pushed, so no review starts on a head a named rebase is about to rewrite.

#### A Review Session Reviews One Pull Request

Under `sessions`, each review starts through `.claude/skills/sessions-starting-background/SKILL.md`,
with the review instruction of [references/stream-instruction.md](references/stream-instruction.md)
as its prompt and the name `pr-<number>-review`. It starts in a detached worktree at the pull
request's pushed head, which this session creates or reuses through _Starting a Session in Another
Checkout_ in that skill's step 3, and never in the worktree of the pull request's branch. It is
closed with `pr-managing:close-session` by that name once it finishes. A review session never
creates or enters the branch's worktree itself, and it makes no change but the review it posts.

#### This Session Reviews Under an In-Session Plan

Under `agents` and `pool`, this session runs `pr-reviewing` for the planned pull requests itself, as
[parallel-reviews.md](../pr-reviewing/references/parallel-reviews.md) sets out. It never creates or
enters the worktree of a pull request's branch.

#### A Self-Review's Addressing Pass

A self-review posts its findings and stops there, and the addressing pass runs as the pull request's
`address` unit, which the plan starts once the review is done and sends to a writer.

#### A Base That Moves Under a Running Review

A writer pushes to a pull request while the reviews above it are still running, which moves their
base, and a rebase the plan adds can rewrite a head under its own review. Each review decides what
that does to it, as [base-change.md](../pr-reviewing/references/base-change.md) sets out, and this
session sends no message about it.

## 5. Report

The report is one table: the stream's pull requests bottom first, the actions requested, and each
unit's outcome (done by a writer, with the head it pushed, run in a named session under `sessions`,
reviewed by a named review session or in this session, waiting in a queue, held as partly named, or
skipped). Its first line names the review plan's shape and cap with the plan's reason, and its
fallback where it has one. A session's row carries `claude attach <id>` and `claude logs <id>`. Each
session's own report is relayed as it arrives, and a held stream is listed as waiting on its
question, with nothing about it touched. The report also names:

- **Each item a writer left**: every entry of its `left` list, a decision put to the developer
- **Each worktree kept**: a writer's worktree that `pr-managing:release-writer` kept, and a local
  worktree that `pr-managing:sync-worktree` left behind, each with its reason
- **What a `land` run adds**: what the last section of
  [references/landing.md](references/landing.md) names, the worktree of each stream that merged and
  each commit it holds that its merged pull request lacked
