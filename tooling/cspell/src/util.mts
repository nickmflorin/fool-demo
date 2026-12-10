import { readdirSync } from 'node:fs';

import type { FixOutcome } from './types.mts';

import { DictionaryDir } from './dictionaries/project-dictionaries.mts';
import { IgnoredLinePattern } from './types.mts';

/**
 * Lists the dictionary files, so a family added to the directory is checked without an edit here.
 *
 * @param {string} [directory] The directory to list, the project's dictionaries by default.
 *
 * @returns {string[]} Every `.txt` file name in the directory, sorted by name.
 */
export const listDictionaries = (directory: string = DictionaryDir): string[] =>
  readdirSync(directory)
    .filter(name => name.endsWith('.txt'))
    .sort();

/**
 * Rewrites a dictionary's entries sorted, deduplicated and lowercased, keeping its leading header
 * (the `#` comment and blank lines every file opens with) exactly as written.
 *
 * The rewrite bails rather than guessing when a comment or blank line turns up after the first
 * entry: every dictionary keeps its header at the top, and reflowing an interspersed comment would
 * move it to wherever its text happened to sort.
 */
export const fixFormat = (content: string): FixOutcome => {
  const lines = content.split('\n');
  if (lines.at(-1) === '') {
    lines.pop();
  }

  const firstEntryIndex = lines.findIndex(line => !IgnoredLinePattern.test(line));
  if (firstEntryIndex === -1) {
    return { changed: false, content };
  }

  const header = lines.slice(0, firstEntryIndex);
  const body = lines.slice(firstEntryIndex);
  if (body.some(line => IgnoredLinePattern.test(line))) {
    return {
      error:
        'a comment or blank line appears after the first entry — fix the formatting by hand ' +
        'rather than risk reordering it',
    };
  }

  const fixed = [...header, ...[...new Set(body.map(line => line.toLowerCase()))].sort(), ''].join(
    '\n',
  );
  return { changed: fixed !== content, content: fixed };
};

/**
 * Returns the entries in `words` that CSpell's own probe findings never named, so removing them
 * would change nothing about what the checker currently reports.
 *
 * A possessive ("vad's") is what CSpell prints when the finding is a possessive form, even though
 * checking it strips the suffix before comparing against the dictionary, so the stripping is
 * invisible in the report. An entry is kept live by either its bare form or its possessive
 * appearing among the findings.
 */
export const findOrphans = (words: string[], probeFindings: Set<string>): string[] =>
  words.filter(word => !probeFindings.has(word) && !probeFindings.has(`${word}'s`));
