# The Ledger

The ledger is the plugin's only state: plain YAML files that each developer keeps for themselves,
written only by `bin/improve`. This page explains where it lives, what each file holds, and the
rules every file is written and read under. `lib/schema/` is the enforcing definition, and every
closed set of values a field takes is declared there.

## Where the Ledger Lives

`/improve:init` creates the ledger at `.store/.data.local/improve` under the main checkout's root,
and refuses to create it unless git ignores the path. The repository's `.gitignore` ignores every
path whose name ends in `.local`, `.store/.data.local/` among them, so no developer's ledger is ever
committed, and two developers never share one.

Where a ledger sits at the old location, `.claude/local/improve` under the main checkout's root, and
none at the new root, `/improve:init` moves that whole directory to `.store/.data.local/improve` and
creates nothing else, so the ledger keeps every file it held. Until `/improve:init` runs, the
`SessionStart` line and the message of every command that finds no ledger say the ledger is at the
old location and that `/improve:init` moves it.

The root is found from the git common directory rather than the working tree, so every linked
worktree of a checkout reads and writes the main checkout's ledger:

```bash
# The ledger root is .store/.data.local/improve under this directory, from any worktree.
dirname "$(git rev-parse --path-format=absolute --git-common-dir)"
```

A sibling clone has a git directory of its own, so it has a ledger of its own, created by running
`/improve:init` there.

The ledger holds four kinds of file and one directory of set-aside files:

```text
.store/.data.local/improve/
├── config.yaml                             # the repository wiring
├── focus-areas/
│   └── <focus-id>/
│       ├── config.yaml                     # a focus area defined in the ledger
│       └── observations/
│           └── <observation-id>.yaml       # one observation
├── sessions/
│   └── <session-id>.yaml                   # the candidates one session staged
└── quarantine/                             # files doctor set aside, unmodified
```

A focus area defined outside the ledger, in a settings file or a committed YAML file, keeps its
observations here too, under `focus-areas/<focus-id>/observations/`, with no `config.yaml` beside
them. [Focus Areas](./focus-areas.md) covers those sources.

## How Every File Is Written

Every ledger file follows the same conventions, so a file a command wrote reads back unchanged and a
hand edit that breaks one is caught on the next read:

- **Validated on every read and before every write.** An unknown key is an error, and so is an `id`
  or `focus` that differs from the file or directory name. A file with an error is skipped and
  named, never repaired on read; [Repair](./repair.md) covers the findings and `doctor`.
- **Written atomically.** A write goes to a temporary file in the same directory and is renamed into
  place, so a reader never sees half a file.
- **Locked for the length of a command.** Every session in a checkout's worktrees shares one ledger,
  so each command holds a `.lock` directory in the ledger root while it runs. A second command waits
  up to two seconds, takes over a lock older than ten seconds as left by a crashed process, and
  otherwise fails with a message that names the directory.
- **Prettier-stable.** Keys are written in a fixed order with a two-space indent, multi-line text as
  block scalars, and `details` and the short id lists (`related`, `mergedFrom`, `touches`) in flow
  style, laid out as Prettier lays them out at a `printWidth` of 100. `lib/formats/yaml-layout.mts`
  carries that layout without depending on Prettier, so saving a ledger file in an editor that runs
  Prettier changes nothing. A wide CJK or emoji character counts as one column there, so a line
  holding one can differ.
- **Timestamps** are ISO 8601 with the machine's local offset, and the one date field,
  `disposition.until`, is `YYYY-MM-DD` or `never`.
- **Ids** are kebab-case. An observation id is 3 to 60 characters and unique across the whole
  ledger; a focus area id is 3 to 40.
- **Commits** are 7 to 64 lowercase hexadecimal characters.

```yaml
# focus-areas/build-speed/observations/full-rebuild-on-doc-edit.yaml, abridged
id: full-rebuild-on-doc-edit
focus: build-speed
title: Docs site rebuilds every page when one page changes
description: |
  Saving one page under the docs site rebuilds all of them, so a one-line edit waits for a full
  build before the preview updates.
history:
  - at: '2026-10-25T10:00:00-04:00'
    session: 5f0c2e1a
    branch: fix-docs-preview
    mainCommit: 3e9a1c4
    details: { pages: 212, seconds: 212 }
    count: 2
    lastSeen: '2026-10-27T09:12:00-04:00'
```

## The Repository Configuration

`config.yaml` at the ledger root holds the wiring that belongs to the repository rather than to a
session. `init` writes it from `templates/config.yaml`, and `improve config set` changes only
`actions.<name>`, `tracker` and `sightingWindowMinutes`. An abridged file, with one action set:

```yaml
version: 1
created: '2026-10-25T10:00:00-04:00'
actions:
  issue: issue-filing
  # ...one key for every other action, each null until set
tracker: null
sightingWindowMinutes: 30
```

- **`version`** is the schema version, `1`, and **`created`** is when `init` ran. Neither is
  settable.
- **`actions.<name>`** names the skill `/improve:handle` invokes for that action, or `null` to hide
  the action. The file carries one key for each action `ActionNames` in `lib/schema/constants.mts`
  declares, in that order.
- **`tracker`** is a paragraph of instructions the `sync` skill follows to read the state of an
  issue or pull request that git cannot resolve, or `null`.
- **`sightingWindowMinutes`** is the window, in whole minutes, inside which a session's repeat
  sighting of an observation is not recorded, as [Sightings](#sightings) describes. It is `30` by
  default, a file without the key reads as `30`, and `0` turns the window off.

[Settings](./settings.md) shows how each is set and what a `tracker` paragraph says. A `config.yaml`
that carries an `actions.vault` key has an unknown-key finding, and `doctor` offers a `drop` repair
that removes it and keeps the other actions.

## A Focus Area

`focus-areas/<focus-id>/config.yaml` defines an area in the ledger:

```yaml
id: build-speed
name: Build speed
status: active
created: '2026-10-25T10:00:00-04:00'
watch: |
  Anything that makes a local build, a test run or a docs rebuild slower than it needs to be, with
  a measurement.
examples:
  - The docs site rebuilds every page when one page changes, 212 seconds.
not: A flaky test that fails sometimes; that belongs to test reliability.
```

`watch` is injected into every session's protocol, `not` names the nearest things the area does not
cover and where they go, and `examples` are read by the `note` skill when it matches something to an
area. An optional `triggers` list names the skills and MCP tools that prompt the area when a session
runs them, as [Focus Areas](./focus-areas.md#triggers) describes. A `retired` area keeps its
observations, and under `focus: strict` no candidate may name it.

## An Observation

`focus-areas/<focus-id>/observations/<observation-id>.yaml` holds one problem. Its fields fall into
four groups:

1. **What the problem is**: `id`, `focus`, `title`, a `description` kept current, `notes` appended
   to over time (each addition opening with a `[YYYY-MM-DD]` line), `options` (each an `id`, a
   `summary`, the paths it `touches` and whether it is `recommended`), and `related` observation
   ids, which `relate` keeps on both sides.
2. **What was decided**: a `disposition` (`kind`, `until` and `record` for a suppress, `at`,
   `session`), a `research` block present only beside a `research` disposition, and `tracking`
   entries (`kind`, `ref`, an optional `url`, `at`) recording where the fix is carried. A `tracking`
   entry is never added twice for one `kind` and `ref`, whether `candidate add` or `handle --track`
   adds it.
3. **What happened**: a `resolution` (`kind`, an optional `pr`, a `commit` that a `fixed` resolution
   requires, `at`, and the `source` that recorded it).
4. **When it was seen**: `history`, the sightings oldest first, plus `mergedFrom`, `created` and
   `updated`.

The values each `kind`, `state` and `source` takes are declared in `lib/schema/constants.mts` as
`ObservationKinds`, `TrackingKinds`, `ResolutionKinds`, `ResolutionSources` and `ResearchStates`.
[Research](./research.md) covers the `research` block's fields.

### The Disposition

A disposition records what the developer decided, and its kind decides which fields it carries and
which status the observation derives from it. `handle` replaces the earlier disposition, so an
observation has at most one:

| Kind                        | Fields it carries                                  | Status it produces                                                                                                             |
| --------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `address`                   | `kind`, `at`, `session`                            | `handled`                                                                                                                      |
| `log`                       | `kind`, `at`, `session`                            | `logged`: kept in the ledger with no issue and no fix, listed by default beside `open`, and not asked about again              |
| `research`                  | `kind`, `at`, `session`, beside a `research` block | `researching`, or `findings` once the block is `findings-ready`                                                                |
| `suppress`, `record: true`  | `kind`, `until`, `record`, `at`, `session`         | `suppressed` through the `until` day, then `open`; sightings keep being recorded                                               |
| `suppress`, `record: false` | `kind`, `until`, `record`, `at`, `session`         | `suppressed` through the `until` day, then `open`; new sightings are discarded, and `list` shows `[suppressed, not recording]` |

`until` and `record` exist only on a suppress, and the keys are written in the order `kind`,
`until`, `record`, `at`, `session`:

```yaml
disposition:
  kind: suppress
  until: never
  record: true
  at: '2026-10-27T09:30:00-04:00'
  session: 5f0c2e1a
```

A ledger written before the rename carries `kind: ignore`. It raises the `ignore-disposition`
finding, which `doctor` repairs to `kind: suppress` with `record: true`, as
[Repair](./repair.md#the-repairs) describes.

### The Derived Status

An observation's status is computed on every read and never stored. `deriveStatus` in
`lib/ledger/ledger.mts` computes it, returning one of the statuses `Statuses` in
`lib/ledger/constants.mts` declares, which `list --status` on [CLI](./cli.md) also lists. It reads
the three facts in a fixed order:

1. **The resolution first**: a resolution of a closing kind decides the status whatever the
   disposition says. `ClosingResolutions` beside `deriveStatus` marks which kinds close; the others
   record progress and leave the status to the disposition.
2. **Then whether a disposition exists**: an observation with none is open.
3. **Then the disposition's kind**: a suppress counts only while its `until` date has not passed, so
   an expired suppress reads as open while the disposition stays on the file until `reopen` or
   `clean` removes it, and a research disposition takes its status from its block's state.

[Lifecycle](./lifecycle.md#the-observation-status-machine) draws the statuses and the commands that
move an observation between them.

### Sightings

A sighting is one entry in `history`: `at`, `session`, the `branch` checked out where the command
ran, an optional `pr`, `mainCommit` (`origin/main`, or `main` where there is no remote branch),
`details` (the measurements and paths), `count` and `lastSeen`. Recording a sighting compares its
`details` and its session with the last entry's, with keys sorted: equal details from the same
session raise that entry's `count` by one and move its `lastSeen`, and different details, or a
different session, append a new entry, so every session keeps an entry of its own to anchor its
window.

```bash
improve occur --id full-rebuild-on-doc-edit --session 5f0c2e1a --details '{"pages":212,"seconds":198}'
```

#### The Sighting Window

A session that meets one problem several times in a stretch of work records it once. When the
observation already has a sighting from the same session whose `lastSeen` is less than
`sightingWindowMinutes` before now, `candidate add --match`, `candidate promote` of a match and
`occur` record no new sighting. Where the given `details` add or change a key on that earlier entry,
the new values are folded into it, while its `count` and `lastSeen` stay as they were, so the window
stays anchored at the earlier sighting. The command prints one line:

```text
not recorded: full-rebuild-on-doc-edit was seen in this session 12 minute(s) ago, within the 30-minute sighting window; its details were folded into that sighting
```

The clause after the semicolon appears only where the details changed the earlier entry. Apart from
a `covered` candidate, which is still staged and recorded as covered, a `candidate add` whose
sighting is not recorded stages nothing and returns `key: null` and `recorded: false`, as it does
for an observation suppressed without recording. A sighting from another session, or one later than
the window, is recorded by the rule above. Under `log: manual`, a candidate this session staged for
the same match within the window stands in for the earlier sighting, and the details fold into that
candidate.

`clean scan`'s collapse proposal reads the same setting: it folds a history entry into the latest
retained entry of its own session, even where entries from other sessions sit between them, when its
`at` lies within `sightingWindowMinutes` of that entry's anchor. The anchor is the `lastSeen` the
retained entry had when it was kept, moved only by a merge of equal details, so a folded sighting
never slides the window. A fold merges the details (the later value wins), sums the counts and keeps
the later `lastSeen`. Recording and collapsing therefore never disagree about which sightings are
one.

### Merging Two Observations

`merge <from> --into <to>` folds one observation into another: it appends `from`'s history and
re-sorts it by `at`, unions `related`, `tracking` and `options` (by option id), appends `from`'s
notes under a dated line, adds `from` to `mergedFrom`, deletes `from`'s file and repoints every
other reference to it. A `mergedFrom` id therefore names no file; one whose file still exists marks
a merge that did not finish. `merge` refuses two observations in different focus areas unless
`--force` is given.

## A Session File

`sessions/<session-id>.yaml` holds what one session staged:

- **`session`**, **`started`** and **`cwd`**: the session id (equal to the file name), when the file
  was created, and where the session runs.
- **`ended`**: optional, after `started`. The time the session ended, written when its file is kept
  because candidates in it are still unhandled. It is absent while the session runs, and a resumed
  session clears it.
- **`settings`**: the snapshot of the `raise`, `log` and `focus` toggles taken when the session
  started, which the CLI reads because Claude Code passes the toggles to hooks alone;
  [Settings](./settings.md) explains the snapshot.
- **`candidates`**: the staged sightings, each with a `key` (`c1`, `c2`, …), a `focus` (or `null`
  under `focus: open`), a `match` naming the observation it repeats (or `null` for a new one), an
  optional `slug` for the id a new observation takes, a `title`, a `description` (required where
  `match` is `null`), optional `details` and `options`, an optional `issue` (`ref` and an optional
  `url`) with the `relation` the tracked issue bears to the candidate, and the four lifecycle fields
  `staged`, `observation`, `raised` and `handled`. `relation` is written only when `--relation` was
  given, and `issue` only when `--issue` was, or when `--relation covered` took the issue its
  `--match` observation tracks, so a file staged without them is unchanged.

A promoted candidate with no `slug` takes the slug its title derives, suffixed `-2`, `-3` on a
clash. [Lifecycle](./lifecycle.md) draws how the four lifecycle fields change.

`SessionEnd` deletes a session file once no candidate in it is unhandled, and otherwise keeps it and
writes `ended`. `clean scan` proposes a session file for promotion of its unhandled candidates and
deletion once its last activity, its `started` or its latest `staged`, is more than 14 days old,
whether or not it carries `ended`, and proposes one with no candidates for deletion once it started
more than 14 days ago.

## Logging and Handling

Logging and handling are different acts, and the plugin keeps them apart:

- **Logging** puts a sighting under the right observation. Under `log: auto` it happens when the
  candidate is staged: a new problem becomes an observation with no disposition, and a repeat is
  added to the history of the observation it repeats. Logging decides nothing, so it is safe to do
  without asking, and a sighting is never lost to a session that ends before anyone decides.
- **Handling** decides what to do about an observation, and it is always the developer's, through
  `/improve:handle`. A repeat needs no handling, because the observation it adds to already carries
  a decision or is already waiting for one, and neither does a candidate an issue already covers,
  because the issue is the decision.

A candidate repeats an observation when `--match` names it, or when `--id` (or, with no `--id`, the
slug its title derives) equals its id. Under `log: auto` the repeat is recorded as a sighting and
marked `handled`, and the observation's own disposition and resolution never change.

A candidate that names no observation is still staged when its title resembles an existing
observation's title, and the command prints
`resembles <id>: <title>; if it is the same problem, run candidate drop ... or merge ... then rerun with --match <id>`
and lists those ids under `resembles` in its data. The notice arrives after the candidate is staged,
and after the observation is created under `log: auto`, so it names both ways to undo the duplicate:
`candidate drop` removes a candidate that was not promoted, and `merge <promoted id> --into <id>`
folds a promoted one into the observation it resembles. Two titles resemble each other when their
Jaccard index (the words they share, over the words either holds) reaches one half, computed by
`resemblingObservations` in `lib/ledger/ledger.mts` over the words of four or more characters with
common stopwords dropped, and only within the candidate's focus area when it names one.

### A Candidate Matched to a Tracked Issue

A candidate staged with `--issue` names an issue in the repository's tracker, and `--relation` says
how much of the observation that issue already carries. The relation decides whether the candidate
needs handling at all:

| `--relation` | The issue                        | Under either `log` setting                                                                                                                                                        | `tracking` |
| ------------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `covered`    | Already carries the observation  | Promoted at once and saved `handled` and `raised`: a sighting on the `--match` observation, or with no match a new observation with an `address` disposition, so nothing is asked | Added      |
| `narrower`   | Carries part of the observation  | Staged and promoted as any candidate is, and raised as related to the issue                                                                                                       | Not added  |
| `broader`    | Carries the observation and more | Staged and promoted as any candidate is, and raised as an instance of the issue                                                                                                   | Not added  |

```bash
improve candidate add --session 5f0c2e1a --focus build-speed --match full-rebuild-on-doc-edit \
  --issue 412,https://tracker.example/issues/412 --relation covered --title "Docs site rebuilds every page"
```

A narrower or broader issue is tracked only once the developer answers the handle question that
widens it, adds a line to it or calls the observation covered by it. `--issue` is refused without
`--relation`, and so are `narrower` and `broader` without `--issue`; `covered` without `--issue` is
accepted only beside a `--match` whose observation already tracks an issue. Given none of `--issue`,
`--relation` and `--no-issue-match`, `candidate add` first searches the repository's GitHub issues,
open and closed, for the title, and on a match stages nothing and lists the issues for a rerun with
`--issue` and `--relation`, or with `--no-issue-match`. A search that fails, or that
`IMPROVE_ISSUE_SEARCH=off` turns off, stages the candidate with a notice.

<!-- illustrative-paths: .store/.data.local/improve .store/.data.local .claude/local/improve -->
