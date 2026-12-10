import type { Result } from '@tooling/lib/errors';

import type { ManifestComment, ManifestV1, Placement } from './types.mts';
import type { ItemKey, PendingItem, PendingOrigin } from '../types/index.mts';

import { Lazy } from '../../../../base/lazy.mts';
import {
  ClosedState,
  DiffSide,
  DropReason,
  ItemOrigin,
  PendingState,
  WithholdReason,
} from '../enums.mts';
import { MigrationError } from '../errors/index.mts';
import { contentHashOf, itemBodyFileOf } from '../items.mts';
import { LedgerPendingItem } from '../ledger-pending-item.mts';

import { MigratedRound } from './constants.mts';
import { ManifestCommentSource, ManifestCommentStatus, ManifestStatus } from './enums.mts';

interface MigratedCommentSource {
  readonly body: string;
  readonly comment: ManifestComment;
  readonly isMerged: boolean;
  readonly manifest: ManifestV1;
}

/**
 * Migrates one comment of a version 1 review manifest to the item the review ledger keeps for it.
 */
export class MigratedComment {
  readonly #placement = new Lazy(() => this.#placementOf(this.#drafted()));
  readonly #source: MigratedCommentSource;

  private constructor(source: MigratedCommentSource) {
    this.#source = source;
  }

  public get isReworded(): boolean {
    return this.#source.comment.status === ManifestCommentStatus.Reworded;
  }

  public get key(): ItemKey {
    return `${MigratedRound}-c${Number(this.#source.comment.key.slice(1))}`;
  }

  public get placement(): Result<Placement, MigrationError> {
    return this.#placement.value;
  }

  get #isOutdated(): boolean {
    return this.#source.comment.status === ManifestCommentStatus.Outdated;
  }

  #drafted(): PendingItem {
    return {
      anchor: {
        headSha: this.#source.manifest.reviewedHeadSha,
        line: this.#source.comment.line,
        outdated: this.#isOutdated,
        path: this.#source.comment.path,
        side: DiffSide.Right,
      },
      bodyFile: itemBodyFileOf(this.key),
      contentHash: contentHashOf(this.#source.body),
      key: this.key,
      round: MigratedRound,
      ...this.#origin(),
      state: PendingState.Drafted,
    };
  }

  #livePlacement(drafted: PendingItem): Result<Placement, MigrationError> {
    switch (this.#source.manifest.status) {
      case ManifestStatus.Closed:
      case ManifestStatus.Submitted:
        return this.#postedPlacement(drafted);
      case ManifestStatus.Pending:
        return { data: this.#pendingPlacement(drafted) };
    }
  }

  #origin(): PendingOrigin {
    switch (this.#source.comment.origin) {
      case ManifestCommentSource.Developer:
        return { origin: ItemOrigin.Human };
      case ManifestCommentSource.Review:
        return { origin: ItemOrigin.Migrated, severity: this.#source.comment.severity };
    }
  }

  #pendingPlacement(drafted: PendingItem): Placement {
    if (this.#source.isMerged) {
      return {
        body: this.#source.body,
        pending: LedgerPendingItem.of(drafted).withStatus({
          reason: WithholdReason.Merged,
          state: PendingState.Withheld,
        }),
      };
    }
    if (this.#isOutdated) {
      return { body: this.#source.body, pending: drafted };
    }
    return {
      body: this.#source.body,
      pending: LedgerPendingItem.of(drafted).withStatus({
        githubCommentId: this.#source.comment.databaseId,
        state: PendingState.OnGithubPending,
      }),
    };
  }

  #placementOf(drafted: PendingItem): Result<Placement, MigrationError> {
    switch (this.#source.comment.status) {
      case ManifestCommentStatus.Dropped:
        return {
          data: {
            body: this.#source.body,
            closed: LedgerPendingItem.of(drafted).closed({
              at: this.#source.manifest.updatedAt,
              status: { closedAs: ClosedState.Dropped, reason: DropReason.Declined },
            }),
          },
        };
      case ManifestCommentStatus.Fixed:
        return {
          data: {
            body: this.#source.body,
            closed: LedgerPendingItem.of(drafted).closed({
              at: this.#source.manifest.updatedAt,
              status: { closedAs: ClosedState.FixedBeforePost },
            }),
          },
        };
      case ManifestCommentStatus.Held:
      case ManifestCommentStatus.Moved:
      case ManifestCommentStatus.Outdated:
      case ManifestCommentStatus.Reworded:
        return this.#livePlacement(drafted);
    }
  }

  #postedPlacement(drafted: PendingItem): Result<Placement, MigrationError> {
    if (this.#source.manifest.pendingReview === null) {
      return {
        error: new MigrationError({
          pullRequest: this.#source.manifest.pr,
          reason: `comment ${this.#source.comment.key} was posted but no review id is recorded.`,
        }),
      };
    }
    return {
      data: {
        body: this.#source.body,
        closed: LedgerPendingItem.of(drafted).closed({
          at: this.#source.manifest.updatedAt,
          status: {
            closedAs: ClosedState.Posted,
            githubReviewId: this.#source.manifest.pendingReview.databaseId,
            location: null,
            replyState: null,
          },
        }),
      },
    };
  }

  public static of(source: MigratedCommentSource): MigratedComment {
    return new MigratedComment(source);
  }
}
