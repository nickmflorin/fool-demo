# Mission Control

A full-screen terminal view of two developers working with Claude: a conversation for each, where a
run starts from what they type, and a dense grid of panels that shows what those conversations set
off, for a non-technical audience to follow without a narrator.

It is Ink 6 and React 19, run from source by `tsx`, and it lives in the `@larder/demo` workspace,
which declares its dependencies and its scripts.

## Start

```bash
yarn workspace @larder/demo start            # the conversations; the presenter needs no other command
yarn workspace @larder/demo start --fake     # Seed, Reset and status through the built-in stand-in
yarn workspace @larder/demo start --preset 1 # with each developer's prompts rehearsed: ⏎ types one
```

Seed, Reset and the menu's repository line run
`yarn workspace @larder/demo scenario <command> --json` from the repository root. Those commands are
the only network access Mission Control makes. With `--fake`, a stand-in prints the same lines on a
timer and touches nothing.

The grid is laid out for a full-screen terminal on a 16" MacBook Pro, about 220 columns by 64 rows,
and reads down to 200 by 58. It still draws at 118 by 34; below that it reports the size it needs.

## Keys

| Where         | Key               | Does                                                                 |
| ------------- | ----------------- | -------------------------------------------------------------------- |
| Conversations | type `⏎`          | Ask Claude for something, as the developer in focus                  |
| Conversations | `y` `a` `n`       | Answer a ⏸ question: yes, always or no; any other words reply        |
| Conversations | `←` `→`           | The developer on the left or the right, while the input is empty     |
| Conversations | `↑↓` PgUp PgDn    | Scroll the conversation                                              |
| Conversations | `space`           | Carry on, while the run is paused                                    |
| Both          | `tab`, `⇧tab`     | The next view, or the one before: conversations, diagnostics, agents |
| Both          | `m`               | The menu                                                             |
| Both          | `+` `-`           | Speed: ×1, ×6, ×20, ×60 (DEV)                                        |
| Both          | `?`               | Every key that works here                                            |
| Panels        | `space`           | Pause and play; in LIVE, hold the picture while the agents go on     |
| Panels        | `↑↓` `→` `←`      | Move between panels, open one, go back a level                       |
| Panels        | `1`–`9`           | A tab of the open panel                                              |
| Panels        | `f`               | The work tree follows the most active node again                     |
| Panels        | `q`               | Back to the conversations                                            |
| Replay        | `[` `,` / `]` `.` | Seek back / forward five seconds (⏪ / ⏩ shows beside the clock)    |
| Replay        | `r`               | Restart                                                              |
| Replay        | `q`               | Quit                                                                 |

The menu holds the run while it is open:

| Key | Does                                                                   |
| --- | ---------------------------------------------------------------------- |
| `n` | New conversations, with nothing asked yet                              |
| `s` | Seed the demo, then open new conversations                             |
| `r` | Reset the demo: lists what goes and asks, then opens new conversations |
| `d` | Switch between DEV and LIVE, on new conversations                      |
| `m` | Mouse on or off; with it on, hold Option (⌥) to select text            |
| `q` | Quit                                                                   |

A word that starts with m can still be typed into an empty input: the menu closes at its second
letter, which goes into the input with the m.

A preset is a file in `demo/presets/` that holds what each developer says. With one open, nothing
starts by itself: the input names the key, and any key in an empty input types that developer's next
prompt at a person's pace and sends it. A reply types itself two seconds after Claude ends its turn,
unless the presenter types first. While a prompt types, `⏎` sends it at once and `esc` drops that
developer's script, so the presenter's own words go in instead.

With the mouse on, a click picks a developer, focuses a panel, opens a tab, opens a pull request's
row, picks a line of the menu, and seeks from the footer's progress bar. The wheel moves through the
work tree, and steps tabs elsewhere. Hovering names what a click does at the footer's left.

### Conversations in LIVE

Opening LIVE puts the real board back to its start without asking: it says how many pull requests an
earlier run left, closes them, and files the ten issues again, step by step on screen, before
anything can be typed. `--keep-board` leaves the board as it is, which is how to come back to a run
after leaving it. A switch to LIVE in the menu asks first.

In LIVE the same two conversations are held with real Claude sessions, one a developer. None starts
before the presenter sends something and answers `y` to the question that follows; any other key
puts the words back in the input. Every line of the menu that leaves the conversations, quitting
included, stops the agents, and asks first once they have been given work. What they already pushed
stays on GitHub. Each run's log is kept in `.store/.data.local/mission-control/runs/`, for
`mission-control:export --log`.

## The Grid

| Panel              | Shows                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Skill flow         | The plan, the writing and each pull request skill, with the agents in it now by name                      |
| Guardrails         | Every file being changed, under the agent that wrote it, through each check into its session's one commit |
| Rules in play      | Each rule holding a write, being read or broken right now, with what its requirements card asks           |
| Story              | Each developer's work as plain-English steps                                                              |
| Pull requests & CI | One row a pull request with its stage track, or one in detail; CI opens full screen                       |
| Reviews            | Each posted review, readable: verdict, comments and how each was answered                                 |
| Work tree          | Full screen: the session growing into agents, skills and steps                                            |
| Agent flowchart    | Full screen: the agent followed and its stages; a finished run is summed up in the grid                   |

The panels open on both developers. A terminal under 190 columns or 54 rows keeps the work tree in
the grid and shows one writer's checks in place of the guardrails.

### The Marks

Every view names a thing after the same mark, from `src/render/marks.ts`: a session ◉ in its
developer's color, an agent ●, a skill ◆, a rule § and a step ▪. A guardrail holds ⏸, finds ✗, or
passes ✓, green where something was fixed on the way. A ○ is a moment still to come. A finding the
trouble injector planted carries ⚑.

### The Work Tree

A new node is lit for a second, a finished subtree folds to one line five seconds after it ends, and
the panel follows the most active node until the presenter scrolls. A log with `node.*` events
builds the tree as it says. An older log has its tree derived from its agent, rule, gate, pull
request, review and CI events.

## Commands for Building It

```bash
yarn workspace @larder/demo mission-control replay mission-control/recordings/scenario-v2.jsonl
yarn workspace @larder/demo mission-control engine <autonomous|manual>   # the run with no conversations
yarn workspace @larder/demo mission-control live [<log.jsonl>]
yarn workspace @larder/demo mission-control snapshot <screen> [<log.jsonl>] [--at 30] [--columns 150] [--rows 42]
yarn workspace @larder/demo mission-control:simulate [<source.jsonl>] [<target.jsonl>]
yarn workspace @larder/demo mission-control:scenario   # writes both scripted logs
yarn workspace @larder/demo mission-control:check      # a sample of every screen at ten sizes, in each log and engine run
yarn workspace @larder/demo mission-control:export --profile dev [--preset 1] --out <dir> [--speeds 0:20s@x20,...] [--keys 0:41s:x,...]
yarn workspace @larder/demo mission-control:export --title-card --subtitle '<text>' --out <dir>
yarn workspace @larder/demo tour:export --plan <tour.json> --out <dir> [--scenes 4,5]
yarn workspace @larder/demo tour:export --plan <tour.json> --frame 5:12.5 --png <file>
```

`mission-control:export` films an engine run (or a recording, with `--log`) at 30 frames a second:
to `run.mp4` where ffmpeg is installed, else to a PNG sequence, with a cue sheet (`cues.txt`) of
each pause, key and speed change. `--on-pause '<command>'` runs at each pause point with `PAUSE_PR`,
`PAUSE_REASON` and `PAUSE_URL` set, and the video waits for it. A recording that marks no pauses, as
a live run's does not, is held at its first self-review, its first failed CI run and the first pull
request ready to merge after that. A profile's `engine` block gives the scenario, seed and
mirroring, the same in the app's engine runs and the exporter; `--scenario`, `--seed`, `--mirror`
and `--no-mirror` override it for one export. `--help`-style usage prints on any missing option.

`tour:export` films the video's code tour from a repository's own files: a plan names each scene's
length and the moments it opens folders, marks entries or shows a file, and each scene becomes a
silent `scene-<id>.mp4`, a second longer than the plan's length. Only files git tracks are shown, as
they are on disk, and a plan that names anything else is refused with every problem listed.

`snapshot` prints one frame as text; `mission-control snapshot --help` lists the screens, among them
`entry`, `entry-panels`, `menu`, `flow` (the grid), `max-<panel>`, `seed-confirm-real` and `live`.

## Run Profiles

The menu's mode reads the JSON files in `demo/profiles/` and writes its `active` pointer, in the
shape the demo's `profile` command uses. The built-in profiles are `dev`, where everything is
simulated, and `live`, where real agents work on real GitHub. Every screen's header names the active
profile with SIMULATED GITHUB or REAL GITHUB; under a real profile, Seed asks before it starts and
the Reset confirmation says it closes real issues and pull requests.
