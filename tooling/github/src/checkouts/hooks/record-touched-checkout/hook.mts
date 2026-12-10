import { realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Hook } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { RepoRoot } from '@tooling/lib/constants';

import {
  Checkout,
  checkoutRootOf,
  recordTouchedCheckout,
  recordTouchedFile,
} from '../../index.mts';

/**
 * Spells a written file the way git reports it: through the file's own real path, or through the
 * checkout's where the file no longer resolves.
 *
 * @param {string} file The absolute path the tool reported.
 * @param {string} root The checkout root the file sits in.
 *
 * @returns {string} The absolute path to record.
 */
const spellingOf = (file: string, root: string): string => {
  try {
    return realpathSync(file);
  } catch {
    return join(realpathSync(root), relative(root, file));
  }
};

/**
 * Records which checkout of this repository an edit landed in, and which file, so a wrap-up check
 * reads every checkout the session touched and sweeps the files it wrote rather than everything
 * dirty in the checkout.
 *
 * The harness pins `$CLAUDE_PROJECT_DIR` to the directory the session started in, while the session
 * is free to work in a linked worktree, so the checkout is read from the edited path rather than
 * from the project directory. That covers a worktree the session entered and one it edits by
 * absolute path without entering.
 */
export const hook: Hook = payload => {
  const filePath =
    stringField(field(payload, 'tool_response'), 'filePath') ??
    stringField(field(payload, 'tool_input'), 'file_path');
  const sessionId = stringField(payload, 'session_id');
  if (filePath === undefined || sessionId === undefined) {
    return null;
  }
  const file = resolve(stringField(payload, 'cwd') ?? RepoRoot, filePath);
  const root = checkoutRootOf(file);
  if (root === null || !Checkout.at(RepoRoot).isSameRepositoryAs(root)) {
    return null;
  }
  try {
    recordTouchedCheckout(sessionId, root);
    recordTouchedFile(sessionId, spellingOf(file, root));
  } catch (error) {
    stdout.warn(`The record-touched-checkout hook could not record ${file}: ${messageOf(error)}`);
  }
  return null;
};
