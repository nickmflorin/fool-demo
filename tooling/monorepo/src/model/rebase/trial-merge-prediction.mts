import type { TrialMergeFacts } from './types.mts';

import { TrialMergeVerdict } from './constants.mts';

/**
 * Reports what a trial merge predicts for a rebase: whether it conflicts, and in which paths.
 */
export class TrialMergePrediction {
  readonly #merge: TrialMergeFacts;

  private constructor(merge: TrialMergeFacts) {
    this.#merge = merge;
  }

  public get json(): string {
    return JSON.stringify(this.#merge, null, 2);
  }

  /**
   * The verdict on its own line, followed by one conflicting path per line.
   */
  public get text(): string {
    return [this.verdict, ...this.#merge.paths].join('\n');
  }

  public get verdict(): TrialMergeVerdict {
    return this.#merge.clean ? TrialMergeVerdict.Clean : TrialMergeVerdict.Conflicts;
  }

  public static of(merge: TrialMergeFacts): TrialMergePrediction {
    return new TrialMergePrediction(merge);
  }
}
