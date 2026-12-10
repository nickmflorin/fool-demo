import { CheckPosture } from '@tooling/monorepo/config/checks';
import type { ScheduleRow } from '@tooling/monorepo/model/checks';

import type { CheckTarget, RunTargetOptions, ToolOutcome } from '../../run-target.mts';

import { runTarget } from '../../run-target.mts';

import { rewroteSection, section } from './sections.mts';

const warnAtMost = (posture: CheckPosture): CheckPosture => (posture === 'off' ? 'off' : 'warn');

/**
 * Lowers a schedule row to the postures a local file is checked at: every file check the row turns
 * on runs at `warn`, apart from Prettier, which keeps its cell, and the rule-diff check, which is
 * off.
 *
 * A local file is on no branch, so nothing in it can reach a commit or a pull request, and a
 * model-call pass over it would cost every Stop while judging nothing that matters.
 */
export const localCellsOf = (cells: ScheduleRow): ScheduleRow => ({
  ...cells,
  cspell: warnAtMost(cells.cspell),
  eslint: warnAtMost(cells.eslint),
  'eslint-typed': warnAtMost(cells['eslint-typed']),
  jsdoc: warnAtMost(cells.jsdoc),
  'rule-diff': CheckPosture.Off,
});

export interface LocalCheck {
  /**
   * The outcome of each checker across every checkout, with a checker that threw included as a
   * note.
   */
  readonly outcomes: readonly ToolOutcome[];
}

type LocalCheckOptions = Pick<RunTargetOptions, 'cells' | 'launchRoot' | 'trigger'>;

/**
 * Runs the trigger's checkers over each checkout's local files at the postures {@link localCellsOf}
 * lowers them to.
 *
 * The ledger is neither read nor written: it keys committed content, which a local file never
 * becomes.
 *
 * @param {readonly CheckTarget[]} targets The checkouts and their local files.
 * @param {LocalCheckOptions} options The trigger, its schedule row and the launch checkout.
 *
 * @returns {Promise<LocalCheck>} What each checker did.
 */
export const checkLocalFiles = async (
  targets: readonly CheckTarget[],
  { cells, launchRoot, trigger }: LocalCheckOptions,
): Promise<LocalCheck> => {
  const outcomes: ToolOutcome[] = [];
  for (const target of targets) {
    outcomes.push(
      ...(await runTarget(target, { cells: localCellsOf(cells), launchRoot, trigger })),
    );
  }
  return { outcomes };
};

export const LocalFilesHeading = 'Local files, which git ignores (reported, never held):';

/**
 * Composes the local files' block: every finding in the `warn` wording whatever posture produced
 * it, then the rewrites and the notes, under {@link LocalFilesHeading}.
 *
 * @param {LocalCheck} local What the checkers did over the local files.
 *
 * @returns {string} The block, or the empty string where there is nothing to say.
 */
export const localSection = ({ outcomes }: LocalCheck): string => {
  const body = [
    ...outcomes
      .filter(entry => entry.outcome.findings.length > 0)
      .map(entry => section({ ...entry, posture: 'warn' })),
    rewroteSection(outcomes, 'local file'),
    outcomes.flatMap(entry => entry.outcome.notes).join('\n'),
  ].filter(part => part !== '');
  return body.length > 0 ? [LocalFilesHeading, ...body].join('\n\n') : '';
};
