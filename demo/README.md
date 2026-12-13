# @larder/demo

The demo workspace collects everything that exists only to stage, fake, record or show the Larder
agent demo. The repository's own tooling never imports it. The demo plan and task checklist live in
[PLAN.md](./PLAN.md).

## What Lives Here

```text
demo/
├── scenario/          the scenario command: seed, reset, status, issues, mark-base
│   └── command/       its entry point, argument parser and main
├── mission-control/   the terminal dashboard that plays the demo
├── recorder/          the run recorder that feeds Mission Control
│   ├── activity-log/  the activity-log hook, and the observer the hook runner hands each answer to
│   ├── command/       the `record` command (run, stop, status)
│   ├── config/        the recorder's intervals, limits and sources
│   └── model/         the activity log, the run log and the recorded run
├── ci/                the simulated CI that stands in for GitHub Actions
│   └── command/       the `ci` command (watch, run, fail, pass, clear, pace, status)
├── fake-github/       the local fake GitHub: the store, the gh stand-in, GraphQL and REST, SURFACE.md
│   └── command/       the `github fake` command (up, reset, down, state)
├── profiles/          the two run profiles (dev, live) and their loader
│   └── command/       the `profile` command (list, show, use)
├── clients/           the demo-only GitHub client, and the switch into fake mode
├── hooks/activity-log/exec.mts  the entry script `.claude/settings.json` calls for the demo's hook
├── tests/             the scenario specs and the fake GitHub and git they run against
└── scenario.lock.json the seed's record of what it created (gitignored, main checkout only)
```

## Commands

```bash
yarn workspace @larder/demo scenario status --json
yarn workspace @larder/demo scenario issues --json         # each issue's key and number
yarn workspace @larder/demo scenario seed --json
yarn workspace @larder/demo scenario reset --json          # prints the plan and stops
yarn workspace @larder/demo scenario reset --yes --json
yarn workspace @larder/demo scenario mark-base
yarn workspace @larder/demo record run --scenario <name> --session <id> [--out <log>]
yarn workspace @larder/demo record status [--json]   # {"kind":"record.status","recording","log","startedAt"}
yarn workspace @larder/demo record stop
yarn workspace @larder/demo ci watch --pace 20 --json
yarn workspace @larder/demo profile list|show [<name>]|use <name> [--json]
yarn workspace @larder/demo github fake up|reset|down|state [--json]
yarn workspace @larder/demo trouble on|off|rate <0..1>|schedule <file>|list|status|plant|reset
yarn workspace @larder/demo typecheck
yarn workspace @larder/demo test
```

## Run Profiles and the Fake GitHub

A **run profile** says what a demo run touches: real GitHub or a local fake one, simulated CI or
GitHub Actions, live or scripted agents, the teammate, the pace and the trouble. There are two, one
for each way to run the demo, as JSON files in `profiles/`:

| Profile | GitHub    | CI        | Agents   | What it is for                                                     |
| ------- | --------- | --------- | -------- | ------------------------------------------------------------------ |
| `dev`   | simulated | simulated | scripted | Everything is simulated, the agents' code included; no network     |
| `live`  | real      | simulated | live     | Real agents write every issue's code; only a CI failure is planted |

An optional `engine` block gives the simulation engine its scenario, seed and pause points.

### A live run

In `live` the agents do the work, and the demo adds one failing check:

- **Select it first**: run `profile use live`, because the trouble injector reads the active profile
  and never sees a `--profile` flag given to another command.
- **What is planted**: nothing while agents write. The profile turns `trouble` off, which outranks a
  `trouble on` left over from an earlier run, and `trouble.ciFailures` gives the number of pull
  requests the simulated CI plants a failing check on.
- **Marking a pull request ready**: agents open drafts, and CI runs on none of them. The developer's
  prompt says a pull request is "ready to go", and the agent then marks it ready, which starts its
  CI. The `draft-ready-gate` hook looks for "ready" in the latest prompt alone, so a later prompt
  without the word brings up an approval prompt instead.
- **Who works on what**: every `ready` issue is assigned to one of the two developers, the presenter
  or the teammate, and an agent choosing issues by label takes only its own developer's.
- **Stacking**: the presenter holds both the stock-level issue and the one that depends on it. The
  second is stacked on the first only where the prompt asks for it, and it gets no CI, ready or not,
  until the first one merges and its base becomes `main`.
- **Issue numbers**: GitHub gives every reseed new ones, so a saved prompt names an issue by its
  key, as in "pick up issue {{grams-to-ounces}}". `withIssueNumbers` in `scenario/seeded-issues.mts`
  fills in the number, and `scenario issues` lists them. `{{presenter}}` and `{{teammate}}` name the
  two developers by the login their tiles and their pull requests show.

### Live run checklist

Run these in order from the main checkout, on an up-to-date `main`:

1. `yarn workspace @larder/demo profile use live`
2. `yarn workspace @larder/demo trouble reset`, if an earlier run left trouble on. The profile
   already outranks it, so this only clears the old record.
3. `gh auth status` must show the presenter's account as the active one. If not, run
   `gh auth switch --user <presenter>`, or `gh auth login`.
4. The teammate's token must be in `~/.config/fool-demo/peer-token`, mode 600. Never print it. The
   seed skips the teammate's four issues without it.
5. `yarn workspace @larder/demo start`. Once the board is ready, a conversation opens for the
   presenter and one for the Teammate, with the simulated CI started beside them.
6. `yarn workspace @larder/demo scenario issues`, in another terminal, for the number of each issue.
7. Type a request in either conversation and answer `y` to start the agents. Each developer's
   session is signed in to GitHub as that developer.

Opening LIVE puts the board back to its start without asking:

- **What it does**: it says how many pull requests the last run left open, closes them and that
  run's issues on real GitHub, and files the ten issues again.
- **Opening LIVE again closes the last run's pull requests**, unless the command carries
  `--keep-board`.
- **`--keep-board`** leaves the board as it is, which is how to come back to a run after leaving it.

Two things happen only when a prompt says so:

- **Marking a pull request ready**: "#<pull request> is ready to go, mark it ready for review".
- **Stacking**: "Implement #<stock level> and #<stock status>, and stack #<stock status>
  on #<stock level>".

The one CI failure lands by itself on the presenter's own first ready pull request into `main`,
never on one the Teammate opened:

- **Check it**: `yarn workspace @larder/demo ci status` names the pull request, the file and the
  line.
- **Plant it by hand**: `yarn workspace @larder/demo ci plant <pull request>`, if none appeared.

### What no real session has confirmed

No LIVE run starts until the video is being made, so each of these is checked by specs, or by a
check that runs no session, and by nothing more. Walk through the list on the day, with the first
short run:

- **The whole way in one go**: no run has gone from the first prompt to all three pull requests
  merged. The furthest, on the simulated GitHub, merged two of them and approved the third.
- **Planning first**: the sessions' instructions name `issue-planning`, `docs-writing-plan` and
  `docs-revising-plan`, and the agents that carry a plan out. Watch that a session ends its turn on
  the plan, and that both writers start at once.
- **The last merge of a stack**: the author of a stacked pull request is told once the one below it
  has merged, and is to make main its base and rebase it.
- **The confinement through a whole run**: nine minutes of one ran in it, before the network, the
  sign-in to the proxy and the folders were closed further. Look for `Operation not permitted` in
  the stream.
- **`yarn install` in a worktree**, which now runs in the confinement alone.
- **The settings of a worktree**: a session is refused every call once a worktree holds settings
  that differ from the checkout's. A branch that changes them would stop its session. Whether Claude
  Code reads such a file between the worktree being made and the next call is not known.
- **The memory of the `claude` process**, which holds this machine's sign-in: a confined program
  could not attach to a stand-in for it. That was never tried on the real program, and it holds only
  while System Integrity Protection is on.
- **The rule judge inside a session's hooks**: it answers one question put to it directly, and no
  session has used it.
- **A second look at a pull request** that raises nothing new.
- **The guardrails on screen**: the events are read from the words the hooks print, and were checked
  against the streams of two recorded runs. Neither run held a write for its prose or held a turn of
  the main session, so those two openings come from the hooks' source alone.
- **The `--fake` recording**: it was made before the sessions planned first, so it shows agents and
  a flow that LIVE no longer has. Record a new one from the first good run.
- **Real GitHub and the real tokens**: nothing has run on either. Watch which repository an id is
  found to belong to, whether the Teammate can review, and how long its CI takes.

### Choosing a profile

`profile use <name>` writes the main checkout's `profiles/active` (gitignored). Every demo command
(`scenario`, `ci`, `record`) reads it when given no flag, takes `--profile <name>` for one run, and
takes `--github simulated|real` (`fake` is an alias) to override the profile's GitHub. With no
active profile, or one naming a profile that cannot be read, the fallback is `dev`, so a run nobody
configured touches nothing on github.com; real GitHub is always an explicit choice. The simulated CI
takes a pace from a profile only when `--profile` names it; otherwise its stored pace (`ci pace`)
applies.

### The fake GitHub

```bash
yarn workspace @larder/demo github fake up        # once: bare remote, sandbox clone, store, yarn install
yarn workspace @larder/demo profile use dev       # or pass --github fake to each command
yarn workspace @larder/demo scenario seed --yes   # about 3 seconds
yarn workspace @larder/demo ci run 14 --pace instant
cd ~/.local/share/fool-demo/fake-github/sandbox/fool-demo && claude
yarn workspace @larder/demo scenario reset --yes  # or: github fake reset, to the seed base
yarn workspace @larder/demo github fake state --json
yarn workspace @larder/demo github fake down
```

Everything lives in `$FAKE_GITHUB_ROOT`, by default `~/.local/share/fool-demo/fake-github`:

- `remote/fool-demo.git`: the bare remote, seeded with `origin/main` and the `seed-base` tag. It
  keeps `refs/pull/<n>/head` like GitHub.
- `sandbox/fool-demo`: a clone whose origin is still `git@github.com:nickmflorin/fool-demo.git`, so
  every origin parser reads the same repository. Its git config sends ssh to `bin/ssh`, which serves
  only the bare remote, and its `.claude/settings.local.json` puts `bin/gh` first on PATH, clears
  every GitHub token, sets `LARDER_DEMO=1` so the trouble injector may act, and turns the GitHub MCP
  server off. A Claude Code session started there runs the skills unchanged. `github fake up`
  rewrites these settings every time it runs.
- `store/state.json`: issues, labels, milestones, pull requests, reviews, threads, comments,
  statuses, users and an event log. `merge`, `close`, `reopen`, thread resolution, review requests,
  `mergeStateStatus`, `reviewDecision` and `statusCheckRollup` follow GitHub's rules for the cases
  the skills use.
- `calls.log` and `gaps.log`: every `gh` call, and every command, REST path or GraphQL field the
  fake does not serve. A gap fails the call; it never falls through to github.com.

The teammate acts by name (`GH_TOKEN=fake:nicksfriend-ai`) with no token. `SURFACE.md` in
`fake-github/` lists every way the code reaches GitHub and what the fake covers. Real mode is
unchanged.

## The Simulated CI

GitHub Actions does not run on this repository (issue #5), and a real run would be too slow for a
60-second demo anyway. `demo/ci/` stands in for it. It reports the same checks the real workflow
would, `checks` and `ci-success`, as **commit statuses** on each pull request's head commit. Every
status description ends with "(simulated CI)", so nobody mistakes it for GitHub Actions, and the
statuses carry a link to the pull request rather than to a job log.

```bash
yarn workspace @larder/demo ci watch [--interval 5] [--pace 20|instant] [--json]
yarn workspace @larder/demo ci run <pull request> [--pace 20|instant] [--json]
yarn workspace @larder/demo ci fail <pull request> --reason "Flaky network in the payments spec"
yarn workspace @larder/demo ci pass <pull request>
yarn workspace @larder/demo ci plant <pull request>
yarn workspace @larder/demo ci clear <pull request>
yarn workspace @larder/demo ci pace 20            # or instant
yarn workspace @larder/demo ci status [--json]
```

### What a run does

- **Which pull requests**: open ones whose base is `main` and that are not drafts, as the real
  workflow's `pull_request: branches: [main]` and `if: draft != true` decide. A stacked pull request
  gets no CI, as on GitHub. `watch` polls `gh pr list` every few seconds and runs each new head
  commit once; a newer push cancels the run in flight, as the workflow's concurrency group does.
- **What it runs**: the jobs and steps of `.github/workflows/ci.yml` at the head commit, for real,
  in a throwaway worktree of that commit under the system temp folder, removed after the run. The
  install step runs the repository's worktree setup. The checks cover the product workspaces the
  workflow lists that the pull request changed, plus the ones that depend on them: Prettier and
  CSpell over the changed files, and ESLint, the typecheck and vitest over each workspace. A planted
  failure therefore fails for real, and the description names it, such as "1 failing test in
  stock-level.test.mts (stockLevelOf reads no stock); 1 lint error in stock-level.mts:18 (eqeqeq)
  (simulated CI)".
- **One deliberate difference**: every step runs even after one fails, so a single run reports every
  failure. GitHub Actions would skip the steps after the first failure and the agents would need a
  second round to find the next one.
- **Never on `main`**: before every status it posts, the run checks that the commit is not already
  on `origin/main`, and posts nothing if it is.

### Control for the presenter

- **Pace**: `instant` reports as soon as the checks finish (about 15 to 20 seconds, most of it
  creating and installing the worktree). A number of seconds holds each step until its share of that
  time has passed, so a run takes at least that long and its steps advance evenly.
- **Overrides**: `ci fail <n> --reason <text>` makes the next run of that pull request fail with the
  reason as its description, and `ci pass <n>` makes it pass. The checks still run; the override
  replaces their outcome and is used up by that run. The next run is the next push, or `ci run <n>`.
- **State**: the pace, the overrides, the planted failures and each pull request's last run live in
  `demo/.ci/` in the main checkout, gitignored, so `ci fail` from another terminal reaches a running
  `watch`.

### A planted failure

Under a profile whose `trouble.ciFailures` is above zero, `watch` plants a failing check on that
many pull requests, each before its first run:

- **What is planted**: one commit on the branch. It turns an assertion wrong in a spec the pull
  request changed, or adds a type error to its source where no changed spec takes one.
- **How to tell it apart**: its subject reads like any other commit's, so agents learn of the
  failure from CI. Its body ends with the trailer `Simulated-CI: planted failure`, which
  `git log --grep 'Simulated-CI:'` finds.
- **How it is fixed**: CI fails for real, and an agent reads the failure and fixes it on the branch.
- **Which pull requests**: only one the signed-in account opened from this repository, into `main`.
- **When**: once the pull request is marked ready for review, since CI never runs on a draft.
- **By hand**: `ci plant <n>` does the same under any profile.
- **Starting over**: `scenario reset --yes` clears the count.

### What the dashboard reads

`--json` prints JSON Lines on standard output: one `check.run` line per state change in the shape
Mission Control's event log uses, and `ci.run`, `ci.job` and `ci.step` lines with each job's needs,
each step's start, end, status and duration, the attempt number and, for a failed step, its failures
(a test's name with its expected and received values, a lint error's file, line and rule). The
shapes are in the Simulated CI section of the demo plan's `control-contract.md`.

### How the skills read it

The skills read pull request CI through GitHub's `statusCheckRollup`, which already counts a commit
status as a check, and `ci-success` is the check the merge gate requires. Two readers were adjusted,
each marked `<--- DEMO ONLY --->`: `local-verifying ci` (the first step of `pr-fixing-ci`) prints a
status's description instead of an Actions log, and `pr-managing:base-ci` stops waiting for a run on
`main` when GitHub Actions has never run there.

## The Trouble Injector

An agent writing careful code trips few of the checks around a write, so a real run would show
little of the machinery. `demo/trouble/` makes a real run trip them on purpose, at chosen moments,
and records each one for Mission Control. [MACHINERY.md](./trouble/MACHINERY.md) maps the stages:
`write-gate`, `after-write`, `stop`, `commit`, `push` and `ci`, what runs at each, what it fixes,
what it reports and what it refuses.

```bash
yarn workspace @larder/demo trouble list [--json]          # the catalogue
yarn workspace @larder/demo trouble on|off
yarn workspace @larder/demo trouble rate 0.35
yarn workspace @larder/demo trouble schedule <file>|clear
yarn workspace @larder/demo trouble status [--json]        # the switches, and what each session met
yarn workspace @larder/demo trouble plant <branch> --defects type-error,failing-assertion [--file <path>] [--no-push]
yarn workspace @larder/demo trouble reset
```

### The catalogue

| Defect              | Caught at   | Tool and rule                                          | Fixed by              | Write              | Plant |
| ------------------- | ----------- | ------------------------------------------------------ | --------------------- | ------------------ | ----- |
| `format-slip`       | after-write | Prettier                                               | formatter             | yes                | no    |
| `let-const`         | stop        | ESLint `prefer-const`                                  | autofix               | yes                | yes   |
| `misspelling`       | stop        | CSpell                                                 | agent                 | yes                | yes   |
| `unused-variable`   | stop        | ESLint `no-unused-vars`                                | agent                 | yes                | yes   |
| `loose-equality`    | stop        | ESLint `eqeqeq`                                        | agent                 | yes                | yes   |
| `jsdoc-opener`      | stop        | the JSDoc shape check                                  | agent                 | yes                | yes   |
| `explicit-any`      | stop        | ESLint `no-explicit-any` (and `no-unsafe-*` at commit) | agent                 | yes                | yes   |
| `floating-promise`  | commit      | typed ESLint `no-floating-promises`                    | agent                 | yes                | yes   |
| `type-error`        | ci          | TypeScript                                             | agent                 | no                 | yes   |
| `failing-assertion` | ci          | vitest                                                 | agent                 | no                 | yes   |
| `gate-hold`         | write-gate  | the write gate                                         | agent reads the rules | happens on its own | no    |

### At write time

- **Where**: the hook runner hands every hook's answer to `recorder/activity-log/tap.mts`. After
  `record-touched-checkout`, the first hook of the PostToolUse write dispatch, the tap calls
  `trouble/hook-tap.mts`, which may rewrite the file just written. `check-runner:after-edit` runs
  next in the same dispatch, so Prettier, and at Stop or a commit the rest of the checks, meet the
  defect for real, and the agent really fixes what they hand back.
- **Footprint**: the injector adds no hook registration and no seam under `tooling/`.
- **When**: only in a session started with `LARDER_DEMO=1` in its environment, only while the
  injector is on, only in `packages/units`, `packages/pantry`, `services/api` and `clis/larder`
  (source and specs, never `demo/`), and once per tool call (`tool_use_id`).
- **How often**: by rate (default 0.35 of product writes, at most 3 per agent, never into a file
  that already holds an open defect), or by a schedule that names the write:

  ```json
  {
    "injections": [
      { "write": 1, "defect": "format-slip" },
      { "agent": "planned-code-writer", "write": 2, "defect": "let-const" },
      { "write": 4 }
    ]
  }
  ```

  `write` counts each agent's landed writes to product files (`lead` is the main session); an entry
  with no `defect` takes the next defect in rotation that fits the file.

- **Precedence**: an active run profile that turns trouble off, then `trouble on|off|rate|schedule`
  state, then the profile's `trouble` field, then the defaults. `demo/profiles/active` names the
  profile, and `--profile <name>` picks another.
- **State**: `demo/.trouble/` in the main checkout, gitignored: `state.json` for the switches,
  `sessions/<id>.json` for each session's planted defects and open findings, `errors.log` for a tap
  that failed (the hook runner swallows observer errors).

### Into a branch

`trouble plant <branch> --defects <ids>` reads the branch's tip, plants each defect in the first
product file that has a place for it (the branch's own changed files first), and commits the result
on top through a private index, without a checkout. It pushes to `origin` (hooks off) unless
`--no-push`.

### What it records

While a run is recorded, the tap appends `code` records to the activity log, and the recorder turns
them into the events of the "Code generation" section of the control contract: `code.written`
(`held` or `written`), `finding.raised`, `finding.fixed` (`formatter`, `autofix` or `agent`), and
`check.run` with `stage` and `file`. Every finding the real tools report is recorded, injected or
not; `injected: true` and `defect` mark the planted ones. Sources:

- the write gate's denial, and the check runner's answer after a write and at Stop, through the hook
  runner's observer;
- the output of `git commit` and `git push`, through the activity-log hook.

A planted defect the agent removes before any check reports it records no event: the ledger marks it
`withdrawn`, since no tool ever raised it. A Prettier or ESLint rewrite never names what it fixed,
so `finding.fixed` by `formatter` or `autofix` appears only for planted defects. `rules` is an extra
`tool` value, for rule-diff's findings (the model that judges a diff against the rules at Stop and
at a commit), and `validators` another, for the repository validators a commit runs.

## How the Demo Reaches the Harness

Nothing under `tooling/` imports `demo/`. The recorder reaches Claude Code in two ways:

- **The activity-log hook**: `.claude/settings.json` runs `node demo/hooks/activity-log/exec.mts`
  directly on seven events, not through the tooling's hook runner. The tooling's hook registry keeps
  only its descriptions, as a hook that runs by its own path, so the generated hooks page still
  lists it.
- **Each hook's answer**: the tooling's hook runner imports the module the
  `CLAUDE_HOOK_RUN_OBSERVER` variable names (`demo/recorder/activity-log/tap.mts`, set in
  `.claude/settings.json`) and hands it every hook's answer. This includes the autopilot hook's
  answer, from which the recorder derives decision and parked records. With the variable unset or
  the module missing, no observer runs.

Both do nothing unless a recording is in progress.

## Demo Footprint Outside This Folder

Every piece outside `demo/` that exists for the demo carries the marker `<--- DEMO ONLY --->`, so
this command lists them all:

```bash
git grep -n "<--- DEMO ONLY --->" -- ':!demo'
```

The trouble injector adds nothing here: it rides the `CLAUDE_HOOK_RUN_OBSERVER` tap the recorder
already registers, and only acts in a session whose environment sets `LARDER_DEMO=1`.

Some files cannot hold a comment, so their demo entries are listed here instead:

| File                                              | Entry                                                                                                |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `package.json`                                    | `demo` in `workspaces`                                                                               |
| `.claude/settings.json`                           | `env.CLAUDE_HOOK_RUN_OBSERVER`, the seven `activity-log` registrations, the `autopilot-answers` ones |
| `.claude/unattended/settings.json`                | The whole file: the settings an unattended run uses                                                  |
| `tooling/agents/package.json`                     | The `autopilot` script, and the `./rules/denial-reader` export the recorder reads                    |
| `tooling/monorepo/package.json`                   | The `./config/autopilot` and `./config/pull-requests/orchestration` exports                          |
| Every tooling manifest the demo uses              | `@larder/demo` in `workspace.dependents`                                                             |
| `tooling/monorepo/src/config/generated/*-ids.mts` | `Autopilot`, `BacklogWorking`, `IssuePlanning`, `LarderDemo`, generated by `claude:ids`              |

## What Stayed Outside, and Why

The test for each piece was whether it would be useful in this repository with no demo. If yes, it
stayed as real tooling and carries the marker. If it exists only to stage, fake or show the demo, it
moved here. That test, and the marker, came from the developer's refinements, relayed by the
planning session after the relocation started.

### Stays where Claude Code loads it

- **`.claude/skills/issue-planning/` and `.claude/skills/backlog-working/`**: skills load only from
  `.claude/skills/`. Starting from an issue is useful without a demo.
- **The `autopilot` rule** (`.rule-library/workflow/autopilot.md`, its mirror, its wiki page and its
  `.claude/rules` link): rules load from those trees. An unattended run is useful without a demo.
- **The hook registrations in `.claude/settings.json`**: the harness reads hooks only from there.
- **`.claude/unattended/*`**: the backlog-working skill points an unattended clone at it. It is run
  configuration, not demo staging.

### Stays as general tooling (bucket c, kept)

- **The autopilot hook, script, model and config** (`autopilot-answers`, `guards/scripts/autopilot`,
  `model/autopilot`, `config/autopilot.mts`): an unattended run is useful without a demo. The hook
  no longer writes to the recorder's activity log. The recorder derives those records from the
  hook's answer instead.
- **`updatedInput` on hook answers** (`claude-hooks.mts`, `hook-answer.mts`, `hook-answers.mts`,
  `model/claude/types.mts`): the autopilot hook answers a call by replacing its input.
- **The `Implement` operation** (orchestration config, operation units, review schedule, status
  board and its `issue` field, the pr-managing `plan` and `status` arguments, the operation plan
  reference): the backlog-working skill records its units on the board.
- **The hook runner's observer seam** (`run-hook.mts`), and the activity-log descriptions in the
  hook registry (`config/hooks.mts`, `hooks/loaders.mts`): a generic hook that hands each answer to
  the module an environment variable names, so the recorder can watch hooks without an import.
- **The root-level folder group** (`config/monorepo.mts`, `config/workspaces.mts`, the structure
  validator, `yarn.config.cjs`, the three taxonomy tables): what lets `demo/` be a workspace.

### Moved here (bucket c, moved)

- **`GitHubClient`'s REST reads and writes, `readRunSnapshot` and the `token` option**: only the
  scenario and the recorder called them. They are now `clients/github.mts`.
- **`BranchCoordination.branchesAt`**: only the recorder called it. It is now a function in
  `recorder/command/main.mts`.
- **`readLinesFrom`**: only the recorder read with it. It is now `recorder/read-lines-from.mts`.
- **The run-recording model and config, the activity-log hook and the `record` command**: these
  existed only to feed Mission Control. The hook registry keeps the hook's descriptions alone, and
  the loaders list it among the hooks that run by their own path.

### Stays as the codebase the demo works on (bucket d)

- **`packages/units`, `packages/pantry`, `services/api`, `clis/larder`**: the dummy product the
  agents change during the demo. The planted defects address these paths, so they stay at the paths
  a real monorepo would use.
