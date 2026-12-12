# Mission Control

A full-screen terminal control room for the demo: it seeds and resets the demo repository, and plays
a run of the agent fleet, scripted or live, as a dense grid of panels a non-technical audience can
follow without a narrator.

It is Ink 6 and React 19, run from source by `tsx`, and it lives in the `@larder/demo` workspace,
which declares its dependencies and its scripts.

## Start

```bash
yarn workspace @larder/demo start            # the control room; the presenter needs no other command
yarn workspace @larder/demo start --fake     # Seed, Reset and status through the built-in stand-in
```

Seed, Reset and the status panel run `yarn workspace @larder/demo scenario <command> --json` from
the repository root. Those commands are the only network access Mission Control makes. With
`--fake`, a stand-in prints the same lines on a timer and touches nothing.

The terminal wants 150 columns by 42 rows. At 120 columns the grid drops the developers panel and
says so in its layout; below the minimum it reports the size it needs.

## Keys

| Where   | Key                 | Does                                                                    |
| ------- | ------------------- | ----------------------------------------------------------------------- |
| Home    | `↑↓` `⏎`            | Move and choose                                                         |
| Home    | `s` `r` `d` `l` `p` | Seed, Reset, Run the demo, Watch a live run, Run profile                |
| Home    | `q`                 | Quit                                                                    |
| Profile | `↑↓` `⏎` `n` `esc`  | Move, make active, write a new profile, back                            |
| Editor  | `↑↓` `←→` type `⏎`  | Pick a field, change it, type the name, save and make active            |
| Run     | `space`             | Pause and play                                                          |
| Run     | `[` `,` / `]` `.`   | Seek back / forward five seconds (⏪ / ⏩ shows beside the clock)       |
| Run     | `+` `-`             | Speed: 0.5, 1, 2, 3, 5, 8 times                                         |
| Run     | `r`                 | Restart                                                                 |
| Run     | `⇥` `⇧⇥`            | Move focus between panels                                               |
| Run     | `←→` `1`–`9`        | Switch tabs in the focused panel                                        |
| Run     | `↑↓`                | Select an agent: the inspector and code pipeline follow, its dot lights |
| Run     | `z` `⏎` / `esc`     | Maximize the focused panel / restore it, or clear the selection         |
| Run     | `m`                 | Mouse on or off; with it on, hold Option (⌥) to select text             |
| Run     | `q`                 | Back to Home                                                            |

With the mouse on, a click focuses a panel, opens a tab, selects an agent's dot or box, opens a pull
request's row, runs a Home item or a profile, and seeks from the footer's progress bar. A
double-click on a panel's title maximizes it. The wheel steps the agent over the flow and inspector,
and steps tabs elsewhere. Hovering names what a click does at the footer's left.

## The Grid

| Panel              | Shows                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Skill flow         | Ten skills as boxes; each agent a dot shaped by its type and colored by its developer, gliding |
| Under the hood     | The selected agent: type, model, effort, skills, rules read, files, context, hooks, gate holds |
| Code pipeline      | Its writes through the write gate, Prettier, stop, the commit hook, push and CI, with findings |
| Pull requests      | Every pull request's lane and checks, or one in detail                                         |
| Reviews            | Each review's verdict and each thread's outcome                                                |
| The system at work | What the system does around the agents, in plain words, and the raw log                        |
| CI                 | One tab per pull request: its jobs, steps and attempts                                         |
| Developers         | Each developer's fleet and what it is doing                                                    |

A finding the trouble injector planted carries ⚑. Toasts appear between the two rows of skills.

## Commands for Building It

```bash
yarn workspace @larder/demo mission-control replay demo/mission-control/recordings/scenario.jsonl
yarn workspace @larder/demo mission-control live [<log.jsonl>]
yarn workspace @larder/demo mission-control snapshot <screen> [<log.jsonl>] [--at 30] [--columns 150] [--rows 42]
yarn workspace @larder/demo mission-control:simulate [<source.jsonl>] [<target.jsonl>]
yarn workspace @larder/demo mission-control:scenario   # writes both scripted logs
yarn workspace @larder/demo mission-control:check      # every screen at eight sizes, both logs
```

`snapshot` prints one frame as text; `mission-control snapshot --help` lists the screens, among them
`home`, `profiles`, `flow`, `max-<panel>`, `seed-confirm-real` and `live`.

## Run Profiles

The profile picker reads and writes the JSON files in `demo/profiles/` and its `active` pointer, in
the shape the demo's `profile` command uses. The built-in `scripted`, `offline`, `real-github` and
`full-real` profiles apply where no file of that name exists. Every screen's header names the active
profile with SIMULATED GITHUB or REAL GITHUB; under a real profile, Seed asks before it starts and
the Reset confirmation says it closes real issues and pull requests.
