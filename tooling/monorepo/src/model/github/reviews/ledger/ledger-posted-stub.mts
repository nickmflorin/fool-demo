import type { ClosedItem, PostedStub, Timestamp } from './types/index.mts';

import { Model } from '../../../base/model.mts';

import { ClosedState, DropReason } from './enums.mts';

/**
 * Owns one closed item of a review ledger that was posted to GitHub.
 */
export class LedgerPostedStub extends Model<PostedStub> {
  private constructor(stub: PostedStub) {
    super(stub);
  }

  public get data(): PostedStub {
    return this.raw;
  }

  public static of(stub: PostedStub): LedgerPostedStub {
    return new LedgerPostedStub(stub);
  }

  /**
   * Builds the closed item the posted stub becomes once GitHub deleted its comment, dropped as
   * deleted on GitHub.
   */
  public deletedOnGithub(at: Timestamp): ClosedItem {
    const { githubReviewId, item, location, replyState, ...kept } = this.raw;
    return {
      ...kept,
      closedAs: ClosedState.Dropped,
      closedAt: at,
      reason: DropReason.DeletedOnGithub,
    };
  }
}
