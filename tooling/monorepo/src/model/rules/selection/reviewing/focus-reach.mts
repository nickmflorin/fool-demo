import type { IReviewFocusReach, ReviewFocusReachSource } from './types.mts';

import { RuleCorpus } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';

import { ReactSourceExtension } from './constants.mts';

/**
 * Checks that the committed review-focus corpus reaches every workspace holding React source, by
 * whether a sample of each workspace's React source selects a review lens.
 */
export class ReviewFocusReach implements IReviewFocusReach {
  readonly #source: ReviewFocusReachSource;
  readonly #defects = new Lazy((): string[] => {
    const declaredCount = this.#source.workspaces.length;
    const tracked = this.#source.trackedPaths.filter(path => path.endsWith(ReactSourceExtension));
    const samples = new Map<string, string>();
    for (const file of tracked) {
      const workspace = this.#source.findWorkspace({ path: this.#source.resolve(file) });
      if (workspace !== null && !samples.has(workspace.path)) {
        samples.set(workspace.path, file);
      }
    }
    if (tracked.length > 0 && samples.size === 0) {
      return [
        `${tracked.length} tracked ${ReactSourceExtension} file(s) matched none of the ` +
          `${declaredCount} declared workspaces, so nothing was sampled and ` +
          'this check verified nothing',
      ];
    }
    const library = this.#source.library(RuleCorpus.Committed);
    return [...samples.entries()]
      .filter(([, sample]) => library.reviewLensesFor([sample]).length === 0)
      .map(
        ([workspace, sample]) =>
          `${workspace} holds React source that no focus area reaches — ${sample} selects ` +
          'nothing, so every React lens is silently absent from a review of this workspace',
      );
  });

  private constructor(source: ReviewFocusReachSource) {
    this.#source = source;
  }

  public get defects(): readonly string[] {
    return this.#defects.value;
  }

  public static of(source: ReviewFocusReachSource): ReviewFocusReach {
    return new ReviewFocusReach(source);
  }
}
