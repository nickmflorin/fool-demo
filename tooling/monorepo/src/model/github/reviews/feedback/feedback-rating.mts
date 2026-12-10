import type { FeedbackRatingOptions } from './types.mts';
import type {
  FeedbackAffectCap,
  FeedbackSeverity,
  FeedbackSeverityBand,
} from '../../../../config/pull-requests/feedback/rating.mts';
import type { IClassification, IClassificationRegistry } from '../classifications/index.mts';

import {
  FeedbackAffects,
  FeedbackAuthoritySeverities,
  FeedbackFloorSeverity,
  FeedbackSeverityGrid,
  feedbackSeverityRankOf,
} from '../../../../config/pull-requests/feedback/rating.mts';
import { Model } from '../../../base/index.mts';
import { Lazy } from '../../../base/lazy.mts';
import { ClassificationRegistry } from '../classifications/index.mts';

import { FeedbackAuthority } from './model.mts';

/**
 * Rates a finding or a question, resolving its severity beside the band it is held within.
 */
export class FeedbackRating extends Model<FeedbackRatingOptions> {
  readonly #registry = new Lazy(
    (): IClassificationRegistry =>
      this.raw.classification.registry ?? ClassificationRegistry.committed,
  );
  readonly #attributed = new Lazy((): IClassification | null => {
    const { classification } = this.raw.assessed;
    return classification === undefined ? null : this.#registry.value.find(classification);
  });
  readonly #band = new Lazy((): FeedbackSeverityBand | null => {
    const { assessed, classification } = this.raw;
    return this.#registry.value.bandFor({
      declared: classification.declaredBand,
      ruleTags: classification.ruleTags,
      tag: assessed.classification,
    });
  });
  readonly #severity = new Lazy((): FeedbackSeverity => {
    const {
      assessed,
      classification: { requestedSeverity },
    } = this.raw;
    const band = this.#band.value;
    const banded = FeedbackRating.#withinSource(
      assessed.rating === undefined
        ? FeedbackAuthoritySeverities[assessed.authority]
        : FeedbackSeverityGrid[assessed.rating.impact][assessed.rating.likelihood],
      band,
    );
    const requested =
      requestedSeverity === undefined
        ? banded
        : FeedbackRating.#withinSource(
            FeedbackRating.#clampedTo(banded, { max: 'blocking', min: requestedSeverity }),
            band,
          );
    const floored =
      assessed.floors.length > 0 || this.#ruleFloorApplies()
        ? FeedbackRating.#clampedTo(requested, { max: 'blocking', min: FeedbackFloorSeverity })
        : requested;
    const caps = assessed.affects.map(
      (affect): FeedbackAffectCap | null => FeedbackAffects[affect].cap,
    );
    const capped = caps.filter(cap => cap !== null);
    const lowest = capped
      .toSorted(
        (left, right) =>
          feedbackSeverityRankOf(left.severity) - feedbackSeverityRankOf(right.severity),
      )
      .at(0);
    const withinCaps =
      assessed.rating !== undefined &&
      capped.length === caps.length &&
      lowest !== undefined &&
      assessed.rating.impact !== lowest.exemptImpact
        ? FeedbackRating.#clampedTo(floored, { max: lowest.severity, min: 'nit' })
        : floored;
    const nodeFloor = this.#attributed.value?.floor ?? null;
    return nodeFloor === null
      ? withinCaps
      : FeedbackRating.#clampedTo(withinCaps, { max: 'blocking', min: nodeFloor });
  });

  private constructor(options: FeedbackRatingOptions) {
    super(options);
  }

  /**
   * The band the severity is held within, or null where no band applies.
   */
  public get band(): FeedbackSeverityBand | null {
    return this.#band.value;
  }

  /**
   * The severity the item is rated at, never below the floor of the classification it is tagged
   * with, which no band or affects cap lowers.
   *
   * A non-defect that breaks a committed rule and states no band of its own is raised to at least
   * fix, even where a classification band such as simplicity's would cap it at nit, because a
   * committed-rule violation is at least fix. An item tagged with a classification that holds
   * against that floor, such as a plan's own bookkeeping, is the exception: feedback on that
   * bookkeeping is never more than a nit, even where it breaks a committed rule.
   */
  public get severity(): FeedbackSeverity {
    return this.#severity.value;
  }

  static #clampedTo(severity: FeedbackSeverity, band: FeedbackSeverityBand): FeedbackSeverity {
    if (feedbackSeverityRankOf(severity) < feedbackSeverityRankOf(band.min)) {
      return band.min;
    }
    return feedbackSeverityRankOf(severity) > feedbackSeverityRankOf(band.max)
      ? band.max
      : severity;
  }

  static #withinSource(
    severity: FeedbackSeverity,
    band: FeedbackSeverityBand | null,
  ): FeedbackSeverity {
    return band === null ? severity : FeedbackRating.#clampedTo(severity, band);
  }

  #ruleFloorApplies(): boolean {
    const { assessed, classification } = this.raw;
    switch (assessed.authority) {
      case FeedbackAuthority.Preference:
      case FeedbackAuthority.Request:
        return false;
      case FeedbackAuthority.Repo:
        return (
          assessed.rating === undefined &&
          classification.declaredBand === undefined &&
          this.#attributed.value?.holdsAgainstRuleFloor !== true
        );
    }
  }

  public static of(options: FeedbackRatingOptions): FeedbackRating {
    return new FeedbackRating(options);
  }

  /**
   * Checks whether a severity lies within the rating's band and at or above the floor of the
   * classification the item is tagged with, which every severity does where neither applies.
   */
  public admits(severity: FeedbackSeverity): boolean {
    const band = this.#band.value;
    const floor = this.#attributed.value?.floor ?? null;
    if (floor !== null && feedbackSeverityRankOf(severity) < feedbackSeverityRankOf(floor)) {
      return false;
    }
    return (
      band === null || severity === floor || FeedbackRating.#clampedTo(severity, band) === severity
    );
  }
}
