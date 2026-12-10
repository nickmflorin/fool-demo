import { relative, resolve } from 'node:path';

import { blocksOf, changedBlocksSince, shapeFindingsOf } from '../../../../jsdoc/index.mts';
import { SymbolIndex } from '../../../../sweeps/symbols/index.mts';

interface ParsedArguments {
  /**
   * The ref `--base` named, or null where the command named files instead.
   */
  readonly base: null | string;
  /**
   * The files the command named, with `--base` and the ref after it removed.
   */
  readonly named: string[];
}

/**
 * Reads a command line into the base ref and the files named beside it.
 *
 * @throws {TypeError} If `--base` has no ref after it.
 *
 * @returns {ParsedArguments} The ref, or null, and the named files.
 */
export const inventoryArgumentsOf = (args: readonly string[]): ParsedArguments => {
  const baseIndex = args.indexOf('--base');
  if (baseIndex === -1) {
    return { base: null, named: [...args] };
  }
  const base = args.at(baseIndex + 1);
  if (base === undefined) {
    throw new TypeError('Expected a ref after --base.');
  }
  return {
    base,
    named: args.filter((_, index) => index !== baseIndex && index !== baseIndex + 1),
  };
};

interface ListingQuery {
  /**
   * The ref changed lines are measured against, or null to list every block of the named files.
   */
  readonly base: null | string;
  /**
   * The files to list, ignored where a base is given.
   */
  readonly named: readonly string[];
  /**
   * The checkout the files and the diff are read in.
   */
  readonly root: string;
}

const linkFindingsOf = (names: readonly string[]): string[] =>
  names.length === 0 ? [] : [`link: ${names.map(name => `\`${name}\``).join(', ')}`];

/**
 * Lists the JSDoc blocks of the named files, or those a change since the base touched, each with
 * the findings the shape check reports on it and the backticked names it could link, which are the
 * names declared in or imported into the block's own file.
 *
 * @returns {string[]}
 *   One line per block, each followed by one indented `!` line per finding and, where the block has
 *   any, one listing the names it could link.
 */
export const inventoryListingFor = ({ base, named, root }: ListingQuery): string[] => {
  const symbols = new SymbolIndex({ root });
  return (
    base === null
      ? named.flatMap(file => blocksOf(relative(root, resolve(file)), { root }))
      : changedBlocksSince({ base, root })
  ).flatMap(({ block, file }) => {
    const owner = block.owner === null ? '' : ` in ${block.owner}`;
    return [
      `${file}:${String(block.line)} [${block.kind}${owner}] ${block.declaration.slice(0, 72)}`,
      ...shapeFindingsOf(block).map(finding => `    ! ${finding}`),
      ...linkFindingsOf(symbols.linkableNamesIn(block.text, file)).map(
        finding => `    ! ${finding}`,
      ),
    ];
  });
};
