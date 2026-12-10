import isIgnored from '@commitlint/is-ignored';

import { aiCoAuthorTrailersOf } from './ai-co-authors.mts';

/**
 * Defines the name commitlint knows the AI co-author rule by, in a config's `rules` and in the
 * bracket that closes each failure it prints.
 */
export const NoAiCoAuthorRule = 'no-ai-co-author';

/**
 * Describes the commit commitlint hands a rule, narrowed to the one field this rule reads.
 */
export interface ParsedCommit {
  /**
   * The whole message as commitlint read it, trailers included.
   */
  readonly raw?: null | string;
}

/**
 * Reports a commit message whose trailers credit an AI coding tool as a co-author.
 *
 * GitHub reads a co-author trailer as a statement of authorship and credits it on the commit and
 * the contributor graph, so a tool that helped write a change is not named there.
 *
 * @param {ParsedCommit} parsed The commit as commitlint parsed it.
 *
 * @returns {[boolean, string]} Whether the message passes, and what commitlint prints when not.
 */
export const noAiCoAuthor = (parsed: ParsedCommit): [boolean, string] => {
  const trailers = aiCoAuthorTrailersOf(parsed.raw ?? '');
  const named = trailers.map(trailer => `"${trailer.line}"`).join(', ');
  return [trailers.length === 0, `remove the AI co-author trailer, which credits a tool: ${named}`];
};

/**
 * Decides whether commitlint skips a message: one commitlint's own defaults skip, unless the
 * message credits an AI coding tool.
 *
 * The defaults of commitlint skip every rule on a fixup, revert, merge or release message, and a
 * squash merge copies such a commit's trailers onto `main`, so a skipped message must credit no
 * tool.
 *
 * @param {string} message The whole commit message, trailers included.
 *
 * @returns {boolean} Whether commitlint skips the message.
 */
export const isIgnoredMessage = (message: string): boolean =>
  isIgnored(message) && aiCoAuthorTrailersOf(message).length === 0;
