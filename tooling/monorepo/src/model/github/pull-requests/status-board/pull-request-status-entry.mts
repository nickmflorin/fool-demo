import { DateTime } from 'luxon';

import type { StoredPullRequestStatusEntry } from './types.mts';
import type { PullRequestOperation } from '../../../../config/pull-requests/orchestration.mts';

import { PullRequestOperationSteps } from '../../../../config/pull-requests/orchestration.mts';
import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';

import {
  MinutesPerHour,
  PullRequestStatusColumnGap,
  PullRequestStatusIndicatorWidth,
  PullRequestStatusNoneMark,
  PullRequestStatusNumberWidth,
  PullRequestStatusOperationWidth,
  PullRequestStatusQueueCellWidth,
  PullRequestStatusStepAheadMark,
  PullRequestStatusStepReachedMark,
  PullRequestStatusTitleEllipsis,
  PullRequestStatusTitleWidth,
  PullRequestStatusWriterCellWidth,
  SecondsPerMinute,
} from './constants.mts';

/**
 * Owns one pull request's entry on a status board.
 */
export class PullRequestStatusEntry extends Model<StoredPullRequestStatusEntry> {
  readonly #eventAt = new Lazy(() => DateTime.fromISO(this.raw.lastEvent.at, { zone: 'utc' }));
  readonly #indicator = new Lazy(() => {
    const steps: readonly string[] = PullRequestOperationSteps[this.raw.operation];
    const reached = steps.indexOf(this.raw.step);
    return (
      PullRequestStatusStepReachedMark.repeat(reached) +
      PullRequestStatusStepAheadMark.repeat(steps.length - 1 - reached)
    );
  });
  readonly #titleCell = new Lazy(() => {
    const title = this.raw.title ?? '';
    if (title.length <= PullRequestStatusTitleWidth) {
      return title.padEnd(PullRequestStatusTitleWidth);
    }
    const kept = PullRequestStatusTitleWidth - PullRequestStatusTitleEllipsis.length;
    return `${title.slice(0, kept)}${PullRequestStatusTitleEllipsis}`;
  });

  private constructor(raw: StoredPullRequestStatusEntry) {
    super(raw);
  }

  /**
   * The marks that show the operation's steps after its first, filled for each step reached.
   */
  public get indicator(): string {
    return this.#indicator.value;
  }

  /**
   // <--- DEMO ONLY ---> implement: the issue an entry's work closes
   * The issue the entry's work closes, or null where none is recorded.
   */
  public get issue(): null | number {
    return this.raw.issue;
  }

  public get lastEvent(): StoredPullRequestStatusEntry['lastEvent'] {
    return this.raw.lastEvent;
  }

  public get number(): number {
    return this.raw.number;
  }

  public get operation(): PullRequestOperation {
    return this.raw.operation;
  }

  /**
   * The pull request's position in the queue, or null once it runs.
   */
  public get queuePosition(): null | number {
    return this.raw.queuePosition;
  }

  public get step(): StoredPullRequestStatusEntry['step'] {
    return this.raw.step;
  }

  public get title(): null | string {
    return this.raw.title;
  }

  /**
   * The writer working on the pull request, or null for none.
   */
  public get writer(): null | string {
    return this.raw.writer;
  }

  private ageAt(now: DateTime<true>): string {
    const seconds = Math.max(0, Math.floor(now.diff(this.#eventAt.value).as('seconds')));
    if (seconds < SecondsPerMinute) {
      return `${seconds} s`;
    }
    const minutes = Math.floor(seconds / SecondsPerMinute);
    if (minutes < MinutesPerHour) {
      return `${minutes} min`;
    }
    return `${Math.floor(minutes / MinutesPerHour)} h`;
  }

  public static of(raw: StoredPullRequestStatusEntry): PullRequestStatusEntry {
    return new PullRequestStatusEntry(raw);
  }

  /**
   * Renders the entry as one line of fixed-width columns, ending in the last event and its age.
   */
  public line(now: DateTime<true>): string {
    return [
      String(this.raw.number).padEnd(PullRequestStatusNumberWidth),
      this.#titleCell.value,
      this.raw.operation.padEnd(PullRequestStatusOperationWidth),
      this.indicator.padEnd(PullRequestStatusIndicatorWidth),
      `queue ${this.raw.queuePosition ?? PullRequestStatusNoneMark}`.padEnd(
        PullRequestStatusQueueCellWidth,
      ),
      `writer ${this.raw.writer ?? PullRequestStatusNoneMark}`.padEnd(
        PullRequestStatusWriterCellWidth,
      ),
      `${this.raw.lastEvent.text}, ${this.ageAt(now)}`,
    ].join(PullRequestStatusColumnGap);
  }
}
