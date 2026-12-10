#!/usr/bin/env node
/**
 * Reports the worktrees under `.claude/worktrees/` whose branch has already merged, and removes
 * them when asked.
 *
 * Nothing else removes a finished worktree. One outlives the branch it was made for, and
 * `git worktree prune` drops only the administrative entry of a directory somebody has already
 * deleted by hand, so a working clone accumulates full checkouts until someone clears them.
 *
 * Arguments:
 * - `--remove`: removes every merged worktree that holds nothing a removal would lose and that no
 *   live or stale session is working in, and reports why each other one was refused.
 * - `--discard-ignored`: beside `--remove`, also removes a merged worktree whose ignored files
 *   nothing would restore, and prints what each removal discarded. Ignored content it cannot safely
 *   discard, such as a nested checkout or a directory it cannot read, still refuses the removal.
 *   The command refuses the flag where `--remove` is absent.
 *
 * @example
 * yarn worktrees:prune
 *
 * @example
 * yarn worktrees:prune --remove
 *
 * @example
 * yarn worktrees:prune --remove --discard-ignored
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { PruneMode, pruneWorktrees } from '@tooling/github/worktrees';

import { readSessions, worktreeOccupantOf } from '../../records.mts';

let ledgerOccupantOf: ReturnType<typeof worktreeOccupantOf> | undefined;

const isRemove = process.argv.includes('--remove');
const isDiscardIgnored = process.argv.includes('--discard-ignored');
const removalMode = isDiscardIgnored ? PruneMode.RemoveDiscardingIgnored : PruneMode.Remove;

if (isDiscardIgnored && !isRemove) {
  stdout.error('--discard-ignored changes what a removal discards, so it needs --remove.');
  process.exitCode = 1;
} else {
  pruneWorktrees({
    mode: isRemove ? removalMode : PruneMode.Report,
    occupantOf: path => {
      ledgerOccupantOf ??= worktreeOccupantOf(readSessions());
      return ledgerOccupantOf(path);
    },
    print: line => {
      stdout.log(line);
    },
  });
}
