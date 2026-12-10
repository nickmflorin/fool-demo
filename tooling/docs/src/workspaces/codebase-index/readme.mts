import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Defines the directory a README path resolves against.
 */
export interface ReadmeOptions {
  /**
   * The repository root the package's path is relative to.
   */
  readonly root: string;
}

const plainText = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

const isProseLine = (text: string): boolean =>
  text !== '' && !text.startsWith('#') && !text.startsWith('[!') && !text.startsWith('>');

/**
 * Reads the first prose sentence of a package's README, for a manifest format with nowhere to put a
 * description.
 *
 * @param {string} packageDir The package's repository-relative path.
 * @param {ReadmeOptions} options The root the path resolves against.
 *
 * @returns {string | undefined} The sentence as plain text, or undefined when there is none.
 */
export const readmeSentence = (packageDir: string, { root }: ReadmeOptions): string | undefined => {
  const path = join(root, packageDir, 'README.md');
  if (!existsSync(path)) {
    return undefined;
  }
  const prose = readFileSync(path, 'utf8')
    .split('\n')
    .map(line => line.trim())
    .find(isProseLine);
  if (prose === undefined) {
    return undefined;
  }
  return plainText(/^(.*?[.!?])(\s|$)/.exec(prose)?.at(1) ?? prose);
};
