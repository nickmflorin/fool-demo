import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ReviewCorpusExcess } from './types.mts';
import type { ReviewCheckByCorpusKind } from '../../../../config/review-selection.mts';
import type { ReviewCorpusKind } from '../../../../config/rules.mts';

import { ReviewReader } from '../../../../config/review-selection.mts';

import { ReviewCorpusSplitFailure } from './types.mts';

/**
 * Defines the reader a review's classification gave no file to read, and the check whose test
 * files the tests reader was to read.
 */
export interface ReviewCorpusEmptyReaderErrorConfig extends ToolingErrorConfig {
  /**
   * The check of the corpus being read, whose test files the tests reader reads.
   */
  readonly check: (typeof ReviewCheckByCorpusKind)[ReviewCorpusKind];
  readonly reader: ReviewReader;
}

/**
 * An extension of {@link ToolingError} that reports a reader the review's classification gives no
 * file to read, so no corpus can be selected for it.
 */
export class ReviewCorpusEmptyReaderError extends ToolingError<ReviewCorpusEmptyReaderErrorConfig> {
  protected describe(): string {
    switch (this.config.reader) {
      case ReviewReader.Main:
        return 'the classification gives the main reader no file, so no rules can be selected.';
      case ReviewReader.Tests:
        return [
          `the classification gives the tests reader no ${this.config.check} test file,`,
          `so no ${this.config.check} can be selected.`,
        ].join(' ');
    }
  }
}

/**
 * Defines the ceiling a review corpus plan passes.
 */
export interface ReviewCorpusExcessErrorConfig extends ToolingErrorConfig {
  readonly excess: ReviewCorpusExcess;
}

/**
 * An extension of {@link ToolingError} that reports a review corpus plan refused for passing a
 * ceiling: the size of the diff, or the number of readers a rules plan lists.
 */
export class ReviewCorpusExcessError extends ToolingError<ReviewCorpusExcessErrorConfig> {
  public get excess(): ReviewCorpusExcess {
    return this.config.excess;
  }

  protected describe(): string {
    return [
      this.config.excess.line,
      'Nothing is written, and the review carries on:',
      this.config.excess.route,
    ].join(' ');
  }
}

/**
 * An extension of {@link ToolingError} that reports a changed-file listing that names no path, so
 * no rules can be selected for it.
 */
export class ReviewCorpusNoPathsError extends ToolingError {
  protected describe(): string {
    return 'no paths were given, so no rules can be selected.';
  }
}

/**
 * Defines the plan file of a review corpus that could not be read or parsed, and the error the read
 * stopped on.
 */
export interface ReviewCorpusPlanUnreadableErrorConfig extends ToolingErrorConfig {
  readonly cause: Error;
  readonly path: string;
}

/**
 * An extension of {@link ToolingError} that reports a plan file already in a review corpus plan's
 * directory that is present but cannot be read or parsed, so the plan's files were not written.
 */
export class ReviewCorpusPlanUnreadableError extends ToolingError<ReviewCorpusPlanUnreadableErrorConfig> {
  protected describe(): string {
    return [
      `the plan file ${this.config.path} is present but cannot be read or parsed:`,
      `${this.config.cause.message}`,
      "The plan's files were not written.",
    ].join(' ');
  }
}

/**
 * Defines the pull request of a run whose files could not be read, and the error that stopped the
 * read.
 */
export interface ReviewCorpusRunMemberErrorConfig extends ToolingErrorConfig {
  /**
   * The error that stopped the pull request's classification or diff being read.
   */
  readonly cause: Error;
  readonly pullRequest: number;
}

/**
 * An extension of {@link ToolingError} that reports a pull request of a run that cannot be read:
 * its classification or its diff is missing or unreadable, or its classification gives the main
 * reader no file.
 */
export class ReviewCorpusRunMemberError extends ToolingError<ReviewCorpusRunMemberErrorConfig> {
  public get pullRequest(): number {
    return this.config.pullRequest;
  }

  protected describe(): string {
    return `pull request ${this.config.pullRequest} of the run: ${this.config.cause.message}`;
  }
}

/**
 * Defines why a reader of a review corpus plan was refused a split, and the name it was asked for.
 */
export interface ReviewCorpusSplitErrorConfig extends ToolingErrorConfig {
  readonly failure: ReviewCorpusSplitFailure;
  readonly reader: string;
}

/**
 * An extension of {@link ToolingError} that reports a reader a review corpus plan cannot split: a
 * lead holding no rule beyond the code review rule, the lead of a corpus that is never split, a
 * name that is no reader of the plan, a slice reader holding one rule of its own, or a reader whose
 * split would take a plan that is within its reader limit past that limit.
 */
export class ReviewCorpusSplitError extends ToolingError<ReviewCorpusSplitErrorConfig> {
  public get failure(): ReviewCorpusSplitFailure {
    return this.config.failure;
  }

  public get reader(): string {
    return this.config.reader;
  }

  protected describe(): string {
    switch (this.config.failure) {
      case ReviewCorpusSplitFailure.BareLead:
        return (
          `${this.config.reader} leads its plan and holds no rule beyond the code review rule, ` +
          'so nothing moves to a slice.'
        );
      case ReviewCorpusSplitFailure.ReaderCeiling:
        return (
          `splitting ${this.config.reader} would take this plan past the number of readers ` +
          'the review may run, so it is not split.'
        );
      case ReviewCorpusSplitFailure.SingleRule:
        return `${this.config.reader} holds one rule of its own, so it cannot be split in two.`;
      case ReviewCorpusSplitFailure.Unknown:
        return `${this.config.reader} is no reader of this plan.`;
      case ReviewCorpusSplitFailure.WholeCorpus:
        return (
          `${this.config.reader} reads a corpus that is never split between readers, ` +
          'so nothing moves to a slice.'
        );
    }
  }
}
