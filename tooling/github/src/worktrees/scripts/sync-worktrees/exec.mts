/**
 * Levels the local corpus of every worktree under `.claude/worktrees/` with the primary checkout's,
 * from wherever in the clone it runs, and carries a copy a worktree edited back into the primary.
 *
 * The primary checkout is the one writer of the local corpus, and each worktree's session levels
 * only its own copies when it starts, so a worktree nobody has opened since the primary moved holds
 * stale copies that a removal reads as irreplaceable, which is why the script runs the same
 * per-worktree sync over all of them at once. A copy classed `edited`, `conflict` or `unseeded` is
 * kept and reported with what a three-way merge over its seeded base would do, and the run exits 1.
 *
 * Arguments:
 * - `--carry --worktree <name> --path <path>`: carries the copy at `<path>` in the worktree named
 *   `<name>` into the primary checkout. A copy the primary never held is written there whole; any
 *   other is merged over what was seeded, a clean merge is written into the primary's file with its
 *   diff printed and the worktree's copy re-seeded from the result, and a conflicted one writes
 *   nothing to the primary, exits 1 and prints where the marked text was left.
 * - `--show --worktree <name> --path <path>`: prints the copy's class and how it differs: what the
 *   worktree and the primary each changed since the seed where a base is kept, or the copy against
 *   the primary's file where none is. It writes nothing.
 * - `--discard --worktree <name> --path <path>`: replaces a kept copy with the primary's file and
 *   re-seeds it, or removes it where the primary holds none, keeping the discarded copy beside the
 *   ledger.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * Each of the three runs from the primary checkout, so a session there explains and settles a
 * worktree's copy without reaching into the worktree.
 *
 * @example
 * yarn worktrees:sync
 *
 * @example
 * yarn worktrees:sync --carry --worktree governing-held \
 *   --path .rule-library/workflow/collaboration.local.md
 *
 * @example
 * yarn worktrees:sync --show --worktree governing-held --path .claude/settings.local.json
 *
 * @example
 * yarn worktrees:sync --discard --worktree governing-held \
 *   --path .rule-library/workflow/collaboration.local.md
 *
 * @example
 * yarn worktrees:sync --help
 */
import { main } from './main.mts';

main(process.argv.slice(2));
