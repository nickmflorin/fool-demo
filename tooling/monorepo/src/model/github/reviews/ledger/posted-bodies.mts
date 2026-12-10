import type { WriteTarget } from '../types.mts';
import type {
  IsPostedBodyOptions,
  ReviewBodyLookup,
  ReviewLedgerRecord,
  WriteEvent,
} from './types/index.mts';

import {
  ReviewWriteClass,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { PostedReviewBody } from '../feedback/posted-review-body.mts';
import { WritePayload } from '../write-payload.mts';

import { ReviewBodyRecord, ReviewEvent, WriteState } from './enums.mts';

/**
 * Judges whether a body is one the ledger's recorded writes posted, and how a review's live body
 * stands against the bodies the ledger records as posted to that review.
 */
export class PostedBodies {
  readonly #record: ReviewLedgerRecord;

  private constructor(record: ReviewLedgerRecord) {
    this.#record = record;
  }

  static #bodyWrittenReviewIdOf(write: WriteEvent): null | number {
    switch (write.writeClass) {
      case ReviewWriteClass.Comment:
      case ReviewWriteClass.Reply:
        return null;
      case ReviewWriteClass.Edit:
        return PostedBodies.#reviewIdOfTarget(write.target);
      case ReviewWriteClass.Review:
        return write.githubCommentId;
    }
  }

  static #postedBodyReviewIdOf(write: WriteEvent): null | number {
    switch (write.state) {
      case WriteState.Failed:
      case WriteState.Posting:
      case WriteState.Unknown:
        return null;
      case WriteState.Posted:
        return PostedBodies.#bodyWrittenReviewIdOf(write);
    }
  }

  static #reviewIdOfTarget(target: WriteTarget): null | number {
    switch (target.kind) {
      case ReviewWriteTargetKind.Anchor:
      case ReviewWriteTargetKind.Comment:
      case ReviewWriteTargetKind.IssueComment:
      case ReviewWriteTargetKind.Node:
      case ReviewWriteTargetKind.None:
      case ReviewWriteTargetKind.Thread:
        return null;
      case ReviewWriteTargetKind.Review:
        return target.id;
    }
  }

  #hashOf({ body, write }: IsPostedBodyOptions, event: null | ReviewEvent): string {
    return WritePayload.of({
      body,
      event,
      gaps: [],
      owner: this.#record.owner,
      pullRequest: this.#record.pullRequest,
      pullRequestNodeId: null,
      repo: this.#record.repository,
      target: write.target,
      writeClass: write.writeClass,
    }).hash;
  }

  public static of(record: ReviewLedgerRecord): PostedBodies {
    return new PostedBodies(record);
  }

  public isPostedBody(options: IsPostedBodyOptions): boolean {
    return this.#hashOf(options, null) === options.write.payloadHash;
  }

  public reviewBodyRecordOf({ body, reviewId }: ReviewBodyLookup): ReviewBodyRecord {
    const writes = this.#record.writes.filter(
      write => PostedBodies.#postedBodyReviewIdOf(write) === reviewId,
    );
    if (writes.length === 0) {
      return ReviewBodyRecord.Unrecorded;
    }
    const { sentForms } = PostedReviewBody.of(body);
    const events = [null, ...Object.values(ReviewEvent)];
    return writes.some(write =>
      sentForms.some(form =>
        events.some(event => this.#hashOf({ body: form, write }, event) === write.payloadHash),
      ),
    )
      ? ReviewBodyRecord.Matches
      : ReviewBodyRecord.Differs;
  }
}
