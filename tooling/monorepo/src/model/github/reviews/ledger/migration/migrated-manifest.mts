import type { Result } from '@tooling/lib/errors';

import type {
  ManifestComment,
  ManifestV1,
  MigratedLedger,
  MigrationRequest,
  Placement,
} from './types.mts';
import type {
  ClosedPullRequestState,
  HistoryEvent,
  ItemKey,
  Round,
  Timestamp,
} from '../types/index.mts';

import { Lazy } from '../../../../base/lazy.mts';
import { LatestLedgerSchemaVersion } from '../constants.mts';
import {
  HistoryKind,
  PostMode,
  PullRequestState,
  ReconciliationSignal,
  RoundMode,
  RoundState,
} from '../enums.mts';
import { MigrationError } from '../errors/index.mts';
import { contentHashOf, ledgerTimestampOf } from '../items.mts';
import { LedgerRound } from '../ledger-round.mts';
import { roundTextFilesOf } from '../store.mts';

import { MigratedRound } from './constants.mts';
import { ManifestStatus } from './enums.mts';
import { MigratedComment } from './migrated-comment.mts';
import { ManifestV1Schema } from './schemas.mts';

const MigrationSession = 'migrate-v1';

const PostModeOfStatus = {
  [ManifestStatus.Closed]: PostMode.Submit,
  [ManifestStatus.Pending]: PostMode.Pending,
  [ManifestStatus.Submitted]: PostMode.Submit,
} as const satisfies Record<ManifestStatus, PostMode>;

const ClosedEventState = {
  [PullRequestState.Closed]: PullRequestState.Closed,
  [PullRequestState.Draft]: PullRequestState.Closed,
  [PullRequestState.Merged]: PullRequestState.Merged,
  [PullRequestState.Open]: PullRequestState.Closed,
} as const satisfies Record<PullRequestState, ClosedPullRequestState>;

interface MigratedPlacements {
  readonly comments: readonly MigratedComment[];
  readonly placements: readonly Placement[];
}

/**
 * Migrates a version 1 review manifest to a review ledger record, whose one round names the files
 * that hold the manifest's review body and questions.
 */
export class MigratedManifest {
  readonly #ledger = new Lazy(() => this.#migrate());
  readonly #request: MigrationRequest;

  private constructor(request: MigrationRequest) {
    this.#request = request;
  }

  public get ledger(): Result<MigratedLedger, MigrationError> {
    return this.#ledger.value;
  }

  get #isClosed(): boolean {
    return this.#request.manifest.status === ManifestStatus.Closed;
  }

  get #isMerged(): boolean {
    return this.#request.pullRequestState === PullRequestState.Merged;
  }

  get #roundMode(): RoundMode {
    return (
      Object.values(RoundMode).find(candidate => candidate === this.#request.manifest.mode) ??
      RoundMode.Draft
    );
  }

  #failure(reason: string): { readonly error: MigrationError } {
    return { error: new MigrationError({ pullRequest: this.#request.manifest.pr, reason }) };
  }

  #history(comments: readonly MigratedComment[]): readonly HistoryEvent[] {
    const base = { headSha: this.#request.manifest.reviewedHeadSha, session: MigrationSession };
    const rewordedKeys = comments.flatMap(comment => (comment.isReworded ? [comment.key] : []));
    const closedAt: Timestamp = this.#isClosed
      ? this.#request.manifest.updatedAt
      : ledgerTimestampOf(this.#request.now());
    return [
      {
        ...base,
        at: this.#request.manifest.createdAt,
        kind: HistoryKind.RoundStarted,
        mode: this.#roundMode,
        post: PostModeOfStatus[this.#request.manifest.status],
      },
      this.#reachedEvent(),
      ...(rewordedKeys.length === 0
        ? []
        : [
            {
              ...base,
              at: this.#request.manifest.updatedAt,
              findings: [
                {
                  items: rewordedKeys,
                  round: MigratedRound,
                  signal: ReconciliationSignal.BodyChanged,
                },
              ],
              kind: HistoryKind.Reconciled,
            } satisfies HistoryEvent,
          ]),
      {
        ...base,
        at: this.#request.manifest.updatedAt,
        kind: HistoryKind.Migrated,
        sourceSchemaVersion: this.#request.manifest.schemaVersion,
      },
      ...(this.#isClosed || this.#isMerged
        ? [
            {
              ...base,
              at: closedAt,
              kind: HistoryKind.Closed,
              pullRequestState: ClosedEventState[this.#request.pullRequestState],
            } satisfies HistoryEvent,
          ]
        : []),
    ];
  }

  #initialRound(): Round {
    const unknownHash = contentHashOf('');
    return {
      composition: null,
      event: null,
      filePatchIds: {},
      githubReviewId: null,
      history: [],
      id: MigratedRound,
      mergeBaseSha: this.#request.manifest.reviewedHeadSha,
      mode: this.#roundMode,
      permission: {
        allowed: true,
        forced: false,
        pinnedHeadSha: this.#request.manifest.reviewedHeadSha,
        reason: 'Migrated from a version 1 review manifest.',
      },
      post: PostModeOfStatus[this.#request.manifest.status],
      prPatchId: unknownHash,
      reviewedHeadSha: this.#request.manifest.reviewedHeadSha,
      selection: {
        configHash: unknownHash,
        exclude: [],
        include: [],
        loadedRules: { count: 0, listHash: unknownHash },
        presetNames: [],
        resolvedTags: [],
        skippedTags: [],
      },
      state: RoundState.Forming,
      texts: roundTextFilesOf(MigratedRound),
    };
  }

  #migrate(): Result<MigratedLedger, MigrationError> {
    if (
      new Set(this.#request.manifest.comments.map(({ key }) => key)).size !==
      this.#request.manifest.comments.length
    ) {
      return this.#failure('a comment key appears more than once.');
    }
    const migrated = this.#placements();
    if (migrated.error !== undefined) {
      return { error: migrated.error };
    }
    const pending = migrated.data.placements.flatMap(placement =>
      placement.pending === undefined ? [] : [placement],
    );
    const separator = this.#request.manifest.repo.indexOf('/');
    return {
      data: {
        bodies: new Map(
          pending.map(({ body, pending: item }): [ItemKey, string] => [item.key, body]),
        ),
        questions: this.#request.questions,
        record: {
          closed: migrated.data.placements.flatMap(({ closed }) =>
            closed === undefined ? [] : [closed],
          ),
          closedAt: null,
          lastReconciled: {
            at: this.#request.manifest.refreshedAt,
            githubUpdatedAt: this.#request.manifest.refreshedAt,
            headSha: this.#request.manifest.reviewedHeadSha,
          },
          owner: this.#request.manifest.repo.slice(0, separator),
          pending: pending.map(item => item.pending),
          pullRequest: this.#request.manifest.pr,
          quarantinedPath: null,
          repository: this.#request.manifest.repo.slice(separator + 1),
          revision: 0,
          rounds: [
            this.#history(migrated.data.comments).reduce(
              (round, event) => round.withEvent(event),
              LedgerRound.of(this.#initialRound()),
            ).data,
          ],
          schemaVersion: LatestLedgerSchemaVersion,
          writes: [],
        },
        reviewBody: this.#request.reviewBody,
      },
    };
  }

  #placements(): Result<MigratedPlacements, MigrationError> {
    return this.#request.manifest.comments.reduce<Result<MigratedPlacements, MigrationError>>(
      (placed, comment) =>
        placed.error === undefined ? this.#placementsWith(placed.data, comment) : placed,
      { data: { comments: [], placements: [] } },
    );
  }

  #placementsWith(
    placed: MigratedPlacements,
    comment: ManifestComment,
  ): Result<MigratedPlacements, MigrationError> {
    const body = this.#request.commentBodies.get(comment.key);
    if (body === undefined) {
      return this.#failure(`the body of comment ${comment.key} is missing.`);
    }
    const migrated = MigratedComment.of({
      body,
      comment,
      isMerged: this.#isMerged,
      manifest: this.#request.manifest,
    });
    if (migrated.placement.error !== undefined) {
      return { error: migrated.placement.error };
    }
    return {
      data: {
        comments: [...placed.comments, migrated],
        placements: [...placed.placements, migrated.placement.data],
      },
    };
  }

  #reachedEvent(): HistoryEvent {
    const base = { headSha: this.#request.manifest.reviewedHeadSha, session: MigrationSession };
    const reviewId = this.#request.manifest.pendingReview?.databaseId ?? null;
    const published: HistoryEvent = {
      ...base,
      at: this.#request.manifest.updatedAt,
      kind: HistoryKind.Published,
      post: PostModeOfStatus[this.#request.manifest.status],
    };
    switch (this.#request.manifest.status) {
      case ManifestStatus.Closed:
      case ManifestStatus.Submitted:
        return reviewId === null || this.#request.manifest.submitted === null
          ? published
          : {
              ...base,
              at: this.#request.manifest.submitted.at,
              event: this.#request.manifest.submitted.event,
              githubReviewId: reviewId,
              items: [],
              kind: HistoryKind.Submitted,
            };
      case ManifestStatus.Pending:
        return reviewId === null
          ? published
          : {
              ...base,
              at: this.#request.manifest.createdAt,
              githubReviewId: reviewId,
              kind: HistoryKind.PendingCreated,
            };
    }
  }

  public static of(request: MigrationRequest): MigratedManifest {
    return new MigratedManifest(request);
  }

  public static parse(value: unknown): Result<ManifestV1, MigrationError> {
    const parsed = ManifestV1Schema.safeParse(value);
    return parsed.success
      ? { data: parsed.data }
      : {
          error: new MigrationError({
            cause: parsed.error,
            pullRequest: null,
            reason: parsed.error.message,
          }),
        };
  }
}
