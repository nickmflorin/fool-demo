# Lifecycle

This page draws how a finding moves through the plugin and what triggers each move: the whole path
from a session noticing something to the ledger being tidied, then the states of a candidate and of
an observation, and one observation followed across several sessions. Every state, flag and command
named on this page is the name `lib/` and `hooks/` use; [The Ledger](./ledger.md) defines the
fields.

## The End-to-End Flow

One finding passes through a sequence of stages, each reached by the step the arrow above it names:

```text
 a session notices friction inside an active focus area
   │
   │  candidate add --session <id> --focus <id> ...   (the injected protocol, or /improve:note)
   ▼
 ┌─────────────────────────────────────────────┐
 │ session file   sessions/<session-id>.yaml   │   under log: manual it waits here until
 │ candidate      raised=false handled=false   │   candidate promote --key
 └─────────────────────────────────────────────┘   (/improve:handle, or /improve:note --log)
   │
   │  log: auto, in the same candidate add
   ▼
 ┌──────────────────────────────────────────────────────────────┐
 │ ledger   focus-areas/<focus>/observations/<id>.yaml          │
 │ a new observation (status open), or a sighting added to the  │
 │ observation the candidate repeats                            │
 └──────────────────────────────────────────────────────────────┘
   │
   │  the Stop hook, when the reply ends and a candidate has raised=false
   ▼
 the reply ends with a notice: the "run /improve:handle" line for a new observation,
 or the "another occurrence" line for a repeat
   │
   │  the developer runs /improve:explain (read-only), then /improve:handle
   ▼
 a disposition on the observation                        (handle --kind <kind>)
   │
   │  an address answer may name a configured action
   ▼
 tracking recorded on the observation                    (handle --track <kind>=<ref>)
   │
   │  /improve:sync: git for branch and session entries, the tracker paragraph for issue and pr
   ▼
 a resolution on the observation                         (resolve --kind <kind> --source <source>)
   │
   │  /improve:clean: doctor, clean scan, clean apply
   ▼
 the ledger tidied: expired suppressions reopened, idle sessions promoted, duplicates merged
```

A box is a place the finding is stored, and an unboxed line is what the developer or a session sees.
[Hooks](./hooks.md) draws one turn across the three recording hooks, and [Research](./research.md)
the `research` disposition's loop.

## The Candidate Lifecycle

A candidate's state is the pair of its `observation` and `handled` fields. The `log` toggle decides
where a candidate enters, and whether it names an existing observation decides which path it takes:
it names one when `--match` does, or when `--id` (or, with no `--id`, the slug its title derives)
equals that observation's id.

```text
 candidate add, log: manual ─────────────▶ ┌───────────────────────────────────────────┐
 candidate add, log: auto, with no focus   │ STAGED   observation=null  handled=false  │
 area and no match ──────────────────────▶ └─────────────────────┬─────────────────────┘
                                                                 │ candidate promote --key
                                                                 │ (/improve:handle, note --log)
                                                                 ▼
 candidate add, log: auto,                 ┌───────────────────────────────────────────┐
 names no observation ───────────────────▶ │ FRESH    observation=<id>  handled=false  │
 (a new observation, status open)          └─────────────────────┬─────────────────────┘
                                                                 │ candidate handled --key
                                                                 │ (/improve:handle, once it
                                                                 │ records the decision)
                                                                 ▼
 candidate add, log: auto,                 ┌───────────────────────────────────────────┐
 names an observation ───────────────────▶ │ HANDLED  observation=<id>  handled=true   │
 (a repeat: the sighting is recorded)      └───────────────────────────────────────────┘

 any state ── the Stop hook, or candidate raised ──▶ the same state, with raised=true
 any state ── candidate drop --key ──▶ removed from the session file
```

`raised` is independent of the three states, so it is drawn below them. A repeat whose observation
carries an active suppress is marked `raised=true` as it is staged, so its sighting is recorded and
nothing is raised.

`candidate add` stages nothing, and prints one line saying why, for each of the following kinds of
candidate:

- **A match for an observation suppressed without recording**: it prints
  `not recorded: <id> is suppressed without recording`
- **A match this session already sighted inside the
  [sighting window](./ledger.md#the-sighting-window)**, unless the candidate is `covered`: it prints
  `not recorded: <id> was seen in this session <m> minute(s) ago, within the <n>-minute sighting window`
  and folds any new details into the earlier sighting
- **A title an open or closed GitHub issue matches**, unless `--issue`, `--relation` or
  `--no-issue-match` was given: it prints `not staged: ...` with the issues it found

Under `log: manual`, a candidate that names an observation only has `match` set, and the sighting is
recorded when it is promoted. A candidate staged with `--relation covered` skips both paths under
either `log` setting: an issue in the tracker already carries it, so it enters `HANDLED` with
`raised=true`, and the session says in one line that it is tracked rather than the Stop hook raising
it.

## The Observation Status Machine

An observation's status is derived on every read from its disposition, its resolution and its
`research` block, by the order [The Ledger](./ledger.md#the-derived-status) gives. The diagram draws
every status `Statuses` in `lib/ledger/constants.mts` declares, because the moves between them are
its point; a status added to `Statuses` is drawn in this diagram in the same change. The `handle`
arrows are drawn from `open`; `handle` replaces the disposition from every status, so the same four
arrows leave `handled`, `logged`, `suppressed`, `researching` and `findings` too, while a `resolved`
observation keeps its status:

```text
 (a new observation)
        │  candidate add (log: auto), candidate promote, or add
        ▼
 ┌────────┐  handle --kind address                            ┌─────────┐
 │        │ ─────────────────────────────────────────────────▶│ handled │
 │        │                                                   └─────────┘
 │        │  handle --kind log                                ┌────────┐
 │        │ ─────────────────────────────────────────────────▶│ logged │
 │        │                                                   └────────┘
 │        │  handle --kind suppress --until <date>|never      ┌────────────┐
 │  open  │ ─────────────────────────────────────────────────▶│ suppressed │
 │        │ ◀─────────────────────────────────────────────────│            │
 │        │  <date> passes, or reopen                         └────────────┘
 │        │
 │        │  handle --kind research                           ┌─────────────┐
 │        │ ─────────────────────────────────────────────────▶│ researching │◀─────┐
 └────────┘                                                   └──────┬──────┘      │
                                            research findings --text │             │ research start
                                                                     ▼             │
                                                              ┌──────────┐         │
                                                              │ findings │─────────┘
                                                              └──────────┘

 any status ── resolve --kind fixed|noop (improve sync records fixed) ──▶ resolved
 resolved ── reopen, or resolve --kind in-pr|in-flight ──▶ the status the disposition gives
```

`improve sync` considers only `open` and `handled` observations, never replaces a `fixed` resolution
and never replaces `in-pr` with `in-flight`. `clean scan` proposes `reopen` for a suppress whose
date has passed on an observation that is not `resolved`, which removes the stale disposition so the
file matches its status.

### How Loud Each State Is

A state decides what the developer hears about an observation and whether a new sighting of it is
kept. A suppress changes both, and a suppress with `record: false` silences the observation
completely:

| State                       | Raised at end of turn                                                  | Asked about by `/improve:handle`  | "Another occurrence" line | New sightings recorded |
| --------------------------- | ---------------------------------------------------------------------- | --------------------------------- | ------------------------- | ---------------------- |
| `open`                      | Yes, as the "run /improve:handle" notice for a new one                 | Yes                               | Yes, for a repeat         | Yes                    |
| `handled`                   | Only as the "another occurrence" line for a repeat                     | No, it already carries a decision | Yes, for a repeat         | Yes                    |
| `logged`                    | Only as the "another occurrence" line for a repeat                     | No, until `handle <id>` names it  | Yes, for a repeat         | Yes                    |
| `suppressed`, recording     | No                                                                     | No                                | No                        | Yes                    |
| `suppressed`, not recording | No                                                                     | No                                | No                        | No, they are discarded |
| `resolved`                  | Only as the "another occurrence" line, noting a regression for `fixed` | No, until `reopen`                | Yes, for a repeat         | Yes                    |

In every state whose sightings are recorded, a repeat from a session that already sighted the
observation inside `sightingWindowMinutes` is not recorded, as
[The Ledger](./ledger.md#the-sighting-window) describes.

A suppress holds through its `until` day, and once the date passes the observation reads as `open`
again with every column of that row. A sighting staged as covered by an issue is not raised in any
state, and an "another occurrence" line for an observation that tracks issues ends `Tracked in #N.`

## Disposition and Resolution

An observation carries two independent facts: the disposition records what the developer decided,
and the resolution records what happened to the problem. An observation can therefore be decided and
not fixed, or fixed with no decision recorded. Each is written by its own commands, and both feed
the derived status. The diagram names each field's set by its declaration in
`lib/schema/constants.mts`, and the `handle` and `resolve` rows of [CLI](./cli.md) list the values:

```text
 ┌───────────────────────────────────────┐        ┌──────────────────────────────────────────┐
 │ DISPOSITION   what was decided        │        │ RESOLUTION   what happened               │
 │ kind     one of ObservationKinds      │        │ kind     one of ResolutionKinds          │
 │ until    suppress only: date or never │        │ commit   fixed only, required there      │
 │ record   suppress only: true or false │        │ pr       the pull request, optional      │
 │ at, session                           │        │ at, source: ResolutionSources            │
 └───────────────────▲───────────────────┘        └─────────────────────▲────────────────────┘
                     │                                                  │
      handle <id> --kind ... --session ...        resolve <id> --kind ... --source ...
      (replaces the earlier disposition)          improve sync (fixed, in-flight)
                     │                                                  │
                     └─────────────────────────┬────────────────────────┘
                                               │  read on every command
                                               ▼
                                     the derived status (never stored)

 reopen <id> removes a resolution of any kind and a disposition of kind suppress, and nothing else
```

`handle` also appends `tracking` entries, writes the `research` block for `research` and removes it
for any other kind, and never touches the resolution. `resolve` never touches the disposition.

## One Observation Across Sessions

This example follows one observation in the focus area `build-speed` across three sessions and a
sync: it is noticed, noticed again with a different measurement, tracked and fixed, then seen again
after the fix. Time runs down the page, a line starting with `session` opens a new session, and `\`
continues a command:

```text
 session s1   the docs site rebuilds every page when one page changes
   │  candidate add --session s1 --focus build-speed --id full-rebuild-on-doc-edit \
   │    --title "Docs site rebuilds every page" --description ... --details '{"seconds":212}'
   ▼  (log: auto) observation full-rebuild-on-doc-edit is created: open, one sighting
   │  Stop: "improve: 1 new candidate(s) (...). /improve:handle decides them, ..."
   │
   │  /improve:handle c1, answered Track, then Issue
   ▼  handle full-rebuild-on-doc-edit --kind address --session s1 --track issue=412
   │  disposition address, tracking issue 412: handled
   │
 session s2   days later, the same problem with a different measurement
   │  candidate add --session s2 --focus build-speed --id full-rebuild-on-doc-edit \
   │    --title "Docs site rebuilds every page" --details '{"seconds":198}'
   ▼  a new history entry, since the details differ; the candidate is handled=true
   │  Stop: "improve: 1 repeat sighting(s) (...)."
   │
   │  the fix starts on a branch, and the branch is tracked
   ▼  handle full-rebuild-on-doc-edit --kind address --session s2 --track branch=fix-doc-rebuild
   │
 sync         /improve:sync reads git
   │  the branch exists and is not in origin/main
   ▼  resolve --kind in-flight --source sync: still handled
   │  the branch is merged, so its tip is an ancestor of origin/main
   ▼  resolve --kind fixed --commit <sha> --source sync: resolved
   │
 session s3   weeks later, the problem comes back
   │  candidate add --session s3 --focus build-speed --id full-rebuild-on-doc-edit ...
   ▼  Stop: "improve: 1 repeat sighting(s) (...)."
   │  reopen full-rebuild-on-doc-edit, then /improve:handle again
   ▼  the resolution is removed: handled, until a new fix is tracked and synced
```

Git never resolves an issue or a pull request in `tracking`: `improve sync` lists those as
unresolved, and the `sync` skill reads their state through the repository's `tracker` paragraph, as
[Settings](./settings.md#the-repository-wiring) describes.
