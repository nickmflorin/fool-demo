import type { ShellRun } from '@tooling/lib/shell';
import { commandNameOf, ShellCommand } from '@tooling/lib/shell';
import type { GhPullRequestSubcommand } from '@tooling/monorepo/config/pull-requests/gh-invocations';
import {
  GhPullRequestValueFlags,
  GhRepoFlag,
} from '@tooling/monorepo/config/pull-requests/gh-invocations';
import type { NumberedPullRequest } from '@tooling/monorepo/model/github/tool-calls';

import { Checkout } from '../checkouts/checkout.mts';

import { CheckoutRepositorySegments, FalseFlagValues } from './constants.mts';

/**
 * Defines what a write to a pull request acts on, whether a `gh pr` call, a GitHub API request or
 * the `pr-feedback` script makes it: a pull request named by number, or a branch named outright.
 */
export type GhPullRequestTarget =
  | (NumberedPullRequest & {
      readonly branch?: never;
      readonly headOwner?: never;
      readonly repository?: never;
    })
  | {
      readonly branch: string;
      /**
       * The owner of the fork the branch lives in, where the command names the branch as
       * `owner:branch`.
       */
      readonly headOwner?: string;
      readonly number?: never;
      /**
       * The repository the pull request is in, where the command names one with `-R` or `--repo`,
       * with `{owner}` standing in where that value names no owner.
       */
      readonly repository?: RepositorySegments;
    };

interface RepositorySegments {
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines one `gh pr` call read from a shell command.
 */
export interface GhPullRequestInvocation {
  /**
   * The flags the call passes, a flag that takes a value under its long name.
   */
  readonly flags: ReadonlySet<string>;
  readonly subcommand: GhPullRequestSubcommand;
  /**
   * The pull request or branch the call acts on, or null where the call names none and no
   * checked-out branch is found for it.
   */
  readonly target: GhPullRequestTarget | null;
}

/**
 * Defines what a read of the `gh pr` calls in a shell command runs with.
 */
export interface GhPullRequestInvocationsOptions {
  readonly cwd: string;
  /**
   * The depth to which wrappers and command substitutions are read into, or the default depth
   * where left out.
   */
  readonly maxDepth?: number;
  readonly subcommands: readonly GhPullRequestSubcommand[];
}

interface FlagArguments {
  readonly flags: ReadonlyMap<string, null | string>;
  readonly operand: string | undefined;
}

interface FlagWord {
  readonly following: string | undefined;
  readonly valueFlags: ReadonlyMap<string, string>;
  readonly word: string;
}

interface FlagRead {
  readonly entries: readonly (readonly [string, null | string])[];
  readonly switchedOff: readonly string[];
  readonly width: number;
}

interface TargetOfOperandOptions {
  readonly repoValue: null | string;
}

const RepoOptionWords = new Set(['-R', GhRepoFlag]);

const NumberOperand = /^\d+$/;

const PullRequestUrl =
  /^https?:\/\/github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/pull\/(?<number>\d+)(?:[/?#]|$)/;

const NoUrlMatch = { groups: undefined };

const NoCheckout = { branch: null };

const ForkBranchOperand = /^(?<owner>[^:/]+):(?!\/\/)(?<branch>.+)$/;

const FirstArgumentIndex = 1;

const commandWordIndexFrom = (words: readonly string[], start: number): number => {
  let index = start;
  let word = words.at(index);
  while (word?.startsWith('-') === true) {
    index += RepoOptionWords.has(word) ? 2 : 1;
    word = words.at(index);
  }
  return index;
};

const longFlagReadOf = ({ following, valueFlags, word }: FlagWord): FlagRead => {
  const assignment = word.indexOf('=');
  if (assignment !== -1) {
    const name = word.slice(0, assignment);
    const value = word.slice(assignment + 1);
    return {
      entries: [[name, value]],
      switchedOff: !valueFlags.has(name) && FalseFlagValues.has(value) ? [name] : [],
      width: 1,
    };
  }
  return valueFlags.has(word)
    ? { entries: [[word, following ?? null]], switchedOff: [], width: 2 }
    : { entries: [[word, null]], switchedOff: [], width: 1 };
};

const booleanEntriesOf = (flags: readonly string[]): FlagRead['entries'] =>
  flags.map(flag => [flag, null]);

const shortFlagReadOf = ({ following, valueFlags, word }: FlagWord): FlagRead => {
  const assignment = word.indexOf('=');
  const flags = Array.from(
    word.slice(1, assignment === -1 ? word.length : assignment),
    letter => `-${letter}`,
  );
  for (const [index, flag] of flags.entries()) {
    const name = valueFlags.get(flag);
    if (name !== undefined) {
      const isDetached = word.length === index + 2;
      const attached = word.slice(index + 2);
      return {
        entries: [
          ...booleanEntriesOf(flags.slice(0, index)),
          [
            name,
            isDetached ? (following ?? null) : attached.slice(attached.startsWith('=') ? 1 : 0),
          ],
        ],
        switchedOff: [],
        width: isDetached ? 2 : 1,
      };
    }
  }
  return {
    entries: booleanEntriesOf(flags),
    switchedOff:
      assignment !== -1 && FalseFlagValues.has(word.slice(assignment + 1)) ? flags.slice(-1) : [],
    width: 1,
  };
};

/**
 * Reads a command's words into the flags they pass and their first operand, where `valueFlags` maps
 * each spelling of a flag that takes a value to the long name its value is kept under.
 *
 * A flag that takes no value is switched off only by a false value written after `=`, as in
 * `--help=false`.
 */
export const flagArgumentsOf = (
  words: readonly string[],
  valueFlags: ReadonlyMap<string, string>,
): FlagArguments => {
  const flags = new Map<string, null | string>();
  let operand: string | undefined;
  let index = 0;
  let word = words.at(index);
  while (word !== undefined) {
    if (word.startsWith('-')) {
      const flagWord = { following: words.at(index + 1), valueFlags, word };
      const { entries, switchedOff, width } = word.startsWith('--')
        ? longFlagReadOf(flagWord)
        : shortFlagReadOf(flagWord);
      for (const [name, value] of entries) {
        flags.set(name, value);
      }
      for (const name of switchedOff) {
        flags.delete(name);
      }
      index += width;
    } else {
      operand ??= word;
      index += 1;
    }
    word = words.at(index);
  }
  return { flags, operand };
};

const repositoryOf = (repoValue: null | string): null | RepositorySegments => {
  if (repoValue === null) {
    return null;
  }
  const segments = repoValue.split('/');
  return {
    owner: segments.at(-2) ?? CheckoutRepositorySegments.owner,
    repo: repoValue.slice(repoValue.lastIndexOf('/') + 1),
  };
};

const branchTargetOf = (
  branch: string,
  { repoValue }: TargetOfOperandOptions,
): Extract<GhPullRequestTarget, { readonly branch: string }> => {
  const repository = repositoryOf(repoValue);
  return { branch, ...(repository === null ? {} : { repository }) };
};

const targetOfOperand = (
  operand: string,
  { repoValue }: TargetOfOperandOptions,
): GhPullRequestTarget => {
  const { groups } = PullRequestUrl.exec(operand) ?? NoUrlMatch;
  const number = NumberOperand.test(operand) ? operand : groups?.number;
  if (number === undefined) {
    const fork = ForkBranchOperand.exec(operand)?.groups;
    return {
      ...branchTargetOf(fork?.branch ?? operand, { repoValue }),
      ...(fork?.owner === undefined ? {} : { headOwner: fork.owner }),
    };
  }
  const repository = repositoryOf(repoValue);
  return {
    number: Number(number),
    owner: repository?.owner ?? groups?.owner ?? CheckoutRepositorySegments.owner,
    repo: repository?.repo ?? groups?.repo ?? CheckoutRepositorySegments.repo,
  };
};

const checkedOutTargetOf = (
  { directory, placed }: ShellRun,
  { repoValue }: TargetOfOperandOptions,
): GhPullRequestTarget | null => {
  const { branch } = (placed ? Checkout.containing(directory) : null) ?? NoCheckout;
  return branch === null ? null : branchTargetOf(branch, { repoValue });
};

const invocationsOf = (
  run: ShellRun,
  subcommands: readonly GhPullRequestSubcommand[],
): readonly GhPullRequestInvocation[] => {
  if (run.truncated || !run.words.slice(0, 1).some(word => commandNameOf(word) === 'gh')) {
    return [];
  }
  const groupIndex = commandWordIndexFrom(run.words, FirstArgumentIndex);
  if (run.words.at(groupIndex) !== 'pr') {
    return [];
  }
  const subcommandIndex = commandWordIndexFrom(run.words, groupIndex + 1);
  const subcommand = subcommands.find(candidate => candidate === run.words.at(subcommandIndex));
  if (subcommand === undefined) {
    return [];
  }
  const { flags, operand } = flagArgumentsOf(
    [
      ...run.words.slice(FirstArgumentIndex, groupIndex),
      ...run.words.slice(groupIndex + 1, subcommandIndex),
      ...run.words.slice(subcommandIndex + 1),
    ],
    GhPullRequestValueFlags[subcommand],
  );
  const targetOptions = { repoValue: flags.get(GhRepoFlag) ?? null };
  return [
    {
      flags: new Set(flags.keys()),
      subcommand,
      target:
        operand === undefined
          ? checkedOutTargetOf(run, targetOptions)
          : targetOfOperand(operand, targetOptions),
    },
  ];
};

/**
 * Reads the calls in a shell command that run one of the given `gh pr` subcommands, one invocation
 * per call, with the `{owner}` and `{repo}` placeholders standing where a pull request number names
 * no repository.
 *
 * The flags written before the subcommand are read with those after it, because `gh` accepts `-R`
 * ahead of `pr`.
 */
export const ghPullRequestInvocationsIn = (
  command: string,
  { cwd, maxDepth, subcommands }: GhPullRequestInvocationsOptions,
): readonly GhPullRequestInvocation[] =>
  ShellCommand.parse(command)
    .runs({ cwd, maxDepth })
    .flatMap(run => invocationsOf(run, subcommands));
