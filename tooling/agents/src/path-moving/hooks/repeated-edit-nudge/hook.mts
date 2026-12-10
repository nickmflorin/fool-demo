import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Hook } from '@tooling/lib/claude-hooks';
import { field, hookStateDir, sessionSegment, stringField } from '@tooling/lib/claude-hooks';

const NudgeAfter = 6;

/**
 * Defines the shortest replacement the hook counts: a shorter one recurs in every file.
 */
const ShortestReplacement = 12;

const Nudge =
  'repeated-edit-nudge: this is the sixth edit in this session that writes the same replacement. ' +
  'A change repeated across files is one command, not an edit per file: `yarn move:paths <from> ' +
  '<to>` for a path that moved, which repoints every importer from the syntax tree, and ' +
  'otherwise one scripted rewrite over the files `git grep -l` lists, run once and read through ' +
  '`git diff --stat`.';

/**
 * Answers the edit that makes a session's sixth with the same replacement text with the repoint
 * command, and every other edit with nothing.
 *
 * The hook never blocks, because a wide edit is sometimes the right one.
 */
export const hook: Hook = payload => {
  const input = field(payload, 'tool_input');
  const replacement = stringField(input, 'new_string');
  if (
    replacement === undefined ||
    replacement.length < ShortestReplacement ||
    replacement === stringField(input, 'old_string')
  ) {
    return null;
  }
  const stateDir = hookStateDir('claude-repeated-edits', process.env.REPEATED_EDIT_STATE_DIR);
  const counter = join(
    stateDir,
    `${sessionSegment(stringField(payload, 'session_id') ?? 'nosession')}-${createHash('sha1')
      .update(replacement)
      .digest('hex')}`,
  );
  const count = (existsSync(counter) ? Number(readFileSync(counter, 'utf8')) : 0) + 1;
  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(counter, String(count));
  } catch (error) {
    stdout.warn(`The repeated-edit-nudge hook could not count an edit: ${messageOf(error)}`);
    return null;
  }
  return count === NudgeAfter ? { additionalContext: Nudge, hookEventName: 'PostToolUse' } : null;
};
