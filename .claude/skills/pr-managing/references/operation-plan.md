# The Operation Plan

Every operation `pr-managing` runs over several pull requests follows one operation plan, which
`pr-managing:plan` prints. This reference sets out how the orchestrating session reads where each
pull request stands, follows the plan, sends each writing unit to a `pr-writer`, closes a background
session under the `sessions` mode, and records each event. The session the developer asked owns
every unit of the plan, so the plan holds no unit back for another session and sends none to one.

## The Loop at Each Event

An event is a unit starting, a unit reaching a step, or a unit finishing. The diagram shows what the
orchestrating session runs at the start of a request and again at each event, and each arrow points
from a step to the step that runs after it:

```text
pr-attention check <number>                         records ownership, prints the steps owed
        │
        ▼
pr-managing:state <numbers>                         where each pull request stands
        │
        ▼
pr-managing:plan --unit ... --running ... --done ... start now, queued in order
        │
        ▼
start each unit the plan lists under "start now"
  reading unit ──▶ the review, under the plan's mode
  writing unit ──▶ a pr-writer with worktree isolation, or a session under `sessions`
        │
        ▼ the unit finishes
  writer  ──▶ read its report ──▶ pr-managing:release-writer ──▶ pr-managing:sync-worktree
  session ──▶ pr-managing:close-session
        │
        ▼
pr-managing:status record ──▶ one status line in the reply ──▶ pr-managing:plan again
```

## Where a Pull Request Stands

A decision about a pull request starts from one ownership record and one read, and the session reads
no GitHub, git or session state of its own beside them. The ownership record is
`yarn workspace @tooling/agents pr-attention check <number> --session "$CLAUDE_CODE_SESSION_ID"`,
which records that this session owns the pull request and prints the steps the state calls for.
`pr-attention release <number>` records the release once the session's report is done. The read is:

```bash
yarn workspace @tooling/agents pr-managing:state <numbers> --session "$CLAUDE_CODE_SESSION_ID" [--json]
```

The read prints, for each pull request, its head, base, draft flag, conflict with its base, checks,
unresolved threads and author, the local worktree that holds its branch with that worktree's
uncommitted, unpushed and behind-remote state, and its owner with the sessions writing beside it.
`--session` names the calling session.

## Following the Plan

A unit is one pull request and one operation: `review`, `re-review`, `address`, `fix-ci`, `rebase`,
`restack`, `verify` or `land`. The plan runs the same state read, then lists each unit as starting
now or as queued in order with the reason it waits. A `restack` rebases a stacked pull request onto
the head of the pull request below it, taken from the state read or from the base head its running
entry records:

```bash
yarn workspace @tooling/agents pr-managing:plan --session "$CLAUDE_CODE_SESSION_ID" \
  --unit <number>:<operation> [--unit ...] [--running <number>:<operation> ...] \
  [--done <number>:<operation> ...] [--plan <number>:<file>,... | --run-plan <file>] \
  [--stack <lower>:<upper> ...] [--parallel <mode>] [--max-subagents <count>] \
  [--max-sessions <count>] [--reviews] [--json]
```

Each flag carries one input to the plan:

| Flag                                              | What it carries                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `--unit`                                          | A unit to plan, repeatable, in the order the units start                                           |
| `--running`                                       | A unit already running as `<number>:<operation>[@<baseHead>]=<ISO time>`, repeatable               |
| `--done`                                          | A unit already finished, repeatable                                                                |
| `--plan`, `--run-plan`                            | The corpus plans a review's reader slots are read from; a reading unit takes one slot without them |
| `--reviews`                                       | The review view of the plan, which `pr-managing:review-plan` prints                                |
| `--stack`                                         | A pull request whose writing units wait on every writing unit of the one below it                  |
| `--parallel`, `--max-subagents`, `--max-sessions` | The run's mode and caps, which outrank the `review.parallel` group of `pr-workflow.config.mts`     |
| `--session`                                       | The calling session, required, which owns the work it starts                                       |
| `--json`                                          | The plan as JSON, with each unit's status and the reason a queued one waits                        |

- **Follow the plan, and choose no order, slot or cap yourself.**
- **Plan again at each event**: every unit started so far goes in `--running` with its start time,
  every unit finished goes in `--done`, and the units still to run go in `--unit`, in their original
  order.
- **Pass the request's `--parallel`, `--max-subagents` and `--max-sessions` on every call**, so each
  recomputed plan runs under the same mode and caps.

### Slots and the Cap

Every unit takes slots against one cap, and the plan prints the cap with the unit it counts:

- **A reading unit** (`review`, `re-review`) takes its reader slots.
- **A writing unit** (`address`, `fix-ci`, `rebase`, `verify`, `land`) takes its pull request's one
  writer, so a second writing unit of the same pull request queues for the writer the first holds.
- **Under `auto`, `agents` and `pool`**, both count against the subagent cap, the lower of
  `parallel.maxSubagents` and the harness's own subagent cap.
- **Under `sessions`**, the cap is `parallel.maxSessions`, and every unit takes one session.
- **The queue keeps the order the units were given**: once a unit waits for the cap, nothing behind
  it starts, even a unit that would fit.

### The Order Between Units

A unit waits on the units it depends on, and the plan lists it as queued until they are done:

- **A rebase before an address**: an `address` on a pull request that conflicts with its base waits
  on a `rebase` of it, which the plan adds where the request named none.
- **A review before its address**: an `address` waits on the `review`, `re-review` and `rebase` of
  its pull request that the plan holds.
- **The fixes before a land**: a `land` waits on the `address` and `fix-ci` of its pull request.
- **A lower pull request before an upper one**, for a `--stack` pair, as the next section sets out.

### The Order in a Stack

File overlap alone decides how the addresses of a stack are ordered, and the plan reads each lower
pull request's open findings (its unresolved review threads on a file) and each upper one's changed
files:

- **An upper's `address` waits where the files overlap**: it waits on the `address` of each lower
  pull request whose open findings touch a file the upper changes, and then on its own `rebase`,
  which the plan adds where the request named none.
- **An upper's `address` starts at once where nothing overlaps**, and its `rebase` follows the
  address.
- **An upper's `rebase`, `fix-ci`, `verify` and `land` wait** on every writing unit of the pull
  request directly below it.
- **A reading unit never waits on the stack.**

`yarn workspace @tooling/agents pr-managing:overlap <numbers>` prints, for each stacked pair, the
files they share.

### Another Author's Pull Request

- **Another author's pull request takes reading units alone.** The plan lists each writing unit of
  it under `refused`, with the author's login, and nothing waits on a refused unit.
- **`--takeover <number>`, repeatable, names a pull request the developer took over**, and the plan
  schedules its writing units as it does the developer's own.

### A Writing Session Beside a Unit

The plan plans every unit from the pull request's state and holds none back:

- **A writing unit on a pull request another session is writing still starts**, and the plan marks
  it `beside` with the names of those sessions. The orchestrating session then sends each of them
  the checkpoint of [messages.md](messages.md), which asks it to commit and push.
- **A running writing unit that has been silent past its stall limit is marked `stalled`**, which
  the session reads as a unit to look into before it plans again.
- **The plan records the `owned` and `released` events of the ownership**, which the session writes
  to the branch's coordination ledger through `pr-attention check` and `pr-attention release`.
- **A reading unit is never marked**, because a review changes no branch.

## A Writing Unit Goes to a Writer

Every unit that pushes runs in a `pr-writer` agent, launched with worktree isolation, one unit to a
launch and one writer to a pull request at a time. The writer fetches the pull request's branch,
checks its head out detached, does the unit, commits with the repository's hooks running, and pushes
`HEAD` to the branch, leased on the head it started from wherever it rewrote history:

```text
Agent(subagent_type="pr-writer", isolation="worktree",
      prompt="Pull request 101, branch feat/order-export, at head 4f2c1ab9. The unit: fix CI.
              The unit rewrites no history. Push when the unit is done.")
```

The brief names the pull request, its branch, the head the state read printed, the one unit and
whether the unit rewrites history, and says where the push is to be held. A writer is never sent
into another checkout, the pull request's own worktree included, and never to another author's pull
request that no `--takeover` names.

### Reading the Writer's Report

The writer ends with one JSON object, `{ "pullRequest", "head", "pushed", "left" }`, and the session
reads it before anything else runs for that pull request:

- **`head`** is the commit the writer reached, which the release below checks against the remote.
- **`pushed`** says whether the push landed. A rejected push is reported, never retried with force.
- **`left`** lists every item of the unit the writer did not do, every defect it noticed and every
  decision it could not take. Each goes in the report, and a decision is put to the developer.

### Releasing the Writer's Worktree

The session then releases the writer's worktree, naming the worktree path and the scratch branch the
Agent tool's result reported:

```bash
yarn workspace @tooling/agents pr-managing:release-writer --worktree <path> --scratch-branch <name> --branch <branch> --head <sha>
```

The release removes the worktree and its scratch branch only once the remote branch holds the
writer's head. Its exit status says what happened:

| Status | Meaning                                                                            |
| ------ | ---------------------------------------------------------------------------------- |
| 0      | The remote branch holds the head, and the worktree and scratch branch are gone     |
| 1      | The worktree was refused, and nothing was removed                                  |
| 2      | The command line was invalid                                                       |
| 3      | The remote branch does not hold the head, so both are kept and named in the report |

### Bringing the Local Worktree Level

After a release, the session brings the local worktree that holds the pull request's branch level
with the remote, or learns why it stays behind:

```bash
yarn workspace @tooling/agents pr-managing:sync-worktree <branch> --session "$CLAUDE_CODE_SESSION_ID" [--dry-run]
```

The script resets the worktree to its remote branch only where the tree is clean, holds no unpushed
commit and has no live session in it. `--dry-run` prints the decision and changes nothing. Its exit
status says what happened:

| Status | Meaning                                                                       |
| ------ | ----------------------------------------------------------------------------- |
| 0      | The worktree was already level, no worktree holds the branch, or it was reset |
| 1      | The reset failed                                                              |
| 2      | The command line was invalid                                                  |
| 3      | The worktree is left behind, and the lines printed say why                    |

A worktree left behind is named in the report with its reason, and the state read reports it as
behind until the developer brings it level.

## Sessions Under the `sessions` Mode

A unit runs in a background session only where the mode is `sessions`, which `--parallel sessions`
or the review config's `parallel.mode` names. No other mode starts a session, and the plan's `auto`
never chooses one.

- **Start the session through `.claude/skills/sessions-starting-background/SKILL.md`**, from the
  checkout root, named `pr-<number>-<operation>`, with the unit's instruction as its prompt.
- **Start a review unit's session in a detached worktree at the pull request's pushed head**,
  through _Starting a Session in Another Checkout_ in that skill's step 3, and never in the worktree
  of the pull request's branch, so a review session never takes part in the branch's own work.
- **Close the session once its unit finishes**, by the name it was started under:

  ```bash
  yarn workspace @tooling/agents pr-managing:close-session --name pr-<number>-<operation>
  ```

- **The close resolves the session's short id from `claude agents --json --all`, runs `claude stop`
  only where the session is still live, and then runs `claude rm`.**
- **A removal Claude Code refuses over unpushed commits is reported**, with the command's output,
  and the session is left stopped. The command exits 1 on any failure.

## The Status File and the Status Line

The session records each event on its status board, one file per orchestrating session in the main
checkout's gitignored store, under `statusline/pull-requests/` beside the pending-decision count:

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <number> [--issue <number>] [--title <title>] --operation <operation> --step <step> \
  [--queue <position>] [--writer <name>] --event "<text>"
```

- **Record every event**: a unit queued, started, reaching a step or finishing.
- **Give the line `record` prints as one status line in the reply, one line per event.**
- **Never wait**: a status line never pauses the work, and the session never waits for the developer
  to read it.
- **Omit `--queue` once the unit runs, and `--writer` where no writer works on it.** `--title` is
  kept from the last record where it is omitted.
- **`drop` removes a pull request from the board**, and `show` prints every pull request's line.

The step is one of its operation's steps, in order:

<!-- <--- DEMO ONLY ---> implement: an issue-implementing unit (the `implement` row), for unattended runs -->

| Operation   | Steps                                                |
| ----------- | ---------------------------------------------------- |
| `address`   | `queued`, `triaging`, `fixing`, `replying`, `done`   |
| `fix-ci`    | `queued`, `diagnosing`, `fixing`, `watching`, `done` |
| `implement` | `queued`, `reading`, `writing`, `pushing`, `done`    |
| `land`      | `queued`, `settling`, `watching`, `merging`, `done`  |
| `rebase`    | `queued`, `rebasing`, `resolving`, `pushing`, `done` |
| `re-review` | `queued`, `preparing`, `reading`, `posting`, `done`  |
| `review`    | `queued`, `preparing`, `reading`, `posting`, `done`  |
| `verify`    | `queued`, `planning`, `checking`, `fixing`, `done`   |

<!-- <--- DEMO ONLY ---> implement: an issue-implementing unit, for unattended runs -->
An `implement` unit is an issue's, and `pr-managing:plan` refuses one: the `issues-implementing`
skill starts it, keyed on the board by the issue's number until its draft pull request opens.
