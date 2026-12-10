import { isAbsolute, join, resolve } from 'node:path';

import { z } from 'zod';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial } from '@tooling/lib/claude-hooks';
import { isLocalFile } from '@tooling/lib/local-files';
import { ManagedWorktreesPrefix, Paths } from '@tooling/monorepo/config/paths';

import { CommandError, git } from '../../../git/runner.mts';

const PayloadSchema = z
  .object({
    cwd: z.string().optional(),
    tool_input: z.object({ file_path: z.string().optional() }).passthrough().optional(),
  })
  .passthrough();

interface WorktreePath {
  readonly mainRoot: string;
  readonly relative: string;
  readonly worktreeRoot: string;
}

/**
 * Splits an absolute path inside a managed worktree into the primary checkout above it, the
 * worktree's root and the path within the worktree, from the path's text alone.
 *
 * @returns {WorktreePath | null} The split, or null where the path is in no managed worktree.
 */
const worktreePathOf = (path: string): null | WorktreePath => {
  const marker = `/${ManagedWorktreesPrefix}`;
  const index = path.indexOf(marker);
  if (index === -1) {
    return null;
  }
  const [name, ...rest] = path.slice(index + marker.length).split('/');
  if (name === '' || rest.length === 0) {
    return null;
  }
  const mainRoot = path.slice(0, index);
  return {
    mainRoot,
    relative: join(...rest),
    worktreeRoot: join(mainRoot, ManagedWorktreesPrefix, name),
  };
};

/**
 * Answers whether git ignores a path in a worktree and does not track it, as `git check-ignore`
 * reports with exit status 0, and 1 where it does not.
 *
 * Any other failure, such as a path beyond a seeded link into the primary, is read as ignored,
 * since only a marked path is asked about and no tracked path carries the marker.
 */
const isIgnoredIn = (worktreeRoot: string, relative: string): boolean => {
  try {
    git(['check-ignore', '--quiet', '--', relative], { cwd: worktreeRoot });
    return true;
  } catch (error) {
    if (error instanceof CommandError && error.status === 1) {
      return false;
    }
    return true;
  }
};

const reasonFor = ({ mainRoot, relative }: WorktreePath): string =>
  `local-corpus-writes: ${relative} in this worktree is a local file, and the local corpus ` +
  `changes only in the primary checkout, at ${join(mainRoot, relative)}. Make the edit from a ` +
  'session in the primary checkout, or hand its text to the developer to place there. A seeded ' +
  'copy edited here is kept by the next sync as an edited copy and has to be carried back with ' +
  "'yarn worktrees:sync --carry'. The worktree's own .claude/settings.local.json is the one " +
  "local file a worktree session edits, and the sync keeps an edited copy until 'yarn " +
  "worktrees:sync --carry' takes it to the primary. The rule is " +
  '.claude/rules/workflow/checkout-selection.md.';

const outcomeFor = (reason: string, mode: string): HookOutcome =>
  mode === 'deny' ? denial(reason) : advice(reason);

/**
 * Refuses an `Edit` or a `Write` to a local file inside a managed worktree and outside the store
 * data directory: a path carrying the local marker that git ignores and does not track there, the
 * same test that decides a local file everywhere else. The primary checkout stays the one writer of
 * the local corpus.
 *
 * The worktree's own `.claude/settings.local.json` passes, since a worktree session's permissions
 * are its own and the sync keeps an edit to them until `yarn worktrees:sync --carry` takes it to
 * the primary.
 */
export const hook: Hook = (payload, { mode }) => {
  if (mode === 'off') {
    return null;
  }
  const parsed = PayloadSchema.safeParse(payload);
  const filePath = parsed.success ? parsed.data.tool_input?.file_path : undefined;
  if (!parsed.success || filePath === undefined) {
    return null;
  }
  if (!isAbsolute(filePath) && parsed.data.cwd === undefined) {
    return null;
  }
  const target = worktreePathOf(
    parsed.data.cwd === undefined ? filePath : resolve(parsed.data.cwd, filePath),
  );
  if (
    target === null ||
    target.relative === Paths.claude['settings-local'].path ||
    Paths.store.data.contains(target.relative)
  ) {
    return null;
  }
  return isLocalFile(target.relative, relative => isIgnoredIn(target.worktreeRoot, relative))
    ? outcomeFor(reasonFor(target), mode)
    : null;
};
