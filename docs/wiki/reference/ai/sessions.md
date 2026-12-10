# Sessions

Several Claude sessions run on this machine at once, each in a different **checkout** of this
repository (the main clone, or one of the linked git worktrees under `.claude/worktrees/`), and each
on a different branch. Routing a piece of work to one of them means knowing which session is where,
which otherwise takes messaging all of them and guessing from their start times. Two mechanisms
answer it: a session carries a **name** it is given at launch or renamed to later, and a **ledger**
on disk records the checkout and branch each session is working in.

One command prints the ledger:

```bash
yarn workspace @tooling/agents sessions
```

The hook that keeps the ledger is registered with its events and timeouts in
[hooks.md](./settings/hooks/index.md), and the variable that relocates the ledger's directory is in
[hook-overrides.md](./settings/hooks/overrides.md).

## Naming a Session

A session takes a display name at launch through `-n`, or its long form `--name`:

```bash
claude -n feat/2167-session-log
```

`/rename` changes the name of a session already running:

```text
/rename feat/2167-session-log
```

`claude --help` describes the flag as setting "a display name for this session (shown in the prompt
box, /resume picker, and terminal title)", and the
[Claude Code sessions documentation](https://code.claude.com/docs/en/sessions) gives the same two
routes: `claude -n auth-refactor` at startup, and `/rename auth-refactor` during a session. A named
session is reopened by that name with `claude --resume <name>`, or `/resume <name>` from inside a
session, when exactly one session carries it. Where several do, `claude --resume <name>` opens the
session picker with the name as its search term, and `/resume <name>` reports an error.

The documented surfaces for a name are the prompt box, the `/resume` picker and the terminal title.
The documentation does not state whether a session's name is visible to the other Claude sessions
running on the machine.

The convention in this repository is to name a session after the branch it is working on, so that
one string identifies it in the `/resume` picker and in the `branch` column the ledger records.

## The Ledger

`tooling/agents/src/sessions/records.mts` keeps the ledger: one JSON file per session, kept in the
operating system's temporary directory.

```text
<the OS temp dir>/claude-session-ledger/<session id>.json
```

The ledger lives in the temporary directory rather than inside the repository because a session
works only within its own checkout, and a ledger kept inside one checkout would be unreadable by
every session it exists to route between. `SESSION_LEDGER_STATE_DIR` relocates the directory, which
is how a test keeps its runs out of the real ledger.

The **session id** is the identifier Claude Code assigns a session and puts in every hook payload.
It survives a compaction, and `claude --resume` or `claude --continue` reopens a session under the
same id. `/clear` starts a new session with an id of its own, interactive `/resume` switches to the
id of the session it opens, and a fork with `--fork-session` or `/branch` gets a new one. The
documentation does not say whether an id is ever handed to a second session; the ids observed on
2026-10-12, in the transcript filenames under `~/.claude/projects/`, are UUIDs.

One entry reads as follows, with the home prefix of `worktreePath` abbreviated as it is everywhere
on this page; the stored value is the resolved absolute path:

```json
{
  "branch": "feat/2167-session-log",
  "issue": "2167",
  "lastSeenAt": "2026-09-16T14:58:02.000Z",
  "sessionId": "9a1c4f2e-6b3d-4e8a-9f21-7c5d0e8b4a36",
  "startedAt": "2026-09-16T11:04:41.000Z",
  "worktreePath": "~/repos/larder/.claude/worktrees/2167-session-log"
}
```

Every entry carries the session id, the branch, the issue number the branch names, the instants it
first registered and was last stamped, the absolute root of the checkout the session's working
directory sits in, and, once the session closes, an `endedAt`. The entry type in
`tooling/agents/src/sessions/records.mts` declares each field.

A registration is an **upsert**: an entry already filed under that session id keeps its `startedAt`,
and only `lastSeenAt`, `worktreePath`, `branch` and `issue` move. A compaction and a
`claude --resume` keep the session id, so each arrives as a re-registration of one session rather
than as a second session, while a `/clear` registers a new entry under its new id and an interactive
`/resume` re-registers the entry of the session it opens. The re-registration builds the entry fresh
rather than merging into the old one, so an `endedAt` from a previous close is dropped: a session
resumed after it was marked ended reads `live` again.

`issue` is read off the branch name by the convention the repository's branches follow (an optional
type prefix, the issue number, then a slug), so `feat/2167-session-log` yields `2167`. A branch
naming no issue leaves the field `null` and the reader's column empty.

`worktreePath` is the checkout enclosing the session's working directory, which is not necessarily
the only checkout it has written to. A session that edits another checkout by absolute path records
its own checkout here; the files themselves are recorded by the touched-checkouts ledger in
`tooling/github/src/checkouts/touched.mts`.

## Statuses

A status is a reading of an entry computed when the entry is read, rather than a field the entry
carries. The four are evaluated in the order this table lists them, and the first that applies is
the answer:

| Status     | Means                                                                    |
| ---------- | ------------------------------------------------------------------------ |
| `ended`    | The entry carries an `endedAt`, so the session closed                    |
| `orphaned` | The path in `worktreePath` no longer exists, so the checkout was removed |
| `stale`    | Nothing has stamped the entry in the last 30 minutes                     |
| `live`     | Stamped within the last 30 minutes, in a checkout that is still there    |

The order decides two cases the timestamps alone would not. A session that ended, whose worktree was
then removed, reads `ended` rather than `orphaned`, since nothing is running against the missing
directory. An entry whose checkout is gone reads `orphaned` however long ago it was last stamped, so
a stale orphan is never filed as merely stale.

`stale` measures turns rather than wall-clock activity, because the entry is stamped at `Stop`. A
session waiting on input was last stamped when its previous turn completed, so 30 minutes into that
wait it reads `stale` while still running, and `--live` does not list it.

A session that exits without a `SessionEnd`, killed or crashed, is never marked ended. Its entry
reads `stale` 30 minutes after its last turn, and `orphaned` from the moment its checkout is
removed. Pruning retires it on age all the same, measuring from `lastSeenAt` where there is no
`endedAt` to measure from.

## The Hook

`tooling/agents/src/sessions/hooks/record-session/hook.mts` is registered on three events, and this
table names what it does on each:

| Event          | Does                                                                   |
| -------------- | ---------------------------------------------------------------------- |
| `SessionStart` | Registers the session, and on a `startup` start also prunes            |
| `Stop`         | Re-stamps the entry with the checkout and branch the session is in now |
| `SessionEnd`   | Marks the entry ended, whatever the reason                             |

The **heartbeat**, the repeating event that keeps an entry reading as current, is `Stop` rather than
`SessionStart`, because the checkout and branch read at startup go stale the moment the session
enters a worktree or the branch moves underneath it. `Stop` is the event that re-reads the working
directory's checkout root and the branch that checkout's `HEAD` names, so it is the only one that
sees either change.

`SessionEnd` closes the entry whatever reason the payload names, `clear` and `resume` included. Both
of those hand the terminal to a session under a different id, a new one after `/clear` and the
reopened one after an interactive `/resume`, so nothing stamps the id the `SessionEnd` carries again
unless a later resume reopens it, and that re-registration clears the `endedAt`. The `SessionEnd`
run writes one file and spawns no process, because a session's `SessionEnd` hooks share one time
budget: 1.5 seconds by default, raised to the highest `timeout` a settings file gives one of them,
up to 60 seconds. Reading the branch is left to `Stop` for the same reason.

Pruning runs only on a `SessionStart` whose source is `startup`, and removes entries untouched for
more than seven days, measured from `endedAt` where the session closed cleanly and from `lastSeenAt`
where it did not. A new session takes a new id, so an entry outlives its session the moment that
session exits, and without the prune the ledger grows for the life of the machine. Measuring on
`endedAt` alone would keep exactly the sessions that ended worst, since only a session exiting
through the harness records one.

The hook fails open, so a broken recorder never holds up a turn. A payload of an unexpected shape
and a working directory inside no checkout end the run silently, and an unparseable payload and an
unwritable state directory end it with a note on stderr.

## The Reader

`tooling/agents/src/sessions/scripts/sessions/exec.mts` prints the ledger, most recently stamped
first, one line per entry: the status, the branch, the issue, the number of files the session has
written, which it joins from the touched-checkouts ledger, and the checkout path. `--live` lists
only the entries reading live, and one branch name lists only the entries on that branch. The
script's header documents its arguments, and `sessionListing`, in `listing.mts` beside it, lays out
the columns.

## Orphaned Sessions

`orphaned` is the reading the ledger exists to surface. Removing a worktree does not stop a session
working in it: the session goes on running against a directory that no longer exists, and the ledger
entry it left behind is what says so.

The reader closes with a footer naming the number of orphaned entries whenever the printed set holds
any.

## What the Ledger Does Not Carry

There is no phase field and no task description. Nothing supplies a hook with either one, and a
field a hook cannot fill reads as authoritative while holding whatever the last session to guess
wrote into it.

The files a session has written are likewise not duplicated in the session ledger. They are recorded
per session by `tooling/github/src/checkouts/touched.mts`, and the reader joins them in for its
file-count column.
