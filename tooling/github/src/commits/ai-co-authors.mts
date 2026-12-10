import { AiCodingTool, AiCodingTools } from '@tooling/monorepo/config/commits';

/**
 * Describes one co-author trailer that names an AI coding tool.
 */
export interface AiCoAuthorTrailer {
  /**
   * The trailer as the text carries it, from `Co-authored-by` through the closing `>` of its
   * address.
   */
  readonly line: string;
  readonly tool: AiCodingTool;
}

const LineStartTrailer = /^[ \t]*co-authored-by:[^\n]*?<[^>\n]+>/gim;

const AnywhereTrailer = /co-authored-by:[^\n]*?<[^>\n]+>/gi;

const toolOf = (trailer: string): AiCodingTool | null => {
  const email = trailer.slice(trailer.lastIndexOf('<') + 1, -1);
  return Object.values(AiCodingTool).find(tool => AiCodingTools[tool].email.test(email)) ?? null;
};

const trailersMatching = (text: string, pattern: RegExp): AiCoAuthorTrailer[] =>
  [...text.matchAll(pattern)].flatMap(([match]) => {
    const line = match.trim();
    const tool = toolOf(line);
    return tool === null ? [] : [{ line, tool }];
  });

/**
 * Lists the trailers of a commit message that name an AI coding tool as a co-author.
 *
 * Only a line opening on `Co-authored-by` counts, because that is the one place git and GitHub read
 * a trailer from, so a body quoting a trailer in prose is left alone.
 *
 * @param {string} message The whole commit message, header and body included.
 *
 * @returns {AiCoAuthorTrailer[]} The offending trailers, in the order the message carries them.
 */
export const aiCoAuthorTrailersOf = (message: string): AiCoAuthorTrailer[] =>
  trailersMatching(message, LineStartTrailer);

/**
 * Lists the co-author trailers naming an AI coding tool anywhere in a shell command's text.
 *
 * A command carries its message inside quotes, a heredoc or a second `-m`, so a trailer can sit
 * mid-line there and still become a line of the commit it writes.
 *
 * @param {string} command The shell command as an agent submits it.
 *
 * @returns {AiCoAuthorTrailer[]} The offending trailers, in the order the command carries them.
 */
export const aiCoAuthorTrailersIn = (command: string): AiCoAuthorTrailer[] =>
  trailersMatching(command, AnywhereTrailer);
