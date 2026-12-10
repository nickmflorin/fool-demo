import { FileWrite } from '@tooling/lib/claude-hooks';

/**
 * Rebuilds the text a write leaves from the file's text before it, appending a replacement whose
 * original is missing from that text.
 */
export const textAfterEditsOf = (input: unknown, before: string): string =>
  new FileWrite(input).textAfter(before);
