# fool-demo

This repository is a working demo of a team of AI agents doing a software team's routine work. The
agents pick up issues, write the change, open pull requests, review their own work and a teammate's,
fix failing checks, rebase through conflicts and merge, with nobody at the keyboard. A library of
written rules and a set of automatic guardrails keep that work safe and consistent.

The workflow system is real: it was taken from a production monorepo with the company's product
removed. In its place is a small made-up product, **Larder**, a pantry tracker, so the agents have
real code to work on.

## See It in 60 Seconds

The planned final commands, once the `demo/` workspace lands on `main`:

```bash
yarn install
yarn workspace @larder/demo start
```

`start` opens Mission Control, the terminal control room. Use a dark terminal of at least 150
columns by 43 rows (it draws down to 118 by 35).

| Screen      | Key           | Does                                                            |
| ----------- | ------------- | --------------------------------------------------------------- |
| Home        | `s`           | Seed the demo on GitHub, as a checklist that fills in           |
| Home        | `r`           | Reset the demo: shows what it removes, then waits for `y`       |
| Home        | `d`           | Run the demo                                                    |
| Home        | `q`           | Quit                                                            |
| During a run | `space`      | Pause and resume                                                |
| During a run | `←` `→`      | Seek five seconds back or forward                               |
| During a run | `1` to `9`   | Set the speed (`1` is the 55-second show)                       |
| During a run | `tab`        | Switch between the flow map and the table view                  |
| During a run | `↑` `↓` `⏎`  | Pick one agent and zoom in on it; `esc` closes the zoom         |
| During a run | `q`          | Back to Home                                                    |

### What touches GitHub and what does not

| Action                 | Touches GitHub | What it is                                                                                  |
| ---------------------- | -------------- | ------------------------------------------------------------------------------------------- |
| `d`, run the demo      | No             | A replay of an event log as a 55-second time-lapse. Nothing reaches the network             |
| `s`, seed              | Yes            | Creates the fake issues, branches, pull requests and review comments                        |
| `r`, reset             | Yes            | Closes and deletes what seed created and moves `main` back                                  |

The header of every run says what is playing: `SIMULATED RUN` for a scripted scenario, or
`TIME-LAPSE OF A RECORDED RUN` for a log recorded from a real run on this repository.

### The scenario commands

Mission Control runs these for you. They can also be run directly:

```bash
yarn workspace @larder/demo scenario status        # what is on GitHub now; changes nothing
yarn workspace @larder/demo scenario seed          # create the scenario; refuses if already seeded
yarn workspace @larder/demo scenario reset         # print what reset would remove, and stop
yarn workspace @larder/demo scenario reset --yes   # do it
yarn workspace @larder/demo scenario mark-base     # move the seed-base tag to the current main
yarn workspace @larder/demo scenario peer-respond  # push the teammate's prepared fix after review
```

- **`seed`** creates the labels, issues, branches, pull requests and review comments of the
  scenario, and records the numbers GitHub assigned in `scenario.lock.json` (gitignored). The
  scenario includes issues marked ready and one marked `needs-design`, pull requests from a teammate,
  your own pull requests with one failing CI and one stacked on another, and review comments waiting
  to be answered.
- **`reset --yes`** closes every open pull request and issue, deletes every branch but `main`, moves
  `main` back to the `seed-base` tag, and clears local run state. No command deletes the repository.
- **`mark-base`** is for maintenance after build work merges, never during a demo.
- **`peer-respond`** waits for a review requesting changes on the teammate's "expiry window" pull
  request, then pushes the prepared fix as the teammate and replies on the threads.

### Requirements

- Node 24.15 or later
- Yarn 4 (the repository pins its version in `package.json`)
- The `gh` CLI, signed in to an account with write access to this repository
- For the teammate's pull requests: a second GitHub account's personal access token in
  `~/.config/fool-demo/peer-token` (mode 600). It lives outside the repository and is never
  committed. Without it, seed creates everything else and reports the teammate's items as skipped.

## What You Are Watching

A run is a whole working session of the agent fleet, compressed to 55 seconds and ending on a
summary.

- **The flow map.** Eight stations from left to right: Issues, Implement, Draft, Review, Fix, CI,
  Rebase, Merged. Each agent is a dot that travels between them. Pull requests are tokens: red while
  their tests fail, a spark when two collide, a burst when one merges.
- **The system at work.** The largest panel. It narrates what the system does around the agents: an
  agent blocked from writing a file until it has read the rules for it, checks running and what they
  found, repairs made with nobody asking, guardrails refusing an unsafe action, rebases and
  conflicts.
- **The agent stream.** Every working agent, what it is working on, the line it is saying, its
  latest action and a progress bar.
- **The counters.** Rules read, context tokens, tool calls, hooks fired, guardrail stops, agents
  working and pull requests merged.
- **The team panel.** One row per developer, with what their agents are doing and how much the
  person actually typed.
- **The summary.** Pull requests merged, issues closed, reviews, fixes, guardrail stops, agents
  launched, how long the real run took, and how many times a person stepped in.

### The everyday trouble built in

The scenario plants the problems a real team meets every week, so each one happens on every run:

| Trouble                                         | What happens on screen                                        |
| ----------------------------------------------- | ------------------------------------------------------------- |
| Two of your pull requests edit the same function | A conflict, a rebase, a resolver agent, then the merge       |
| A pull request falls behind `main`              | An automatic rebase and a safe force push                     |
| A pull request stacked on another               | The child moves onto its parent the moment the parent changes |
| Failing CI                                      | A red check, a fix commit, green                              |
| A teammate's pull request with real bugs        | A review with findings and "changes requested"               |
| The teammate pushes a fix                       | A re-review that flips to approve                             |
| Review comments waiting on your pull request    | Each answered "fixed in" a commit and resolved                |
| A review comment that is wrong                  | A reasoned decline                                            |
| A design disagreement                           | Changes requested, and the pull request left open on purpose  |
| An agent tries something unsafe                 | A guardrail refuses it, and the counter goes up               |
| Work that is not ready                          | The issue marked `needs-design` is left alone                 |

## How It Works

### The parts

| Part             | Where                                                    | What it does                                                                                     |
| ---------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Rule library     | `.rule-library/` (329 files), mirrored in `.github/instructions/` for Copilot | The written conventions: how code, tests, docs, commits and reviews are done                     |
| Hooks            | Registered in `.claude/settings.json` (43 registrations), code in `tooling/agents/src` | Guardrails that run on every agent action and can refuse it, hold it or add advice               |
| Agents           | `.claude/agents/` (28)                                   | Specialists with one job each: writing code, writing tests, reviewing, resolving conflicts       |
| Skills           | `.claude/skills/` (61)                                   | Whole workflows an agent follows step by step, such as reviewing or landing a pull request       |
| Tooling          | `tooling/`                                               | The code behind the rules, hooks and checks: the rule builder, validators, git and GitHub runners |

Two mechanisms do most of the safety work:

- **The write gate.** Before an agent may write a file, it must read the rules that govern that
  file. The first write is refused with the list of rules to read; once they are read, the write
  goes through.
- **Guardrails.** Hooks refuse unsafe actions outright, such as committing or pushing to `main`, or
  a force push that does not pin the exact commit it expects to replace.

### A pull request's life

| Step           | What happens                                                             | Skill or agent                               |
| -------------- | ------------------------------------------------------------------------ | -------------------------------------------- |
| Issue          | The backlog is read and ready issues are picked up                       | `backlog-working`, `issues-implementing`     |
| Implement      | The change is written on its own branch                                  | `issue-implementer`, `planned-code-writer`, `test-writer` |
| Draft          | A draft pull request is opened and linked to its issue                   | `issues-implementing`                        |
| Self-review    | The author's own change is reviewed and the findings fixed               | `pr-self-reviewing`, `pr-reviewer`           |
| Peer review    | A teammate's pull request is reviewed and findings posted                | `pr-reviewing`, `pr-peer-reviewing`          |
| Fix            | Review feedback is answered: fixed, or declined with a reason            | `pr-addressing`, `code-fixer`                |
| CI             | Failing checks are read and fixed until green                            | `pr-watching-ci`, `pr-fixing-ci`             |
| Rebase         | The branch is brought up to date, conflicts resolved                     | `pr-rebasing`, `conflict-resolver`           |
| Merge          | The pull request merges once every check and review is clear             | `pr-landing`, `pr-merging`                   |

`pr-managing` runs this across many pull requests at once, handing each one's work to a `pr-writer`
agent in its own isolated checkout.

## Repository Layout

| Folder              | What it holds                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/units`    | `@larder/units`: quantities and money                                                                      |
| `packages/pantry`   | `@larder/pantry`: pantry items, stock changes, reorder and expiry logic                                    |
| `packages/node-library` | `@larder/node-lib`: the Node library the command-line tool and the tooling share                       |
| `services/api`      | `api`: a small HTTP service for the pantry                                                                 |
| `clis/larder`       | `larder`: a command-line tool for a JSON pantry file                                                       |
| `demo/`             | `@larder/demo`: the scenario scripts, the run recorder, fixtures, fake clients and Mission Control |
| `tooling/`          | The `@tooling/*` workspaces behind the rules, hooks and checks                                             |
| `.rule-library/`    | The rule library                                                                                           |
| `.claude/`          | The agents, skills, hook registrations and rule links                                                      |
| `.github/`          | CI workflows and the Copilot mirror of the rules                                                           |
| `docs/`             | The wiki and dated design records                                                                          |

Two defects are planted in the Larder code on purpose, for the agents to find and fix: a low-stock
check in `packages/pantry` that misses the exact threshold, and an order total in `packages/units`
that rounds each line before summing.

Everything that exists only for the demo belongs in `demo/`. Where demo-only code has to sit
elsewhere, it carries the marker comment `<--- DEMO ONLY --->`, so it can be found and removed:

```bash
git grep -n "<--- DEMO ONLY --->"
```

## Running the Real Workflow by Hand

The demo replays a run, but the workflow itself is live. Start Claude Code at the repository root
and invoke a skill:

```bash
claude
```

```text
/issues-implementing     implement the ready issues
/pr-managing             drive several open pull requests at once
/pr-reviewing <number>   review one pull request
/pr-landing <number>     take one pull request through to merged
```

Every hook and rule applies, so the agents work under the same guardrails the demo shows. Agents
act as whichever account the `gh` CLI is signed in to.

## The Product's Own Tests

Every Larder workspace is TypeScript that Node runs from source, with tests on vitest:

```bash
yarn workspace @larder/units test
yarn workspace @larder/pantry test
yarn workspace api test
yarn workspace larder test
yarn workspace @larder/pantry typecheck
```

Start the API (port 4310 unless `PORT` names another) or run the command-line tool:

```bash
yarn workspace api start
node clis/larder/src/cli/exec.mts list --low
```
