import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { fileAtRevision, resolveCommit } from '@tooling/github/git';
import { RuleFile, RuleTrees } from '@tooling/monorepo/model';

import type { RuleLosses } from './preservation.mts';

import { lostFacts, ruleFactsOf } from './preservation.mts';

/**
 * Defines how a rule stands between the base ref and the working tree.
 */
export const RuleStatus = {
  Compared: 'compared',
  New: 'new',
  Removed: 'removed',
} as const;

/**
 * Defines one way a rule stands between the base ref and the working tree.
 */
export type RuleStatus = (typeof RuleStatus)[keyof typeof RuleStatus];

/**
 * Defines one rule's entry in the report, which carries losses only for a rule that was compared.
 */
export type RuleReport = {
  /**
   * The rule's path from the repository root.
   */
  readonly rule: string;
} & (
  | { readonly losses: RuleLosses; readonly status: typeof RuleStatus.Compared }
  | { readonly losses?: never; readonly status: typeof RuleStatus.New | typeof RuleStatus.Removed }
);

/**
 * Defines one run of the command, as the command line spells it.
 */
export interface RulesPreserveOptions {
  /**
   * The ref each rule is compared against.
   */
  readonly base: string;
  /**
   * Whether the report prints as a JSON array rather than as lines.
   */
  readonly json: boolean;
  readonly repoRoot: string;
  /**
   * The rules to compare, as the command line named them.
   */
  readonly rules: readonly string[];
}

/**
 * Reads the command's options off the command line.
 *
 * @throws {RangeError}
 *   If a flag is unknown, `--base` is absent or has no ref after it, or no rule is named.
 */
export const rulesPreserveOptionsOf = (
  args: readonly string[],
  repoRoot: string,
): RulesPreserveOptions => {
  const flag = args.indexOf('--base');
  const base = args.at(flag + 1);
  if (flag === -1 || base === undefined || base.startsWith('-')) {
    throw new RangeError('--base takes a git ref, such as `--base origin/main`.');
  }
  const unknown = args.find(arg => arg.startsWith('-') && arg !== '--base' && arg !== '--json');
  if (unknown !== undefined) {
    throw new RangeError(`${unknown} is not a flag this command takes.`);
  }
  const rules = args.filter((arg, index) => !arg.startsWith('-') && index !== flag + 1);
  if (rules.length === 0) {
    throw new RangeError('Name at least one rule, such as `code-quality/react/state-modeling`.');
  }
  return { base, json: args.includes('--json'), repoRoot, rules };
};

/**
 * Resolves a rule as the command line named it to its path from the repository root, which a stem,
 * a path under the library and a path from the root all reach.
 */
export const rulePathOf = (rule: string): string => {
  const relative = rule.replace(/^\.\//, '');
  const file = relative.endsWith('.md') ? relative : `${relative}.md`;
  return file.startsWith(`${RuleTrees.rules.dir}/`) ? file : `${RuleTrees.rules.dir}/${file}`;
};

const reportOf = ({ base, repoRoot }: RulesPreserveOptions, rule: string): RuleReport => {
  const path = rulePathOf(rule);
  const before = fileAtRevision(repoRoot, base, path);
  if (!existsSync(join(repoRoot, path))) {
    if (before === null) {
      throw new RangeError(`${path} exists neither at ${base} nor in the working tree.`);
    }
    return { rule: path, status: RuleStatus.Removed };
  }
  if (before === null) {
    return { rule: path, status: RuleStatus.New };
  }
  return {
    losses: lostFacts(
      ruleFactsOf(RuleFile.from({ markdown: before })),
      ruleFactsOf(RuleFile.from({ path: join(repoRoot, path) })),
    ),
    rule: path,
    status: RuleStatus.Compared,
  };
};

/**
 * Compares every named rule with its version at the base ref.
 *
 * @throws {RangeError}
 *   If git cannot resolve the base ref, or a rule exists neither at it nor in the working tree.
 */
export const preservationReports = (options: RulesPreserveOptions): RuleReport[] => {
  if (resolveCommit(options.base, { cwd: options.repoRoot }) === null) {
    throw new RangeError(`git cannot resolve --base ${options.base} to a commit.`);
  }
  return options.rules.map(rule => reportOf(options, rule));
};

const lossLinesOf = (losses: RuleLosses): string[] => [
  ...losses.fences.map(first => `  fence: ${first}`),
  ...losses.identifiers.map(span => `  identifier: \`${span}\``),
  ...losses.numbers.map(number => `  number: ${number}`),
  ...losses.headings.map(heading => `  heading: ${heading}`),
  ...losses.incompressible.map(count => `  incompressible: ${count}`),
];

const bodyOf = (report: RuleReport): string[] => {
  switch (report.status) {
    case RuleStatus.Compared: {
      const lines = lossLinesOf(report.losses);
      return lines.length === 0 ? ['  nothing lost'] : lines;
    }
    case RuleStatus.New:
      return ['  new: nothing to compare'];
    case RuleStatus.Removed:
      return ['  removed: deleted in the working tree'];
  }
};

/**
 * Renders the lines a run prints for its reports: one block per rule, apart by a blank line, or one
 * JSON array.
 */
export const reportLines = (
  reports: readonly RuleReport[],
  { json }: Pick<RulesPreserveOptions, 'json'>,
): string[] =>
  json
    ? [JSON.stringify(reports, null, 2)]
    : reports.flatMap((report, index) => [
        ...(index === 0 ? [] : ['']),
        report.rule,
        ...bodyOf(report),
      ]);

/**
 * Runs the command: compares every named rule and prints what it found.
 *
 * @throws {RangeError} As {@link preservationReports} does.
 */
export const runRulesPreserve = (options: RulesPreserveOptions): void => {
  for (const line of reportLines(preservationReports(options), options)) {
    stdout.log(line);
  }
};

/**
 * Runs the command from its arguments and returns the process's exit code: zero once it has run,
 * whatever it reported, and one for input it cannot act on, which it explains on stderr.
 */
export const rulesPreserveExitCode = (args: readonly string[], repoRoot: string): number => {
  try {
    runRulesPreserve(rulesPreserveOptionsOf(args, repoRoot));
    return 0;
  } catch (error) {
    if (error instanceof RangeError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
};
