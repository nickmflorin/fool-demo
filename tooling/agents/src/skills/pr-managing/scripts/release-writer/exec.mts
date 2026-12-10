/**
 * Removes a writer's throwaway worktree and its scratch branch once origin holds the head the
 * writer reported, and keeps both where it does not.
 *
 * Arguments:
 *
 * - `--worktree <path>`: the writer's throwaway worktree to remove.
 * - `--scratch-branch <name>`: the scratch branch the worktree was created on.
 * - `--branch <name>`: the pull request's branch the writer pushed to.
 * - `--head <sha>`: the head the writer reported.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:release-writer \
 *     --worktree .claude/worktrees/writer-1 --scratch-branch writer-1 --branch feat/export \
 *     --head 4f2c1ab
 */
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  checkoutRoot: CheckoutRoot,
  git: GitClient.at({ cwd: CheckoutRoot }),
  output: console,
  stamp: () => new Date().toISOString().replaceAll(/[-:.]/g, ''),
});
