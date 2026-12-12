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

The grid is laid out for a full-screen terminal on a 16" MacBook Pro, about 220 columns by 64 rows,
and reads down to 200 by 58. It still draws at 118 by 34; below that it reports the size it needs.

## Keys

| Where   | Key                 | Does                                                              |
| ------- | ------------------- | ----------------------------------------------------------------- |
| Home    | `↑↓` `⏎`            | Move and choose                                                   |
| Home    | `s` `r` `d` `l` `p` | Seed, Reset, Run the demo, Watch a live run, Run profile          |
| Home    | `q`                 | Quit                                                              |
| Profile | `↑↓` `⏎` `n` `esc`  | Move, make active, write a new profile, back                      |
| Editor  | `↑↓` `←→` type `⏎`  | Pick a field, change it, type the name, save and make active      |
| Run     | `space`             | Pause and play                                                    |
| Run     | `[` `,` / `]` `.`   | Seek back / forward five seconds (⏪ / ⏩ shows beside the clock) |
| Run     | `+` `-`             | Speed: 0.5, 1, 2, 3, 5, 8 times                                   |
| Run     | `r`                 | Restart                                                           |
| Run     | `↑↓` `→` `←`        | Move between panels, open one, go back a level                    |
| Tree    | `↑↓` PgUp PgDn      | Move through the work tree; scrolling stops it following          |
| Tree    | `→` `⏎`             | Open a folded subtree, or the node's detail                       |
| Tree    | `⇥` `⇧⇥` `1`–`9`    | The next developer, or All                                        |
| Run     | `f` or End          | The work tree follows the most active node again                  |
| Run     | `m`                 | Mouse on or off; with it on, hold Option (⌥) to select text       |
| Run     | `q`                 | Back to Home                                                      |

With the mouse on, a click focuses a panel, opens a tab, opens a pull request's row, runs a Home
item or a profile, and seeks from the footer's progress bar. The wheel moves through the work tree,
and steps tabs elsewhere. Hovering names what a click does at the footer's left.

## The Grid

| Panel              | Shows                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------- |
| Work tree          | One tab a developer: the orchestrator session growing into sessions, agents, skills and steps |
| Story              | Each developer's work as plain-English steps                                                  |
| Pull requests & CI | One row a pull request with its stage track, or one in detail; CI opens full screen           |
| Rules loaded       | The rules agents read across the run, by topic, as bars that only grow                        |
| Code checks        | An agent's writes through the write gate, Prettier, stop, the commit hook, push and CI        |
| Reviews            | Each posted review, readable: verdict, comments and how each was answered                     |

The tree marks a session ◉, an agent ●, an agent another agent launched ○, a skill ◆, a step ▪ and
the rules a node read ≡. A new node is lit for a second, a finished subtree folds to one line five
seconds after it ends, and the panel follows the most active node until the presenter scrolls. A log
with `node.*` events builds the tree as it says; an older log has its tree derived from its agent,
rule, gate, pull request, review and CI events. A finding the trouble injector planted carries ⚑.
Toasts appear at the foot of the story.

## Commands for Building It

```bash
yarn workspace @larder/demo mission-control replay mission-control/recordings/scenario-v2.jsonl
yarn workspace @larder/demo mission-control live [<log.jsonl>]
yarn workspace @larder/demo mission-control snapshot <screen> [<log.jsonl>] [--at 30] [--columns 150] [--rows 42]
yarn workspace @larder/demo mission-control:simulate [<source.jsonl>] [<target.jsonl>]
yarn workspace @larder/demo mission-control:scenario   # writes both scripted logs
yarn workspace @larder/demo mission-control:check      # a sample of every screen at ten sizes, in each log and engine run
yarn workspace @larder/demo mission-control:export --profile dev --out <dir> [--speeds 0:20s@x20,...] [--keys 0:41s:x,...]
yarn workspace @larder/demo mission-control:export --title-card --subtitle '<text>' --out <dir>
```

`mission-control:export` films an engine run (or a recording, with `--log`) at 30 frames a second:
to `run.mp4` where ffmpeg is installed, else to a PNG sequence, with a cue sheet (`cues.txt`) of
each pause, key and speed change. `--on-pause '<command>'` runs at each pause point with `PAUSE_PR`,
`PAUSE_REASON` and `PAUSE_URL` set, and the video waits for it. A profile's `engine` block gives the
scenario, seed and mirroring, the same in the app's engine runs and the exporter; `--scenario`,
`--seed`, `--mirror` and `--no-mirror` override it for one export. `--help`-style usage prints on
any missing option.

`snapshot` prints one frame as text; `mission-control snapshot --help` lists the screens, among them
`home`, `profiles`, `flow` (the grid), `max-<panel>`, `seed-confirm-real` and `live`.

## Run Profiles

The profile picker reads and writes the JSON files in `demo/profiles/` and its `active` pointer, in
the shape the demo's `profile` command uses. The built-in profiles are `dev`, where everything is
simulated, and `live`, where real agents work on real GitHub. Every screen's header names the active
profile with SIMULATED GITHUB or REAL GITHUB; under a real profile, Seed asks before it starts and
the Reset confirmation says it closes real issues and pull requests.
