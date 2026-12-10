import type { Result } from '@tooling/lib/errors';

import type {
  CheckLayer,
  ResolvedReviewChecks,
  ReviewCheckCell,
  ReviewCheckChoices,
  ReviewCheckGrid,
  ReviewChecksLayers,
  ReviewConfig,
  ReviewConfigPair,
  Settable,
} from './types.mts';
import type { ClassificationFile } from '../file-classification/types/index.mts';

import { DefaultReviewChecks } from '../../../../config/review-selection.mts';

import {
  AnswerEachCellSentence,
  RefutationSetting,
  ReviewCheckCellFlags,
  ReviewCheckCells,
  ReviewCheckGridFileName,
  ReviewSettingAsk,
} from './constants.mts';
import { UnresolvedCheckCellsError } from './errors.mts';
import { checkCellLabelOf, checkCellValueIn } from './review-check-cells.mts';

const layerOfConfig = ({ checks, refutation }: ReviewConfig): CheckLayer => ({
  ...checks,
  refutation,
});

const layerOfChoices = ({ mode, refutation, run, tests }: ReviewCheckChoices): CheckLayer => ({
  correctness: { run: run?.correctness, tests: tests?.correctness },
  lenses: { mode, run: run?.lenses, tests: tests?.lenses },
  refutation,
  rules: { run: run?.rules, tests: tests?.rules },
});

const settled = <Value,>(
  layers: readonly CheckLayer[],
  read: (layer: CheckLayer) => Settable<Value>,
  fallback: Value,
): Value =>
  layers
    .map(read)
    .find((value): value is Value => value !== undefined && value !== ReviewSettingAsk) ?? fallback;

const settledBy = (
  layers: readonly CheckLayer[],
  fallback: ResolvedReviewChecks,
): ResolvedReviewChecks => ({
  correctness: {
    effort: {
      code: settled(
        layers,
        layer => layer.correctness.effort?.code,
        fallback.correctness.effort.code,
      ),
      prose: settled(
        layers,
        layer => layer.correctness.effort?.prose,
        fallback.correctness.effort.prose,
      ),
    },
    run: settled(layers, layer => layer.correctness.run, fallback.correctness.run),
    tests: settled(layers, layer => layer.correctness.tests, fallback.correctness.tests),
  },
  lenses: {
    mode: settled(layers, layer => layer.lenses.mode, fallback.lenses.mode),
    run: settled(layers, layer => layer.lenses.run, fallback.lenses.run),
    tests: settled(layers, layer => layer.lenses.tests, fallback.lenses.tests),
  },
  refutation: settled(layers, layer => layer.refutation, fallback.refutation),
  rules: {
    run: settled(layers, layer => layer.rules.run, fallback.rules.run),
    tests: settled(layers, layer => layer.rules.tests, fallback.rules.tests),
  },
});

/**
 * Resolves the checks one review runs from the settings its configs declare.
 *
 * A review that cannot ask the developer, such as the one a CI gate runs, takes the committed value
 * for a setting a local file leaves to be chosen.
 */
export class ReviewChecksSettings {
  readonly #committed: CheckLayer;
  readonly #effective: CheckLayer;

  private constructor({ committed, effective }: ReviewChecksLayers) {
    this.#committed = committed;
    this.#effective = effective;
  }

  /**
   * The checks a review runs where it chooses nothing and cannot ask.
   */
  public get fallback(): ResolvedReviewChecks {
    return this.fallbackFor({});
  }

  /**
   * The settings the effective config leaves to be chosen for each review.
   */
  public get openCells(): readonly ReviewCheckCell[] {
    return ReviewCheckCells.filter(
      cell => checkCellValueIn(this.#effective, cell) === ReviewSettingAsk,
    );
  }

  public static of({ committed, effective }: ReviewConfigPair): ReviewChecksSettings {
    return new ReviewChecksSettings({
      committed: layerOfConfig(committed),
      effective: layerOfConfig(effective),
    });
  }

  /**
   * Resolves the checks from the given choices, taking the fallback value for each setting they
   * leave to be chosen.
   */
  public fallbackFor(choices: ReviewCheckChoices): ResolvedReviewChecks {
    return settledBy(
      [layerOfChoices(choices), this.#effective, this.#committed],
      DefaultReviewChecks,
    );
  }

  /**
   * Lists the settings left to be chosen that the given choices do not settle, leaving out every
   * setting of a check the choices turn off.
   */
  public fellBackCells(choices: ReviewCheckChoices): readonly ReviewCheckCell[] {
    const chosen = layerOfChoices(choices);
    return this.openCells.filter(
      cell =>
        checkCellValueIn(chosen, cell) === undefined &&
        (cell.check === RefutationSetting || choices.run?.[cell.check] !== false),
    );
  }

  /**
   * Lists the lines reporting each setting left to be chosen that the given choices do not settle,
   * with the value it fell back to.
   */
  public fellBackLinesFor(choices: ReviewCheckChoices): string[] {
    const checks = this.fallbackFor(choices);
    return this.fellBackCells(choices).map(
      cell =>
        `${checkCellLabelOf(cell)} was left to ask and fell back to ` +
        `${checkCellValueIn(checks, cell)}`,
    );
  }

  /**
   * Builds the file that stores the checks resolved from the given choices, with the settings that
   * fell back.
   */
  public gridFileFor(choices: ReviewCheckChoices): ClassificationFile {
    return {
      name: ReviewCheckGridFileName,
      text: `${JSON.stringify(this.gridFor(choices), null, 2)}\n`,
    };
  }

  /**
   * Resolves the checks from the given choices, with the settings that fell back.
   */
  public gridFor(choices: ReviewCheckChoices): ReviewCheckGrid {
    return { checks: this.fallbackFor(choices), fellBack: this.fellBackCells(choices) };
  }

  /**
   * Resolves the checks from the given choices, or fails with an {@link UnresolvedCheckCellsError}
   * where they leave a setting to be chosen.
   */
  public resolvedBy(
    choices: ReviewCheckChoices,
  ): Result<ResolvedReviewChecks, UnresolvedCheckCellsError> {
    const cells = this.fellBackCells(choices);
    return cells.length === 0
      ? { data: this.fallbackFor(choices) }
      : { error: new UnresolvedCheckCellsError({ cells }) };
  }

  /**
   * Builds the detail of the refusal that names each setting the given choices leave to be chosen,
   * with the flag that answers it, or null where they leave none.
   */
  public unresolvedDetailFor(choices: ReviewCheckChoices): null | string {
    const cells = this.fellBackCells(choices);
    if (cells.length === 0) {
      return null;
    }
    return (
      'the review config leaves these to be chosen: ' +
      `${cells
        .map(cell => `${checkCellLabelOf(cell)} (${ReviewCheckCellFlags[cell.cell]})`)
        .join(', ')}. ${AnswerEachCellSentence}`
    );
  }
}
