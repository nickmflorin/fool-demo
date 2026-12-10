import { DateTime } from 'luxon';

import type {
  IReviewSnapshotSource,
  LedgerKey,
  LedgerSync,
  LedgerSyncRequest,
  PendingItem,
  PullRequestSnapshot,
  ReviewLedgerDependencies,
  WriteEvent,
} from './types/index.mts';

import {
  LedgerReconcilePassLimit,
  LedgerReconcileStaleAfterMs,
} from '../../../../config/pull-requests/ledger.mts';

import { LedgerSyncOutcome, LedgerSyncStep } from './constants.mts';
import { LedgerAvailability, PendingState, PullRequestState, WriteState } from './enums.mts';
import { LedgerBusy } from './errors/index.mts';
import { ReviewLedger } from './review-ledger.mts';

/**
 * Owns the review ledgers of one repository, synchronizing each against GitHub and reporting how
 * each synchronization ended.
 */
export class ReviewLedgers {
  static readonly #ReadFailureLimit = 2;
  static readonly #SkipReason =
    'Skipped after two consecutive failed GitHub reads, to stay inside the rate limit and ' +
    'offline guard.';
  readonly #dependencies: ReviewLedgerDependencies;
  readonly #repository: Omit<LedgerKey, 'pullRequest'>;

  private constructor(
    dependencies: ReviewLedgerDependencies,
    repository: Omit<LedgerKey, 'pullRequest'>,
  ) {
    this.#dependencies = dependencies;
    this.#repository = repository;
  }

  public get keys(): readonly LedgerKey[] {
    return this.#dependencies.store.keys(this.#repository);
  }

  static #blockedOf(ledger: ReviewLedger): LedgerSync | null {
    switch (ledger.availability) {
      case LedgerAvailability.Absent:
        return { key: ledger.key, outcome: LedgerSyncOutcome.Absent };
      case LedgerAvailability.Newer:
      case LedgerAvailability.Unreadable:
        return {
          availability: ledger.availability,
          key: ledger.key,
          outcome: LedgerSyncOutcome.ReadOnly,
        };
      case LedgerAvailability.Present:
        return null;
      case LedgerAvailability.Quarantined:
        return {
          key: ledger.key,
          outcome: LedgerSyncOutcome.Quarantined,
          quarantinedPath: ledger.quarantinedPath,
        };
    }
  }

  static #concludedFrom(ledger: ReviewLedger, state: PullRequestState): ReviewLedger {
    switch (state) {
      case PullRequestState.Closed:
      case PullRequestState.Merged:
        return ledger.close(state).data ?? ledger;
      case PullRequestState.Draft:
      case PullRequestState.Open:
        return ledger;
    }
  }

  static #failed(key: LedgerKey, step: LedgerSyncStep, message: string): LedgerSync {
    return { key, message, outcome: LedgerSyncOutcome.Failed, step };
  }

  static #isAwaitingGithub(item: PendingItem): boolean {
    switch (item.state) {
      case PendingState.Drafted:
      case PendingState.Withheld:
        return false;
      case PendingState.OnGithubPending:
      case PendingState.Posting:
        return true;
    }
  }

  static #isUnsettled(write: WriteEvent): boolean {
    switch (write.state) {
      case WriteState.Failed:
      case WriteState.Posted:
        return false;
      case WriteState.Posting:
      case WriteState.Unknown:
        return true;
    }
  }

  #reconciled(
    ledger: ReviewLedger,
    { pullRequestState, snapshot }: PullRequestSnapshot,
  ): LedgerSync {
    const reconciliation = ledger.reconcile(snapshot);
    const { data, error } = ReviewLedgers.#concludedFrom(
      reconciliation.ledger,
      pullRequestState,
    ).save();
    if (error) {
      return ReviewLedgers.#failed(ledger.key, LedgerSyncStep.Save, error.message);
    }
    return {
      delta: data.deltaFrom(ledger),
      findings: reconciliation.findings,
      isClosed: data.record.closedAt !== null,
      isHeadCompared: snapshot.patchId !== null,
      key: ledger.key,
      outcome: LedgerSyncOutcome.Reconciled,
      pullRequestState,
      status: reconciliation.status,
      unsettledWrites: data.record.writes.flatMap(write =>
        ReviewLedgers.#isUnsettled(write) ? [write.payloadHash] : [],
      ),
    };
  }

  #synchronized(key: LedgerKey, source: IReviewSnapshotSource): LedgerSync {
    const stored = ReviewLedger.read(key, this.#dependencies);
    if (stored.error) {
      return ReviewLedgers.#failed(key, LedgerSyncStep.Local, stored.error.message);
    }
    const blocked = ReviewLedgers.#blockedOf(stored.data);
    if (blocked !== null) {
      return blocked;
    }
    const snapshot = source.read(key);
    if (snapshot.error) {
      return ReviewLedgers.#failed(key, LedgerSyncStep.Read, snapshot.error.message);
    }
    const synchronized = ReviewLedger.lockedWritable<LedgerSync, never>(
      key,
      this.#dependencies,
      ledger => ({ data: this.#reconciled(ledger, snapshot.data) }),
    );
    if (synchronized.error instanceof LedgerBusy) {
      return { holder: synchronized.error.holder, key, outcome: LedgerSyncOutcome.Busy };
    }
    if (synchronized.error) {
      return ReviewLedgers.#failed(key, LedgerSyncStep.Local, synchronized.error.message);
    }
    return synchronized.data;
  }

  public static at(
    dependencies: ReviewLedgerDependencies,
    repository: Omit<LedgerKey, 'pullRequest'>,
  ): ReviewLedgers {
    return new ReviewLedgers(dependencies, repository);
  }

  public holding(keys: readonly LedgerKey[]): readonly LedgerKey[] {
    return keys.filter(key => {
      const { data } = this.#dependencies.store.read(key);
      return data !== undefined && data !== null;
    });
  }

  public staleAt({
    limit = LedgerReconcilePassLimit,
    staleAfterMs = LedgerReconcileStaleAfterMs,
  }: LedgerSyncRequest): readonly LedgerKey[] {
    const threshold = this.#dependencies.now().minus({ milliseconds: staleAfterMs }).toMillis();
    return this.keys
      .flatMap(key => {
        const { data } = this.#dependencies.store.read(key);
        if (data === undefined || data === null) {
          return [];
        }
        const isLive = data.closedAt === null || data.pending.some(ReviewLedgers.#isAwaitingGithub);
        const reconciledAt =
          data.lastReconciled === null
            ? 0
            : DateTime.fromISO(data.lastReconciled.at, { zone: 'utc' }).toMillis();
        return isLive && reconciledAt < threshold ? [{ key, reconciledAt }] : [];
      })
      .toSorted((first, second) => first.reconciledAt - second.reconciledAt)
      .slice(0, limit)
      .map(({ key }) => key);
  }

  /**
   * Synchronizes each of the given ledgers against GitHub, in order, and reports how each
   * synchronization ended.
   *
   * A pass skips the remaining ledgers after two consecutive failed GitHub reads, to stay inside
   * GitHub's rate limit.
   */
  public synchronize(
    keys: readonly LedgerKey[],
    source: IReviewSnapshotSource,
  ): readonly LedgerSync[] {
    const results: LedgerSync[] = [];
    let consecutiveReadFailures = 0;
    for (const key of keys) {
      if (consecutiveReadFailures >= ReviewLedgers.#ReadFailureLimit) {
        results.push({
          key,
          outcome: LedgerSyncOutcome.Skipped,
          reason: ReviewLedgers.#SkipReason,
        });
        continue;
      }
      const sync = this.#synchronized(key, source);
      consecutiveReadFailures =
        sync.outcome === LedgerSyncOutcome.Failed && sync.step === LedgerSyncStep.Read
          ? consecutiveReadFailures + 1
          : 0;
      results.push(sync);
    }
    return results;
  }
}
