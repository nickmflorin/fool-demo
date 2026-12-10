import { readFileSync } from 'node:fs';

import yaml from 'js-yaml';

const FrontmatterPattern = /^---\n([\s\S]*?)\n---/;

const isMapping = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Defines what a parse of frontmatter names in the errors it throws.
 */
export interface ParseFrontmatterOptions {
  /**
   * The file or text the markdown came from, which opens each error message.
   *
   * @default 'The markdown'
   */
  readonly source?: string;
}

/**
 * Parses the YAML frontmatter block that opens a markdown text.
 *
 * @param {string} markdown The text, opening with its frontmatter block.
 * @param {ParseFrontmatterOptions} [options] The source the errors name.
 *
 * @throws {TypeError} If the text opens with no frontmatter block, or the block is not a mapping.
 *
 * @returns {Readonly<Record<string, unknown>>} The block's mapping.
 */
export const parseFrontmatter = (
  markdown: string,
  { source = 'The markdown' }: ParseFrontmatterOptions = {},
): Readonly<Record<string, unknown>> => {
  const block = FrontmatterPattern.exec(markdown)?.at(1);
  if (block === undefined) {
    throw new TypeError(`${source} opens with no YAML frontmatter block.`);
  }
  const parsed = yaml.load(block);
  if (!isMapping(parsed)) {
    throw new TypeError(`${source} carries frontmatter that is not a mapping.`);
  }
  return parsed;
};

/**
 * Strips the frontmatter block that opens a markdown text, leaving a text that opens with none
 * unchanged.
 */
export const bodyAfterFrontmatter = (markdown: string): string =>
  markdown.replace(FrontmatterPattern, '');

/**
 * Reads the YAML frontmatter block that opens a markdown file.
 *
 * @throws {TypeError} If the file opens with no frontmatter block, or the block is not a mapping.
 */
export const readFrontmatter = (path: string): Readonly<Record<string, unknown>> =>
  parseFrontmatter(readFileSync(path, 'utf8'), { source: path });
