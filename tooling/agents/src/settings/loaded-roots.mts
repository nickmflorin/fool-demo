import { checkoutRootOf } from '@tooling/github/checkouts';

/**
 * Lists the checkouts whose project settings the session may have loaded: the one holding the
 * payload's `cwd` and the pinned `CLAUDE_PROJECT_DIR`, or the file's own checkout where neither is
 * known.
 *
 * Which of the two the harness read cannot be told from the payload. A session that enters a
 * worktree reads the worktree's settings while `CLAUDE_PROJECT_DIR` still names the checkout it
 * launched in, and a worktree session the desktop app starts reads the main checkout's settings,
 * which `CLAUDE_PROJECT_DIR` then names, while `cwd` names the worktree.
 */
export const loadedSettingsRootsOf = (cwd: unknown, fileRoot: string): string[] => {
  const roots = [
    ...(typeof cwd === 'string' ? [checkoutRootOf(cwd) ?? cwd] : []),
    ...(process.env.CLAUDE_PROJECT_DIR === undefined ? [] : [process.env.CLAUDE_PROJECT_DIR]),
  ];
  return roots.length === 0 ? [fileRoot] : [...new Set(roots)];
};
