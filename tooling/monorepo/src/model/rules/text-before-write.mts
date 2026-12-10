import { existsSync, readFileSync } from 'node:fs';

import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { field, stringField } from '@tooling/lib/claude-hooks';

const reversedEdit = (text: string, edit: unknown): string | undefined => {
  const old = stringField(edit, 'old_string');
  const replacement = stringField(edit, 'new_string');
  const start = replacement === undefined || replacement === '' ? -1 : text.indexOf(replacement);
  if (
    old === undefined ||
    replacement === undefined ||
    start === -1 ||
    text.includes(replacement, start + 1)
  ) {
    return undefined;
  }
  return `${text.slice(0, start)}${old}${text.slice(start + replacement.length)}`;
};

/**
 * Rebuilds a file as it was before an `Edit` or `MultiEdit`, or returns undefined where it cannot
 * do so with certainty.
 *
 * The function mirrors {@link textAfterEditsOf} for a recorder that runs after the write, when the
 * file on disk is already the edited text. A `content` write, an empty or missing replacement, and
 * a replacement that occurs more than once in the text each leave the original ambiguous, so each
 * returns undefined rather than a guess.
 *
 * @param {unknown} input The tool input of the write.
 * @param {string} text The file as written.
 *
 * @returns {string | undefined} The file before the write, or undefined where it cannot be rebuilt.
 */
export const textBeforeEditsOf = (input: unknown, text: string): string | undefined => {
  if (stringField(input, 'content') !== undefined) {
    return undefined;
  }
  const edits = field(input, 'edits');
  const each: unknown[] = Array.isArray(edits) ? edits : [input];
  return each.reduceRight<string | undefined>(
    (current, edit) => (current === undefined ? undefined : reversedEdit(current, edit)),
    text,
  );
};

/**
 * Reads the file a write is about to change, or an empty text where it does not exist yet or cannot
 * be read, warning of an unreadable file.
 */
export const textBeforeWrite = (absolutePath: string): string => {
  if (!existsSync(absolutePath)) {
    return '';
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    stdout.warn(`The text-before-write check ignored ${absolutePath}: ${messageOf(error)}`);
    return '';
  }
};
