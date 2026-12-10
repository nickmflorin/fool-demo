import type { ILibraryRule } from '../types.mts';
import type { ReviewRulesOptions } from './reviewing/review.mts';

import { Lazy } from '../../base/index.mts';

/**
 * Defines the review lenses whose grounding rules are resolved, and the selection that filters
 * those rules.
 */
export interface GroundedRulesSource extends ReviewRulesOptions {
  readonly lenses: readonly ILibraryRule[];
}

/**
 * Resolves the rules a set of review lenses names as grounding, each rule once however many lenses
 * cite it, keeping only the rules the selection loads where a selection is given.
 */
export class GroundedRules {
  readonly #source: GroundedRulesSource;
  readonly #rules = new Lazy((): ILibraryRule[] => {
    const byPath = new Map(
      this.#source.lenses.flatMap(lens => lens.groundedIn).map(rule => [rule.path, rule] as const),
    );
    return [...byPath.values()].filter(
      rule => this.#source.selection === undefined || rule.isLoadedBy(this.#source.selection),
    );
  });
  readonly #bytes = new Lazy(() =>
    this.#rules.value.reduce((running, rule) => running + rule.bodyBytes, 0),
  );

  private constructor(source: GroundedRulesSource) {
    this.#source = source;
  }

  public get bytes(): number {
    return this.#bytes.value;
  }

  public get rules(): readonly ILibraryRule[] {
    return this.#rules.value;
  }

  public static of(source: GroundedRulesSource): GroundedRules {
    return new GroundedRules(source);
  }
}
