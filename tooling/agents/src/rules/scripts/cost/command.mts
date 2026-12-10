import { stdout } from '@larder/node-lib/output/stdout';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type { TextColumn } from '@tooling/lib/text-columns';
import { TextAlignment, textTableLinesOf } from '@tooling/lib/text-columns';
import type { IRepository } from '@tooling/monorepo/model';

import type { RuleCost } from './measure.mts';

import { ruleCosts } from './measure.mts';

/**
 * Defines one run of the listing, as the command line spells it.
 */
export interface RulesCostOptions {
  /**
   * Whether the rows print as a JSON array rather than the table.
   */
  readonly json: boolean;
  readonly repository: IRepository;
  /**
   * The number of the largest rows that print, or `null` for all of them.
   */
  readonly top: null | number;
}

/**
 * Reads the listing's options off the command line.
 *
 * @throws {RangeError} If `--top` is not followed by a positive integer.
 */
export const rulesCostOptionsOf = (
  args: readonly string[],
  repository: IRepository,
): RulesCostOptions => {
  const flag = args.indexOf('--top');
  if (flag === -1) {
    return { json: args.includes('--json'), repository, top: null };
  }
  const top = positiveIntegerOf(args.at(flag + 1));
  if (top === null) {
    throw new RangeError('--top takes a positive integer, such as `--top 20`.');
  }
  return { json: args.includes('--json'), repository, top };
};

const listOf = (values: readonly string[]): string =>
  values.length === 0 ? '-' : values.join(',');

const Columns: readonly TextColumn<RuleCost>[] = [
  {
    align: TextAlignment.Right,
    cellOf: cost => cost.tokens.toLocaleString('en-US'),
    title: 'tokens',
  },
  {
    align: TextAlignment.Right,
    cellOf: cost => cost.bytes.toLocaleString('en-US'),
    title: 'bytes',
  },
  { cellOf: cost => cost.tier, title: 'tier' },
  { cellOf: cost => listOf(cost.operations), title: 'ops' },
  { cellOf: cost => listOf(cost.review), title: 'review' },
  { align: TextAlignment.Right, cellOf: cost => String(cost.kinds), title: 'kinds' },
  {
    align: TextAlignment.Right,
    cellOf: cost => (cost.wiki === null ? '-' : cost.wiki.toLocaleString('en-US')),
    title: 'wiki',
  },
  { cellOf: cost => cost.rule, title: 'rule' },
];

/**
 * Renders rows as an aligned table, header first, with no trailing whitespace on a line.
 */
export const renderTable = (costs: readonly RuleCost[]): string[] =>
  textTableLinesOf(costs, Columns);

/**
 * Renders the lines a run prints for the rows it measured, limited to the largest `top` of them.
 */
export const costLines = (costs: readonly RuleCost[], options: RulesCostOptions): string[] => {
  const shown = options.top === null ? costs : costs.slice(0, options.top);
  return options.json ? [JSON.stringify(shown, null, 2)] : renderTable(shown);
};

/**
 * Runs the listing: measures the library and prints what it found.
 */
export const runRulesCost = (options: RulesCostOptions): void => {
  for (const line of costLines(ruleCosts(options.repository), options)) {
    stdout.log(line);
  }
};

/**
 * Runs the listing from the command line's arguments, and resolves the exit code the process ends
 * with.
 *
 * @param {readonly string[]} args The arguments after the script's own path.
 * @param {IRepository} repository The repository the library sits under.
 *
 * @returns {number} Zero on success, one on an option the listing refuses.
 */
export const rulesCostExitCode = (args: readonly string[], repository: IRepository): number => {
  try {
    runRulesCost(rulesCostOptionsOf(args, repository));
    return 0;
  } catch (error) {
    if (error instanceof RangeError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
};
