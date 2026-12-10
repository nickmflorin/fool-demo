import { createHash } from 'node:crypto';

import type { Result } from '@tooling/lib/errors';

import type { ReviewedPaths } from './review.mts';
import type {
  IClassificationRegistry,
  ReviewSelectionError,
  ReviewSelectionInput,
} from '../../../github/reviews/classifications/index.mts';
import type { Hash, SelectionProvenance } from '../../../github/reviews/ledger/types/record.mts';
import type { ILibraryRule } from '../../types.mts';

import { ReviewReader } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';
import {
  ClassificationRegistry,
  ReviewSelection,
} from '../../../github/reviews/classifications/index.mts';
import { HashSchema } from '../../../github/reviews/ledger/schemas.mts';

import { reviewedAsProduction, reviewRulesFor } from './review.mts';

/**
 * Defines what a {@link ReviewRuleSelection} is resolved from.
 */
export interface ReviewRuleSelectionSource {
  /**
   * The rule library the selection is resolved over.
   */
  readonly entries: readonly ILibraryRule[];
  /**
   * The include, exclude and preset lists the review was bundled with, and the presets they name.
   */
  readonly input: ReviewSelectionInput;
  readonly paths: ReviewedPaths;
  /**
   * The classification registry the lists are resolved against.
   *
   * @default ClassificationRegistry.committed
   */
  readonly registry?: IClassificationRegistry;
}

interface ReviewRuleSelectionState {
  readonly entries: readonly ILibraryRule[];
  readonly input: ReviewSelectionInput;
  readonly paths: ReviewedPaths;
  readonly registry: IClassificationRegistry;
  readonly resolvedTags: readonly string[];
  readonly selection: ReviewSelection | undefined;
}

const sha256Of = (text: string): Hash =>
  HashSchema.parse(createHash('sha256').update(text).digest('hex'));

const sortedKeysOf = (_key: string, value: unknown): unknown =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1)),
      )
    : value;

/**
 * Resolves a review's selection lists into the selection they name, the rules each reader of the
 * review loads for its changed files, and the provenance of the main review's selection that a
 * review round records.
 */
export class ReviewRuleSelection {
  readonly #state: ReviewRuleSelectionState;
  readonly #provenance = new Lazy((): SelectionProvenance => {
    const resolvedTags = this.#state.resolvedTags;
    const resolved = new Set(resolvedTags);
    return {
      configHash: sha256Of(JSON.stringify(this.#state.input.presetTable ?? {}, sortedKeysOf)),
      exclude: this.#state.input.exclude ?? [],
      include: this.#state.input.include ?? [],
      loadedRules: {
        count: this.rulesFor(ReviewReader.Main).length,
        listHash: sha256Of(
          this.rulesFor(ReviewReader.Main)
            .map(({ path }) => path)
            .toSorted()
            .join('\n'),
        ),
      },
      presetNames: this.#state.input.presets ?? [],
      resolvedTags,
      skippedTags: this.#state.registry.codes.filter(code => !resolved.has(code)),
    };
  });
  readonly #rules: Record<ReviewReader, Lazy<readonly ILibraryRule[]>> = {
    [ReviewReader.Main]: new Lazy(() => this.#rulesReadBy(ReviewReader.Main)),
    [ReviewReader.Tests]: new Lazy(() => this.#rulesReadBy(ReviewReader.Tests)),
  };

  private constructor(state: ReviewRuleSelectionState) {
    this.#state = state;
  }

  public get provenance(): SelectionProvenance {
    return this.#provenance.value;
  }

  /**
   * The provenance as the selection file stores it.
   */
  public get provenanceText(): string {
    return `${JSON.stringify(this.#provenance.value, null, 2)}\n`;
  }

  /**
   * The selection the include, exclude and preset lists resolve to, or `undefined` where the input
   * names none of them.
   */
  public get selection(): ReviewSelection | undefined {
    return this.#state.selection;
  }

  #rulesReadBy(reader: ReviewReader): readonly ILibraryRule[] {
    return reviewRulesFor(
      this.#state.entries,
      { paths: this.#state.paths, reader },
      this.#state.selection === undefined ? {} : { selection: this.#state.selection },
    );
  }

  /**
   * Builds the selection of a review whose rules check is off: no rule is loaded, and every
   * classification tag is skipped.
   */
  public static none(
    registry: IClassificationRegistry = ClassificationRegistry.committed,
  ): ReviewRuleSelection {
    return new ReviewRuleSelection({
      entries: [],
      input: {},
      paths: reviewedAsProduction([]),
      registry,
      resolvedTags: [],
      selection: undefined,
    });
  }

  public static resolve({
    registry = ClassificationRegistry.committed,
    ...source
  }: ReviewRuleSelectionSource): Result<ReviewRuleSelection, ReviewSelectionError> {
    const selection = ReviewRuleSelection.selectionOf(source.input, registry);
    if (selection.error !== undefined) {
      return selection;
    }
    return {
      data: new ReviewRuleSelection({
        ...source,
        registry,
        resolvedTags: selection.data === undefined ? registry.codes : selection.data.survivingTags,
        selection: selection.data,
      }),
    };
  }

  /**
   * Resolves the review selection an input names, or `undefined` where it names no include, exclude
   * or preset list.
   */
  public static selectionOf(
    input: ReviewSelectionInput,
    registry: IClassificationRegistry = ClassificationRegistry.committed,
  ): Result<ReviewSelection | undefined, ReviewSelectionError> {
    if (input.exclude === undefined && input.include === undefined && input.presets === undefined) {
      return { data: undefined };
    }
    return ReviewSelection.resolve(input, registry);
  }

  /**
   * Lists the rules the given reader of the review loads.
   */
  public rulesFor(reader: ReviewReader): readonly ILibraryRule[] {
    return this.#rules[reader].value;
  }

  /**
   * Renders the report of a written selection file: the count and the hash of the rules the main
   * reader loads, beside the file's path.
   */
  public writtenReportFor(selectionFile: string): string {
    return `${JSON.stringify(
      { loadedRules: this.#provenance.value.loadedRules, selectionFile },
      null,
      2,
    )}\n`;
  }
}
