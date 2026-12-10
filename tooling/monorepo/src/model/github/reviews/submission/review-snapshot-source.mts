import type { Result } from '@tooling/lib/errors';

import type { ReviewedPatchIdsDependencies } from './types.mts';
import type { IReviewSnapshotSource, LedgerKey, PullRequestSnapshot } from '../ledger/index.mts';

import { PatchIds } from '../patch-id-delta/index.mts';

import { ReviewStateReading } from './review-state-reading.mts';

/**
 * Reads a pull request's review state from GitHub and its patch id from the local checkout, for a
 * ledger to be reconciled against.
 *
 * The patch id is best effort: a head that is not fetched locally, or an empty diff, gives a null
 * patch id and not an error, because a background reconcile must still work for a head that is not
 * local. The source never fetches and never writes to GitHub.
 */
export class ReviewSnapshotSource implements IReviewSnapshotSource {
  readonly #dependencies: ReviewedPatchIdsDependencies;

  private constructor(dependencies: ReviewedPatchIdsDependencies) {
    this.#dependencies = dependencies;
  }

  public static at(dependencies: ReviewedPatchIdsDependencies): ReviewSnapshotSource {
    return new ReviewSnapshotSource(dependencies);
  }

  public read({ owner, pullRequest, repository }: LedgerKey): Result<PullRequestSnapshot, Error> {
    const reading = ReviewStateReading.read(this.#dependencies.github, {
      owner,
      pullRequest,
      repo: repository,
    });
    if (reading.error) {
      return { error: reading.error };
    }
    const patchIds = PatchIds.read({
      baseRef: reading.data.baseSha,
      client: this.#dependencies.git,
      headSha: reading.data.headSha,
    });
    return {
      data: {
        pullRequestState: reading.data.pullRequestState,
        snapshot: reading.data.snapshotOf(patchIds.error ? null : patchIds.data.pullRequestPatchId),
      },
    };
  }
}
