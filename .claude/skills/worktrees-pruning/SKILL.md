---
name: worktrees-pruning
description:
  Removes the merged worktrees under .claude/worktrees/ and accounts for every one it cannot remove.
  It levels each worktree's local corpus from the primary checkout, explains each local rule a
  worktree edited against the primary's version, carries it back on the developer's word, and
  reports what a kept worktree still holds. Use when the developer says "prune the worktrees",
  "remove the merged worktrees", "clean up worktrees", "why won't this worktree delete", or invokes
  /worktrees-pruning. It never removes a worktree, carries a file or forces a removal without the
  developer's word. With --discard-ignored, which the developer gives when they say "remove them
  regardless" or "prune them anyway", it removes the merged worktrees short of a nested checkout or
  content it cannot read, and explains none. Handing one unfinished worktree's branch back to the
  main checkout is checkout-in-main.
argument-hint: '[--report | --discard-ignored]'
---

# Prune the Worktrees

This skill removes the worktrees whose branch has merged and turns each refusal into an answer:

- **A local rule the worktree edited**: explained and, on the developer's word, carried into the
  primary checkout
- **A worktree git refused over tracked work**: listed
- **A worktree kept for its branch**: reasoned about

The primary checkout is the one writer of the local corpus, so nothing here edits a local file by
hand, and `git worktree remove` never runs with `--force`.

Run it from a session in the primary checkout. A removal refuses the checkout it runs from, and a
carry writes the primary's local files, which a session in a worktree never writes. Where this
session is in a worktree, stop and say the skill runs from the primary checkout.

Nothing here reads, edits or runs git inside a worktree by its path, which
`docs/wiki/practices/workflow/worktree-isolation.md` forbids from the primary checkout as from
anywhere else: every look into a worktree goes through `yarn worktrees:sync` or a git command on the
branch, whose refs every checkout shares.

## 1. Report What Would Be Removed

```bash
yarn worktrees:prune
```

The report lists every managed worktree as `merged` or `keep`, with the reason. With `--report`,
stop here and present it. With `--discard-ignored`, go to step 7.

## 2. Level the Local Corpus of Every Worktree

```bash
yarn worktrees:sync
```

The command replaces each copy that is `stale` (as seeded, the primary moved on) or `derived` (a
generated link or mirror), and keeps each copy classed `edited`, `conflict` or `unseeded`, printing
it as `! <path> (<class>)` with a line saying what a three-way merge over its seeded base would do.
The command exits 1 where it kept any. A worktree with no kept copy is now removable as far as the
local corpus goes.

## 3. Explain Each Kept Copy

For each kept copy, print how its three versions differ, and read the primary's file in full:

```bash
yarn worktrees:sync --show --worktree <name> --path <path>
```

Where the ledger (the worktrees sync ledger, which records the seeded base of each copy) kept a
base, the command prints what the worktree changed since the seed and what the primary changed since
the seed. Where the ledger kept none, for an `unseeded` copy or one seeded before the ledger kept
bases, the command prints the copy against the primary's file alone.

Present, per copy, what each side says rather than the diff: what the worktree added, removed or
reworded since the seed, what the primary changed since the seed, and where the two meet. Classify
each worktree-side change as one of:

- **Already in the primary**: the primary says the same thing in other words, or a later revision
  replaced it.
- **Dropped on purpose in the primary**: the primary removed what the worktree still carries.
- **Only in the worktree**: a change nobody carried, which removal would lose.

Recommend a carry for a copy holding a change only in the worktree, and a discard for one whose
every change is already in the primary or was dropped there. A `conflict` with no seeded base is
compared from the two sides alone; say that its direction is inferred.

Ask the developer, one question per copy, whether to carry or discard it. Nothing is carried or
discarded before the answer.

## 4. Carry or Discard on the Developer's Word

A carry writes a clean merge into the primary's file, prints the diff and re-seeds the worktree's
copy from the result:

```bash
yarn worktrees:sync --carry --worktree <name> --path <path>
```

- **A conflicted merge** writes nothing to the primary and prints the merge with each conflicting
  hunk marked, showing the worktree's, the seed's and the primary's text. Resolve the hunks with the
  developer, write the result into the primary's file, and run
  `yarn worktrees:sync --discard --worktree <name> --path <path>`, which replaces the worktree's
  copy from the resolved primary file and re-seeds it. A plain `yarn worktrees:sync` leaves the copy
  a `conflict`, because both sides still differ from the seed.
- **A kept `.claude/settings.local.json`** holds permissions a worktree session added for itself. A
  carry merges the whole copy as JSON and unions its permission lists, so carry it where the
  developer wants every permission it added in every session; a new worktree then starts with them.
  To keep only some, the developer edits the primary's settings by hand and then runs `--discard`.
- **A library rule that was carried** is followed by `yarn rules:build` in the primary checkout, so
  its link and its Copilot mirror follow. Ask first where the developer deleted generated rule links
  in this session.

A discard replaces the worktree's copy with the primary's file and re-seeds it, keeping the
discarded copy beside the ledger:

```bash
yarn worktrees:sync --discard --worktree <name> --path <path>
```

## 5. Account for Every Kept Worktree

Before removing a `merged` worktree, list the commits its branch holds that `main` lacks by patch,
naming the branch rather than the worktree:

```bash
git cherry -v origin/main <branch>
```

A line starting `+` is a commit not on `main`. Removal leaves the branch ref in place, so no commit
is lost, but report each one beside the worktree.

For a worktree the report kept, give the reason and the evidence, and remove nothing:

- **Detached**: take its head from `git worktree list --porcelain`; `git branch --contains <head>`
  names the branches holding it, and none means its commits are reachable only from the worktree's
  reflog.
- **Ahead of its upstream, or with no upstream**: `git cherry -v origin/main <branch>` lists the
  commits not yet on `main`.
- **Level with its upstream**: the branch's pull request is still open, or was closed unmerged.

## 6. Remove on the Developer's Word

Present the worktrees step 1 marked `merged`, each with what steps 2 to 5 found, and ask before
removing. On the answer:

```bash
yarn worktrees:prune --remove
```

Report each removal and each refusal. A worktree git refused over modified or untracked files is
reported with the refusal git printed, and stops there: it holds work only its owner can decide on,
from a session in that worktree, and `--force` is never the answer.

## 7. Remove Whatever Ignored Files a Worktree Holds

This step runs only where the developer invoked the skill with `--discard-ignored`, or said to
remove the merged worktrees regardless of the ignored files they hold. It replaces steps 2 to 6:

```bash
yarn worktrees:prune --remove --discard-ignored
```

The command removes each merged worktree that step 6 would refuse over ignored files nothing would
restore, and prints the paths each removal discarded on a `discarded:` line. It still refuses:

- **The checkout the command runs from**
- **A worktree a session occupies**
- **A worktree holding a nested checkout, or ignored content the command cannot read**
- **A worktree git refuses over modified or untracked files**, since `git worktree remove` still
  runs without `--force`

A worktree nested inside another merged worktree is removed before its parent, so one run clears
both. Report each removal with what it discarded, and each refusal with its reason.
