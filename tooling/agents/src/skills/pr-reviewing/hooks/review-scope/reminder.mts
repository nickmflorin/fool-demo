import { ReviewCheckByCorpusKind, ReviewReader } from '@tooling/monorepo/config/review-selection';
import { LocalRuleLabel } from '@tooling/monorepo/config/rules';
import type {
  IReviewFileClassifications,
  IReviewPathSelection,
  ReviewCorpusEntry,
} from '@tooling/monorepo/model';

import { TestsReaderCalls } from './constants.mts';

/**
 * Defines where a review's classified files were written and what their paths select.
 */
export interface ReminderSubject {
  /**
   * The file the classification was written to, which every bundler command reads.
   */
  readonly classificationPath: string;
  /**
   * The pull request's changed files, divided between the readers that review them.
   */
  readonly classified: IReviewFileClassifications;
  /**
   * The file the reviewed paths were written to.
   */
  readonly listPath: string;
  readonly selection: IReviewPathSelection;
  /**
   * The directory the test reviewer's rules and lenses are written to.
   */
  readonly testsDirectory: string;
}

const UnclassifiedOpening =
  'REVIEW SCOPE: the changed files of this pull request could not be classified, so no rules are ' +
  'loaded for it.';

/**
 * Composes the text handed to the agent reading the diff of a pull request whose changed files
 * could not be classified, naming the failure.
 *
 * A reviewing agent handed no text at all cannot tell that rule selection failed.
 */
export const unclassifiedReminderFor = (error: Error): string =>
  `${UnclassifiedOpening} ${error.message}`;

const summaryBlockOf = (summaryLines: readonly string[]): string[] => [
  '',
  'Changed files classified:',
  ...summaryLines,
];

/**
 * Composes the text handed to the agent reading the diff of a pull request none of whose changed
 * files is reviewed.
 */
export const unreviewedReminderFor = (summaryLines: readonly string[]): string =>
  [
    'REVIEW SCOPE: no changed file of this pull request is reviewed, so no rules are loaded ' +
      'for it.',
    ...summaryBlockOf(summaryLines),
  ].join('\n');

/**
 * Composes the text handed to the agent reading a pull request's diff: the protocol, the bundler
 * commands that read the classification file, and the paths of the selected rules and lenses. The
 * lenses are labelled as selected by path alone and narrowed further by the lines the diff adds
 * wherever a lens declares `content`.
 */
export const reminderFor = ({
  classificationPath,
  classified,
  listPath,
  selection,
  testsDirectory,
}: ReminderSubject): string => {
  const bundleCommand = `yarn rules:bundle --classification ${classificationPath}`;
  const mainCommands =
    classified.pathsFor(ReviewReader.Main).length === 0
      ? []
      : [
          `  ${bundleCommand} --manifest`,
          `  ${bundleCommand} --chunk 1    # one call per chunk the manifest lists, ` +
            'then verify the heading count matches',
          `  ${bundleCommand} --focus --chunk 1`,
        ];
  const testsCommands = TestsReaderCalls.flatMap(({ corpus, flags }) =>
    classified.testPathsFor(ReviewCheckByCorpusKind[corpus]).length === 0
      ? []
      : [`  ${bundleCommand} ${flags} --write ${testsDirectory}`],
  );
  const line = ({ rule }: ReviewCorpusEntry): string =>
    `- ${rule.path}${rule.loadsOnRead ? '' : ' [not loaded on read]'}` +
    (rule.isLocal() ? ` [${LocalRuleLabel}]` : '');
  return [
    'REVIEW SCOPE: this repository keeps its rules in .rule-library/, and ' +
      `${selection.notLoadedOnReadCount} of the ${selection.rules.length} rules governing the ` +
      `${classified.reviewablePaths.length} reviewed files listed in ${listPath} are not loaded ` +
      'on read, so reading a changed file ' +
      'will not load them. Load the rules the pr-reviewing skill selects by path before reading ' +
      'the diff, and hold every finding to .rule-library/workflow/code-review.md, which is in ' +
      `the selection. A rule marked ${LocalRuleLabel} binds this machine alone, and a finding ` +
      "resting on it is cited and worded as that rule's authority section says.",
    ...summaryBlockOf(classified.summaryLines),
    '',
    'Read them through the bundler rather than one file at a time, so nothing is dropped silently:',
    ...mainCommands,
    ...testsCommands,
    '',
    `Rules selected (${selection.rules.length}):`,
    ...selection.rules.map(line),
    '',
    `Review lenses by path alone (${selection.lenses.length}), which the pr-reviewing skill ` +
      'narrows further by the lines the diff adds where a lens declares `content`:',
    ...selection.lenses.map(line),
  ].join('\n');
};
