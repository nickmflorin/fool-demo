import type { ReReviewStanding } from './standing.mts';
import type {
  ReReviewQueueDocument,
  ReReviewSkippedEntry,
  ReReviewStandingDocument,
} from './types.mts';

import { ReReviewVerdicts } from '../../../../config/pull-requests/landing.mts';
import { Lazy } from '../../../base/lazy.mts';

interface QueuedStanding {
  readonly entry: ReReviewStandingDocument;
  readonly standing: ReReviewStanding;
}

const byVerdictThenNumber = (first: QueuedStanding, second: QueuedStanding): number =>
  ReReviewVerdicts.indexOf(first.entry.verdict) - ReReviewVerdicts.indexOf(second.entry.verdict) ||
  first.entry.number - second.entry.number;

export class ReReviewQueue {
  readonly #standings: readonly ReReviewStanding[];
  readonly #queued = new Lazy((): readonly QueuedStanding[] =>
    this.#standings.flatMap(standing => this.#queuedOf(standing)).sort(byVerdictThenNumber),
  );
  readonly #skipped = new Lazy((): readonly ReReviewSkippedEntry[] =>
    this.#standings
      .flatMap((standing): readonly ReReviewSkippedEntry[] => {
        const { outcome } = standing;
        switch (outcome.kind) {
          case 'skipped':
            return [{ number: standing.number, reason: outcome.reason }];
          case 'standing':
            return [];
        }
      })
      .sort((first, second) => first.number - second.number),
  );

  private constructor(standings: readonly ReReviewStanding[]) {
    this.#standings = standings;
  }

  public get document(): ReReviewQueueDocument {
    return {
      entries: this.entries,
      readyNumbers: this.readyNumbers,
      skipped: this.skipped,
    };
  }

  public get entries(): readonly ReReviewStandingDocument[] {
    return this.#queued.value.map(({ entry }) => entry);
  }

  public get lines(): readonly string[] {
    return [
      ...this.#queued.value.map(({ standing }) => standing.line),
      ...this.#standings
        .filter(standing => standing.outcome.kind === 'skipped')
        .sort((first, second) => first.number - second.number)
        .map(standing => standing.line),
    ];
  }

  public get readyNumbers(): readonly number[] {
    return this.entries
      .filter(entry => !entry.isDraft)
      .filter(entry => entry.verdict === 'ready')
      .map(entry => entry.number);
  }

  public get skipped(): readonly ReReviewSkippedEntry[] {
    return this.#skipped.value;
  }

  #queuedOf(standing: ReReviewStanding): readonly QueuedStanding[] {
    const { outcome } = standing;
    switch (outcome.kind) {
      case 'skipped':
        return [];
      case 'standing':
        return [{ entry: outcome.entry, standing }];
    }
  }

  public static of(standings: readonly ReReviewStanding[]): ReReviewQueue {
    return new ReReviewQueue(standings);
  }
}
