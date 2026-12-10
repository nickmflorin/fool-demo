import type { IParallelLimits, ParallelLimitsInputs } from './types.mts';
import type { ReviewParallelMode } from '../classifications/constants.mts';

import { Model } from '../../../base/model.mts';

import { ParallelReviewModeSource } from './constants.mts';

/**
 * Resolves the parallel mode and the session and subagent caps a run works under, from the review
 * config and the settings the run sets in its place.
 */
export class ParallelLimits extends Model<ParallelLimitsInputs> implements IParallelLimits {
  private constructor(inputs: ParallelLimitsInputs) {
    super(inputs);
  }

  public get configSubagentCap(): number {
    return this.raw.config.maxSubagents;
  }

  public get harnessSubagentCap(): null | number {
    return this.raw.harnessSubagentCap ?? null;
  }

  public get maxSessions(): number {
    return this.raw.limits.maxSessions ?? this.raw.config.maxSessions;
  }

  public get maxSubagents(): number {
    return this.raw.limits.maxSubagents ?? this.raw.config.maxSubagents;
  }

  public get mode(): ReviewParallelMode {
    return this.raw.limits.mode ?? this.raw.config.mode;
  }

  public get modeSource(): ParallelReviewModeSource {
    return this.raw.limits.mode === undefined
      ? ParallelReviewModeSource.Config
      : ParallelReviewModeSource.Request;
  }

  public get subagentCap(): number {
    return Math.min(this.maxSubagents, this.raw.harnessSubagentCap ?? this.maxSubagents);
  }

  public static of(inputs: ParallelLimitsInputs): ParallelLimits {
    return new ParallelLimits(inputs);
  }
}
