import type { DictionaryLine, ValidateResult } from './types.mts';

import { EntryPattern, IgnoredLinePattern } from './types.mts';

/**
 * Validates one dictionary's content against the four constraints, returning the violations rather
 * than reporting them, so the test file can exercise each one from a string.
 */
export const validate = (content: string): ValidateResult => {
  const errors: string[] = [];
  const entries: DictionaryLine[] = content
    .split('\n')
    .map((text, index) => ({ line: index + 1, text }))
    .filter(entry => !IgnoredLinePattern.test(entry.text));

  for (const entry of entries) {
    if (!EntryPattern.test(entry.text)) {
      errors.push(
        `line ${entry.line}: "${entry.text}" is not a single lowercase word (expected /${
          EntryPattern.source
        }/)`,
      );
    }
  }

  const sorted = [...entries].sort((first, second) => {
    if (first.text < second.text) {
      return -1;
    }
    return first.text > second.text ? 1 : 0;
  });
  for (const [index, entry] of entries.entries()) {
    const sortedEntry = sorted.at(index);
    if (sortedEntry !== undefined && entry.text !== sortedEntry.text) {
      errors.push(`line ${entry.line}: "${entry.text}" is out of order — the file must be sorted`);
      break;
    }
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.text)) {
      errors.push(`line ${entry.line}: "${entry.text}" is a duplicate entry`);
    }
    seen.add(entry.text);
  }
  return { errors, words: entries.map(entry => entry.text) };
};
