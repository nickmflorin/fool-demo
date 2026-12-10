/**
 * Prints how the context budget's figures move between two checkouts, one line per figure that
 * differs, and prints nothing when they agree.
 *
 * Neither checkout's committed ledger is read or written: the two trees are measured as they stand,
 * which is what lets CI compare a pull request's head against the commit it forked from without
 * either side's ledger having to be current.
 *
 * Arguments:
 * - `<base>`: the checkout directory the figures are compared from, resolved against the directory
 *   the command was typed in.
 * - `<head>`: the checkout directory the figures are compared to, resolved the same way.
 * - `--markdown-out <path>`: also writes the deltas to that path as a table, for a pull request
 *   comment; stdout stays the aligned plain text either way.
 *
 * @example
 * yarn context-budget:compare ../larder-base .
 *
 * @example
 * yarn context-budget:compare --markdown-out /tmp/context-delta.md ../larder-base .
 */
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { bandLegend, deltaTable } from '../../ledger/markdown.mts';
import { deltaLines, ledgerDiff } from '../../ledger/report.mts';

const MarkdownOutFlag = '--markdown-out';

export const Usage =
  `usage: yarn context-budget:compare [${MarkdownOutFlag} <path>] <base-checkout> ` +
  '<head-checkout>\n';

/**
 * Defines a comparison the command line asked for, with every path absolute.
 */
export interface CompareRequest {
  readonly base: string;
  readonly head: string;
  readonly markdownOut: null | string;
}

/**
 * Reads the comparison off the command line, or null when the arguments cannot be read.
 */
export const compareRequestOf = (args: readonly string[], cwd: string): CompareRequest | null => {
  const flagAt = args.indexOf(MarkdownOutFlag);
  const markdownOut = flagAt === -1 ? null : (args.at(flagAt + 1) ?? null);
  const checkouts =
    flagAt === -1 ? args : args.filter((_arg, index) => index !== flagAt && index !== flagAt + 1);
  const base = checkouts.at(0);
  const head = checkouts.at(1);
  if (base === undefined || head === undefined || (flagAt !== -1 && markdownOut === null)) {
    return null;
  }
  return {
    base: resolve(cwd, base),
    head: resolve(cwd, head),
    markdownOut: markdownOut === null ? null : resolve(cwd, markdownOut),
  };
};

/**
 * Defines where the command writes, so a run can be observed without a process.
 */
export interface CompareOutput {
  readonly stderr: (text: string) => void;
  readonly stdout: (text: string) => void;
}

export const runCompare = (args: readonly string[], cwd: string, output: CompareOutput): 0 | 2 => {
  const request = compareRequestOf(args, cwd);
  if (request === null) {
    output.stderr(Usage);
    return 2;
  }
  const missing = [request.base, request.head].find(checkout => !existsSync(checkout));
  if (missing !== undefined) {
    output.stderr(`${missing} does not exist.\n`);
    return 2;
  }

  const deltas = ledgerDiff(request);
  if (request.markdownOut !== null) {
    const table = deltaTable(deltas);
    writeFileSync(
      request.markdownOut,
      table.length === 0 ? '' : `${[...table, '', bandLegend()].join('\n')}\n`,
    );
  }
  const lines = deltaLines(deltas);
  if (lines.length > 0) {
    output.stdout(`${lines.join('\n')}\n`);
  }
  return 0;
};
