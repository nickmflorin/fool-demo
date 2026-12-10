import type { ParsedArgumentsOf } from '@larder/node-lib/cli';
import {
  ArgumentsError,
  ArgumentsErrorKind,
  commaList,
  Command,
  InvalidArgumentError,
  Option,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type {
  LensesMode,
  ReviewCheckChoiceFlag,
  ReviewCheckChoices,
  ReviewSelectionLists,
  TestScope,
} from '@tooling/monorepo/model';
import {
  LensesModes,
  ReviewCheck,
  ReviewCheckChoiceFlags,
  ReviewChecks,
  ReviewModeRequest,
  TestScopes,
} from '@tooling/monorepo/model';

import {
  SelectionFlag,
  selectionNamesOf,
  selectionOperandOf,
  SelectionOptionDescriptions,
} from '../../rules/selection-options.mts';

const TestPairsHint = 'comma separated check:scope pairs such as rules:none,correctness:all';

const TestScopeList = TestScopes.join(', ');

const TestsHint = `one of ${TestScopeList} for every check, or ${TestPairsHint}`;

const CheckList = ReviewChecks.join(', ');

const isReviewCheck = (value: string): value is ReviewCheck =>
  ReviewChecks.includes(value as ReviewCheck);

const isTestScope = (value: string): value is TestScope => TestScopes.includes(value as TestScope);

const parseCheck = (name: string): ReviewCheck => {
  if (!isReviewCheck(name)) {
    throw new InvalidArgumentError(`${name} is not a check; use ${CheckList}.`);
  }
  return name;
};

const parseTestScope = (name: string): TestScope => {
  if (!isTestScope(name)) {
    throw new InvalidArgumentError(`${name} is not a test scope; use ${TestScopeList}.`);
  }
  return name;
};

const testsOfScope = (scope: TestScope): Record<ReviewCheck, TestScope> => ({
  [ReviewCheck.Correctness]: scope,
  [ReviewCheck.Lenses]: scope,
  [ReviewCheck.Rules]: scope,
});

const testsOfPairs = (pairs: readonly string[]): Partial<Record<ReviewCheck, TestScope>> =>
  pairs.reduce<Partial<Record<ReviewCheck, TestScope>>>((tests, pair) => {
    const separator = pair.indexOf(':');
    if (separator === -1) {
      throw new InvalidArgumentError(`${pair} is not a check:scope pair.`);
    }
    const check = parseCheck(pair.slice(0, separator).trim());
    if (tests[check] !== undefined) {
      throw new InvalidArgumentError(`${check} is named twice.`);
    }
    return { ...tests, [check]: parseTestScope(pair.slice(separator + 1).trim()) };
  }, {});

/**
 * Parses a comma-separated list into the review checks it names.
 *
 * @throws {InvalidArgumentError} Where the list is empty or names something that is not a check.
 */
export const parseChecks = (value: string): readonly ReviewCheck[] => {
  const names = commaList(value);
  if (names.length === 0) {
    throw new InvalidArgumentError(`name at least one check of ${CheckList}.`);
  }
  return names.map(name => parseCheck(name));
};

/**
 * Parses a tests value into the test scope each review check reads: one scope for every check, or
 * a scope for each check a `check:scope` pair names.
 *
 * @throws {InvalidArgumentError}
 *   Where the value is empty, names an unknown check or scope, names a check twice, or lists more
 *   than one scope without pairing each with a check.
 */
export const parseTests = (value: string): Partial<Record<ReviewCheck, TestScope>> => {
  const items = commaList(value);
  if (items.length === 0) {
    throw new InvalidArgumentError(
      `name one of ${TestScopeList}, or check:scope pairs separated by commas.`,
    );
  }
  if (value.includes(':')) {
    return testsOfPairs(items);
  }
  if (items.length > 1) {
    throw new InvalidArgumentError('a list of tests takes check:scope pairs.');
  }
  return testsOfScope(parseTestScope(value.trim()));
};

/**
 * Parses an `on` or `off` value into the switch it sets.
 *
 * @throws {InvalidArgumentError} Where the value is neither `on` nor `off`.
 */
export const parseSwitch = (value: string): boolean => {
  switch (value) {
    case 'off':
      return false;
    case 'on':
      return true;
    default:
      throw new InvalidArgumentError(`${value} is not on or off.`);
  }
};

/**
 * Builds the run setting of every review check, on for the checks named and off for the rest.
 */
export const runOfChecks = (checks: readonly ReviewCheck[]): Record<ReviewCheck, boolean> => ({
  [ReviewCheck.Correctness]: checks.includes(ReviewCheck.Correctness),
  [ReviewCheck.Lenses]: checks.includes(ReviewCheck.Lenses),
  [ReviewCheck.Rules]: checks.includes(ReviewCheck.Rules),
});

const isLensesMode = (value: string): value is LensesMode =>
  LensesModes.includes(value as LensesMode);

const parseLensesMode = (value: string): LensesMode => {
  if (!isLensesMode(value)) {
    throw new InvalidArgumentError(`${value} is not a lenses mode; use ${LensesModes.join(', ')}.`);
  }
  return value;
};

const isCheckChoiceFlag = (value: string): value is ReviewCheckChoiceFlag =>
  ReviewCheckChoiceFlags.includes(value as ReviewCheckChoiceFlag);

const MemberChoiceParsers: Record<ReviewCheckChoiceFlag, (value: string) => ReviewCheckChoices> = {
  checks: value => ({ run: runOfChecks(parseChecks(value)) }),
  lenses: value => ({ mode: parseLensesMode(value) }),
  refutation: value => ({ refutation: parseSwitch(value) }),
  tests: value => ({ tests: parseTests(value) }),
};

const MemberChoiceForm = '<number>:<option>=<value>';

const MemberOptionList = ReviewCheckChoiceFlags.join(', ');

const MemberChoiceHint = `${MemberChoiceForm} with option one of ${MemberOptionList}, repeatable`;

/**
 * Parses one `<number>:<option>=<value>` value of `--member` into the check option it sets for
 * that pull request, added to the options the earlier values set.
 *
 * @throws {InvalidArgumentError}
 *   Where the value is not of that form, its number is not a pull request number, its option is not
 *   a check option or its value does not parse, or the pull request already sets the option.
 */
export const parseMemberChoice = (
  value: string,
  previous: ReadonlyMap<number, ReviewCheckChoices> = new Map(),
): ReadonlyMap<number, ReviewCheckChoices> => {
  const numberEnd = value.indexOf(':');
  const flagEnd = value.indexOf('=');
  if (numberEnd === -1 || flagEnd < numberEnd) {
    throw new InvalidArgumentError(`${value} is not ${MemberChoiceForm}.`);
  }
  const number = positiveIntegerOf(value.slice(0, numberEnd).trim());
  if (number === null) {
    throw new InvalidArgumentError(`${value.slice(0, numberEnd)} is not a pull request number.`);
  }
  const flag = value.slice(numberEnd + 1, flagEnd).trim();
  if (!isCheckChoiceFlag(flag)) {
    throw new InvalidArgumentError(`${flag} is not a check option; use ${MemberOptionList}.`);
  }
  const chosen = previous.get(number) ?? {};
  const choice = MemberChoiceParsers[flag](value.slice(flagEnd + 1).trim());
  if (Object.keys(choice).some(key => Object.hasOwn(chosen, key))) {
    throw new InvalidArgumentError(`#${number} names ${flag} twice.`);
  }
  return new Map(previous).set(number, { ...chosen, ...choice });
};

/**
 * Defines the help text of the options that choose which checks a review runs and how.
 */
export const CheckOptionDescriptions = Object.freeze({
  checks: `the checks this review runs, a comma list of ${CheckList}; the others are off`,
  fallBack:
    'take the fallback value of every setting the config leaves to ask that no flag answers',
  lenses: `how the lenses are read: ${LensesModes.join(' or ')}`,
  member: `one pull request's own value of a check option: ${MemberChoiceHint}`,
  refutation: 'whether the findings are put through refutation',
  tests: `the test files each check reads: ${TestsHint}`,
} as const);

/**
 * Defines the options a review's preparation command line takes, as parsed, whichever command
 * names the pull requests.
 */
export interface ReviewPreparationArguments {
  readonly choices: ReviewCheckChoices;
  /**
   * The choice to take the fallback value of every setting the config leaves to ask.
   */
  readonly fallBack: boolean;
  readonly mode: ReviewModeRequest;
  /**
   * The directory the review files and the corpora are written to, relative to the caller's.
   */
  readonly out: string;
  readonly selection: ReviewSelectionLists;
}

const ReviewModeRequests = Object.values(ReviewModeRequest);

/**
 * Builds a command line under the given name that takes the options of a review's preparation,
 * leaving the caller to declare the pull requests it names.
 */
export const reviewPreparationCommandNamed = (name: string) =>
  Command.named(name)
    .requiredOption('--out <dir>', 'the directory the review files and the corpus are written to')
    .addOption(
      new Option('--mode <request>', 'the review mode the request named')
        .choices(ReviewModeRequests)
        .default(ReviewModeRequest.Authorship),
    )
    .option('--checks <list>', CheckOptionDescriptions.checks, parseChecks)
    .option('--tests <spec>', CheckOptionDescriptions.tests, parseTests)
    .addOption(new Option('--lenses <mode>', CheckOptionDescriptions.lenses).choices(LensesModes))
    .option('--refutation <on|off>', CheckOptionDescriptions.refutation, parseSwitch)
    .option('--fall-back', CheckOptionDescriptions.fallBack)
    .option(
      `${SelectionFlag.Include} <codes>`,
      SelectionOptionDescriptions[SelectionFlag.Include],
      selectionOperandOf,
    )
    .option(
      `${SelectionFlag.Exclude} <codes>`,
      SelectionOptionDescriptions[SelectionFlag.Exclude],
      selectionOperandOf,
    )
    .option(
      `${SelectionFlag.Preset} <names>`,
      SelectionOptionDescriptions[SelectionFlag.Preset],
      selectionOperandOf,
    );

/**
 * Reads the parsed options of a review's preparation into its arguments, refusing a selection flag
 * that is repeated or empty.
 */
export const reviewPreparationArgumentsOf = (
  options: ParsedArgumentsOf<ReturnType<typeof reviewPreparationCommandNamed>>['options'],
): Result<ReviewPreparationArguments, ArgumentsError> => {
  const exclude = selectionNamesOf(SelectionFlag.Exclude, options.exclude);
  const include = selectionNamesOf(SelectionFlag.Include, options.include);
  const presets = selectionNamesOf(SelectionFlag.Preset, options.preset);
  const refused = [exclude, include, presets].find(read => read.error !== undefined);
  if (refused?.error !== undefined) {
    return {
      error: new ArgumentsError({ detail: refused.error, kind: ArgumentsErrorKind.Invalid }),
    };
  }
  return {
    data: {
      choices: {
        mode: options.lenses,
        refutation: options.refutation,
        run: options.checks === undefined ? undefined : runOfChecks(options.checks),
        tests: options.tests,
      },
      fallBack: options.fallBack === true,
      mode: options.mode,
      out: options.out,
      selection: {
        ...(exclude.names === undefined ? {} : { exclude: exclude.names }),
        ...(include.names === undefined ? {} : { include: include.names }),
        ...(presets.names === undefined ? {} : { presets: presets.names }),
      },
    },
  };
};
