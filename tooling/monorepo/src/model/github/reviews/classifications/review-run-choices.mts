import type {
  ReviewCheckChoiceFlag,
  ReviewCheckChoices,
  ReviewRunChoicesSource,
} from './types.mts';

import { ReviewCheckChoiceFlags, ReviewChecks } from './constants.mts';

/**
 * Resolves the check choices of each review in a run of several pull requests, from the run's own
 * choices and the options each pull request sets over them.
 */
export class ReviewRunChoices {
  readonly #defaults: ReviewCheckChoices;
  readonly #overrides: ReadonlyMap<number, ReviewCheckChoices>;

  private constructor({ defaults, overrides = new Map() }: ReviewRunChoicesSource) {
    this.#defaults = defaults;
    this.#overrides = overrides;
  }

  static #switchTextOf(on: boolean): 'off' | 'on' {
    if (on) {
      return 'on';
    }
    return 'off';
  }

  static #textsOf({
    mode,
    refutation,
    run,
    tests,
  }: ReviewCheckChoices): Record<ReviewCheckChoiceFlag, string | undefined> {
    return {
      checks:
        run === undefined ? undefined : ReviewChecks.filter(check => run[check] === true).join(','),
      lenses: mode,
      refutation: refutation === undefined ? undefined : ReviewRunChoices.#switchTextOf(refutation),
      tests:
        tests === undefined
          ? undefined
          : ReviewChecks.flatMap(check => {
              const scope = tests[check];
              return scope === undefined ? [] : [`${check}:${scope}`];
            }).join(','),
    };
  }

  public static of(source: ReviewRunChoicesSource): ReviewRunChoices {
    return new ReviewRunChoices(source);
  }

  /**
   * Resolves the check choices of one pull request's review, where each option the pull request
   * sets replaces the run's value for that option entirely.
   */
  public choicesOf(number: number): ReviewCheckChoices {
    const override = this.#overrides.get(number);
    if (override === undefined) {
      return this.#defaults;
    }
    return {
      mode: override.mode ?? this.#defaults.mode,
      refutation: override.refutation ?? this.#defaults.refutation,
      run: override.run ?? this.#defaults.run,
      tests: override.tests ?? this.#defaults.tests,
    };
  }

  /**
   * Builds one summary line for each option whose value, as a flag would print it, differs between
   * one pull request's choices and the run's, and none where the pull request sets no option.
   */
  public summaryLinesOf(number: number): string[] {
    const override = this.#overrides.get(number);
    if (override === undefined) {
      return [];
    }
    const own = ReviewRunChoices.#textsOf(override);
    const shared = ReviewRunChoices.#textsOf(this.#defaults);
    return ReviewCheckChoiceFlags.flatMap(flag => {
      const text = own[flag];
      const base = shared[flag];
      if (text === undefined || text === base) {
        return [];
      }
      if (base === undefined) {
        return [`choices: ${flag} ${text}, where the run leaves it to the config`];
      }
      return [`choices: ${flag} ${text}, where the run takes ${base}`];
    });
  }
}
