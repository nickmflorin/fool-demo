import { join } from 'node:path';

import type {
  PreparedReviewReader,
  ReviewPreparedReadersSource,
  ReviewSelectionLists,
  ReviewSliceReadersOptions,
} from './types.mts';
import type { ReviewChunkRange } from '../../../rules/selection/reviewing/types.mts';

import { ReviewLensMode } from '../../../../config/pull-requests/review-invocation.mts';
import { ReviewReaderAgents } from '../../../../config/pull-requests/review-preparation.mts';
import { ReviewReader } from '../../../../config/review-selection.mts';
import {
  ReviewCorpusKind,
  ReviewCorpusLeadReader,
  ReviewCorpusTestsReader,
} from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { ReviewCorpusPlan } from '../../../rules/index.mts';
import { LensesMode, ReviewCheck } from '../classifications/index.mts';
import { ClassificationFileName } from '../file-classification/constants.mts';

import { ReviewReaderDirectories, ReviewReaderRole, ReviewSliceKind } from './constants.mts';
import { ReviewReaderPrompts } from './review-reader-prompts.mts';

/**
 * Resolves the readers a review dispatches, each with its agent type, its name and its prompt, and
 * the parts of them a run composes its own readers from.
 */
export class ReviewPreparedReaders {
  readonly #source: ReviewPreparedReadersSource;
  readonly #prompts = new Lazy(
    (): ReviewReaderPrompts =>
      ReviewReaderPrompts.of({
        changedFilesPath: join(this.#source.directory, ClassificationFileName.MainReview),
        checks: {
          correctness: this.#source.checks.correctness.run,
          lenses: this.#source.checks.lenses.run
            ? this.#source.checks.lenses.mode
            : ReviewLensMode.Off,
          refutation: this.#source.checks.refutation,
          rules: this.#source.checks.rules.run,
        },
        files: {
          correctnessTests: this.#source.classifications.testPathsFor(ReviewCheck.Correctness),
          lensesTests: this.#source.classifications.testPathsFor(ReviewCheck.Lenses),
          rulesTests: this.#source.classifications.testPathsFor(ReviewCheck.Rules),
        },
        options: ReviewPreparedReaders.optionsOf(this.#source.selection),
        review: this.#source.review,
      }),
  );
  readonly #readers = new Lazy((): readonly PreparedReviewReader[] => {
    const due = this.#source.classifications.readersDue();
    return [
      ...(due.main ? [this.#lead] : []),
      ...this.#slicesOf(this.#source.corpora[ReviewReader.Main][ReviewCorpusKind.Rules], {
        directory: this.#directoryOf(ReviewReader.Main),
        kind: ReviewSliceKind.Code,
        lead: ReviewCorpusLeadReader,
      }),
      ...(due.tests ? [this.#tests] : []),
      ...this.#slicesOf(this.#source.corpora[ReviewReader.Tests][ReviewCorpusKind.Rules], {
        directory: this.#directoryOf(ReviewReader.Tests),
        kind: ReviewSliceKind.Tests,
        lead: ReviewCorpusTestsReader,
      }),
      ...this.lenses,
    ];
  });

  private constructor(source: ReviewPreparedReadersSource) {
    this.#source = source;
  }

  /**
   * The stretch of the main reader's focus corpus, or `null` where none is planned.
   */
  public get focusRange(): null | ReviewChunkRange {
    const focus = this.#source.corpora[ReviewReader.Main][ReviewCorpusKind.Focus];
    return focus === null ? null : ReviewCorpusPlan.rangeOfReaders(focus.readers);
  }

  /**
   * The lens readers the review dispatches, none where the lenses are read inline or no focus
   * corpus is planned.
   */
  public get lenses(): readonly PreparedReviewReader[] {
    const focus = this.#source.corpora[ReviewReader.Main][ReviewCorpusKind.Focus];
    if (focus === null) {
      return [];
    }
    switch (this.#source.checks.lenses.mode) {
      case LensesMode.Agents:
        return focus.entries.map(({ rule }) => ({
          agent: ReviewReaderAgents[ReviewReaderRole.Lens],
          name: `lens ${rule.path}`,
          prompt: this.#prompts.value.lens(rule.path),
        }));
      case LensesMode.Inline:
        return [];
    }
  }

  /**
   * The composer of the prompts the review's readers are dispatched with.
   */
  public get prompts(): ReviewReaderPrompts {
    return this.#prompts.value;
  }

  public get readers(): readonly PreparedReviewReader[] {
    return this.#readers.value;
  }

  /**
   * The paths of the tests reader's focus corpus files, under the tests reader's directory.
   */
  public get testsFocusFiles(): string[] {
    const directory = this.#directoryOf(ReviewReader.Tests);
    const focus = this.#source.corpora[ReviewReader.Tests][ReviewCorpusKind.Focus];
    return focus === null ? [] : focus.files.map(name => join(directory, name));
  }

  get #lead(): PreparedReviewReader {
    return {
      agent: ReviewReaderAgents[ReviewReaderRole.Lead],
      name: ReviewCorpusLeadReader,
      prompt: this.#prompts.value.lead({
        directory: this.#directoryOf(ReviewReader.Main),
        focus: this.focusRange,
        notes: null,
        reader: ReviewCorpusLeadReader,
        rules:
          this.#source.corpora[ReviewReader.Main][ReviewCorpusKind.Rules]?.rangeOf(
            ReviewCorpusLeadReader,
          ) ?? null,
      }),
    };
  }

  get #tests(): PreparedReviewReader {
    return {
      agent: ReviewReaderAgents[ReviewReaderRole.Tests],
      name: ReviewCorpusTestsReader,
      prompt: this.#prompts.value.tests({
        directory: this.#directoryOf(ReviewReader.Tests),
        focusFiles: this.testsFocusFiles,
        rules:
          this.#source.corpora[ReviewReader.Tests][ReviewCorpusKind.Rules]?.rangeOf(
            ReviewCorpusTestsReader,
          ) ?? null,
      }),
    };
  }

  #directoryOf(reader: ReviewReader): string {
    return join(this.#source.directory, ReviewReaderDirectories[reader]);
  }

  #slicesOf(
    plan: null | ReviewCorpusPlan,
    { directory, kind, lead }: ReviewSliceReadersOptions,
  ): readonly PreparedReviewReader[] {
    if (plan === null) {
      return [];
    }
    return plan.readers.flatMap(reader =>
      reader.name === lead
        ? []
        : [
            {
              agent: ReviewReaderAgents[ReviewReaderRole.Slice],
              name: reader.name,
              prompt: this.#prompts.value.slice({
                directory,
                kind,
                reader: reader.name,
                rules: ReviewCorpusPlan.rangeOfReaders([reader]),
              }),
            },
          ],
    );
  }

  public static of(source: ReviewPreparedReadersSource): ReviewPreparedReaders {
    return new ReviewPreparedReaders(source);
  }

  /**
   * Lists the selection options an invocation named, each as an entry of a prompt's options line.
   */
  public static optionsOf({ exclude, include, presets }: ReviewSelectionLists): string[] {
    return [
      ...(include === undefined ? [] : [`include ${include.join(',')}`]),
      ...(exclude === undefined ? [] : [`exclude ${exclude.join(',')}`]),
      ...(presets === undefined ? [] : [`preset ${presets.join(',')}`]),
    ];
  }
}
