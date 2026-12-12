# Demo Plan and Tasks

The plan for the agentic development workflow demo, and the checklist of what is left. Sessions
working on the demo tick an item in the same pull request that lands it.

## The Demo

A 60-second run in a terminal. Two developers, the presenter and the Teammate, each work a seeded
backlog through a fleet of AI agents. The agents implement issues, open draft pull requests, review
their developer's own pull requests and the other's, answer feedback, fix failing CI, rebase a stack
through a merge conflict and land everything. Mission Control, the terminal dashboard in
`demo/mission-control`, shows the run: agents moving through the flow, the system's own machinery
(rule reads before writes, checks, self-repair, guardrails) in plain language, and live counters.

The header always says what kind of run is playing: a scripted simulation, a time-lapse of a
recorded real run, or a live run.

## Decisions

| Decision          | Choice                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Length            | About 60 seconds, played live in a terminal; a recorded video only if a live run cannot be made short enough                                       |
| GitHub            | Real GitHub to start with, on this private repository; a full simulator stays an option                                                            |
| Teammate          | A second GitHub account files the teammate's issues and is assigned them, through a token kept outside the repository                              |
| Demo isolation    | Demo-only code lives in `demo/`; nothing outside `demo/` imports it; demo footprints elsewhere carry `<--- DEMO ONLY --->`                         |
| General additions | Pieces useful without the demo (starting from an issue, the autopilot for unattended runs, the Implement stage) stay in the main tooling, marked   |
| CI                | Simulated: `demo/ci` reports the real check names as commit statuses, from real checks run on each head, every description marked "(simulated CI)" |
| Reset             | `reset` returns `main` to the `seed-base` tag, so the tag moves to `main` after every merge of build work                                          |

## The Trouble the Run Shows

Failing CI fixed by an agent, a stacked pull request rebased after its parent changes, two pull
requests colliding in one function and the conflict resolved, a self-review that finds bugs, a
teammate's pull request with real defects, a wrong review comment declined with reasons, a design
disagreement left for a person, a guardrail refusing an unsafe push, an issue not marked ready and
left alone, and merges landing in stack order.

## Tasks

### Repository

- [x] Extract the workflow system into this repository with the product replaced by Larder
- [x] Seed and reset scripts (`scenario status`, `seed`, `reset`, `mark-base`)
- [x] Issue-to-pull-request agent and skills, the Implement stage, the autopilot, the run recorder
- [x] Relocate demo-only code into `demo/` and mark demo footprints elsewhere
- [x] Root README that presents the repository as a demo, with the commands to run it
- [ ] Find why GitHub runs no CI on this repository, and fix it
- [x] Simulated CI (`demo/ci`, `yarn workspace @larder/demo ci`) that reports `checks` and
      `ci-success` as commit statuses on pull requests into `main`, runs the real checks, and takes
      a pace and per-pull-request overrides
- [x] Local fake GitHub (`demo/fake-github`, `yarn workspace @larder/demo github fake up`): a bare
      remote, a sandbox clone and a store that `gh`, git and the skills use with nothing reaching
      github.com, chosen per run by a run profile (`yarn workspace @larder/demo profile use <name>`)
- [x] Trouble injector for the code-writing stages (`demo/trouble`,
      `yarn workspace @larder/demo trouble`) that plants defects into agent writes or a branch and
      records each check's findings
- [ ] Teammate account accepts its collaborator invitation, and its token is saved

### Mission Control

- [x] Control room, flow map, system-at-work panel, agent stream, counters, captions, team panel,
      summary
- [x] A full watch-through with every dead or confusing moment fixed
- [x] Pull request board view with lanes, stacks, conflicts and the merge train
- [x] Progress bars, per-agent timing, token and rules-read sparklines
- [x] Live mode that follows a run's log as it is written
- [x] Move into `demo/mission-control`, wire Seed, Reset and status to the real scenario commands
- [x] Run profiles chosen and written on Home, with SIMULATED or REAL GITHUB in every header
- [x] Mouse: click to focus, open tabs and seek, double-click to maximize, wheel, hover hints

### The Real Run

- [ ] Seed the repository for real and confirm reset restores it
- [ ] Exercise the issue-to-pull-request agent and the autopilot on one real issue
- [ ] Run the full scenario unattended with the recorder on
- [ ] Play the recording as a time-lapse that fits in 60 seconds

### Presentation

- [ ] Rehearse the run end to end on the presenting machine
- [ ] Fallback video of the run, if the live run is not reliable
