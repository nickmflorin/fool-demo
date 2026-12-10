# Sentinels Across a Compaction

A hook that keeps state between calls keeps it in a directory the override registry names, and
[Hook Overrides](overrides.md) lists each directory with its default. A sentinel outlives the
context it was written for. A compaction empties the context a reminder landed in and leaves the
sentinel, so without intervention the reminder would never fire again in that session, and a
write-only rule would be silently gone until the session ends.

## Sentinel Directories That Reset on Compaction

The sentinel directories that hold reminders are therefore marked `resetsOnCompaction` in the
registry, and the `session-sentinels` hook clears the session's entries in each on a `compact` or
`clear` start, names the write-only rules that had been handed over, and prunes week-old sentinels
at `startup`.

## The Write-Scope Hook's Read Sentinels

The write-scope hook's read sentinels survive the compaction by default: the compaction summary is
trusted to have kept what each rule said, which spares every held write the re-read it would
otherwise pay after a compaction. `WRITE_SCOPE_COMPACTION_MODE=reset` clears them with the rest
instead, on the grounds that a rule read before the context was emptied is no longer in it, so the
next write they gated is held until it is read again.

## The Touched-Checkouts Ledger

The touched-checkouts ledger is not marked: the check runner reads it back at `Stop`, and clearing
it would lose the checkouts edited before the compaction.
