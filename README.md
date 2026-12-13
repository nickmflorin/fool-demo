# fool-demo

This repository is a working demo of a team of AI agents doing a software team's routine work. The
agents pick up issues, write the change, open pull requests, review their own work and a teammate's,
fix failing checks, rebase through conflicts and merge, from a few typed requests. A library of
written rules and a set of automatic guardrails keep that work safe and consistent.

The workflow system is real. This is a trimmed, adapted copy of it, placed in a made-up codebase:
**Larder**, a small pantry tracker, gives the agents real code to work on.

## See It in 60 Seconds

```bash
yarn install
yarn workspace @larder/demo start
```

`start` opens Mission Control, the terminal control room, on two conversations: one for each of two
developers working with Claude. Type a request as either of them, answer `y` when Claude asks to
start, and the panels show the work it sets off. Use a full-screen dark terminal, about 220 columns
by 64 rows.

To watch rehearsed requests instead of writing your own, add `--preset 1` or `--preset 2`. Any key
then types the next one.

| Key         | Does                                                            |
| ----------- | --------------------------------------------------------------- |
| `⏎`         | Send what you typed, as the developer in focus                  |
| `y` `a` `n` | Answer a question from Claude: yes, always or no                |
| `←` `→`     | Switch developer, while the input is empty                      |
| `tab`       | Flip between the conversations and the panels                   |
| `space`     | Pause and play, in the panels                                   |
| `m`         | The menu: new conversations, seed, reset, DEV or LIVE, and quit |
| `?`         | Every key that works on the current screen                      |

### DEV and LIVE

The menu's `d` switches between the two modes, and the header of every screen names the one in use:

| Mode | Header           | What runs                                                                            |
| ---- | ---------------- | ------------------------------------------------------------------------------------ |
| DEV  | SIMULATED GITHUB | A simulation, the agents' code included. Nothing reaches GitHub. This is the default |
| LIVE | REAL GITHUB      | Real Claude sessions write the code and open real pull requests on this repository   |

Both use a simulated CI in place of GitHub Actions. In LIVE it runs the real checks and plants one
failure for the agents to fix.

[demo/README.md](./demo/README.md) has the rest: the checklist for a live run, the local fake
GitHub, the simulated CI and recording. Every key is in
[demo/mission-control/README.md](./demo/mission-control/README.md).

### The scenario commands

Mission Control's menu runs seed and reset for you. The commands can also be run directly, and add
`--profile live` to act on real GitHub:

```bash
yarn workspace @larder/demo scenario status        # what is on GitHub now; changes nothing
yarn workspace @larder/demo scenario seed          # file the issues; refuses if already seeded
yarn workspace @larder/demo scenario reset         # print what reset would remove, and stop
yarn workspace @larder/demo scenario reset --yes   # do it
yarn workspace @larder/demo scenario mark-base     # move the seed-base tag to the current main
```

- **`seed`** files ten issues, with their labels and milestone: nine marked `ready` and one marked
  `needs-design`. Five are assigned to you, four to a teammate and one to nobody, and one depends on
  another. Agents write every change during the run, from an issue's text.
- **`reset --yes`** closes the pull requests a run made and every issue filed since the seed, unless
  labelled `keep`. It deletes the run's branches, leaves every other branch alone, and moves `main`
  back to the `seed-base` tag.
- **`mark-base`** is for maintenance after build work merges, never during a demo.

### Requirements

- Node 24.15 or later
- Yarn 4 (the repository pins its version in `package.json`)
- For LIVE, the `gh` CLI, signed in to an account with write access to this repository
- For the teammate's side of LIVE: a second GitHub account's personal access token in
  `~/.config/fool-demo/peer-token` (mode 600). It lives outside the repository and is never
  committed. Without it, seed creates everything else and reports the teammate's items as skipped.

## What You Are Watching

Two developers' conversations, and a grid of panels that shows what they set off:

- **Work tree.** Each developer's session growing into the agents, skills and steps it starts.
- **Story.** The same work as plain-English steps.
- **Pull requests and CI.** Each pull request's stage, and its checks as they run.
- **Rules loaded.** The written rules the agents have read, by topic.
- **Code checks.** What the guardrails caught in an agent's code, and where it was fixed.
- **Reviews.** Each review posted, with its comments and how each was answered.

### The everyday trouble built in

The simulation includes the problems a real team meets every week:

| Trouble                                          | What happens on screen                                        |
| ------------------------------------------------ | ------------------------------------------------------------- |
| Two of your pull requests edit the same function | A conflict, a rebase, a resolver agent, then the merge        |
| A pull request falls behind `main`               | An automatic rebase and a safe force push                     |
| A pull request stacked on another                | The child moves onto its parent the moment the parent changes |
| Failing CI                                       | A red check, a fix commit, green                              |
| A teammate's pull request with real bugs         | A review with findings and "changes requested"                |
| The teammate pushes a fix                        | A re-review that flips to approve                             |
| Review comments waiting on your pull request     | Each answered "fixed in" a commit and resolved                |
| A review comment that is wrong                   | A reasoned decline                                            |
| A design disagreement                            | Changes requested, and the pull request left open on purpose  |
| An agent tries something unsafe                  | A guardrail refuses it                                        |
| Work that is not ready                           | The issue marked `needs-design` is left alone                 |

A live run plants only the CI failure. Anything else in the table happens there only when the
agents' own work brings it about.

## How It Works

### The parts

| Part         | Where                                                                                  | What it does                                                                                      |
| ------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Rule library | `.rule-library/` (329 files), mirrored in `.github/instructions/` for Copilot          | The written conventions: how code, tests, docs, commits and reviews are done                      |
| Hooks        | Registered in `.claude/settings.json` (43 registrations), code in `tooling/agents/src` | Guardrails that run on every agent action and can refuse it, hold it or add advice                |
| Agents       | `.claude/agents/` (27)                                                                 | Specialists with one job each: writing code, writing tests, reviewing, resolving conflicts        |
| Skills       | `.claude/skills/` (61)                                                                 | Whole workflows an agent follows step by step, such as reviewing or landing a pull request        |
| Tooling      | `tooling/`                                                                             | The code behind the rules, hooks and checks: the rule builder, validators, git and GitHub runners |

Two mechanisms do most of the safety work:

- **The write gate.** Before an agent may write a file, it must read the rules that govern that
  file. The first write is refused with the list of rules to read; once they are read, the write
  goes through.
- **Guardrails.** Hooks refuse unsafe actions outright, such as committing or pushing to `main`, or
  a force push that does not pin the exact commit it expects to replace.

### A pull request's life

| Step        | What happens                                                  | Skill or agent                                       |
| ----------- | ------------------------------------------------------------- | ---------------------------------------------------- |
| Issue       | The issue is read and its implementation planned and agreed   | `issue-planning`, `backlog-working`                  |
| Implement   | The change is written on its own branch                       | `planned-code-writer`, `test-writer`, `prose-writer` |
| Draft       | A draft pull request is opened and linked to its issue        | `issue-planning`                                     |
| Self-review | The author's own change is reviewed and the findings fixed    | `pr-self-reviewing`, `pr-reviewer`                   |
| Peer review | A teammate's pull request is reviewed and findings posted     | `pr-reviewing`, `pr-peer-reviewing`                  |
| Fix         | Review feedback is answered: fixed, or declined with a reason | `pr-addressing`, `code-fixer`                        |
| CI          | Failing checks are read and fixed until green                 | `pr-watching-ci`, `pr-fixing-ci`                     |
| Rebase      | The branch is brought up to date, conflicts resolved          | `pr-rebasing`, `conflict-resolver`                   |
| Merge       | The pull request merges once every check and review is clear  | `pr-landing`, `pr-merging`                           |

`pr-managing` runs this across many pull requests at once, handing each one's work to a `pr-writer`
agent in its own isolated checkout.

## Repository Layout

| Folder                  | What it holds                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `packages/units`        | `@larder/units`: quantities and money                                                              |
| `packages/pantry`       | `@larder/pantry`: pantry items, stock changes, reorder and expiry logic                            |
| `packages/node-library` | `@larder/node-lib`: the Node library the command-line tool and the tooling share                   |
| `services/api`          | `api`: a small HTTP service for the pantry                                                         |
| `clis/larder`           | `larder`: a command-line tool for a JSON pantry file                                               |
| `demo/`                 | `@larder/demo`: the scenario scripts, the run recorder, fixtures, fake clients and Mission Control |
| `tooling/`              | The `@tooling/*` workspaces behind the rules, hooks and checks                                     |
| `.rule-library/`        | The rule library                                                                                   |
| `.claude/`              | The agents, skills, hook registrations and rule links                                              |
| `.github/`              | CI workflows and the Copilot mirror of the rules                                                   |
| `docs/`                 | The wiki and dated design records                                                                  |

Two defects are planted in the Larder code on purpose, for the agents to find and fix: a low-stock
check in `packages/pantry` that misses the exact threshold, and an order total in `packages/units`
that rounds each line before summing.

Everything that exists only for the demo belongs in `demo/`. Where demo-only code has to sit
elsewhere, it carries the marker comment `<--- DEMO ONLY --->`, so it can be found and removed:

```bash
git grep -n "<--- DEMO ONLY --->"
```

## Running the Real Workflow by Hand

The same workflow runs without Mission Control. Start Claude Code at the repository root and invoke
a skill:

```bash
claude
```

```text
/issue-planning <number> plan one issue, then implement it when you say proceed
/backlog-working         work every ready issue and your open pull requests
/pr-managing             drive several open pull requests at once
/pr-reviewing <number>   review one pull request
/pr-landing <number>     take one pull request through to merged
```

Every hook and rule applies, so the agents work under the same guardrails the demo shows. Agents act
as whichever account the `gh` CLI is signed in to.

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
