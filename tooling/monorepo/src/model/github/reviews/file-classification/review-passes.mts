import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError } from '@tooling/lib/errors';

import type { ReviewPass, ReviewPassesData, WithNextPassOptions } from './types/index.mts';
import type { JsonFileModelError } from '../../../base/index.mts';

import { ReviewCorpusBudgets } from '../../../../config/rules.mts';
import { JsonFileModel, Lazy } from '../../../base/index.mts';

import { StaleReviewPassesError } from './errors.mts';
import { ReviewPassesSchema } from './schemas.mts';

/**
 * Owns the record of the passes a review made over a change too large for one review, each pass
 * reviewing the files the last one cut, and answers whether a next pass is due and what the record
 * is persisted as.
 *
 * A next pass is due only while the record is under the pass cap, so a capped record starts none
 * even where paths are still cut. A record with passes and no next pass is finished, and a record
 * with no passes is a first pass.
 *
 * The record is valid only for the head it was made against: a push can change files already marked
 * covered, so {@link ReviewPasses.readOrStartFor} refuses a record made at another head rather than
 * trusting it.
 */
export class ReviewPasses extends JsonFileModel<ReviewPassesData> {
  public static readonly absent = null;
  public static readonly schema = ReviewPassesSchema;
  readonly #covered = new Lazy(
    (): ReadonlySet<string> => new Set(this.raw.passes.flatMap(({ covered }) => covered)),
  );

  public constructor(path: string, raw: Lazy<ReviewPassesData> | ReviewPassesData) {
    super(path, raw);
  }

  public get covered(): ReadonlySet<string> {
    return this.#covered.value;
  }

  public get hasNextPass(): boolean {
    return !this.isCapped && this.nextPaths.length > 0;
  }

  public get isCapped(): boolean {
    return this.raw.passes.length >= ReviewCorpusBudgets.maxPasses;
  }

  public get isFinished(): boolean {
    return this.raw.passes.length > 0 && !this.hasNextPass;
  }

  public get nextPassNumber(): number {
    return this.raw.passes.length + 1;
  }

  public get nextPaths(): readonly string[] {
    return this.raw.passes.at(-1)?.cut ?? [];
  }

  public get text(): string {
    return `${JSON.stringify(this.raw, null, 2)}\n`;
  }

  public static of(path: string, data: ReviewPassesData): ReviewPasses {
    return new ReviewPasses(path, data);
  }

  /**
   * Reads the record at the path, or starts an empty one for the head where none exists, and
   * refuses a record made at another head.
   */
  public static readOrStartFor(
    path: string,
    head: string,
  ): Result<ReviewPasses, JsonFileModelError | StaleReviewPassesError> {
    const read = ReviewPasses.read(path);
    if (read.error instanceof FileNotFoundError) {
      return { data: ReviewPasses.of(path, { head, passes: [] }) };
    }
    if (read.error !== undefined) {
      return read;
    }
    if (read.data.raw.head !== head) {
      return {
        error: new StaleReviewPassesError({ expectedHead: head, recordedHead: read.data.raw.head }),
      };
    }
    return read;
  }

  /**
   * Lists the lines that report a finished record: that every changed path is covered, or the paths
   * left uncovered once the cap stops further passes.
   */
  public finishedLinesFor(changed: readonly string[]): readonly string[] {
    const remaining = this.remaining(changed);
    if (remaining.length === 0) {
      return ['review passes: complete, every reviewable path is covered'];
    }
    return [
      `review passes: no further pass starts after ${this.nextPassNumber - 1} passes, and ` +
        `${remaining.length} paths are not covered`,
      ...remaining.map(path => `not reviewed: ${path}`),
    ];
  }

  public isComplete(changed: readonly string[]): boolean {
    return this.remaining(changed).length === 0;
  }

  public remaining(changed: readonly string[]): readonly string[] {
    return changed.filter(path => !this.covered.has(path));
  }

  public withNextPass({ cut, reviewable }: WithNextPassOptions): ReviewPasses {
    const cutPaths = new Set(cut);
    return this.withPass({
      covered: reviewable.filter(path => !cutPaths.has(path)),
      cut: [...cutPaths],
      pass: this.nextPassNumber,
    });
  }

  public withPass(pass: ReviewPass): ReviewPasses {
    return new ReviewPasses(this.path, {
      head: this.raw.head,
      passes: [...this.raw.passes, pass],
    });
  }
}
