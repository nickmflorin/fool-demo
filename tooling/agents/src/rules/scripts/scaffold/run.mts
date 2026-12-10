import { stdout } from '@larder/node-lib/output/stdout';
import { RegionAgent, RuleOperations, RuleReviewers } from '@tooling/monorepo/config/rules';
import { Repository } from '@tooling/monorepo/model';

import { parityFindings } from '../../parity/validate.mts';

import { add, RuleScaffoldError } from './add.mts';

/**
 * Groups the errors `yarn rules:check` reports by their leading stem, for the human-readable audit.
 */
export const audit = async (
  repoRoot: string = Repository.current().root,
): Promise<Map<string, string[]>> => {
  const { loadEnforcers } = await import('../../parity/enforcers.mts');
  const groups = new Map<string, string[]>();
  for (const error of parityFindings(repoRoot, await loadEnforcers(repoRoot)).errors) {
    const key = error.split(':', 1).join('');
    const group = groups.get(key);
    if (group === undefined) {
      groups.set(key, [error]);
    } else {
      group.push(error);
    }
  }
  return groups;
};

/**
 * Defines the flags `add` reads off the command line.
 */
export interface ScaffoldFlags {
  /**
   * The `--classification` values split on commas, or null where the flag was not given.
   */
  classification: null | string[];
  /**
   * The `--description` value, or null where the flag was not given.
   */
  description: null | string;
  readonly excludes: string[];
  readonly globs: string[];
  /**
   * The `--only` value, or null where the flag was not given.
   */
  only: null | string;
  /**
   * The `--operations` values split on commas, or null where the flag was not given.
   */
  operations: null | string[];
  /**
   * The `--review` values split on commas, or null where the flag was not given.
   */
  review: null | string[];
}

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

const ScaffoldFlagTokens = [
  '--classification',
  '--description',
  '--exclude',
  '--glob',
  '--only',
  '--operations',
  '--review',
] as const;

type ScaffoldFlag = (typeof ScaffoldFlagTokens)[number];

const isScaffoldFlag = (token: string): token is ScaffoldFlag =>
  ScaffoldFlagTokens.includes(token as ScaffoldFlag);

const ScaffoldFlagReaders: Record<ScaffoldFlag, (flags: ScaffoldFlags, value: string) => void> = {
  '--classification': (flags, value) => {
    flags.classification = splitList(value);
  },
  '--description': (flags, value) => {
    flags.description = value;
  },
  '--exclude': (flags, value) => {
    flags.excludes.push(value);
  },
  '--glob': (flags, value) => {
    flags.globs.push(value);
  },
  '--only': (flags, value) => {
    flags.only = value;
  },
  '--operations': (flags, value) => {
    flags.operations = splitList(value);
  },
  '--review': (flags, value) => {
    flags.review = splitList(value);
  },
};

/**
 * Splits an argument list into its flags and its positional operands.
 *
 * @param {readonly string[]} argv The arguments after the subcommand.
 *
 * @throws {RuleScaffoldError} If a flag is not followed by a value of its own.
 *
 * @returns {{ flags: ScaffoldFlags, positional: string[] }} The flags and the operands, in order.
 */
export const parseArgs = (
  argv: readonly string[],
): { flags: ScaffoldFlags; positional: string[] } => {
  const flags: ScaffoldFlags = {
    classification: null,
    description: null,
    excludes: [],
    globs: [],
    only: null,
    operations: null,
    review: null,
  };
  const positional: string[] = [];

  const awaiting = argv.reduce<null | ScaffoldFlag>((flag, token) => {
    if (flag === null) {
      if (isScaffoldFlag(token)) {
        return token;
      }
      positional.push(token);
      return null;
    }
    if (token.startsWith('--')) {
      throw new RuleScaffoldError(`${flag} requires a value`);
    }
    ScaffoldFlagReaders[flag](flags, token);
    return null;
  }, null);
  if (awaiting !== null) {
    throw new RuleScaffoldError(`${awaiting} requires a value`);
  }
  return { flags, positional };
};

const reportAudit = async (repoRoot: string): Promise<number> => {
  const groups = await audit(repoRoot);
  if (groups.size === 0) {
    stdout.success('the rule library, its index and its mirrors are in parity');
    return 0;
  }
  for (const [stem, errors] of groups) {
    stdout.heading(`\n${stem}`);
    for (const error of errors) {
      stdout.error(`  ${error}`);
    }
  }
  return 1;
};

const scaffold = async (argv: readonly string[], repoRoot: string): Promise<number> => {
  let written: string[];
  try {
    const { flags, positional } = parseArgs(argv);
    written = await add(positional.at(0), flags, repoRoot);
  } catch (error) {
    if (error instanceof RuleScaffoldError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
  for (const path of written) {
    stdout.log(`created ${path}`);
  }
  stdout.log(
    'Author the stub bodies, then add the wiki page to its section index — the scaffold does not ' +
      'edit index.md files. Run `yarn rules:build` after every later edit to the library file.',
  );
  return 0;
};

/**
 * Runs one subcommand and resolves the exit code the process ends with.
 *
 * @param {readonly string[]} argv The arguments after the script's own path.
 * @param {string} [repoRoot] The repository root the trees sit under.
 *
 * @returns {Promise<number>} Zero on success, one on a refused or failing run, two on a misuse.
 */
export const run = async (
  argv: readonly string[],
  repoRoot: string = Repository.current().root,
): Promise<number> => {
  const subcommand = argv.at(0);
  if (subcommand === 'add') {
    return scaffold(argv.slice(1), repoRoot);
  }
  if (subcommand === 'audit') {
    return reportAudit(repoRoot);
  }
  stdout.error(
    'usage: yarn rules:scaffold add <stem> --description <text> --glob <glob> [--glob ' +
      `...]\n           [--exclude <glob> ...]\n           --operations ` +
      `${RuleOperations.join(',')} --review ${RuleReviewers.join(',')} --classification ` +
      `<node>[,<node> ...] [--only ` +
      `${Object.values(RegionAgent).join('|')}]\n       yarn rules:scaffold audit`,
    { icon: false },
  );
  return 2;
};
