# Worktree Local Corpus

A worktree takes the primary checkout's local corpus as links, apart from the local rules, their
links under `.claude/rules/`, their Copilot mirrors and `.claude/settings.local.json`, which it
takes as copies. The primary checkout is the one writer of every one of them, and the modules under
`src/worktrees/seeding/` keep the copies level with it. The settings copy is the one a worktree
session may edit, since its permissions are its own: the sync keeps an edit to it, and only
`yarn worktrees:sync --carry` takes the edit to the primary. A settings copy seeded before the
ledger recorded settings is adopted only while it still equals the primary's, and otherwise left
alone.

## The Ledger and the Classes

The ledger records a SHA-256 of each copy as it was seeded, and a copy of what was seeded, both in
the worktree's own git directory, so they go with the worktree and never reach a commit. Each copy
falls into one class, decided from the copy, the ledger and the primary's file. Copies that are
`level`, `stale` or `derived` hold nothing the primary lacks. Copies that are `edited`, `conflict`
or `unseeded` do, so a sync keeps them and a removal refuses over them, naming each with its class.

## Carrying and Discarding a Copy

A kept copy is merged over its seeded base against the primary's file. A carry writes a clean merge
into the primary's file and re-seeds the copy from it, and leaves a conflicted merge beside the
ledger with its hunks marked. The settings copy merges as JSON, and as text only where a side does
not parse as a JSON object or the values conflict. The JSON merge keeps every list entry either side
added and drops one either side removed, so a carry takes every permission the copy added.

`setup-worktree --sync-local` levels the worktree it runs in, and the seeding hook levels it the
same way at every session start, every subagent launch and every `EnterWorktree`.
`yarn worktrees:sync` runs it over every managed worktree from anywhere in the clone. Given
`--worktree <name> --path <path>`, three flags settle one copy from the primary checkout, so a
session there never reaches into the worktree:

1. **`--show`**: prints how the copy differs from its seed and from the primary
2. **`--carry`**: carries the copy to the primary
3. **`--discard`**: replaces the copy from the primary

Each of the three refuses a path that is not a local corpus entry.

## The Write Hook

The `local-corpus-writes` hook denies an `Edit` or a `Write` to any local file in a worktree, apart
from the settings copy and the store's data directory, and names the primary checkout's path. It
decides a local file by the same test as everywhere else: the `.local.` marker on the path or a
directory above it, and git ignoring the path. An edit made outside an agent session still reaches a
copy, which is what the ledger catches.

The `worktrees-pruning` skill is the procedure that turns a removal's refusals into an explanation
and a carry.
