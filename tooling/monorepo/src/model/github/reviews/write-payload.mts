import { createHash } from 'node:crypto';

import type { IWritePayload, WritePayloadInputs, WriteTarget } from './types.mts';

import {
  CommandCommentPatterns,
  ReviewWriteClass,
  ReviewWriteTargetKind,
} from '../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../base/lazy.mts';

const CommandCarryingClasses = {
  [ReviewWriteClass.Comment]: true,
  [ReviewWriteClass.CommentDelete]: false,
  [ReviewWriteClass.Edit]: false,
  [ReviewWriteClass.Maintenance]: false,
  [ReviewWriteClass.Reply]: false,
  [ReviewWriteClass.Review]: false,
  [ReviewWriteClass.ReviewComment]: false,
} as const satisfies Record<ReviewWriteClass, boolean>;

const PullRequestIdentifiedTargets = {
  [ReviewWriteTargetKind.Anchor]: true,
  [ReviewWriteTargetKind.Comment]: false,
  [ReviewWriteTargetKind.IssueComment]: false,
  [ReviewWriteTargetKind.Node]: false,
  [ReviewWriteTargetKind.None]: true,
  [ReviewWriteTargetKind.Review]: true,
  [ReviewWriteTargetKind.Thread]: true,
} as const satisfies Record<ReviewWriteTargetKind, boolean>;

const UnidentifiedPullRequest = Object.freeze({ pullRequest: null, pullRequestNodeId: null });

const UnidentifiedHashPrefix = 'unidentified:';

/**
 * Identifies one write on a pull request by its payload, and tells a command comment from review
 * prose.
 *
 * GitHub's comment-edit routes (REST `PATCH .../issues/comments/:id` and
 * `.../pulls/comments/:id`, and the MCP `update_issue_comment`) name neither the pull request's
 * number nor its node id, so a hash of a comment target that included either would differ between
 * a recorder that knows it and a gate that does not. A command comment is decided from its body and
 * class alone.
 *
 * The owner and the repository enter the hash lower-cased, because GitHub treats them
 * case-insensitively. A write whose call left any part unnamed has no identity, so its hash is a
 * sentinel rather than a digest.
 *
 * A target's review, start line, start side and subject type enter the hash, because each changes
 * what GitHub posts, so two writes that differ in one of them are two payloads. A target that lacks
 * one hashes as a target recorded before the field existed.
 */
export class WritePayload implements IWritePayload {
  readonly #inputs: WritePayloadInputs;
  readonly #isIdentified = new Lazy((): boolean => this.#inputs.gaps.length === 0);
  readonly #hash = new Lazy((): string =>
    this.#isIdentified.value
      ? createHash('sha256')
          .update(
            JSON.stringify({
              body: this.#inputs.body,
              event: this.#inputs.event,
              owner: this.#inputs.owner?.toLowerCase() ?? null,
              ...(PullRequestIdentifiedTargets[this.#inputs.target.kind]
                ? {
                    pullRequest: this.#inputs.pullRequest,
                    pullRequestNodeId: this.#inputs.pullRequestNodeId,
                  }
                : UnidentifiedPullRequest),
              repo: this.#inputs.repo?.toLowerCase() ?? null,
              target: WritePayload.canonicalTargetOf(this.#inputs.target),
              writeClass: this.#inputs.writeClass,
            }),
          )
          .digest('hex')
      : `${UnidentifiedHashPrefix}${this.#inputs.gaps.join(',')}`,
  );
  readonly #isCommand = new Lazy((): boolean =>
    WritePayload.isCommandComment({
      body: this.#inputs.body,
      writeClass: this.#inputs.writeClass,
    }),
  );

  private constructor(inputs: WritePayloadInputs) {
    this.#inputs = inputs;
  }

  public get hash(): string {
    return this.#hash.value;
  }

  public get isCommand(): boolean {
    return this.#isCommand.value;
  }

  public get isIdentified(): boolean {
    return this.#isIdentified.value;
  }

  private static canonicalTargetOf(target: WriteTarget): WriteTarget {
    switch (target.kind) {
      case ReviewWriteTargetKind.Anchor: {
        return {
          kind: target.kind,
          line: target.line,
          path: target.path,
          reviewId: target.reviewId,
          side: target.side,
          startLine: target.startLine,
          startSide: target.startSide,
          subjectType: target.subjectType,
        };
      }
      case ReviewWriteTargetKind.Comment: {
        return { id: target.id, kind: target.kind };
      }
      case ReviewWriteTargetKind.IssueComment: {
        return { id: target.id, kind: target.kind };
      }
      case ReviewWriteTargetKind.Node: {
        return { id: target.id, kind: target.kind };
      }
      case ReviewWriteTargetKind.None: {
        return { kind: target.kind };
      }
      case ReviewWriteTargetKind.Review: {
        return { id: target.id, kind: target.kind };
      }
      case ReviewWriteTargetKind.Thread: {
        return { id: target.id, kind: target.kind, reviewId: target.reviewId };
      }
    }
  }

  /**
   * Reports whether a body written under a write class is a command comment rather than review
   * prose.
   */
  public static isCommandComment({
    body,
    writeClass,
  }: Pick<WritePayloadInputs, 'body' | 'writeClass'>): boolean {
    const trimmedBody = body.trim();
    return (
      CommandCarryingClasses[writeClass] &&
      CommandCommentPatterns.some(pattern => pattern.test(trimmedBody))
    );
  }

  public static of(inputs: WritePayloadInputs): WritePayload {
    return new WritePayload(inputs);
  }
}
