import { join, relative } from 'node:path';

import type {
  PreparedReviewReader,
  ReviewRunJoinedMember,
  ReviewRunPreparedReadersSource,
  ReviewRunSliceReadersOptions,
} from './types.mts';
import type { ReviewChunkRange } from '../../../rules/selection/reviewing/types.mts';

import { ReviewReaderAgents } from '../../../../config/pull-requests/review-preparation.mts';
import { ReviewReader } from '../../../../config/review-selection.mts';
import { ReviewCorpusTestsReader } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { ReviewCorpusPlan } from '../../../rules/index.mts';
import { ReviewCorpusRunLayout } from '../../../rules/selection/reviewing/run/layout.mts';

import {
  ReviewReaderDirectories,
  ReviewReaderRole,
  ReviewRunDirectory,
  ReviewSliceKind,
} from './constants.mts';
import { ReviewPreparedReaders } from './review-prepared-readers.mts';
import { ReviewRunReaderPrompts } from './review-run-reader-prompts.mts';

/**
 * Resolves the readers a run dispatches: each pull request's own lead and lens readers, and the
 * slice and tests readers the pull requests share.
 */
export class ReviewRunPreparedReaders {
  readonly #source: ReviewRunPreparedReadersSource;
  readonly #prompts = new Lazy(
    (): ReviewRunReaderPrompts =>
      ReviewRunReaderPrompts.of({
        members: this.#source.joined,
        options: ReviewPreparedReaders.optionsOf(this.#source.selection),
      }),
  );
  readonly #readers = new Lazy((): readonly PreparedReviewReader[] => [
    ...this.#source.joined.flatMap(member => this.#memberReadersOf(member)),
    ...this.#slicesOf(this.#source.plans[ReviewReader.Main], {
      directory: this.#directoryOf(ReviewReader.Main),
      kind: ReviewSliceKind.Code,
      leads: new Set(
        this.#source.joined.map(({ number }) => ReviewCorpusRunLayout.leadNameOf(number)),
      ),
    }),
    ...this.#tests,
    ...this.#slicesOf(this.#source.plans[ReviewReader.Tests], {
      directory: this.#directoryOf(ReviewReader.Tests),
      kind: ReviewSliceKind.Tests,
      leads: new Set([ReviewCorpusTestsReader]),
    }),
  ]);

  private constructor(source: ReviewRunPreparedReadersSource) {
    this.#source = source;
  }

  public get readers(): readonly PreparedReviewReader[] {
    return this.#readers.value;
  }

  get #tests(): readonly PreparedReviewReader[] {
    const plan = this.#source.plans[ReviewReader.Tests];
    const served = plan?.readers
      .find(({ name }) => name === ReviewCorpusTestsReader)
      ?.served?.map(({ number }) => number);
    if (plan === null || served === undefined || served.length === 0) {
      return [];
    }
    return [
      {
        agent: ReviewReaderAgents[ReviewReaderRole.Tests],
        name: ReviewCorpusTestsReader,
        prompt: this.#prompts.value.tests({
          directory: this.#directoryOf(ReviewReader.Tests),
          pullRequests: served,
          rules: plan.rangeOf(ReviewCorpusTestsReader),
        }),
      },
    ];
  }

  private static prefixedOf(
    range: null | ReviewChunkRange,
    prefix: string,
  ): null | ReviewChunkRange {
    return range === null
      ? null
      : { ...range, first: join(prefix, range.first), last: join(prefix, range.last) };
  }

  #directoryOf(reader: ReviewReader): string {
    return join(this.#source.directory, ReviewRunDirectory, ReviewReaderDirectories[reader]);
  }

  #memberReadersOf({
    directory,
    number,
    readers,
    step,
  }: ReviewRunJoinedMember): readonly PreparedReviewReader[] {
    const name = ReviewCorpusRunLayout.leadNameOf(number);
    return [
      ...(step.classified.classifications.readersDue().main
        ? [
            {
              agent: ReviewReaderAgents[ReviewReaderRole.Lead],
              name,
              prompt: readers.prompts.lead({
                directory: this.#source.directory,
                focus: ReviewRunPreparedReaders.prefixedOf(
                  readers.focusRange,
                  relative(
                    this.#source.directory,
                    join(directory, ReviewReaderDirectories[ReviewReader.Main]),
                  ),
                ),
                notes: null,
                reader: name,
                rules: ReviewRunPreparedReaders.prefixedOf(
                  this.#source.plans[ReviewReader.Main]?.rangeOf(name) ?? null,
                  relative(this.#source.directory, this.#directoryOf(ReviewReader.Main)),
                ),
              }),
            },
          ]
        : []),
      ...readers.lenses.map(lens => ({ ...lens, name: `${lens.name} #${number}` })),
    ];
  }

  #slicesOf(
    plan: null | ReviewCorpusPlan,
    { directory, kind, leads }: ReviewRunSliceReadersOptions,
  ): readonly PreparedReviewReader[] {
    if (plan === null) {
      return [];
    }
    return plan.readers.flatMap(reader =>
      reader.served === undefined || leads.has(reader.name)
        ? []
        : [
            {
              agent: ReviewReaderAgents[ReviewReaderRole.Slice],
              name: reader.name,
              prompt: this.#prompts.value.slice({
                directory,
                kind,
                pullRequests: reader.served.map(({ number }) => number),
                reader: reader.name,
                rules: ReviewCorpusPlan.rangeOfReaders([reader]),
              }),
            },
          ],
    );
  }

  public static of(source: ReviewRunPreparedReadersSource): ReviewRunPreparedReaders {
    return new ReviewRunPreparedReaders(source);
  }
}
